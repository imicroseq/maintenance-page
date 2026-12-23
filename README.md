# Maintenance

Static version of the iMicroSeq portal-ui with the explorer, releases, visualization, login, submission, studies and user features disabled.
To be used during maintenance outages.

The home page and the informational pages (about the analysis tools, acknowledgements, FAQs, policies, team) stay available, as does the legacy VirusSeq landing page at `/virusseq`.
Links and buttons that lead to a disabled feature are greyed out, the disabled pages show the 404 page, and no page calls any backend service.

Built from branch `export-maintenance-site` of https://github.com/imicroseq/portal-ui, based on release `2.0.0`.

## Building

The full process, including how to bring the source up to a new release and how to check the result, is in the "Maintenance site export" section of the README on portal-ui's `export-maintenance-site` branch.

From this repository, with Node 26 and `npm ci` already run in the portal checkout:

```
node build.mjs <path to portal-ui> <path to values.yaml>
```

`values.yaml` is the portal-ui Helm values in the iMicroSeq infrastructure repository, at `envs/prod/imicroseq-prod/stateless/helm/portal-ui/values.yaml`.
`build.mjs` passes its `NEXT_PUBLIC_*` values to `next build` and `next export`, always leaving out the Google Analytics ID and both banner settings. Any other `NEXT_PUBLIC_*` variable set in your environment overrides the Helm value. The export carries no banners: they are applied at deploy time (see Banners below).

Then replace everything in this repository except `README.md`, `.gitignore`, `build.mjs`, `set-banners.mjs` and `netlify.toml` with the contents of the portal's `out/` folder, and merge to `main`, which Netlify deploys.
Netlify serves each `<page>.html` at `/<page>` (e.g. `virusseq.html` at `/virusseq`) and `404.html` for any other path.

### Banners

Banners are set in Netlify's environment variables, not in the build. In Netlify, go to Site configuration, then Environment variables, and add the variables below with the Builds scope. Each holds a JSON list of alerts, each with a string `id` and a string `message` (HTML allowed), and optionally `level` (`info`, `warning` or `error`), `title` and `dismissable`.

| Variable                             | Pages it covers                                | Unset or empty |
| ------------------------------------ | ---------------------------------------------- | -------------- |
| `NEXT_PUBLIC_SYSTEM_ALERTS`          | every page except `/virusseq`                  | no banner      |
| `NEXT_PUBLIC_VIRUSSEQ_SYSTEM_ALERTS` | `/virusseq`, shown above its transition banner | no banner      |

Each page reads only its own variable, so an alert shows on both only when it is listed in both.

With neither variable set, no page shows a dynamic banner: production's Early Access alert appears only when it is added to `NEXT_PUBLIC_SYSTEM_ALERTS`. Don't mark either variable as containing secret values: Netlify fails a build whose output contains a secret's value, and these values are written into every page.

Example value, the maintenance notice, for either or both variables:

```
[{"dismissable":false,"id":"maintenance-2026-12","level":"info","message":"The iMicroSeq Data Portal is undergoing scheduled maintenance. Exploring, downloading and submitting data are unavailable until it returns. Contact <a href=\"mailto:info@imicroseq-dataportal.ca\" target=\"_blank\">info@imicroseq-dataportal.ca</a> with any questions."}]
```

To set both at once, use "Import from a .env file" with each value in single quotes, so the double quotes and `\"` escapes inside the JSON stay as written. A message can't contain a single quote or apostrophe in this form, since it would end the value:

```
NEXT_PUBLIC_SYSTEM_ALERTS='[{"dismissable":false,"id":"maintenance-2026-12","level":"info","message":"The iMicroSeq Data Portal is undergoing scheduled maintenance. Exploring, downloading and submitting data are unavailable until it returns. Contact <a href=\"mailto:info@imicroseq-dataportal.ca\" target=\"_blank\">info@imicroseq-dataportal.ca</a> with any questions."}]'
NEXT_PUBLIC_VIRUSSEQ_SYSTEM_ALERTS='[{"dismissable":false,"id":"maintenance-2026-12","level":"info","message":"The iMicroSeq Data Portal is undergoing scheduled maintenance. Exploring, downloading and submitting data are unavailable until it returns. Contact <a href=\"mailto:info@imicroseq-dataportal.ca\" target=\"_blank\">info@imicroseq-dataportal.ca</a> with any questions."}]'
```

Changing a banner takes a new deploy, not a rebuild of the site: after editing a variable, use "Trigger deploy" in Netlify. On each deploy `netlify.toml` runs `set-banners.mjs`, which writes the two variables into every page. If a variable is not a valid list of alerts, the script fails, so Netlify fails the deploy and keeps serving the previous one.

The legacy VirusSeq transition banner on `/virusseq` is fixed: it is part of the site, always shows, and can't be changed from Netlify. Banners from `NEXT_PUBLIC_VIRUSSEQ_SYSTEM_ALERTS` show above it.

To try it locally, run `node set-banners.mjs` with the variables set, on a copy of this repository, because it rewrites the pages in place.

### Run locally with:

Modern browsers might not render the static pages correctly if the files are opened directly. So, it is recommended to run locally via a http server.

Example:

```
npx http-server
```
