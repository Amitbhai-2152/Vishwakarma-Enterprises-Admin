import {
  jsonResponse,
  makeGithubCookie,
  REPO_NAME,
  REPO_OWNER,
  sameOrigin,
  validAdminSession
} from "./lib/session.mjs";

export const config = {
  path: "/api/github-exchange",
  method: ["POST"]
};

export default async request => {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405, { Allow: "POST" });
  }
  if (!sameOrigin(request)) {
    return jsonResponse({ error: "Request origin is not allowed." }, 403);
  }
  if (!(await validAdminSession(request))) {
    return jsonResponse({ error: "Admin login has expired. Sign in again." }, 401);
  }

  const clientId = process.env.GITHUB_CLIENT_ID;
  const clientSecret = process.env.GITHUB_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return jsonResponse({ error: "GitHub authentication is not configured on the server." }, 503);
  }

  let body;
  try { body = await request.json(); } catch {
    return jsonResponse({ error: "Invalid request body." }, 400);
  }

  const { code, code_verifier, redirect_uri } = body || {};
  const expectedRedirect = new URL("/oauth-callback.html", new URL(request.url).origin).href;
  if (
    typeof code !== "string" || code.length < 8 || code.length > 2048 ||
    typeof code_verifier !== "string" || code_verifier.length < 43 || code_verifier.length > 128 ||
    redirect_uri !== expectedRedirect
  ) {
    return jsonResponse({ error: "Invalid GitHub authorization parameters." }, 400);
  }

  try {
    const exchange = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: expectedRedirect,
        code_verifier
      })
    });
    const tokenData = await exchange.json().catch(() => ({}));
    if (!exchange.ok || !tokenData.access_token) {
      return jsonResponse({ error: tokenData.error_description || tokenData.error || "GitHub authorization failed." }, 401);
    }

    const githubHeaders = {
      Authorization: "Bearer " + tokenData.access_token,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };
    const [userResponse, repoResponse] = await Promise.all([
      fetch("https://api.github.com/user", { headers: githubHeaders }),
      fetch(`https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}`, { headers: githubHeaders })
    ]);
    if (!userResponse.ok || !repoResponse.ok) {
      return jsonResponse({ error: "This GitHub account cannot access the admin repository." }, 403);
    }
    const user = await userResponse.json();
    const repository = await repoResponse.json();
    if (
      String(user.login || "").toLowerCase() !== REPO_OWNER.toLowerCase() ||
      repository?.permissions?.push !== true
    ) {
      return jsonResponse({ error: `Sign in with the authorized GitHub account (${REPO_OWNER}) that has write access to this repository.` }, 403);
    }

    const now = Date.now();
    const session = {
      login: user.login,
      accessToken: tokenData.access_token,
      refreshToken: tokenData.refresh_token || "",
      accessExpiresAt: tokenData.expires_in ? now + Number(tokenData.expires_in) * 1000 : 0,
      refreshExpiresAt: tokenData.refresh_token_expires_in ? now + Number(tokenData.refresh_token_expires_in) * 1000 : 0,
      sessionExp: now + 7 * 24 * 60 * 60 * 1000
    };
    const setCookie = await makeGithubCookie(request, session);
    return jsonResponse(
      { ok: true, login: user.login, expiresIn: 7 * 24 * 60 * 60 },
      200,
      { "Set-Cookie": setCookie }
    );
  } catch {
    return jsonResponse({ error: "GitHub authorization could not be completed. Please try again." }, 502);
  }
};
