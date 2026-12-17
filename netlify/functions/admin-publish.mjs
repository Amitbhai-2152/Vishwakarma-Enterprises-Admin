import {validateOffers} from "../../offer-model.mjs";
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
const MAX_REQUEST_BYTES = MAX_CATALOGUE_BYTES + MAX_TOTAL_IMAGE_BASE64 + 256 * 1024;
const SAFE_ID = /^[A-Za-z0-9_-]{1,50}$/;
const SAFE_IMAGE_KEY = /^[a-f0-9]{32}$/i;
const VALID_AVAILABILITY = new Set(['confirm', 'available', 'on_order', 'unavailable']);
function maxProductNumber(products) {
  return products.reduce((max, product) => {
    const match = String(product?.id || '').trim().match(/^P(\d+)$/i);
    if (!match) return max;
    const number = Number(match[1]);
    if (!Number.isSafeInteger(number) || number < 0) throw new Error("A product ID is outside the supported P-series number range.");
    return Math.max(max, number);
  }, 0);
}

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
  const families = new Map();
  for (const product of products) {
    const id = String(product?.id || "").trim();
    if (!SAFE_ID.test(id) || ids.has(id)) throw new Error("Every product must have a unique ID containing only letters, numbers, hyphens or underscores.");
    const numericId = id.match(/^P(\d+)$/i);
    if (numericId && !Number.isSafeInteger(Number(numericId[1]))) throw new Error("A product ID is outside the supported P-series number range.");
    ids.add(id);
    if (!product.name || typeof product.name !== "object" || Array.isArray(product.name)) {
      throw new Error("Product " + id + " must contain Hindi and English names.");
    }
    for (const language of ["hi", "en"]) {
      if (typeof product.name[language] !== "string" || !product.name[language].trim()) {
        throw new Error("Product " + id + " is missing its " + language + " name.");
      }
    }

    if (product.familyId !== undefined && product.familyId !== null && product.familyId !== "") {
      if (typeof product.familyId !== "string") throw new Error("Product " + id + " contains an invalid Family ID.");
      const familyId = product.familyId.trim().toUpperCase();
      const familyMatch = familyId.match(/^F(\d{3,})$/);
      const familyNumber = familyMatch ? Number(familyMatch[1]) : NaN;
      if (!familyMatch || !Number.isSafeInteger(familyNumber) || familyNumber < 1) {
        throw new Error("Product " + id + " contains an invalid Family ID. Use IDs such as F001.");
      }
      product.familyId = familyId;
      const signature = { name: product.name.en.trim().toLowerCase(), category: String(product.category || "").trim() };
      const previousFamily = families.get(familyId);
      if (previousFamily && (previousFamily.name !== signature.name || previousFamily.category !== signature.category)) {
        throw new Error("Products sharing Family ID " + familyId + " must have the same English name and category.");
      }
      families.set(familyId, signature);
    } else {
      delete product.familyId;
    }

    product.availability = product.availability || 'confirm';
    if (!VALID_AVAILABILITY.has(product.availability)) {
      throw new Error('Product ' + id + ' has an invalid availability status.');
    }
    const specifications = product.specifications ?? { hi: {}, en: {} };
    if (!specifications || typeof specifications !== 'object' || Array.isArray(specifications)) {
      throw new Error('Product ' + id + ' contains invalid technical specifications.');
    }
    const normalizedSpecifications = { ...specifications };
    for (const language of ['hi', 'en']) {
      const values = specifications[language] ?? {};
      if (!values || typeof values !== 'object' || Array.isArray(values) || Object.keys(values).length > 40) {
        throw new Error('Product ' + id + ' contains invalid technical specifications.');
      }
      for (const [label, value] of Object.entries(values)) {
        if (!label.trim() || label.length > 80 || typeof value !== 'string' || !value.trim() || value.length > 200) {
          throw new Error('Product ' + id + ' contains an invalid technical specification.');
        }
      }
      normalizedSpecifications[language] = values;
    }
    if (specifications.rows !== undefined) {
      if (!Array.isArray(specifications.rows) || specifications.rows.length > 40) {
        throw new Error('Product ' + id + ' contains invalid technical specification rows.');
      }
      for (const row of specifications.rows) {
        if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error('Product ' + id + ' contains an invalid technical specification row.');
        for (const language of ['hi', 'en']) {
          const entry = row[language] ?? {};
          const label = String(entry.label ?? '');
          const value = String(entry.value ?? '');
          if (label.length > 80 || value.length > 200 || Boolean(label.trim()) !== Boolean(value.trim())) {
            throw new Error('Product ' + id + ' contains an invalid technical specification row.');
          }
        }
      }
    }
    product.specifications = normalizedSpecifications;

    for (const legacy of [product.gallery, product.images]) {
      if (Array.isArray(legacy) && legacy.length > 1) {
        throw new Error("Product " + id + " must have only one image. Remove extra images before publishing.");
      }
    }
    const legacyImage = Array.isArray(product.gallery) && product.gallery.length
      ? product.gallery[0]
      : Array.isArray(product.images) && product.images.length ? product.images[0] : "";
    const image = typeof product.image === "string" && product.image ? product.image : legacyImage;
    if (typeof image !== "string" || image.length > 2048 || /^data:/i.test(image)) {
      throw new Error("Product " + id + " contains an invalid or unuploaded image. Please re-select that image.");
    }
    const suppliedKey = typeof product.imageKey === "string"
      ? product.imageKey
      : (Array.isArray(product.galleryKeys) ? product.galleryKeys[0] : "");
    if (suppliedKey && !SAFE_IMAGE_KEY.test(suppliedKey)) {
      throw new Error("Product " + id + " contains an invalid image reference.");
    }
    product.image = image || "";
    product.imageKey = suppliedKey || "";
    delete product.gallery;
    delete product.galleryKeys;
    delete product.images;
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
    const imageKey = String(item?.imageKey || "");
    const encoded = String(item?.base64 || "");
    const product = productById.get(productId);

    if (!SAFE_ID.test(productId) || !product ||
        !SAFE_IMAGE_KEY.test(imageKey) ||
        !encoded || encoded.length > MAX_IMAGE_BASE64 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
      throw new Error("An uploaded image is invalid or too large.");
    }

    if (seen.has(productId)) throw new Error("Only one image can be uploaded for each product.");
    seen.add(productId);

    const expectedUrl = "https://raw.githubusercontent.com/" + REPO_OWNER + "/" + REPO_NAME +
      "/main/images/products/" + productId + "/" + imageKey + ".jpg";
    if (product.image !== expectedUrl || product.imageKey !== imageKey) {
      throw new Error("An uploaded image does not match its product image field.");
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

  let liveCatalogueProducts;
  try {
    let encodedCatalogue = currentCatalogue?.encoding === "base64" && typeof currentCatalogue.content === "string"
      ? currentCatalogue.content
      : "";
    if (!encodedCatalogue && currentCatalogue?.sha) {
      const catalogueBlob = await githubJson(
        session,
        "/repos/" + REPO_OWNER + "/" + REPO_NAME + "/git/blobs/" + currentCatalogue.sha,
        { method: "GET" },
        "Could not read the current catalogue blob."
      );
      if (catalogueBlob?.encoding !== "base64" || typeof catalogueBlob.content !== "string") throw new Error("The current catalogue blob is unavailable.");
      encodedCatalogue = catalogueBlob.content;
    }
    if (!encodedCatalogue) throw new Error("The current catalogue content is unavailable.");
    liveCatalogueProducts = JSON.parse(Buffer.from(encodedCatalogue.replace(/\s/g, ""), "base64").toString("utf8"));
    if (!Array.isArray(liveCatalogueProducts)) throw new Error("The current catalogue is invalid.");
  } catch {
    throw new Error("Could not verify existing product IDs from the live catalogue. Publishing is blocked to prevent ID reuse.");
  }
  const liveProductIds = new Set(liveCatalogueProducts.map(product => String(product?.id || "").trim().toUpperCase()));
  let publishedHighWatermark = maxProductNumber(liveCatalogueProducts);
  const counterResponse = await githubRequest(session, "/repos/" + REPO_OWNER + "/" + REPO_NAME + "/contents/data/product-id-counter.json?ref=" + encodeURIComponent(parentSha), { method: "GET" });
  if (counterResponse.status !== 404) {
    if (!counterResponse.ok) {
      const error = new Error("Could not verify the permanent product ID registry.");
      error.status = counterResponse.status;
      throw error;
    }
    const counterFile = await counterResponse.json().catch(() => ({}));
    let savedCounter;
    try { savedCounter = JSON.parse(Buffer.from(String(counterFile.content || "").replace(/\s/g, ""), "base64").toString("utf8")); }
    catch { throw new Error("The permanent product ID registry is unreadable. Publishing is blocked to prevent ID reuse."); }
    if (counterFile.encoding !== "base64" || savedCounter?.schemaVersion !== 1 || !Number.isSafeInteger(savedCounter.lastIssuedProductNumber) || savedCounter.lastIssuedProductNumber < 0) {
      throw new Error("The permanent product ID registry is invalid. Publishing is blocked to prevent ID reuse.");
    }
    publishedHighWatermark = Math.max(publishedHighWatermark, savedCounter.lastIssuedProductNumber);
  }

  // Existing live product IDs remain valid. A P-series ID below the permanent
  // high-water mark that is absent from the live catalogue was previously
  // published and deleted, so it must never be assigned to a different product.
  for (const product of products) {
    const id = String(product?.id || "").trim();
    const match = id.match(/^P(\d+)$/i);
    if (!match) continue;
    const number = Number(match[1]);
    if (!Number.isSafeInteger(number)) throw new Error("A product ID is outside the supported P-series number range.");
    if (number <= publishedHighWatermark && !liveProductIds.has(id.toUpperCase())) {
      throw new Error("Product ID " + id + " was previously issued and is no longer in the live catalogue. It cannot be reused; choose the next available Product ID.");
    }
  }

  const lastIssuedProductNumber = Math.max(publishedHighWatermark, maxProductNumber(products));
  const counterText = JSON.stringify({ schemaVersion: 1, lastIssuedProductNumber, updatedAt: new Date().toISOString() }, null, 2) + "\n";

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

  const encodedCounter = base64Utf8(counterText);
  const blobInputs = [
    { path: "data/products.json", content: encodedCatalogue },
    { path: "data/product-id-counter.json", content: encodedCounter },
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
    catalogueSha: blobs.find(item => item.path === 'data/products.json')?.sha || '',
    lastIssuedProductNumber,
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
  if (process.env.CONTEXT === "deploy-preview" || /^deploy-preview-\d+--/.test(requestHostname)) {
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
  if (body?.action === "publish-offers") {
    if (requestHostname !== "leafy-panda-558fad.netlify.app" || (process.env.CONTEXT && process.env.CONTEXT !== "production")) {
      return jsonResponse({ok:false,error:"Use the production admin to publish offers."},403);
    }
    if (!/^[a-f0-9]{40}$/.test(body.baseSha || "") || typeof body.baseSha !== "string" || body.confirm !== true)
      return jsonResponse({ok:false,error:"Review your changes before publishing."},400);
  } else if (body?.action !== "publish-all") return jsonResponse({ ok: false, error: "Unknown publishing action." }, 400);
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
    if (body.action === "publish-offers") {
      const offers = validateOffers(body.document);
      const path = "/repos/Amitbhai-2152/Vishwakarma-Enterprises/contents/data/offers.json";
      const current = await githubJson(session,path+"?ref=main",{method:"GET"});
      if(current.sha !== body.baseSha) return jsonResponse({ok:false,error:"Offers changed. Reload the latest version before publishing."},409,sessionHeaders);
      const content = base64Utf8(JSON.stringify({schemaVersion:1,offers},null,2)+"\n");
      const saved = await githubJson(session,path,{method:"PUT",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({branch:"main",message:"Update storefront offers",sha:body.baseSha,content})});
      if(!saved.content?.sha) throw Error("Could not verify the update. Reload before retrying.");
      return jsonResponse({ok:true,sha:saved.content.sha},200,sessionHeaders);
    }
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
