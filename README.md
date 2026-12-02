# Your Elementary Music Success Scorecard

A digital version of TEN's printed **Elementary Music Success Scorecard** (the Pillars of General
Music Success quiz). Teachers rate 25 statements, see a radar chart of their five pillar scores, and
learn their **Growth Pillar** and **Foundation Pillar**. The results page recommends EDGE trainings and
offers a PDF download.

- Static site (HTML/CSS/vanilla JS). No framework or backend. Vercel generates the Review Mode page only for preview deployments.
- No personal data is stored on our side. Name and email are collected only by the embedded Flodesk form.
- **All content and IDs live in [`public/js/config.js`](public/js/config.js).** See [`CLAUDE.md`](CLAUDE.md) for every rule and decision.

## Run locally

```bash
npm start          # serves public/ at http://localhost:3000 (uses npx serve)
npm test           # scoring and form selection tests
npm run screenshots  # headless full-flow check at phone/tablet/desktop widths → screenshots/
```

Any static server works (`python3 -m http.server -d public 3000`). Open the site over http, not
`file://`, because it uses ES modules. `npm run screenshots` uses pinned Playwright. Run `npm ci` and `npx playwright install --with-deps chromium` first, and install Poppler for PDF structure checks.

## Deploy (Vercel)

1. Import this GitHub repo in Vercel. Framework preset: **Other**. `vercel.json`
   sets the output directory to `public`.
2. Pushing to `main` deploys production. Other branches get preview URLs.
3. Add the domain **`audit.thatmusicteacher.com`** in Vercel → Project → Settings → Domains.
4. In **Squarespace → Domains → thatmusicteacher.com → DNS Settings**, add:

   | Type | Host | Data |
   |---|---|---|
   | CNAME | `audit` | `cname.vercel-dns.com` |

   If Vercel shows a different, project-specific CNAME target when you add the domain, use that one.
   Wait for Vercel to show the domain as **Valid**. It issues HTTPS automatically.
5. In **Squarespace → Settings → Developer Tools → URL Mappings**, add:

   ```
   /audit -> https://audit.thatmusicteacher.com 301
   ```

## Editing content

Everything is in `public/js/config.js`:
- `flodesk.forms`: one Flodesk form ID per growth pillar
- `tracking`: `META_PIXEL_ID`, `GA4_MEASUREMENT_ID`, `CLARITY_PROJECT_ID`. Leave the `PLACEHOLDER…` value to keep a tracker off.
- `pillars[].foundationCopy`, `growthCopy`, `trainings`: results and PDF copy
- `SPEAKERS`: names and round headshot assets used on the results screen
- `copy.*`: screen text, footer, cookie bar, PDF text
- `links`: EDGE URL + UTM parameters, legal links

The main TEN logo is `public/assets/ten-logo-black.png`. The browser tab uses `favicon.png` in light mode and `favicon-dark.png` in dark mode (both 32×32). The approved social and home-screen images are included.

## Release status

See [the dated build and verification checklist](BUILD-STATUS.md) for live settings, tested behavior, email delivery checks and release procedures.

## Third-party files

- `public/vendor/jspdf-4.2.1.umd.min.js`: jsPDF 4.2.1 (MIT)
- `public/fonts/ArchivoBlack-Regular.ttf`: Archivo Black (SIL Open Font License 1.1)
- `public/fonts/inter-*.woff2`: Inter 4 via Fontsource Variable 5.3.0, Latin and Latin Extended (SIL Open Font License 1.1, `public/fonts/Inter-OFL.txt`)
