(() => {
  "use strict";
  const route = location.pathname.split("/").filter(Boolean).pop() || "index.html";
  const page = route.includes(".") ? route : `${route}.html`;
  const protectedPages = new Set(["index.html", "products.html", "setup.html", "offers.html"]);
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

  const logout = async button => {
    if (button.disabled) return;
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
      ["ve-admin-password-token", "ve-github-auth", "ve-github-token"].forEach(key => localStorage.removeItem(key));
      sessionStorage.removeItem("ve-github-connected");
      location.replace("admin-login.html");
    } catch (error) {
      button.disabled = false;
      button.textContent = "Retry logout";
      alert(error.message || "Logout failed. Please retry.");
    }
  };

  const bindLogoutButton = () => {
    const button = document.getElementById("logoutBtn");
    if (!button) return;
    // Bind directly in capture phase so a page-level handler cannot swallow the logout click.
    button.addEventListener("click", event => {
      event.preventDefault();
      void logout(button);
    }, { capture: true });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindLogoutButton, { once: true });
  } else {
    bindLogoutButton();
  }
})();