# Website deployment

## Local development and testing

Use Node 24 and pnpm 10.26.1. From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm dev:web
```

`pnpm build:web` builds the core first, validates the website examples against it, then generates `apps/website/dist`. A build-only conversion emits a Markdown companion from each page's rendered main content, including MDX components and release-specific examples. The browser never receives the Node CLI or Ajv.

Run the test suite locally:

```sh
pnpm test:docs    # Validates doc snippets, manifest schemas, and consumer installation
pnpm test:web     # Runs Playwright against a local Wrangler Pages bundle
pnpm test:deploy  # Checks Pages workflow boundaries and promotion policy
```

For manual HTTP checks, run `pnpm build:web` and start the same credential-free Pages server:

```sh
node apps/website/scripts/preview-tests.mjs
# In a second terminal:
curl -si -H 'Accept: text/markdown' http://127.0.0.1:4322/
curl -si -H 'Accept: text/html' http://127.0.0.1:4322/
curl -si -H 'Accept: text/markdown' http://127.0.0.1:4322/__missing
curl -si http://127.0.0.1:4322/docs/adapters/maf-dotnet.md
```

The core remains independently buildable on Node 22.12.

## GitHub Actions and Cloudflare Pages

The `toolseam` Pages project uses Direct Upload. Astro builds the static content in GitHub Actions. Wrangler publishes it with one dependency-free Pages Function for HTTP representation selection. [Maintainer setup and cutover](../operations/website.md) lists the required Cloudflare and GitHub settings.

### Markdown negotiation and the Free plan

For GET and HEAD, the Function chooses between the HTML page and its built Markdown companion using `Accept`. The same selection applies to a missing page, with HTTP 404 preserved. Pages owns redirects and static asset lookup. Reverse proxies must respect `Cache-Control: no-store` on both negotiated variants. Responses also advertise `Vary: Accept` for HTTP clients. Leave cache rules that override these headers disabled for negotiated routes.

Pages invocation rules match paths. Therefore requests for `/`, documentation and project pages, and unknown paths outside the reserved asset directories enter the Function regardless of HTTP method or `Accept`. Direct requests for emitted files such as `/docs.md`, JSON Schemas, XML sitemaps, robots, and icons bypass it. Requests under `/_astro/`, `/pagefind/`, and `/brands/` also bypass it, including missing assets in those directories.

The Function consumes part of the same 100,000 daily requests shared with other Workers Free workloads. The quota resets at midnight UTC. Configure **Settings → Runtime → Fail open / closed** to **Fail open** for this public site so quota exhaustion falls back to Pages' HTML, HTML 404, and direct Markdown files. With **Fail closed**, paths that invoke the Function can return a Cloudflare error. Check the actual dashboard setting before promotion. [Pages pricing](https://developers.cloudflare.com/pages/functions/pricing/) · [Routing and fail-open behavior](https://developers.cloudflare.com/pages/functions/routing/#fail-open--closed)

### PR previews

CI builds PRs without a deployment environment or deploy credentials. For a same-repository PR targeting `main`, it saves the static output (`apps/website/dist/`) after website tests pass (once `CLOUDFLARE_ACCOUNT_ID` is configured). The preview workflow downloads that artifact outside the checkout and rejects executable Pages entries and symlinks. The trusted workflow generates `_routes.json` from validated asset paths and copies its own worker from `main`. It publishes to `--project-name=toolseam --branch=pr-<number>` and records the preview URL and branch alias. Fork PRs run normal CI without preview upload or secret access. PR changes to the worker itself are exercised in local Wrangler in CI. The hosted PR preview picks up that worker after it reaches `main`.

### Production promotion

`website-main.yml` calls the reusable workflow only after successful CI on a website-only `main` push and resolution of a verified `publication.json`. `release.yml` calls it after verified package publication. Maintainers can also dispatch it from `main` with an explicit SHA and verified publication details.

1. `deploy-website.yml` runs on `main` in the `cloudflare-pages` environment with `contents: read` and the shared `toolseam-site-production` concurrency lock. It requires both `CLOUDFLARE_ACCOUNT_ID` and `SITE_URL` to be configured (skipping cleanly before setup).
2. It validates `site-sha`, `release-tag`, `package-version`, and `reason` (`release`, `website`, or `recovery`), verifies candidate ancestry on `origin/main`, checks out the exact SHA and runs lint, unused dependency analysis, typechecking and tests.
3. It builds the production bundle once in Actions, verifies the `toolseam` Direct Upload project and attached `SITE_URL` domain, and uploads the bundle to the non-production `site-candidate` branch. `verify-published.mjs` and Playwright verify that deployment's HTTPS URL against the expected npm version and site SHA.
4. It rechecks SemVer and Git ancestry against live `/version.json` immediately before promotion. Deliberate `recovery` can bypass that freshness check; it still requires a `main` ancestor and successful candidate verification.
5. It uploads the same bundle to the production branch `main`, then checks the public origin's version, HTML, examples, crawler metadata, and negotiated homepage and 404. Older release and rollback builds without the full Markdown output retain the static deployment shape.

The first rollout changes deployment tooling, so it uses the existing reviewed workflow dispatch path for mixed changes. After CI passes on `main`, a maintainer can check the Fail open setting and dispatch **Deploy Website** with the merged site SHA and verified package release. The website-only classifier continues to handle later content-only changes under its existing rules.

Production takes its canonical origin from `SITE_URL` and requires verified release/source metadata through `PUBLIC_DEPLOY_ENV=production`. PR previews and default local builds omit the origin and production marker; they emit `noindex` and disallow crawling.

## Scheduled health monitoring (`docs-health.yml`)

The continuous health of the published documentation and live website is monitored by `.github/workflows/docs-health.yml`:

- **Triggers**:
  - Scheduled: Weekly on Mondays at 09:00 UTC (`cron: '0 9 * * 1'`).
  - Manual: `workflow_dispatch` for on-demand verification.
- **Security**: Strictly read-only permissions (`contents: read`).
- **Health Verification**:
  1. Queries live `/version.json` at the configured production `SITE_URL`.
  2. Parses published `version` and `siteSha`.
  3. Executes `node scripts/docs/verify-published.mjs "$TARGET_URL" --expected-version "$VERSION" --expected-site-sha "$SHA"`, which downloads the public example manifests and runs consumer onboarding commands in an isolated environment against the live published npm package.
  4. Executes Playwright browser tests against the live site (`SITE_TEST_URL="$TARGET_URL" pnpm test:web`).
  5. Any failure exits non-zero, triggering standard GitHub notification mechanisms to maintainers without cluttering the issue tracker.

## Packaging

Build with `pnpm build:core`, then `pnpm --filter @toolseam/core pack --pack-destination <directory>`. Inspect the tarball before release: no website, fixtures, or tests are included. Only `@toolseam/core` is published to npm.
