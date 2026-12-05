# Vishwakarma Enterprises — Admin

Separate product-catalogue manager for the public Vishwakarma Enterprises website.

## How it works

- Product data lives in `data/products.json`.
- The public website reads that central catalogue.
- The admin panel edits a browser draft first.
- **Publish Changes** sends the catalogue to a protected Netlify Function.
- The function validates the request and creates one GitHub commit containing the catalogue and any newly selected primary product image.
- Product images are stored in `images/products/<product-id>/<image-key>.jpg`; the catalogue keeps a `gallery` array of image URLs and `image` as the cover-image compatibility field.
- Each product can have up to 8 images. A single publish can upload up to 8 new images, subject to a 3 MB combined Base64 upload limit so the request stays below Netlify's buffered function payload limit.
- The admin editor keeps image selections local to the product being edited. Cancel discards the editor session; removing or reordering photos changes only that product's unsaved gallery until Save Product is clicked.
- Product edits preserve existing IDs and existing gallery URLs when no replacement or removal is requested.
- Catalogue publishing is blocked on Netlify Deploy Preview URLs so preview tests cannot accidentally change the live `main` catalogue; publish from the Production admin URL only.
- Drafts are tied to the exact product-file SHA from the GitHub content response. A stale draft is rejected instead of replacing newer catalogue data.
- Use **Download Backup** before discarding an older or unverified draft.
- The public website reads the committed catalogue from this repository; it does not need a separate code deployment for a catalogue-only update.

## Admin login

The admin password page is intentionally public. Access to the dashboard, product editor and GitHub setup is verified by the server.

The password session is delivered as a signed, `HttpOnly`, `Secure` (on HTTPS), `SameSite=Lax` cookie. The browser JavaScript cannot read the session cookie. The session expires after seven days. Logout asks the server to clear both the admin and GitHub session cookies.

Authentication failures fail closed. Login requests are rate-limited by Netlify.

## GitHub connection

1. Sign in through the admin password page.
2. Open GitHub Login from the Products page.
3. Authorize the configured GitHub OAuth application using the repository owner account `Amitbhai-2152`.
4. The server checks that the authorized account has write permission to this repository.
5. GitHub access and refresh tokens are encrypted into an `HttpOnly` server-managed cookie. They are not returned to browser JavaScript or stored in browser local storage.
6. Publishing is performed server-side. The browser never sends a GitHub access token directly to the GitHub API.

No Personal Access Token is needed.

## Netlify environment variables

Keep these values in Netlify's site environment-variable settings. Do not commit secrets to GitHub.

| Variable | Purpose |
| --- | --- |
| `ADMIN_PASSWORD` | Existing admin password |
| `GITHUB_CLIENT_ID` | OAuth application client ID |
| `GITHUB_CLIENT_SECRET` | OAuth application secret; also protects encrypted session material |

The GitHub OAuth application callback URL must match the deployed admin site's `/oauth-callback.html` URL. The admin site must deploy its Netlify Functions from `netlify/functions`.

No new environment variable is introduced by this security update. Existing `ADMIN_PASSWORD`, `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` values are reused.

## Publishing protections

- Protected API requests must come from the same site origin and must carry a valid admin session.
- The publishing function only accepts the product JSON file and product image paths.
- Product JSON is checked for valid JSON, unique IDs and Hindi/English product names.
- Catalogue and image blobs are placed in one Git tree and activated with a single commit on `main`.
- The browser obtains the product JSON and its SHA from the same GitHub content snapshot.
- The server compares that SHA against the exact `main` commit snapshot before building the catalogue commit.
- The branch update is non-forced. If another commit moves the branch while publishing, the update is rejected instead of force-overwriting it.
- Old browser drafts without a saved base SHA remain in local storage but cannot be published. Download a backup, reload the current catalogue, and reapply the intended edits.
- Netlify path-based rate limits protect the login and publishing routes.

## Cost model

The catalogue does not use Firebase or a paid database. This update adds no external paid provider. It uses the Netlify Functions already configured for this site and the existing GitHub repository/API.

Netlify Functions compute and web requests are still subject to the site's own plan and usage limits. A Netlify Free plan currently has a hard monthly credit limit; the code cannot inspect your account balance or guarantee zero usage. Check Netlify's Usage and billing page before deploying.

## Public website

The public repository is `Amitbhai-2152/Vishwakarma-Enterprises` and consumes this repository's `data/products.json`.
