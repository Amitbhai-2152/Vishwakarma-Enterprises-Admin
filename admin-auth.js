(() => {
  "use strict";
  const page = location.pathname.split("/").pop() || "index.html";
  const protectedPages = new Set(["index.html", "products.html", "setup.html"]);
  if (!protectedPages.has(page)) return;

  ["ve-admin-password-token", "ve-github-auth", "ve-github-token"].forEach(key => localStorage.removeItem(key));
  document.documentElement.classList.add("ve-auth-pending");
  const loginUrl = () => "admin-login.html?return=" + encodeURIComponent(page);
  const showVerificationError = () => {
    const renderError = () => {
      document.body.innerHTML = '<main style="max-width:640px;margin:12vh auto;padding:24px;font:16px system-ui"><h1>Could not verify admin access</h1><p>The authentication service could not be reached. No protected actions are available. Check your connection and reload this page.</p><button onclick="location.reload()">Retry</button> <a href="admin-login.html">Sign in</a></main>';
      document.documentElement.classList.remove("ve-auth-pending");
    };
    if (document.body) renderError();
    else document.addEventListener("DOMContentLoaded", renderError, { once: true });
  };

  fetch("/api/admin-auth", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "verify" }),
    cache: "no-store"
  }).then(async response => {
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) {
      location.replace(loginUrl());
      return;
    }
    document.documentElement.classList.remove("ve-auth-pending");
  }).catch(showVerificationError);

  document.addEventListener("click", async event => {
    const button = event.target.closest("#logoutBtn");
    if (!button) return;
    button.disabled = true;
    button.textContent = "Signing out…";
    try {
      const response = await fetch("/api/admin-auth", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
        cache: "no-store"
      });
      if (!response.ok) throw new Error("The server could not end this session. Please retry.");
      localStorage.removeItem("ve-admin-password-token");
      localStorage.removeItem("ve-github-auth");
      localStorage.removeItem("ve-github-token");
      sessionStorage.removeItem("ve-github-connected");
      location.replace("admin-login.html");
    } catch (error) {
      button.disabled = false;
      button.textContent = "Retry logout";
      alert(error.message || "Logout failed. Please retry.");
    }
  });
})();