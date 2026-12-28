# Website deployment and architecture validation

## Deployment architecture

The Toolseam website (`apps/website`) keeps deploy credentials out of static builds:

- **Static Generation**: Built with Astro 7 (`astro@7.3.1`) and React 19 (`react@19.2.8`) using static output (`output: "static"`).
- **Core Integration**: The prebuild pipeline compiles `@toolseam/core` and validates example manifests before generating production HTML and assets in `dist`. The browser bundle contains zero Node CLI or Ajv runtime code.
- **Verified Release Metadata**: Builds inject non-sensitive build metadata (`PUBLIC_TOOLSEAM_VERSION`, `PUBLIC_TOOLSEAM_RELEASE_TAG`, `PUBLIC_SITE_SHA`, `SITE_URL`). This metadata is exposed via the static `/version.json` endpoint and rendered in the site footer (`data-testid="release-version"`).
- **Zero-Secrets Posture**:
  - Cloudflare Pages needs no npm publishing tokens, GitHub App private keys, or repository write tokens.
  - PR builds run without deploy credentials. After green CI on same-repository PRs targeting `main`, the trusted uploader on `main` publishes static previews to a non-production `pr-<number>` branch; preview responses emit `noindex`. Fork PRs never receive deploy credentials.
  - Production promotions and preview uploads use a dedicated `main`-only GitHub deployment environment (`cloudflare-pages`) with strict read-only permissions and concurrency locking (`toolseam-site-production` for production, per-PR for previews).
- **Production Gating**:
  - The Cloudflare Pages project uses Direct Upload. The trusted workflow stages the Markdown negotiation Function after checking that the uploaded build artifact contains static files.
  - GitHub Actions (`deploy-website.yml`) promotes production after verified npm releases (`release.yml`), CI-verified website-only changes on `main` (`website-main.yml`), or an explicit maintainer dispatch from `main`.

---

## Multi-tier validation pipeline

Production promotion is governed by four progressive verification tiers:

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ 1. Candidate Pre-Promote Proof                                             │
│    • Wrangler uploads the bundle to the non-production site-candidate branch │
│    • scripts/docs/verify-published.mjs against candidate URL + npm release  │
│    • Playwright test suite against candidate URL (SITE_TEST_URL)            │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 2. Pre-Promotion Freshness Revalidation                                     │
│    • Live query of production /version.json immediately prior to promotion │
│    • SemVer comparison prevents version downgrades                          │
│    • Git ancestry check ensures commit descent for identical versions        │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 3. Post-Promotion Public Domain Verification                                │
│    • Wrangler uploads the verified bundle to the production branch main    │
│    • Poll production /version.json until CDN serves new version and SHA     │
│    • Verify /, /docs/, canonical links, robots.txt, sitemap.xml             │
│    • Verify /examples/provider.json and /examples/consumer.json schemas     │
└─────────────────────────────────────────────────────────────────────────────┘
                                      │
                                      ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ 4. Continuous Health Monitoring (Weekly Schedule)                           │
│    • .github/workflows/docs-health.yml (Mondays 09:00 UTC)                  │
│    • Validates live site metadata, doc snippets, npm package, & Playwright  │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Verified test metrics and quality gates

All test suites and static analysis gates pass deterministically across the monorepo:

| Verification Suite | Command | Metric | Status |
| --- | --- | --- | --- |
| **Core & Mastra Unit/E2E Tests** | `pnpm test` | 272 tests passing (32 test files) | Passing |
| **Deployment Policy & Workflows** | `pnpm test:deploy` | 32 tests passing (3 test files) | Passing |
| **Documentation & Snippets** | `pnpm test:docs` | 69 tests passing (5 test files) | Passing |
| **Release Packaging & Verification** | `pnpm test:release` | 48 tests passing (5 test files) | Passing |
| **Website Playwright E2E & A11y** | `pnpm test:web` | 14 tests passing across 5 viewports | Passing |
| **Code Formatting & Linting** | `pnpm check` | Biome + Prettier Astro clean (0 errors) | Passing |
| **Type Checking** | `pnpm typecheck` | TypeScript (`tsc --noEmit`) + Astro check clean | Passing |
| **Unused Dependency Analysis** | `pnpm knip` | Knip clean across all workspaces | Passing |

### Playwright browser coverage

The website test suite (`apps/website/tests/`) verifies:
- Responsive layouts at viewports 360px, 390px, 768px, 1024px, and 1440px with no horizontal overflow.
- All SVG hero artwork and typography loaded cleanly.
- Reversible interactive scroll narrative.
- Quickstart interactive tabs, keyboard navigation, and clipboard copying.
- Zero-JavaScript readability and reduced-motion static narrative fallback.
- Automated WCAG A/AA accessibility audits via Axe on `/` and `/docs/`.
- Dynamic `/version.json` schema validation and footer badge reflection.

---

## Performance measurement

Lighthouse simulation against the production build:

| Metric | Score / Value |
| --- | --- |
| **Performance** | 100 |
| **Accessibility** | 100 |
| **Largest Contentful Paint (LCP)** | 1.5 s |
| **Cumulative Layout Shift (CLS)** | 0.005 |
| **Total Blocking Time (TBT)** | 0 ms |

*Note: Laboratory metrics under standard throttling; actual field performance may vary based on CDN edge location.*

---

## Visual captures

![Desktop landing](../assets/website/desktop.png)

![Mobile landing](../assets/website/mobile.png)

---

## Operational runbook and verification references

- **Deployment Manual**: [docs/deployment/website.md](website.md)
- **Operations & Security Guide**: [docs/operations/website.md](../operations/website.md)
- **Deployment Policy Logic**: [scripts/deploy/policy.mjs](../../scripts/deploy/policy.mjs)
- **Documentation Verification Script**: [scripts/docs/verify-published.mjs](../../scripts/docs/verify-published.mjs)
- **Reusable Deployment Workflow**: [.github/workflows/deploy-website.yml](../../.github/workflows/deploy-website.yml)
- **Website Main Promotion Workflow**: [.github/workflows/website-main.yml](../../.github/workflows/website-main.yml)
- **Docs Health Workflow**: [.github/workflows/docs-health.yml](../../.github/workflows/docs-health.yml)
