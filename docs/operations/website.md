# Cloudflare Pages website operations

GitHub Actions builds the static Astro site and uploads `apps/website/dist` with Wrangler. Cloudflare does not build the repository. See [deployment architecture](../deployment/website.md) for the production policy and [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) for the provider setup.

## Maintainer setup

Follow these steps once the Cloudflare Pages workflow is on `main`:

1. **Choose and register the domain.** Use Cloudflare Registrar in the existing account that hosts `devjoaolopes.com`. Confirm availability, registration and renewal prices, and record the chosen hostname on [#92](https://github.com/DevJoaoLopes/toolseam/issues/92). Registration is the only planned paid item.
2. **Create the `toolseam` Pages project.** In that same Cloudflare account, create a Direct Upload project named `toolseam`, with production branch `main`. Use the built-in Pages asset binding for the Markdown Function. Set **Settings → Runtime → Fail open / closed** to **Fail open** so Pages serves the static site if the Free plan request quota is exhausted. Confirm the project name and assigned `pages.dev` hostname in the dashboard, or create it with Wrangler:

   ```sh
   npx wrangler@4.174.0 pages project create toolseam --production-branch=main
   ```

   Leave preview deployments (`site-candidate` and `pr-*`) reachable by the workflow over HTTPS without an Access login so package and browser verification can fetch candidate URLs. Pages adds `X-Robots-Tag: noindex` to preview responses.
3. **Create the `cloudflare-pages` GitHub environment.** In **Settings → Environments**, create `cloudflare-pages`. Under deployment branches and tags, select **Selected branches and tags** with a single **branch** rule `main` and no tag rules. Both production promotions and the trusted PR preview uploader run from `main`; PR refs and forks never receive environment access.
4. **Configure the account ID and API token.** Create a Cloudflare [API token](https://developers.cloudflare.com/fundamentals/api/get-started/create-token/) with **Account → Cloudflare Pages → Edit** scoped to that account only. No DNS, Registrar, general Workers, or npm permission is needed. Store it in GitHub:

   | Scope | Name | Value |
   | --- | --- | --- |
   | Repository Actions variable | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare Account ID owning `toolseam` |
   | Environment secret: `cloudflare-pages` | `CLOUDFLARE_API_TOKEN` | Cloudflare Pages Edit API token |
   | Repository Actions variable | `SITE_URL` | Canonical HTTPS production origin (`https://<chosen-hostname>`) |

   ```sh
   gh variable set CLOUDFLARE_ACCOUNT_ID --body "<CLOUDFLARE_ACCOUNT_ID>" --repo DevJoaoLopes/toolseam
   gh secret set CLOUDFLARE_API_TOKEN --env cloudflare-pages --repo DevJoaoLopes/toolseam
   ```

   Do not add `CLOUDFLARE_API_TOKEN` as a repository-level secret or print it in logs. Setting `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` enables PR previews right away; production promotion stays cleanly skipped until `SITE_URL` is also set.
5. **Attach the custom domain and set `SITE_URL`.** In **Workers & Pages → toolseam → Custom domains**, add the chosen hostname and wait until domain and TLS certificate status are active (if verification stalls, check [custom domain setup](https://developers.cloudflare.com/pages/configuration/custom-domains/)). Then set `SITE_URL` to `https://<chosen-hostname>` with no path:

   ```sh
   gh variable set SITE_URL --body "https://<chosen-hostname>" --repo DevJoaoLopes/toolseam
   ```

## Acceptance checks and cutover

1. **Same-repository preview:** Open or update a site-only branch PR targeting `main` from this repository. After green CI Matrix, open **Actions → Deploy Website → Deploy PR preview** and follow the deployment URL or `pr-<number>` branch alias from the job summary. Check `/`, `/docs/`, `/version.json`, and both example JSON files. Expect `X-Robots-Tag: noindex` and `Disallow: /` in `/robots.txt`. Verify the production deployment on `main` did not change.
2. **Fork preview:** A fork PR runs ordinary CI with zero secrets, uploads no preview artifact, and never enters the `cloudflare-pages` environment.
3. **Production promotion:** After green CI on `main`, a website-only change with a verified `publication.json` triggers **Website Main Promotion**, and a verified npm release triggers `deploy-site` from `release.yml`. To initialize production after a mixed change once `main` CI is green, dispatch **Deploy Website** on `main` with the tested `site-sha`, verified `release-tag` and `package-version`, and `reason=website`. Use `reason=recovery` only for deliberate rollback or repair.
4. **Public HTTPS:** Confirm production uploaded to branch `main` only after the `site-candidate` hosted checks and freshness revalidation passed. Open `SITE_URL` and confirm valid TLS, homepage, docs, canonical links, `/robots.txt`, `/sitemap.xml`, `/examples/*.json`, and `/version.json`.
5. **Failed CI:** Confirm a failed or cancelled `main` CI Matrix run never invokes production promotion and leaves the live Pages deployment and `/version.json` unchanged.
6. **Recovery:** To roll back or repair the site within Pages, dispatch **Deploy Website** from `main` with `reason=recovery`, a known-good `main` ancestor SHA, and matching verified release metadata. Candidate tests and public-origin verification still run.
