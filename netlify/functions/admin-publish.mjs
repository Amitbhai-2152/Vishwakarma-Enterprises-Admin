import {
  jsonResponse,
  makeGithubCookie,
  readGithubSession,
  sameOrigin,
  validAdminSession,
  clearGithubCookie,
  REPO_NAME,
  REPO_OWNER
} from "./lib/session.mjs";

export const config = {
  path: "/api/admin-publish",
  method: ["POST"],
  rateLimit: {
    windowLimit: 30,
    windowSize: 60,
    aggregateBy: ["ip", "domain"]
  }
};

const API = "https://api.github.com";
const MAX_CATALOGUE_BYTES = 2 * 1024 * 1024;
const MAX_IMAGE_BASE64 = 2 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BASE64 = 3 * 1024 * 1024;
const MAX_IMAGES_PER_PUBLISH = 8;
const MAX_GALLERY_IMAGES = 8;
const MAX_REQUEST_BYTES = MAX_CATALOGUE_BYTES + MAX_TOTAL_IMAGE_BASE64 + 256 * 1024;
const SAFE_ID = /^[A-Za-z0-9_-]{1,50}$/;
const SAFE_IMAGE_KEY = /^[a-f0-9]{32}$/i;

function base64Utf8(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}
async function refreshSession(request, session) {
  if (!session.accessExpiresAt || session.accessExpiresAt > Date.now() + 120000) {
    return { session, cookie: null };
  }
  if (!session.refreshToken || (session.refreshExpiresAt && session.refreshExpiresAt <= Date.now())) {
    return { session: null, cookie: null };
  }
  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId || !clientSecret) return { session: null, cookie: null };

  const response = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: session.refreshToken
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) return { session: null, cookie: null };

  const now = Date.now();
  const updated = {
    ...session,
    accessToken: data.access_token,
    refreshToken: data.refresh_token || session.refreshToken,
    accessExpiresAt: data.expires_in ? now + Number(data.expires_in) * 1000 : 0,
    refreshExpiresAt: data.refresh_token_expires_in ? now + Number(data.refresh_token_expires_in) * 1000 : session.refreshExpiresAt
  };
  return { session: updated, cookie: await makeGithubCookie(request, updated) };
}
async function githubRequest(session, path, options = {}) {
  return fetch(API + path, {
    ...options,
    headers: {
      Authorization: "Bearer " + session.accessToken,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.headers || {})
    }
  });
}
async function githubJson(session, path, options, label) {
  const response = await githubRequest(session, path, options);
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.message || label || "GitHub request failed.");
    error.status = response.status;
    throw error;
  }
  return result;
}
function validateProducts(products) {
  if (!Array.isArray(products) || products.length === 0 || products.length > 2000) {
    throw new Error("The catalogue must contain at least one product and no more than 2,000 products. Empty catalogue publishing is blocked to prevent accidental deletion.");
  }
  const ids = new Set();
  for (const product of products) {
    const id = String(product?.id || "").trim();
    if (!SAFE_ID.test(id) || ids.has(id)) throw new Error("Every product must have a unique ID containing only letters, numbers, hyphens or underscores.");
    ids.add(id);
    if (!product.name || typeof product.name !== "object" || Array.isArray(product.name)) {
      throw new Error("Product " + id + " must contain Hindi and English names.");
    }
    for (const language of ["hi", "en"]) {
      if (typeof product.name[language] !== "string" || !product.name[language].trim()) {
        throw new Error("Product " + id + " is missing its " + language + " name.");
      }
    }

    const gallery = Array.isArray(product.gallery)
      ? product.gallery
      : (typeof product.image === "string" && product.image ? [product.image] : []);
    if (gallery.length > MAX_GALLERY_IMAGES) {
      throw new Error("Product " + id + " exceeds the maximum of " + MAX_GALLERY_IMAGES + " images.");
    }
    for (const imageUrl of gallery) {
      if (typeof imageUrl !== "string" || imageUrl.length > 2048 || /^data:/i.test(imageUrl)) {
        throw new Error("Product " + id + " contains an invalid or unuploaded image. Please re-select that image.");
      }
    }
    product.gallery = gallery.slice();
    product.image = gallery[0] || "";
    if (Array.isArray(product.images)) product.images = gallery.slice();

    const suppliedKeys = Array.isArray(product.galleryKeys) ? product.galleryKeys : [];
    product.galleryKeys = gallery.map((_, index) => {
      const key = suppliedKeys[index];
      if (key && (typeof key !== "string" || !SAFE_IMAGE_KEY.test(key))) {
        throw new Error("Product " + id + " contains an invalid image reference.");
      }
      return typeof key === "string" ? key : "";
    });
  }
}

function validateImageUploads(products, images) {
  if (!Array.isArray(images)) throw new Error("The image upload list is invalid.");
  if (images.length > MAX_IMAGES_PER_PUBLISH) {
    throw new Error("You can upload no more than " + MAX_IMAGES_PER_PUBLISH + " new images in one publish. Publish this draft in smaller batches.");
  }

  const productById = new Map(products.map(product => [String(product.id), product]));
  const seen = new Set();
  const entries = [];
  let totalBase64 = 0;

  for (const item of images) {
    const productId = String(item?.productId || "");
    const imageIndex = Number(item?.imageIndex);
    const imageKey = String(item?.imageKey || "");
    const encoded = String(item?.base64 || "");
    const product = productById.get(productId);

    if (!SAFE_ID.test(productId) || !product ||
        !Number.isInteger(imageIndex) || imageIndex < 0 || imageIndex >= MAX_GALLERY_IMAGES ||
        !SAFE_IMAGE_KEY.test(imageKey) ||
        !encoded || encoded.length > MAX_IMAGE_BASE64 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
      throw new Error("An uploaded image is invalid or too large.");
    }

    const identity = productId + ":" + imageIndex;
    if (seen.has(identity)) throw new Error("An image was submitted more than once for the same product.");
    seen.add(identity);

    const expectedUrl = "https://raw.githubusercontent.com/" + REPO_OWNER + "/" + REPO_NAME +
      "/main/images/products/" + productId + "/" + imageKey + ".jpg";
    if (product.gallery?.[imageIndex] !== expectedUrl || product.galleryKeys?.[imageIndex] !== imageKey) {
      throw new Error("An uploaded image does not match its product gallery position.");
    }

    totalBase64 += encoded.length;
    if (totalBase64 > MAX_TOTAL_IMAGE_BASE64) {
      throw new Error("The selected images are too large to upload together. Publish fewer images at a time.");
    }

    entries.push({
      path: "images/products/" + productId + "/" + imageKey + ".jpg",
      content: encoded
    });
  }

  return entries;
}
async function publishCommit(session, products, images, baseSha) {
  if (!/^[a-f0-9]{40}$/i.test(String(baseSha || ""))) {
    const error = new Error("This draft has no verified source version. Reload the catalogue before publishing.");
    error.status = 409;
    throw error;
  }

  const imageEntries = validateImageUploads(products, images);
  const ref = await githubJson(
    session,
    "/repos/" + REPO_OWNER + "/" + REPO_NAME + "/git/ref/heads/main",
    { method: "GET" },
    "Could not read the current main branch version."
  );
  const parentSha = ref?.object?.sha;
  if (!parentSha) throw new Error("GitHub did not return the current main branch version.");

  const currentCatalogue = await githubJson(
    session,
    "/repos/" + REPO_OWNER + "/" + REPO_NAME + "/contents/data/products.json?ref=" + encodeURIComponent(parentSha),
    { method: "GET" },
    "Could not verify the current catalogue version."
  );
  if (currentCatalogue?.sha !== baseSha) {
    const error = new Error("The catalogue changed after this draft was loaded. Your draft has been preserved; reload and reconcile the latest catalogue before publishing.");
    error.status = 409;
    throw error;
  }

  const catalogueText = JSON.stringify(products, null, 2) + "\n";
  if (new TextEncoder().encode(catalogueText).length > MAX_CATALOGUE_BYTES) {
    throw new Error("The product catalogue is too large to publish.");
  }
  const encodedCatalogue = base64Utf8(catalogueText);

  const parentCommit = await githubJson(
    session,
    "/repos/" + REPO_OWNER + "/" + REPO_NAME + "/git/commits/" + parentSha,
    { method: "GET" },
    "Could not read the current Git tree."
  );
  const baseTree = parentCommit?.tree?.sha;
  if (!baseTree) throw new Error("GitHub did not return the current tree.");

  const blobInputs = [
    { path: "data/products.json", content: encodedCatalogue },
    ...imageEntries
  ];
  const blobs = await Promise.all(blobInputs.map(async item => {
    const blob = await githubJson(
      session,
      "/repos/" + REPO_OWNER + "/" + REPO_NAME + "/git/blobs",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: item.content, encoding: "base64" })
      },
      "Could not prepare a catalogue file or product image for publishing."
    );
    if (!blob?.sha) throw new Error("GitHub did not return a file object.");
    return { path: item.path, mode: "100644", type: "blob", sha: blob.sha };
  }));

  const tree = await githubJson(
    session,
    "/repos/" + REPO_OWNER + "/" + REPO_NAME + "/git/trees",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ base_tree: baseTree, tree: blobs })
    },
    "Could not prepare the catalogue update."
  );
  if (!tree?.sha) throw new Error("GitHub did not return the new tree.");

  const commit = await githubJson(
    session,
    "/repos/" + REPO_OWNER + "/" + REPO_NAME + "/git/commits",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: "Publish product catalogue (" + products.length + " products, " + imageEntries.length + " new images)",
        tree: tree.sha,
        parents: [parentSha]
      })
    },
    "Could not create the catalogue commit."
  );
  if (!commit?.sha) throw new Error("GitHub did not return the new commit.");

  try {
    await githubJson(
      session,
      "/repos/" + REPO_OWNER + "/" + REPO_NAME + "/git/refs/heads/main",
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sha: commit.sha, force: false })
      },
      "The catalogue changed while you were publishing. Reload the latest catalogue and try again."
    );
  } catch (error) {
    if (error.status === 409 || error.status === 422) {
      const conflict = new Error("The GitHub catalogue changed during publishing. No new catalogue version was activated. Reload the latest catalogue and try again.");
      conflict.status = 409;
      throw conflict;
    }
    throw error;
  }
  return {
    commitSha: commit.sha,
    catalogueSha: blobs[0].sha,
    uploadedImageCount: imageEntries.length
  };
}
export default async request => {
  if (request.method !== "POST") return jsonResponse({ ok: false, error: "Method not allowed." }, 405, { Allow: "POST" });
  if (!sameOrigin(request)) return jsonResponse({ ok: false, error: "Request origin is not allowed." }, 403);
  if (!(await validAdminSession(request))) {
    return jsonResponse({ ok: false, code: "ADMIN_AUTH_REQUIRED", error: "Admin login has expired. Sign in again." }, 401);
  }

  let requestHostname = "";
  try { requestHostname = new URL(request.url).hostname.toLowerCase(); } catch {}
  if (process.env.CONTEXT === "deploy-preview" || /^deploy-preview-\\d+--/.test(requestHostname)) {
    return jsonResponse({
      ok: false,
      error: "Publishing is disabled on Deploy Preview URLs to protect the live product catalogue. Test editing here, then publish from the Production admin URL."
    }, 403);
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_REQUEST_BYTES) {
    return jsonResponse({ ok: false, error: "Publish request is too large. Publish fewer images at a time." }, 413);
  }

  let body;
  try { body = await request.json(); } catch {
    return jsonResponse({ ok: false, error: "Invalid request body." }, 400);
  }
  if (body?.action !== "publish-all") return jsonResponse({ ok: false, error: "Unknown publishing action." }, 400);
  const serializedBytes = new TextEncoder().encode(JSON.stringify(body)).length;
  if (serializedBytes > MAX_REQUEST_BYTES) {
    return jsonResponse({ ok: false, error: "Publish request is too large. Publish fewer images at a time." }, 413);
  }

  let session = await readGithubSession(request);
  if (!session) {
    return jsonResponse({ ok: false, code: "GITHUB_AUTH_REQUIRED", error: "Connect the authorized GitHub account before publishing." }, 401);
  }

  let refreshed;
  try {
    refreshed = await refreshSession(request, session);
  } catch {
    refreshed = { session: null, cookie: null };
  }
  session = refreshed.session;
  if (!session) {
    return jsonResponse(
      { ok: false, code: "GITHUB_AUTH_REQUIRED", error: "GitHub authorization expired. Connect GitHub again." },
      401,
      { "Set-Cookie": clearGithubCookie(request) }
    );
  }
  const sessionHeaders = refreshed.cookie ? { "Set-Cookie": refreshed.cookie } : {};

  try {
    const products = body.products;
    validateProducts(products);

    const images = Array.isArray(body.images) ? body.images : [];
    validateImageUploads(products, images);

    const published = await publishCommit(session, products, images, body.baseSha);
    return jsonResponse({ ok: true, ...published, productCount: products.length }, 200, sessionHeaders);
  } catch (error) {
    const status = error.status === 409 ? 409 : error.status === 401 ? 401 : 400;
    return jsonResponse({ ok: false, error: error.message || "Publishing failed." }, status, sessionHeaders);
  }
};
