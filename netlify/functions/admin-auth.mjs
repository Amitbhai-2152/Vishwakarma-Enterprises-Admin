import {
  clearAdminCookie,
  clearGithubCookie,
  jsonResponse,
  sameOrigin,
  validAdminSession
} from "./lib/session.mjs";

export const config = {
  path: "/api/admin-auth",
  method: ["POST"]
};

export default async request => {
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed." }, 405, { Allow: "POST" });
  }
  if (!sameOrigin(request)) {
    return jsonResponse({ ok: false, error: "Request origin is not allowed." }, 403);
  }

  if (process.env.ADMIN_PASSWORD === undefined || process.env.ADMIN_PASSWORD === "") {
    return jsonResponse({ ok: false, error: "Admin authentication is not configured. Set ADMIN_PASSWORD in Netlify environment variables." }, 503);
  }

  let body;
  try { body = await request.json(); } catch {
    return jsonResponse({ ok: false, error: "Invalid request body." }, 400);
  }

  if (body?.action === "verify") {
    return jsonResponse({ ok: await validAdminSession(request) });
  }

  if (body?.action === "logout") {
    return jsonResponse(
      { ok: true },
      200,
      { "Set-Cookie": [clearAdminCookie(request), clearGithubCookie(request)] }
    );
  }

  return jsonResponse({ ok: false, error: "Unknown action." }, 400);
};
