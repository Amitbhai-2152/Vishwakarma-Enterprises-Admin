import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {
  ADMIN_COOKIE,
  GITHUB_COOKIE,
  REPO_OWNER,
  REPO_NAME,
  makeAdminCookie,
  makeGithubCookie,
  readGithubSession,
  sameOrigin,
  validAdminSession
} from "../netlify/functions/lib/session.mjs";

process.env.ADMIN_PASSWORD = "phase0a-test-password";
process.env.GITHUB_CLIENT_SECRET = "phase0a-test-client-secret";

const origin = "https://admin.example.test";
const baseRequest = new Request(origin + "/api/admin-auth", {
  method: "POST",
  headers: { Origin: origin }
});

const adminCookie = await makeAdminCookie(baseRequest, process.env.ADMIN_PASSWORD);
assert.ok(adminCookie.startsWith(ADMIN_COOKIE + "="));
assert.match(adminCookie, /HttpOnly/);
assert.match(adminCookie, /Secure/);
assert.match(adminCookie, /SameSite=Lax/);

const adminPair = adminCookie.split(";")[0];
const authenticatedRequest = new Request(origin + "/api/admin-auth", {
  method: "POST",
  headers: { Origin: origin, Cookie: adminPair }
});
assert.equal(await validAdminSession(authenticatedRequest), true);

const adminValueParts = adminPair.slice((ADMIN_COOKIE + "=").length).split(".");
const tamperedSignature = (adminValueParts[1][0] === "A" ? "B" : "A") + adminValueParts[1].slice(1);
const tamperedAdminValue = ADMIN_COOKIE + "=" + adminValueParts[0] + "." + tamperedSignature;
const tamperedAdminRequest = new Request(origin + "/api/admin-auth", {
  method: "POST",
  headers: { Origin: origin, Cookie: tamperedAdminValue }
});
assert.equal(await validAdminSession(tamperedAdminRequest), false);

const githubSession = {
  login: REPO_OWNER,
  accessToken: "not-a-real-token",
  refreshToken: "not-a-real-refresh-token",
  accessExpiresAt: Date.now() + 3600000,
  refreshExpiresAt: Date.now() + 86400000,
  sessionExp: Date.now() + 86400000
};
const githubCookie = await makeGithubCookie(baseRequest, githubSession);
assert.ok(githubCookie.startsWith(GITHUB_COOKIE + "="));
assert.match(githubCookie, /HttpOnly/);
assert.match(githubCookie, /Secure/);
const githubPair = githubCookie.split(";")[0];
const githubRequest = new Request(origin + "/api/admin-publish", {
  method: "POST",
  headers: { Origin: origin, Cookie: githubPair }
});
assert.deepEqual(await readGithubSession(githubRequest), githubSession);

const githubValueParts = githubPair.slice((GITHUB_COOKIE + "=").length).split(".");
const tamperedCiphertext = (githubValueParts[1][0] === "A" ? "B" : "A") + githubValueParts[1].slice(1);
const tamperedGithubValue = GITHUB_COOKIE + "=" + githubValueParts[0] + "." + tamperedCiphertext;
const tamperedGithubRequest = new Request(origin + "/api/admin-publish", {
  method: "POST",
  headers: { Origin: origin, Cookie: tamperedGithubValue }
});
assert.equal(await readGithubSession(tamperedGithubRequest), null);

assert.equal(sameOrigin(authenticatedRequest), true);
const crossOriginRequest = new Request(origin + "/api/admin-auth", {
  method: "POST",
  headers: { Origin: "https://attacker.example" }
});
assert.equal(sameOrigin(crossOriginRequest), false);
const noOriginRequest = new Request(origin + "/api/admin-auth", { method: "POST" });
assert.equal(sameOrigin(noOriginRequest), false);

const browserScripts = ["admin.js", "admin-auth.js", "variants-admin.js", "product-specifications-admin.js", "catalogue-pdf.js"];
for (const file of browserScripts) {
  new vm.Script(fs.readFileSync(new URL("../" + file, import.meta.url), "utf8"), { filename: file });
}
for (const file of ["admin-login.html", "oauth-callback.html", "setup.html"]) {
  const html = fs.readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
  for (const [index, match] of scripts.entries()) {
    if (match[1].trim()) new vm.Script(match[1], { filename: file + " inline script " + index });
  }
}

const netlifyConfig = fs.readFileSync(new URL("../netlify.toml", import.meta.url), "utf8");
const indexHtml = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
assert.match(netlifyConfig, /from\s*=\s*"\/"[\s\S]*?to\s*=\s*"\/admin-login\.html"[\s\S]*?status\s*=\s*200[\s\S]*?force\s*=\s*true/, "the admin root must be force-rewritten to the login page");
assert.ok(indexHtml.includes('src="admin-auth.js"'), "direct dashboard access must also run the authentication guard");

const adminJs = fs.readFileSync(new URL("../admin.js", import.meta.url), "utf8");
const variantsAdminJs = fs.readFileSync(new URL("../variants-admin.js", import.meta.url), "utf8");
const productsHtml = fs.readFileSync(new URL("../products.html", import.meta.url), "utf8");
const adminCss = fs.readFileSync(new URL("../admin.css", import.meta.url), "utf8");
const authBrowser = fs.readFileSync(new URL("../admin-auth.js", import.meta.url), "utf8");
assert.match(authBrowser, /getElementById\("logoutBtn"\)/, "shared auth must bind the actual logout button directly");
assert.match(authBrowser, /addEventListener\("click"[\s\S]*?capture:\s*true/, "logout must use capture phase so page handlers cannot swallow it");
assert.match(authBrowser, /JSON\.stringify\(\{ action: "logout" \}\)/, "logout button must call the server-side logout endpoint");
assert.match(indexHtml, /id="logoutBtn"/, "dashboard must expose the shared logout button");
assert.match(productsHtml, /id="logoutBtn"/, "products page must expose the shared logout button");

assert.match(productsHtml, /id="mobileMenuToggle"[^>]*aria-controls="topActions"[^>]*aria-expanded="false"/, "products header must expose an accessible mobile menu toggle");
assert.match(productsHtml, /<div class="top-actions" id="topActions">/, "navigation actions must be grouped inside the mobile menu panel");
const mobileActions = productsHtml.match(/<div class="top-actions" id="topActions">([\s\S]*?)<\/div>/)?.[1] || "";
assert.match(mobileActions, /id="connectionStatus"/, "mobile menu must include the GitHub connection status");
assert.match(mobileActions, /id="setupLink"[^>]*>GitHub Login<\/a>/, "mobile menu must include GitHub Login");
assert.match(mobileActions, /href="index\.html" class="ghost-btn">Dashboard<\/a>/, "mobile menu must include Dashboard");
assert.match(mobileActions, /id="logoutBtn"/, "mobile menu must include Logout");
assert.match(adminJs, /function bindMobileNavigation\(\)/, "admin script must bind the mobile navigation");
assert.match(adminJs, /toggle\.addEventListener\(\x27click\x27/, "mobile menu toggle must open and close the menu");
assert.match(adminJs, /event\.key==='Escape'/, "mobile menu must close with Escape");
assert.match(adminJs, /actions\.classList\.toggle\('is-open',open\)/, "mobile menu must expose a controlled open state");
assert.match(adminCss, /\.mobile-menu-toggle:focus-visible/, "mobile menu toggle must have a visible keyboard focus state");
assert.match(adminCss, /\.top-actions\.is-open\{display:flex\}/, "mobile navigation actions must be visible when the menu is open");
assert.match(adminCss, /\.top-actions \.ghost-btn\{display:flex/, "mobile menu links must not remain hidden");


const callback = fs.readFileSync(new URL("../oauth-callback.html", import.meta.url), "utf8");
const loginHtml = fs.readFileSync(new URL("../admin-login.html", import.meta.url), "utf8");
const authFunction = fs.readFileSync(new URL("../netlify/functions/admin-auth.mjs", import.meta.url), "utf8");
const loginFunction = fs.readFileSync(new URL("../netlify/functions/admin-login.mjs", import.meta.url), "utf8");
const sessionHelper = fs.readFileSync(new URL("../netlify/functions/lib/session.mjs", import.meta.url), "utf8");
const exchangeFunction = fs.readFileSync(new URL("../netlify/functions/github-exchange.mjs", import.meta.url), "utf8");
const publishFunction = fs.readFileSync(new URL("../netlify/functions/admin-publish.mjs", import.meta.url), "utf8");
const adminAuthModule = await import("../netlify/functions/admin-auth.mjs");
const adminLoginModule = await import("../netlify/functions/admin-login.mjs");
const githubExchangeModule = await import("../netlify/functions/github-exchange.mjs");
const adminPublishModule = await import("../netlify/functions/admin-publish.mjs");
assert.equal(adminAuthModule.config.path, "/api/admin-auth");
assert.equal(adminLoginModule.config.path, "/api/admin-login");
assert.equal(adminLoginModule.config.rateLimit.windowLimit, 10);
assert.equal(githubExchangeModule.config.path, "/api/github-exchange");
assert.equal(adminPublishModule.config.path, "/api/admin-publish");
assert.equal(adminPublishModule.config.rateLimit.windowLimit, 30);
assert.deepEqual(adminLoginModule.config.rateLimit.aggregateBy, ["ip", "domain"]);
assert.deepEqual(adminPublishModule.config.rateLimit.aggregateBy, ["ip", "domain"]);

// Exercise the real request handlers, not only their source text.
const loginHandlerResponse = await adminLoginModule.default(new Request(origin + "/api/admin-login", {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({ password: process.env.ADMIN_PASSWORD })
}));
assert.equal(loginHandlerResponse.status, 200, "correct admin password must create a session");
const loginSetCookie = loginHandlerResponse.headers.get("set-cookie") || "";
const adminSessionPair = loginSetCookie.split(";")[0];
assert.ok(adminSessionPair.startsWith(ADMIN_COOKIE + "="), "login must issue the HttpOnly admin session cookie");

const handlerVerifyResponse = await adminAuthModule.default(new Request(origin + "/api/admin-auth", {
  method: "POST",
  headers: { Origin: origin, Cookie: adminSessionPair, "Content-Type": "application/json" },
  body: JSON.stringify({ action: "verify" })
}));
assert.equal(handlerVerifyResponse.status, 200);
assert.deepEqual(await handlerVerifyResponse.json(), { ok: true }, "the real auth handler must verify a valid session");

const wrongPasswordResponse = await adminLoginModule.default(new Request(origin + "/api/admin-login", {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({ password: "incorrect-password" })
}));
assert.equal(wrongPasswordResponse.status, 401, "incorrect passwords must be rejected");

const crossOriginLoginResponse = await adminLoginModule.default(new Request(origin + "/api/admin-login", {
  method: "POST",
  headers: { Origin: "https://attacker.example", "Content-Type": "application/json" },
  body: JSON.stringify({ password: process.env.ADMIN_PASSWORD })
}));
assert.equal(crossOriginLoginResponse.status, 403, "cross-origin login requests must be rejected");

const expiredPayload = Buffer.from(JSON.stringify({ exp: Date.now() - 1000 })).toString("base64url");
const signingKey = await crypto.subtle.importKey(
  "raw",
  new TextEncoder().encode(process.env.ADMIN_PASSWORD + "|" + process.env.GITHUB_CLIENT_SECRET),
  { name: "HMAC", hash: "SHA-256" },
  false,
  ["sign"]
);
const expiredSignature = Buffer.from(await crypto.subtle.sign("HMAC", signingKey, new TextEncoder().encode(expiredPayload))).toString("base64url");
const expiredAdminRequest = new Request(origin + "/api/admin-auth", {
  method: "POST",
  headers: { Origin: origin, Cookie: ADMIN_COOKIE + "=" + expiredPayload + "." + expiredSignature, "Content-Type": "application/json" },
  body: JSON.stringify({ action: "verify" })
});
assert.equal(await validAdminSession(expiredAdminRequest), false, "expired admin sessions must be rejected");

const expiredGithubCookie = await makeGithubCookie(baseRequest, { ...githubSession, sessionExp: Date.now() - 1000 });
const expiredGithubRequest = new Request(origin + "/api/admin-publish", {
  method: "POST",
  headers: { Origin: origin, Cookie: expiredGithubCookie.split(";")[0] }
});
assert.equal(await readGithubSession(expiredGithubRequest), null, "expired GitHub sessions must be rejected");

const unauthenticatedPublishResponse = await adminPublishModule.default(new Request(origin + "/api/admin-publish", {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({ action: "publish-all" })
}));
assert.equal(unauthenticatedPublishResponse.status, 401, "publishing without an admin session must be rejected");
assert.equal((await unauthenticatedPublishResponse.json()).code, "ADMIN_AUTH_REQUIRED");

const publishWithoutGithubResponse = await adminPublishModule.default(new Request(origin + "/api/admin-publish", {
  method: "POST",
  headers: { Origin: origin, Cookie: adminSessionPair, "Content-Type": "application/json" },
  body: JSON.stringify({ action: "publish-all", products: [{ id: "P001", name: { hi: "पाइप", en: "Pipe" } }], images: [], baseSha: "a".repeat(40) })
}));
assert.equal(publishWithoutGithubResponse.status, 401, "publishing without a GitHub session must be rejected");
assert.equal((await publishWithoutGithubResponse.json()).code, "GITHUB_AUTH_REQUIRED");

const unauthenticatedExchangeResponse = await githubExchangeModule.default(new Request(origin + "/api/github-exchange", {
  method: "POST",
  headers: { Origin: origin, "Content-Type": "application/json" },
  body: JSON.stringify({ code: "dummy-code-value", code_verifier: "a".repeat(64), redirect_uri: origin + "/oauth-callback.html" })
}));
assert.equal(unauthenticatedExchangeResponse.status, 401, "GitHub OAuth exchange must require an admin session");

const singleImageKey = "b".repeat(32);
const singleImageUrl = "https://raw.githubusercontent.com/" + REPO_OWNER + "/" + REPO_NAME + "/main/images/products/P900/" + singleImageKey + ".jpg";
const originalFetch = globalThis.fetch;
let mockTreePaths = [];
let savedCatalogueFromBlob = null;
let savedCounterFromBlob = null;
let mockBlobCount = 0;
globalThis.fetch = async (input, options = {}) => {
  const url = String(input);
  const method = String(options.method || "GET").toUpperCase();
  const reply = value => new Response(JSON.stringify(value), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });

  if (url.includes("/git/ref/heads/main") && method === "GET") {
    return reply({ object: { sha: "b".repeat(40) } });
  }
  if (url.includes("/contents/data/product-id-counter.json?ref=") && method === "GET") {
    return new Response(JSON.stringify({ message: "Not Found" }), { status: 404 });
  }
  if (url.includes("/contents/data/products.json?ref=") && method === "GET") {
    return reply({ sha: "a".repeat(40), encoding: "base64", content: Buffer.from("[]").toString("base64") });
  }
  if (url.includes("/git/commits/") && method === "GET") {
    return reply({ tree: { sha: "c".repeat(40) } });
  }
  if (url.endsWith("/git/blobs") && method === "POST") {
    const blob = JSON.parse(options.body);
    mockBlobCount += 1;
    if (mockBlobCount === 1) savedCatalogueFromBlob = JSON.parse(Buffer.from(blob.content, "base64").toString("utf8"));
    if (mockBlobCount === 2) savedCounterFromBlob = JSON.parse(Buffer.from(blob.content, "base64").toString("utf8"));
    return reply({ sha: String(mockBlobCount).padStart(40, "d") });
  }
  if (url.endsWith("/git/trees") && method === "POST") {
    const tree = JSON.parse(options.body);
    mockTreePaths = tree.tree.map(entry => entry.path);
    return reply({ sha: "e".repeat(40) });
  }
  if (url.endsWith("/git/commits") && method === "POST") {
    return reply({ sha: "f".repeat(40) });
  }
  if (url.endsWith("/git/refs/heads/main") && method === "PATCH") {
    return reply({ ref: "refs/heads/main" });
  }
  throw new Error("Unexpected mocked GitHub API request: " + method + " " + url);
};

let singleImagePublishResponse;
try {
  singleImagePublishResponse = await adminPublishModule.default(new Request(origin + "/api/admin-publish", {
    method: "POST",
    headers: {
      Origin: origin,
      Cookie: adminSessionPair + "; " + githubPair,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      action: "publish-all",
      products: [{
        id: "P900",
        familyId: "F900",
        name: { hi: "पाइप", en: "Pipe" },
        availability: "on_order",
        specifications: { rows: [{ hi: { label: "सामग्री", value: "UPVC" }, en: { label: "Material", value: "UPVC" } }], hi: { "सामग्री": "UPVC" }, en: { "Material": "UPVC" } },
        image: singleImageUrl,
        imageKey: singleImageKey,
        gallery: [singleImageUrl],
        galleryKeys: [singleImageKey]
      }],
      images: [{
        productId: "P900",
        imageKey: singleImageKey,
        base64: "aGVsbG8="
      }],
      baseSha: "a".repeat(40)
    })
  }));
} finally {
  globalThis.fetch = originalFetch;
}
assert.equal(singleImagePublishResponse.status, 200, "a single-image publish should succeed when all GitHub operations succeed");
const singleImagePublishResult = await singleImagePublishResponse.json();
assert.equal(singleImagePublishResult.uploadedImageCount, 1, "the server must confirm the one product image upload");
assert.equal(singleImagePublishResult.lastIssuedProductNumber, 900, "the permanent sequence should advance only as far as published product IDs");
assert.equal(mockBlobCount, 3, "the publish should create catalogue, ID registry, and one image blob");
assert.equal(savedCounterFromBlob.lastIssuedProductNumber, 900, "the permanent ID registry should reflect the highest published P-series ID");
assert.ok(mockTreePaths.includes("data/products.json"));
assert.ok(mockTreePaths.includes("data/product-id-counter.json"));
assert.ok(mockTreePaths.includes("images/products/P900/" + singleImageKey + ".jpg"));
assert.equal(savedCatalogueFromBlob[0].image, singleImageUrl, "the committed catalogue must store the single product image URL");
assert.equal(savedCatalogueFromBlob[0].imageKey, singleImageKey);
assert.equal(savedCatalogueFromBlob[0].availability, "on_order", "availability must be preserved in the public catalogue");
assert.equal(savedCatalogueFromBlob[0].familyId, "F900", "the published catalogue must preserve the optional Family ID");
assert.deepEqual(savedCatalogueFromBlob[0].specifications.en, { Material: "UPVC" }, "English technical specifications must be preserved");
assert.equal("gallery" in savedCatalogueFromBlob[0], false, "the published product must not contain a gallery");
assert.equal("images" in savedCatalogueFromBlob[0], false, "the published product must not contain an images array");

// A stale catalogue SHA must be rejected before any GitHub blob write is attempted.
const staleOriginalFetch = globalThis.fetch;
let staleBlobWrites = 0;
globalThis.fetch = async (input, options = {}) => {
  const url = String(input);
  const method = String(options.method || "GET").toUpperCase();
  if (url.includes("/git/ref/heads/main") && method === "GET") {
    return new Response(JSON.stringify({ object: { sha: "b".repeat(40) } }), { status: 200 });
  }
  if (url.includes("/contents/data/products.json?ref=") && method === "GET") {
    return new Response(JSON.stringify({ sha: "c".repeat(40) }), { status: 200 });
  }
  if (url.endsWith("/git/blobs") && method === "POST") staleBlobWrites += 1;
  throw new Error("Unexpected request during stale SHA test: " + method + " " + url);
};
let stalePublishResponse;
try {
  stalePublishResponse = await adminPublishModule.default(new Request(origin + "/api/admin-publish", {
    method: "POST",
    headers: {
      Origin: origin,
      Cookie: adminSessionPair + "; " + githubPair,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      action: "publish-all",
      products: [{ id: "P903", name: { hi: "नया पाइप", en: "New Pipe" }, image: "", imageKey: "" }],
      images: [],
      baseSha: "a".repeat(40)
    })
  }));
} finally {
  globalThis.fetch = staleOriginalFetch;
}
assert.equal(stalePublishResponse.status, 409, "a stale catalogue version must be rejected as a conflict");
assert.equal(staleBlobWrites, 0, "a stale draft must be rejected before creating any GitHub blobs");
assert.match((await stalePublishResponse.json()).error, /catalogue changed after this draft was loaded/i);

const previewOrigin = "https://deploy-preview-3--admin.example.test";
const previewPublishBlockedResponse = await adminPublishModule.default(new Request(previewOrigin + "/api/admin-publish", {
  method: "POST",
  headers: { Origin: previewOrigin, Cookie: adminSessionPair, "Content-Type": "application/json" },
  body: JSON.stringify({ action: "publish-all" })
}));
assert.equal(previewPublishBlockedResponse.status, 403, "Deploy Preview publishing must be blocked to protect the live catalogue");
assert.match((await previewPublishBlockedResponse.json()).error, /Publishing is disabled on Deploy Preview/);

const invalidImageKey = "a".repeat(32);
const invalidImageUrl = "https://raw.githubusercontent.com/" + REPO_OWNER + "/" + REPO_NAME + "/main/images/products/P901/" + invalidImageKey + ".jpg";
const invalidImageUploadResponse = await adminPublishModule.default(new Request(origin + "/api/admin-publish", {
  method: "POST",
  headers: { Origin: origin, Cookie: adminSessionPair + "; " + githubPair, "Content-Type": "application/json" },
  body: JSON.stringify({
    action: "publish-all",
    products: [{ id: "P901", name: { hi: "पाइप", en: "Pipe" }, image: invalidImageUrl, imageKey: invalidImageKey }],
    images: [{ productId: "P901", imageKey: "b".repeat(32), base64: "YQ==" }],
    baseSha: "a".repeat(40)
  })
}));
assert.equal(invalidImageUploadResponse.status, 400, "an upload targeting the wrong product gallery position must be rejected before GitHub writes");
assert.match((await invalidImageUploadResponse.json()).error, /does not match its product image field/);

const retiredOriginalFetch = globalThis.fetch;
let retiredBlobWrites = 0;
globalThis.fetch = async (input, options = {}) => {
  const url = String(input);
  const method = String(options.method || "GET").toUpperCase();
  const reply = value => new Response(JSON.stringify(value), { status: 200, headers: { "Content-Type": "application/json" } });
  if (url.includes("/git/ref/heads/main") && method === "GET") return reply({ object: { sha: "b".repeat(40) } });
  if (url.includes("/contents/data/products.json?ref=") && method === "GET") {
    return reply({ sha: "a".repeat(40), encoding: "base64", content: Buffer.from("[]").toString("base64") });
  }
  if (url.includes("/contents/data/product-id-counter.json?ref=") && method === "GET") {
    return reply({ encoding: "base64", content: Buffer.from(JSON.stringify({ schemaVersion: 1, lastIssuedProductNumber: 905 })).toString("base64") });
  }
  if (url.endsWith("/git/blobs") && method === "POST") retiredBlobWrites++;
  throw new Error("Unexpected request during retired ID test: " + method + " " + url);
};
let retiredIdPublishResponse;
try {
  retiredIdPublishResponse = await adminPublishModule.default(new Request(origin + "/api/admin-publish", {
    method: "POST",
    headers: { Origin: origin, Cookie: adminSessionPair + "; " + githubPair, "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "publish-all",
      products: [{ id: "P903", name: { hi: "पाइप", en: "Pipe" } }],
      images: [],
      baseSha: "a".repeat(40)
    })
  }));
} finally {
  globalThis.fetch = retiredOriginalFetch;
}
assert.equal(retiredIdPublishResponse.status, 400, "a deleted published product ID must not be reintroduced as a new product");
assert.match((await retiredIdPublishResponse.json()).error, /previously issued and is no longer in the live catalogue/i);
assert.equal(retiredBlobWrites, 0, "a retired product ID must be rejected before any GitHub blob writes");

const invalidNumericIdResponse = await adminPublishModule.default(new Request(origin + "/api/admin-publish", {
  method: "POST",
  headers: { Origin: origin, Cookie: adminSessionPair + "; " + githubPair, "Content-Type": "application/json" },
  body: JSON.stringify({
    action: "publish-all",
    products: [{ id: "P999999999999999999999999", name: { hi: "पंप", en: "Pump" } }],
    images: [],
    baseSha: "a".repeat(40)
  })
}));
assert.equal(invalidNumericIdResponse.status, 400, "unsafe numeric product IDs must be rejected before publish");
assert.match((await invalidNumericIdResponse.json()).error, /supported P-series number range/i);

const mismatchedFamilyResponse = await adminPublishModule.default(new Request(origin + "/api/admin-publish", {
  method: "POST",
  headers: { Origin: origin, Cookie: adminSessionPair + "; " + githubPair, "Content-Type": "application/json" },
  body: JSON.stringify({
    action: "publish-all",
    products: [
      { id: "P913", familyId: "F913", name: { hi: "पाइप", en: "Pipe" }, category: "plumbing" },
      { id: "P914", familyId: "F913", name: { hi: "टी", en: "Tee" }, category: "plumbing" }
    ],
    images: [],
    baseSha: "a".repeat(40)
  })
}));
assert.equal(mismatchedFamilyResponse.status, 400, "the publish endpoint must reject a Family ID that groups different product names");
assert.match((await mismatchedFamilyResponse.json()).error, /Products sharing Family ID F913 must have the same English name and category/);

const invalidAvailabilityResponse = await adminPublishModule.default(new Request(origin + "/api/admin-publish", {
  method: "POST",
  headers: { Origin: origin, Cookie: adminSessionPair + "; " + githubPair, "Content-Type": "application/json" },
  body: JSON.stringify({
    action: "publish-all",
    products: [{ id: "P911", name: { hi: "पंप", en: "Pump" }, availability: "maybe" }],
    images: [],
    baseSha: "a".repeat(40)
  })
}));
assert.equal(invalidAvailabilityResponse.status, 400, "unsupported availability states must be rejected");
assert.match((await invalidAvailabilityResponse.json()).error, /invalid availability status/i);

const invalidSpecificationResponse = await adminPublishModule.default(new Request(origin + "/api/admin-publish", {
  method: "POST",
  headers: { Origin: origin, Cookie: adminSessionPair + "; " + githubPair, "Content-Type": "application/json" },
  body: JSON.stringify({
    action: "publish-all",
    products: [{ id: "P912", name: { hi: "पंप", en: "Pump" }, specifications: { hi: { "सामग्री": 42 }, en: {} } }],
    images: [],
    baseSha: "a".repeat(40)
  })
}));
assert.equal(invalidSpecificationResponse.status, 400, "non-text technical specification values must be rejected");
assert.match((await invalidSpecificationResponse.json()).error, /invalid technical specification/i);

const legacyMultiImageUrl = "https://raw.githubusercontent.com/" + REPO_OWNER + "/" + REPO_NAME + "/main/images/products/P903/" + "c".repeat(32) + ".jpg";
const legacyMultiImageResponse = await adminPublishModule.default(new Request(origin + "/api/admin-publish", {
  method: "POST",
  headers: { Origin: origin, Cookie: adminSessionPair + "; " + githubPair, "Content-Type": "application/json" },
  body: JSON.stringify({
    action: "publish-all",
    products: [{
      id: "P903",
      name: { hi: "पाइप", en: "Pipe" },
      image: invalidImageUrl,
      gallery: [invalidImageUrl, legacyMultiImageUrl]
    }],
    images: [],
    baseSha: "a".repeat(40)
  })
}));
assert.equal(legacyMultiImageResponse.status, 400, "legacy products with multiple images must be rejected before publishing");
assert.match((await legacyMultiImageResponse.json()).error, /must have only one image/);

const tooManyImageUploadsResponse = await adminPublishModule.default(new Request(origin + "/api/admin-publish", {
  method: "POST",
  headers: { Origin: origin, Cookie: adminSessionPair + "; " + githubPair, "Content-Type": "application/json" },
  body: JSON.stringify({
    action: "publish-all",
    products: [{ id: "P902", name: { hi: "पाइप", en: "Pipe" }, gallery: [], galleryKeys: [] }],
    images: Array.from({ length: 9 }, () => ({})),
    baseSha: "a".repeat(40)
  })
}));
assert.equal(tooManyImageUploadsResponse.status, 400, "more than eight image uploads must be rejected before GitHub writes");
assert.match((await tooManyImageUploadsResponse.json()).error, /no more than 8 new images/);

const handlerLogoutResponse = await adminAuthModule.default(new Request(origin + "/api/admin-auth", {
  method: "POST",
  headers: { Origin: origin, Cookie: adminSessionPair, "Content-Type": "application/json" },
  body: JSON.stringify({ action: "logout" })
}));
assert.equal(handlerLogoutResponse.status, 200, "logout must succeed for a same-origin request");
const logoutSetCookie = handlerLogoutResponse.headers.get("set-cookie") || "";
assert.match(logoutSetCookie, /ve_admin_session=/, "logout must clear the admin session cookie");
assert.match(logoutSetCookie, /ve_github_session=/, "logout must clear the GitHub session cookie");

const catalogueReadFunction = fs.readFileSync(new URL("../netlify/functions/admin-catalogue-read.mjs", import.meta.url), "utf8");
assert.ok(adminJs.includes("/api/admin-catalogue-read") && !adminJs.includes("https://api.github.com/repos/"), "admin loads the catalogue through the same-origin guarded endpoint, not the unauthenticated GitHub API");
assert.ok(adminJs.includes("catalogueBaseSha=verifiedLiveSha") && adminJs.includes("verifiedLiveSha=snapshot.catalogueSha") && catalogueReadFunction.includes("file(\'data/products.json\',commit)") && catalogueReadFunction.includes("file(\'data/product-id-counter.json\',commit,true)"), "catalogue content, source SHA and ID registry must come from one pinned GitHub snapshot");
assert.ok(catalogueReadFunction.includes("validAdminSession") && catalogueReadFunction.includes("sameOrigin(req)") && catalogueReadFunction.includes("decodeBlob"), "server reads must require the admin session and verify blob integrity");
assert.ok(productsHtml.includes('id="exportDraftBtn"') && adminJs.includes("vishwakarma-products-draft-backup.json"), "admin must provide a local draft backup action");
assert.ok(productsHtml.includes('id="importBackupBtn"') && productsHtml.includes('id="importBackupInput"'), "admin must provide a local backup recovery control");
const backupValidatorMatch = adminJs.match(/function validateBackupProducts\(items\)\{[\s\S]*?\n\}/);
assert.ok(backupValidatorMatch, "backup validator source must be available for direct tests");
const familyNormalizerMatch = adminJs.match(/function normalizeFamilyId\(value\)\{[\s\S]*?\n\}/);
assert.ok(familyNormalizerMatch, "Family ID normalizer source must be available for focused tests");
const normalizeFamilyId = vm.runInNewContext("(" + familyNormalizerMatch[0] + ")", {});
assert.equal(normalizeFamilyId("f1"), "F001", "Family IDs must normalize to a stable three-digit format");
assert.equal(normalizeFamilyId("F012"), "F012", "existing three-digit Family IDs must remain unchanged");
assert.throws(() => normalizeFamilyId("F000"), /positive number/, "zero must not be a valid Family ID");
assert.throws(() => normalizeFamilyId("family-1"), /format F001/, "Family IDs must use the F-number format");
const validateBackup = vm.runInNewContext("(" + backupValidatorMatch[0] + ")", { URL, normalizeFamilyId });
const backupWithoutImage = { id: "P999", name: { hi: "नया पाइप", en: "New Pipe" } };
const noImageBackupResult = validateBackup([backupWithoutImage]);
assert.equal(noImageBackupResult.error, "", "a product image must remain optional");
assert.equal(noImageBackupResult.products[0].availability, "confirm", "products with unknown stock status must default to confirmation");
assert.equal(validateBackup([{ ...backupWithoutImage, availability: "confirm" }]).error, "", "confirm availability must be accepted in backups");
assert.equal(noImageBackupResult.products[0].image, "", "restored products without images must remain image-free");

assert.equal(validateBackup([{ ...backupWithoutImage, familyId: "f2" }]).products[0].familyId, "F002", "backup restore must normalize Family IDs");
assert.match(validateBackup([{ ...backupWithoutImage, familyId: "family-2" }]).error, /invalid Family ID/i, "backup restore must reject malformed Family IDs");
assert.match(validateBackup([
  { ...backupWithoutImage, id: "P999", familyId: "F003" },
  { ...backupWithoutImage, id: "P998", familyId: "F003", name: { hi: "टी", en: "Tee" } }
]).error, /different English names or categories/i, "backup restore must reject a Family ID shared by different products");
const backupImageKey = "d".repeat(32);
const backupImageUrl = "https://raw.githubusercontent.com/" + REPO_OWNER + "/" + REPO_NAME + "/main/images/products/P999/" + backupImageKey + ".jpg";
const legacySingleImageResult = validateBackup([{ ...backupWithoutImage, gallery: [backupImageUrl], galleryKeys: [backupImageKey] }]);
assert.equal(legacySingleImageResult.error, "", "a one-image legacy backup must remain recoverable");
assert.equal(legacySingleImageResult.products[0].image, backupImageUrl);
assert.equal(legacySingleImageResult.products[0].imageKey, backupImageKey);
assert.equal("gallery" in legacySingleImageResult.products[0], false, "restored backups must be normalized to the single-image data model");
assert.match(validateBackup([{ ...backupWithoutImage, gallery: [backupImageUrl, backupImageUrl + "?duplicate"] }]).error, /more than one image/);
assert.match(validateBackup([{ ...backupWithoutImage, image: "javascript:alert(1)" }]).error, /invalid image URL/);
assert.match(validateBackup([{ ...backupWithoutImage, image: "http://example.test/image.jpg" }]).error, /invalid image URL/);
assert.match(validateBackup([{ ...backupWithoutImage, image: "data:image/png;base64,AAAA" }]).error, /prepared JPEG/);
assert.match(validateBackup([{ ...backupWithoutImage, image: backupImageUrl, imageKey: "not-a-valid-key" }]).error, /invalid image reference/);
assert.match(validateBackup([{ ...backupWithoutImage }, { ...backupWithoutImage }]).error, /duplicate product ID/);
assert.match(validateBackup([{ ...backupWithoutImage, name: { hi: "", en: "New Pipe" } }]).error, /Hindi and English names/);
assert.match(validateBackup([{ ...backupWithoutImage, id: "P999999999999999999999999" }]).error, /supported P-series number range/);
assert.ok(adminJs.includes("error?.status===409") && adminJs.includes("Your draft is preserved"), "stale catalogue conflicts must preserve the draft and give a clear recovery instruction");
assert.ok(adminJs.includes("else localStorage.removeItem('ve-admin-base-sha')"), "a draft without a verified SHA must not inherit an old source version");
assert.ok(adminJs.includes("The live catalogue loaded, but this browser could not save its version marker"), "local storage failure must not replace a successfully loaded live catalogue with fallback products");
assert.doesNotMatch(adminJs, /Authorization\s*:\s*['"]Bearer/, "browser must not send GitHub bearer tokens");
assert.doesNotMatch(adminJs, /localStorage\.setItem\(['"]ve-github-(?:auth|token)/, "browser must not store GitHub access tokens");
assert.doesNotMatch(callback, /localStorage\.setItem\(['"]ve-github-(?:auth|token)/, "OAuth callback must not store GitHub tokens");
assert.doesNotMatch(callback, /access_token\s*:/, "OAuth callback must not receive GitHub tokens");
assert.ok(loginHtml.includes("fetch('/api/admin-login'"), "login form must call rate-limited login endpoint");
assert.ok(loginHtml.includes("credentials:'same-origin'"));

assert.doesNotMatch(authFunction, /rateLimit/);
assert.ok(authFunction.includes("sameOrigin(request)"));
assert.ok(loginFunction.includes("rateLimit"));
assert.ok(loginFunction.includes("makeAdminCookie"));
assert.doesNotMatch(loginFunction, /localStorage|ve-admin-password-token/);
assert.ok(sessionHelper.includes("HttpOnly"));
assert.ok(sessionHelper.includes("SameSite=Lax"));

assert.ok(exchangeFunction.includes("repository?.permissions?.push !== true"));
assert.ok(exchangeFunction.includes("makeGithubCookie"));
assert.doesNotMatch(exchangeFunction, /access_token\s*:/, "OAuth exchange must not return tokens to the browser");

assert.ok(publishFunction.includes("validAdminSession(request)"));
assert.ok(publishFunction.includes("sameOrigin(request)"));
assert.ok(publishFunction.includes("force: false"));
assert.ok(publishFunction.includes("MAX_IMAGES_PER_PUBLISH = 8"));
assert.ok(publishFunction.includes("MAX_TOTAL_IMAGE_BASE64"));
assert.ok(publishFunction.includes("uploadedImageCount"), "publishing must report how many images were actually uploaded");
assert.ok(publishFunction.includes("validateImageUploads"), "the server must validate product-specific image uploads");
assert.ok(publishFunction.includes("Only one image can be uploaded for each product"), "the server must enforce one image per product");
assert.ok(publishFunction.includes("must have only one image"), "the server must reject legacy multi-image products");
assert.ok(publishFunction.includes("products.length === 0"), "empty catalogue publishing must be rejected");
assert.ok(publishFunction.includes("currentCatalogue?.sha !== baseSha"));
assert.ok(publishFunction.includes("Number.isSafeInteger(Number(numericId[1]))"), "P-series numeric suffixes must remain within JavaScript safe integer precision");
assert.ok(catalogueReadFunction.includes("data/product-id-counter.json") && adminJs.includes("snapshot.highWater") && adminJs.includes("function nextProductId"), "product IDs must use the permanent registry and a non-consuming draft preview");
assert.ok(publishFunction.includes("data/product-id-counter.json") && publishFunction.includes("lastIssuedProductNumber"), "the permanent product ID registry must be committed with the catalogue");
assert.ok(variantsAdminJs.includes("productAvailability") && variantsAdminJs.includes("specifications"), "the product editor must save availability and specifications");
assert.ok(productsHtml.includes('id="productAvailability"') && productsHtml.includes("product-specifications-admin.js"), "the product editor must expose the new metadata controls");
assert.ok(adminJs.includes("function maxProductNumber"), "the admin must validate numeric P-series IDs");
assert.ok(adminJs.includes("const used=new Set(products.map(p=>String(p?.id||'').trim().toUpperCase()))"), "new draft IDs must avoid IDs already in the current draft");
assert.doesNotMatch(adminJs, /ve-admin-last-product-number/, "opening or saving a draft must not persist an ID reservation");
const nextIdFunction = adminJs.match(/function nextProductId\(\)\{[^\n]*\}/)?.[0];
assert.ok(nextIdFunction, "the product ID preview allocator must be available for focused regression tests");
const nextIdFactory = vm.runInNewContext("(" + nextIdFunction + ")", {});
const canceledDraftProducts = [];
const canceledContext = { products: canceledDraftProducts, lastIssuedProductNumber: 2, productIdCounterVerified: true, catalogueLoading: false };
const canceledNextId = vm.runInNewContext("(" + nextIdFunction + ")", canceledContext);
assert.equal(canceledNextId(), "P003", "the first unsaved Add Product click must show P003");
canceledContext.catalogueLoading = true;
assert.throws(() => canceledNextId(), /not verified yet/, "ID allocation must stop while catalogue verification is in flight");
canceledContext.catalogueLoading = false;
assert.equal(canceledNextId(), "P003", "canceling without saving must not consume P003");
assert.equal(canceledContext.lastIssuedProductNumber, 2, "previewing a draft ID must not advance the published watermark");
canceledDraftProducts.push({ id: "P003" });
assert.equal(canceledNextId(), "P004", "a saved draft product must occupy its ID while it remains in the draft");
canceledDraftProducts.push({ id: "P004" });
canceledDraftProducts.splice(0, 1);
assert.equal(canceledNextId(), "P003", "deleting an unpublished draft product must make its ID reusable");
const previouslyPublishedContext = { products: [], lastIssuedProductNumber: 4, productIdCounterVerified: true, catalogueLoading: false };
const previouslyPublishedNextId = vm.runInNewContext("(" + nextIdFunction + ")", previouslyPublishedContext);
assert.equal(previouslyPublishedNextId(), "P005", "deleting a published P003/P004 product must not allow its historical ID to be reused");
const exhaustedIdContext = { products: [], lastIssuedProductNumber: Number.MAX_SAFE_INTEGER, productIdCounterVerified: true, catalogueLoading: false };
const exhaustedNextId = vm.runInNewContext("(" + nextIdFunction + ")", exhaustedIdContext);
assert.throws(() => exhaustedNextId(), /No safe product ID is available/, "the ID generator must stop before exceeding JavaScript safe integer precision");
assert.ok(publishFunction.includes("body.baseSha"));
assert.ok(adminJs.includes("baseSha:catalogueBaseSha"));
assert.ok(adminJs.includes("catalogueFallback"));

const duplicateHelperMatch = adminJs.match(/function prepareProductDuplicate\(source\)\{[\s\S]*?\n\}/);
assert.ok(duplicateHelperMatch, "product duplication must use a dedicated copy-preparation helper");
const prepareProductDuplicate = vm.runInNewContext("(" + duplicateHelperMatch[0] + ")", {
  normalizeFamilyId,
  nextFamilyId: () => "F101"
});
const duplicateSource = {
  id: "P077", brand: "Sintex", familyId: "F005", featured: true,
  name: { hi: "पानी की टंकी", en: "Water Tank" },
  sizes: [{ name: "500 Ltr", mrp: 2500 }],
  specifications: { rows: [], hi: {}, en: {} },
  image: "https://example.test/tank.jpg", imageKey: "a".repeat(32)
};
const preparedDuplicate = prepareProductDuplicate(duplicateSource);
assert.equal(preparedDuplicate.id, undefined, "a duplicate must not reuse the source Product ID");
assert.equal(preparedDuplicate.brand, "", "the duplicate Brand field must be cleared for the new brand");
assert.equal(preparedDuplicate.familyId, "F005", "an existing Family ID must be retained");
assert.equal(preparedDuplicate.featured, false, "a duplicate must not silently join Popular Products");
assert.equal(preparedDuplicate._veDuplicateSourceId, "P077", "the source record must be identified for safe Family ID handling");
assert.equal(preparedDuplicate._veAutoFamilyId, "", "an existing Family ID must not be regenerated");
assert.equal(preparedDuplicate.sizes[0].mrp, 2500, "size-wise MRP data must be copied");
assert.equal(preparedDuplicate.image, duplicateSource.image, "the existing image must be reused as an editable starting point");
preparedDuplicate.name.en = "Changed Copy";
assert.equal(duplicateSource.name.en, "Water Tank", "editing a duplicate must not mutate the original object");
const ungroupedDuplicate = prepareProductDuplicate({ ...duplicateSource, id: "P076", familyId: "" });
assert.equal(ungroupedDuplicate.familyId, "F101", "a product without a Family ID must receive a fresh family when duplicated");
assert.equal(ungroupedDuplicate._veAutoFamilyId, "F101", "the new family must be marked for atomic source-and-copy assignment on save");
assert.ok(adminJs.includes('data-duplicate=') && adminJs.includes('prepareProductDuplicate(source)'), "product cards must expose a Duplicate action");
assert.ok(adminJs.includes("window.veDuplicateSourceId") && adminJs.includes("window.veDuplicateAutoFamilyId"), "duplicate editor state must be isolated from normal Add/Edit sessions");
assert.ok(variantsAdminJs.includes("sameFamilyProduct") && variantsAdminJs.includes("nextProducts=nextProducts.map"), "a new Family ID must be assigned to the source and duplicate together only on a successful draft save");
assert.ok(productsHtml.includes('admin.js?v=7') && productsHtml.includes('admin.css?v=2'), "duplicate UI assets must use updated cache keys");

assert.ok(adminJs.includes("function getEditorImage()"), "the editor must hold one product-specific image");
assert.ok(adminJs.includes("function discardEditor()"), "Cancel must discard the current editor's uncommitted image selection");
assert.ok(adminJs.includes("session!==editorSession") && adminJs.includes("productId!==editingId"), "asynchronous image selection must be isolated to its editor session");
assert.ok(adminJs.includes("removeImageBtn"), "the editor must allow removing its one selected image");
assert.ok(adminJs.includes("multiple legacy images"), "the client must stop accidental publishing of old multi-image drafts");
assert.ok(adminJs.includes("The browser could not save this draft because its local storage is full"), "local draft storage failures must be reported");
assert.ok(adminJs.includes("if(!saveDraft())"), "failed local draft persistence must not be reported as a successful save");
assert.ok(variantsAdminJs.includes("if(!saveDraft())"), "variant form must keep the editor open if the draft cannot be persisted");
assert.doesNotMatch(variantsAdminJs, /if\(!variants\.length\)\s*\{toast\(/, "existing products without size variants must remain editable");
assert.ok(variantsAdminJs.includes("currentVariants.find(v=>!String(v.name||'').trim())?.mrp??previous.mrp"), "an existing no-variant product must retain its standalone MRP when saved");
assert.ok(adminJs.includes("This image could not be safely converted"), "image conversion failures must be surfaced instead of hanging");
assert.doesNotMatch(adminJs, /data-image-primary|Cover image|galleryPreview/, "the editor must not expose gallery or cover-image selection");
assert.doesNotMatch(adminJs, /MAX_GALLERY_IMAGES|getEditorGallery|productGallery/, "the editor must not support product image galleries");
assert.doesNotMatch(adminJs, /selectedImageData/, "a global image selection must not leak between products");
assert.ok(variantsAdminJs.includes("...(previous||{})"), "saving product variants must preserve existing product fields");
assert.ok(variantsAdminJs.includes("getEditorImage"), "saving product variants must preserve the single product image");
assert.ok(productsHtml.includes('id="imageInput" type="file" accept="image/*"'), "the editor must accept one image file");
assert.doesNotMatch(productsHtml, /imageInput[^>]*multiple|imageGalleryPreview|Make cover|Cover image/, "the editor must not expose multiple-image or cover-image controls");
assert.match(productsHtml, /#toast\{top:calc\(88px \+ env\(safe-area-inset-top\)\);bottom:auto/, "product editor notifications must stay above the Netlify bottom banner");
assert.match(productsHtml, /@media\(max-width:700px\)\{#toast\{top:calc\(76px \+ env\(safe-area-inset-top\)\)/, "product editor notifications must have a mobile-safe top position");
assert.ok(productsHtml.includes('id="productId" required maxlength="50" placeholder="P001" readonly'), "editing must keep product IDs read-only");
assert.ok(adminJs.includes("admin-login.html?return=products.html"), "an expired session on Products must return to Products after login");

const data = JSON.parse(fs.readFileSync(new URL("../data/products.json", import.meta.url), "utf8"));
assert.ok(Array.isArray(data), "catalogue remains a valid JSON array");
const ids = data.map(product => product.id);
assert.equal(new Set(ids).size, ids.length, "existing product IDs remain unique");

// Product-family grouping safeguards.

assert.match(productsHtml, /id="familyId"/, "the product editor must expose an optional Family ID field");
assert.match(productsHtml, /id="familyIdOptions"/, "existing product families must be selectable from suggestions");
assert.match(productsHtml, /id="newFamilyIdBtn"/, "the product editor must provide safe Family ID generation");
assert.match(adminJs, /function normalizeFamilyId\(value\)/, "Family IDs must be normalized and validated");
assert.match(adminJs, /function familyValidationMessage\(/, "the admin must prevent grouping products with different names or categories");
assert.match(adminJs, /Family \$\{esc\(p\.familyId\)\}/, "admin product cards must show their Family ID");
assert.match(variantsAdminJs, /familyId:familyId\|\|undefined/, "the active variant editor must save the optional Family ID");
assert.match(publishFunction, /const families = new Map\(\)/, "the publish endpoint must validate Family ID group consistency");
assert.match(publishFunction, /Products sharing Family ID/, "the publish endpoint must reject inconsistent product families");
console.log("Phase 0A security smoke tests passed.");
