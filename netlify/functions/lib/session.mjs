const enc = new TextEncoder();
export const ADMIN_COOKIE = "ve_admin_session";
export const GITHUB_COOKIE = "ve_github_session";
export const REPO_OWNER = "Amitbhai-2152";
export const REPO_NAME = "Vishwakarma-Enterprises-Admin";

function base64Url(bytes) {
  let raw = "";
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
}
function fromBase64Url(value) {
  let s = String(value || "").replaceAll("-", "+").replaceAll("_", "/");
  while (s.length % 4) s += "=";
  return Uint8Array.from(atob(s), ch => ch.charCodeAt(0));
}
function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a[i] ^ b[i];
  return mismatch === 0;
}
async function hmac(secret, value) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(value)));
}
export function readCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const item of header.split(";")) {
    const index = item.indexOf("=");
    if (index < 0) continue;
    if (item.slice(0, index).trim() === name) return item.slice(index + 1).trim();
  }
  return "";
}
function cookie(name, value, maxAge, request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.max(0, Math.floor(maxAge))}${secure}`;
}
export function clearAdminCookie(request) {
  return cookie(ADMIN_COOKIE, "", 0, request);
}
export function clearGithubCookie(request) {
  return cookie(GITHUB_COOKIE, "", 0, request);
}
export async function makeAdminCookie(request, secret) {
  const payload = JSON.stringify({ exp: Date.now() + 7 * 24 * 60 * 60 * 1000 });
  const part = base64Url(enc.encode(payload));
  const signingKey = secret + "|" + (process.env.GITHUB_CLIENT_SECRET || "");
  const signature = base64Url(await hmac(signingKey, part));
  return cookie(ADMIN_COOKIE, part + "." + signature, 7 * 24 * 60 * 60, request);
}
export async function validAdminSession(request) {
  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) return false;
  try {
    const token = readCookie(request, ADMIN_COOKIE);
    const [part, signature] = token.split(".");
    if (!part || !signature) return false;
    const signingKey = secret + "|" + (process.env.GITHUB_CLIENT_SECRET || "");
    const expected = await hmac(signingKey, part);
    if (!constantTimeEqual(expected, fromBase64Url(signature))) return false;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(part)));
    return Number(payload.exp) > Date.now();
  } catch {
    return false;
  }
}
async function githubEncryptionKey() {
  const password = process.env.ADMIN_PASSWORD;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!password || !clientSecret) throw new Error("Admin and GitHub server secrets are not configured.");
  const material = await crypto.subtle.importKey("raw", enc.encode(password + "|" + clientSecret), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: enc.encode("vishwakarma-enterprises-session-v1"), info: enc.encode("github-oauth-cookie") },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}
export async function makeGithubCookie(request, session) {
  const key = await githubEncryptionKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = enc.encode(JSON.stringify(session));
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext));
  const value = base64Url(iv) + "." + base64Url(encrypted);
  return cookie(GITHUB_COOKIE, value, 7 * 24 * 60 * 60, request);
}
export async function readGithubSession(request) {
  try {
    const value = readCookie(request, GITHUB_COOKIE);
    const [ivPart, encryptedPart] = value.split(".");
    if (!ivPart || !encryptedPart) return null;
    const key = await githubEncryptionKey();
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64Url(ivPart) },
      key,
      fromBase64Url(encryptedPart)
    );
    const session = JSON.parse(new TextDecoder().decode(plaintext));
    if (session.login !== REPO_OWNER || Number(session.sessionExp) <= Date.now()) return null;
    return session;
  } catch {
    return null;
  }
}
export function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  let siteOrigin;
  try { siteOrigin = new URL(request.url).origin; } catch { return false; }
  if (origin !== siteOrigin) return false;
  return true;
}
export function jsonResponse(body, status = 200, extraHeaders = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  for (const [name, value] of Object.entries(extraHeaders)) {
    if (name.toLowerCase() === "set-cookie" && Array.isArray(value)) {
      for (const cookie of value) headers.append("Set-Cookie", cookie);
    } else {
      headers.set(name, String(value));
    }
  }
  return new Response(JSON.stringify(body), { status, headers });
}
