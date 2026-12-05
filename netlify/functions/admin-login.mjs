import {
  jsonResponse,
  makeAdminCookie,
  sameOrigin
} from "./lib/session.mjs";

export const config = {
  path: "/api/admin-login",
  method: ["POST"],
  rateLimit: {
    windowLimit: 10,
    windowSize: 60,
    aggregateBy: ["ip", "domain"]
  }
};

export default async request => {
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed." }, 405, { Allow: "POST" });
  }
  if (!sameOrigin(request)) {
    return jsonResponse({ ok: false, error: "Request origin is not allowed." }, 403);
  }

  const secret = process.env.ADMIN_PASSWORD;
  if (!secret) {
    return jsonResponse({ ok: false, error: "Admin authentication is not configured. Set ADMIN_PASSWORD in Netlify environment variables." }, 503);
  }

  let body;
  try { body = await request.json(); } catch {
    return jsonResponse({ ok: false, error: "Invalid request body." }, 400);
  }
  if (typeof body?.password !== "string" || body.password.length === 0 || body.password.length > 1024) {
    return jsonResponse({ ok: false, error: "Enter the admin password." }, 400);
  }

  const supplied = new TextEncoder().encode(body.password);
  const expected = new TextEncoder().encode(secret);
  let difference = supplied.length ^ expected.length;
  const maxLength = Math.max(supplied.length, expected.length);
  for (let i = 0; i < maxLength; i++) {
    difference |= (supplied[i] || 0) ^ (expected[i] || 0);
  }
  if (difference !== 0) {
    return jsonResponse({ ok: false, error: "Incorrect admin password." }, 401);
  }

  const sessionCookie = await makeAdminCookie(request, secret);
  return jsonResponse(
    { ok: true, expiresIn: 7 * 24 * 60 * 60 },
    200,
    { "Set-Cookie": sessionCookie }
  );
};
