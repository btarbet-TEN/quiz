# Elementary Music Success Scorecard (TEN Pillar Quiz)

Digital version of TEN's printed "Your Elementary Music Success Scorecard". Teachers rate 25
statements (5 pillars × 5), see a radar chart, and learn their **Growth Pillar** (lowest) and
**Foundation Pillar** (highest). It's a lead funnel into Elementary Music EDGE®.

## Stack and layout

- Static HTML/CSS/vanilla JS site deployed by Vercel from `public/`. A preview-only build step generates `/review` for team members. Review Mode uses sample data and skips storage, tracking and Flodesk.
- `public/js/config.js` holds **all editable content and IDs** (copy, pillar text, trainings, Flodesk
  form IDs, tracking IDs, URLs). Content changes go there, never in logic files.
- `public/js/scoring.js`: pure scoring (unit-tested in `tests/scoring.test.js`, run `npm test`).
- `public/js/radar.js`: radar geometry + inline SVG (shared geometry with the PDF).
- `public/js/gate.js`: Flodesk embed + submission detection.
- `public/js/pdf.js`: in-browser PDF via vendored jsPDF (`public/vendor/jspdf-4.2.1.umd.min.js`, MIT, v4.2.1),
  lazy-loaded on the results screen.
- `public/js/tracking.js`: Meta Pixel / GA4 / Clarity. `public/js/app.js`: screens and flow.
- `public/js/flodesk-loader.js`: Flodesk's embed snippet as `loadFlodesk()`, called once by gate.js.
- `scripts/screenshots.mjs`: headless full-flow check + screenshots (`npm run screenshots`).

## Flow

Intro → About page ("Before you begin": framework, five pillars, how it works; copy in `copy.about`)
→ 5 pillar screens (one per pillar, framework order) → Growth Pillar choice if the lowest score is tied → email gate (Flodesk) → results.
Rating buttons span the width of the statement text (indented past the number badge).
Next looks disabled (`aria-disabled`, not `disabled`) until all 5 statements are answered; tapping it
early shows "Answer all 5 statements to continue." in the nav bar and highlights/scrolls to the missing
statements. The last pillar's button says "See My Results". The progress bar fills as answers are given
((pillar − 1 + answered/5) / 5). Back keeps answers. No totals are shown during the quiz.
Quiz state (answers, screen, step, gate unlock, `savedAt`) is saved in the visitor's browser in
**`localStorage`** under `ten-scorecard-v1` (expires after ~180 days), so progress and results survive
closed tabs and later visits on the same device. (An older `sessionStorage` copy under the same key is
read as a fallback and cleared when it expires.) `localStorage` also holds `ten-cookie-notice-dismissed`.
Nothing else is stored, and nothing is stored on a server.
Each screen gets a browser-history entry (`pushState`), so browser/phone Back moves one screen; revealing
results *replaces* the gate entry, so Back from results returns to the last pillar. `allowedScreen()`
guards every navigation (no gate/results with incomplete answers, no results without the unlock).
All storage calls are wrapped in try/catch.

## Pillars (framework order = tie-break order)

| # | Name | Slug |
|---|---|---|
| 1 | Expectations & Procedures | `expectations-procedures` |
| 2 | Approaches & Pedagogy | `approaches-pedagogy` |
| 3 | Inclusion & Differentiation | `inclusion-differentiation` |
| 4 | Curriculum & Planning | `curriculum-planning` |
| 5 | Teacher Fulfillment | `teacher-fulfillment` |

Statement wording and pillar descriptions are approved copy. Don't edit them without being asked.

## Scoring

- Each pillar totals five ratings for a score from 5 to 25. Growth is the lowest score.
- If two or more pillars share the lowest score, the teacher chooses among them before signup. The choice is stored with quiz progress and used by the Flodesk gate, results, and PDF. Existing unlocked results keep their original pick.
- Foundation is the highest score after excluding Growth, with ties resolved by framework order. The results name other pillars tied for Foundation.
- Other lowest-scoring pillars appear under “Also worth your attention.” When all five tie, all five are available on the choice screen and no additional-pillar list is shown.

## Privacy model

- No backend, database or API keys. Scoring runs in the browser; nothing is stored on a server we run.
- On the visitor's device, `localStorage` holds the quiz state (`ten-scorecard-v1`: individual answers,
  screen, unlock flag; no name or email) and `ten-cookie-notice-dismissed`. See Flow.
- Name + email are collected **only inside the embedded Flodesk form**; Flodesk stores them.
- The optional "Name to print on your scorecard" field is used only inside the PDF, never stored or sent.
  It is prefilled only from a recognized Flodesk name field and kept in memory until leaving results
  only (not saved to storage, never sent to trackers).
- **Never send names, emails or individual answers to any tracker.** What trackers do receive (once their
  IDs are set): page views, quiz-progress events (pillar name and step number), and the **growth pillar
  name** on the Lead/`generate_lead` and EdgeCTAClick/`edge_cta_click` events, sent to both Meta and GA4.
  No scores are sent. Trackers load on every page view.
- Third parties that see a visitor: Meta, Google (GA4) and Microsoft (Clarity) on every page view once
  their IDs are set; **Flodesk only once the email gate renders** (its script is loaded there, not on
  page load). No Google Fonts: Inter and Archivo Black are self-hosted.
- Meta pixel: `fbq('set', 'autoConfig', false, id)` runs before `init`, so it doesn't auto-collect from
  the page or the Flodesk form. **Automatic Advanced Matching must also be OFF in Meta Events Manager**
  (a dashboard setting the code can't control).
- Clarity: `<main>` (every screen: ratings, scores, results) and the screen-reader status region carry
  `data-clarity-mask="true"`, in addition to the gate and PDF-name sections. Set Clarity masking to **Strict**.

## Flodesk

- Flodesk's universal script is **not** in index.html. The first time the gate renders, gate.js calls
  `loadFlodesk()` (`js/flodesk-loader.js`, Flodesk's embed snippet unchanged, runs once), then mounts
  the form: container `<div id="fd-form-{formId}">` + `window.fd('form', { formId, containerEl })`.
  `window.fd` queues calls until Flodesk's script arrives. Later gate views reuse the loaded script.
- One form per **growth pillar**; each adds the subscriber to that pillar's segment → pillar workflow.

| Growth pillar | Form ID |
|---|---|
| Expectations & Procedures | `6abffc0d14eff99404fef9c4` |
| Approaches & Pedagogy | `6ac3b7a4d3fb39ccdb8a7da1` |
| Inclusion & Differentiation | `6ac3b801147b36f92f884771` |
| Curriculum & Planning | `6ac3b81e147b36f92f884773` |
| Teacher Fulfillment | `6ac3b8379c6b79a7586772e7` |

All five IDs are real. A missing or `PLACEHOLDER…` ID does **not** fall back to another pillar's form
(that would tag people with the wrong pillar): `formIdFor()` returns null, logs `console.error`, and the
gate shows its "Show my results" fallback straight away. Covered by `tests/gate.test.js`.

Submission detection (`gate.js`): a visible Flodesk success stage or success element opens
results and records a Lead when analytics is enabled. A visible submission error or eight seconds
without confirmation offers a retry through the existing form or a button to see results.
If a usable name field, email field and submit button never render, a separate button appears after six seconds and hides if the form
loads later. Both manual paths skip signup tracking.

Flodesk-side settings (in the Flodesk form editor, not code): double opt-in OFF (otherwise subscribers
sit "unconfirmed" with no segment and never enter a workflow), "show success message" not redirect,
no duplicate heading, button "Show Me My Scorecard Results", consent text ≥ 13px. `styles.css` also has
defensive overrides for the embedded form (hide its h1/h2/`__title`, body font, stacked full-width fields,
fine print ≥ 13px); they use guessed Flodesk class patterns, so the editor settings are the real fix.

## Tracking (IDs in config; a placeholder ID means that tracker is not loaded)

Live IDs (Dec 2026): Meta Pixel `1582343686938545` (dedicated "TEN Scorecard (audit.thatmusicteacher.com)" dataset, Automatic Advanced Matching OFF); GA4 `G-BZ0GSV9MWV` (the thatmusicteacher.com web stream). Clarity project `zmxz59rj9v` ("TEN Scorecard", masking Strict).

| Moment | Meta Pixel | GA4 |
|---|---|---|
| Page load | `PageView` | page_view (automatic) |
| Start clicked | custom `QuizStarted` | `quiz_start` |
| Each pillar screen completed | custom `PillarCompleted` {pillar} | `pillar_complete` {pillar, step} |
| Signup gate opened | — | `signup_gate_view` |
| Fallback used | — | `signup_gate_fallback` {reason} |
| Last question screen completed | custom `QuizCompleted` | `quiz_complete` |
| Flodesk signup confirmed | standard `Lead` {content_name: growth pillar} | `generate_lead` {growth_pillar} |
| Join EDGE clicked | custom `EdgeCTAClick` {growth_pillar} | `edge_cta_click` {growth_pillar} |
| PDF downloaded | custom `ScorecardDownloaded` | `scorecard_download` |

The growth pillar *name* (e.g. "Inclusion & Differentiation") is what's sent on the Lead and EDGE-click
events, to both Meta and GA4. Clarity: standard snippet. Trackers load on page load. The cookie bar is a
notice, not a consent gate (dismissal stored in `localStorage` key `ten-cookie-notice-dismissed`).

## Links

- EDGE CTA: `https://www.thatmusicteacher.com/edge?utm_source=pillar-quiz&utm_medium=quiz&utm_campaign=scorecard&utm_content={growth-slug}`
  (lowercase `/edge`: `/EDGE` returns 404). The PDF footer also says `thatmusicteacher.com/edge`.
- Privacy /privacy, Terms /tou, Disclaimer /disclaimer on thatmusicteacher.com; Contact mailto:hello@thatmusicteacher.com.
- Footer links always open in a new tab (so progress is never lost). The EDGE button and the results-page
  logo also open in a new tab, so the teacher keeps their results.
- Footer shows only the copyright and legal links (the "answers stay on your device" /
  "self-reflection tool" notes were removed at the owner's request). The PDF-name field has no hint text.
- Header logo is not a link during the quiz; on results it links to https://tarbeteducationnetwork.com.

## Brand

- Mint `#CDEAE7`: panels, circles, accent blocks only. **Never text or thin lines on white.**
- Near-black `#1C2120`: text, headlines, buttons. White background. Secondary grey `#586260`.
- Headings: uppercase, `"Arial Black", "Archivo Black"`. Archivo Black is **self-hosted**
  (`public/fonts/`, SIL OFL) so phones without Arial Black still get a heavy heading; use
  `font-weight: 400` (no faux bold). Body: variable Inter, **self-hosted** woff2 in `public/fonts/` (weights
  400–700, Latin + Latin Extended, SIL OFL; Google Fonts was removed). The PDF embeds Archivo Black.
- Calm and spacious, mint blocks and soft circles as decoration (`.decor`, tablet and up). No bright accents.
- Images: the site uses the official TEN logo (`ten-logo-black.png`) and pairs `favicon.png` with `favicon-dark.png` for browser color schemes. `og-image.png` (1200×630 share image) and `apple-touch-icon.png` (180×180, TEN mark on mint) are final, approved Dec 2026.

## Responsive and accessibility rules

- Mobile-first; 16px gutter; no horizontal scroll. Question column ~720px, results ~1040px.
  Results: chart + score list side by side from 1000px.
- Rating buttons are native radios styled as 44px+ targets; 5 on one row at 360px; hover only under
  `(hover: hover)`. Next/Back are sticky at the bottom on phones and offset by `--cookie-h` so the cookie
  bar never covers them. Safe-area insets respected; `100dvh` used.
- Radar uses a compact layout (one-word labels) under 600px. Scale numbers sit on the grid edge between
  the top and upper-left axes (`tickPoint`), where no data point can land, with a white halo.
- Phones: the sticky nav is fully opaque with the "X of 5 answered" counter on a slim row above
  Back/Next; the cookie bar is a slim single row under 600px.
- PDF: user-entered names are drawn with the browser's fonts on a canvas and embedded as an image, so
  any script (Polish, CJK, Arabic…) prints correctly; config copy uses Helvetica/Archivo Black.
- Focus moves to the screen heading on every screen change; a polite live region announces progress.
  `prefers-reduced-motion` disables transitions.

## Security headers (vercel.json)

All paths get `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`,
`Permissions-Policy: camera=(), microphone=(), geolocation=()`, `X-Frame-Options: DENY`, and a
browser-enforced `Content-Security-Policy`. The public policy allows the site, Flodesk, the Meta Pixel (`connect.facebook.net`, `www.facebook.com`) and GA4 (`www.googletagmanager.com`, `*.google-analytics.com`, `*.analytics.google.com`, `stats.g.doubleclick.net`, `www.google.com` for images). Quiz preview URLs additionally allow the Vercel review toolbar. Clarity's origins (`*.clarity.ms` for scripts, images and connections; `c.bing.com` for images and connections) are allowed. The PDF
requires `data:` and `blob:` images, and inline styles support the score bars and form.
The browser test serves the same headers and fails on policy violations. Before enabling a
tracker, validate its required origins in a preview and update the policy and tracker ID together.

`ten-pillar-quiz.vercel.app` 308-redirects (same path) to `https://audit.thatmusicteacher.com`, so the
default Vercel domain doesn't serve a second copy. Preview-deployment URLs are not redirected.

## Domain

- Production: `audit.thatmusicteacher.com` (Vercel). Root domain is on Squarespace.
- Squarespace DNS: CNAME `audit` → `cname.vercel-dns.com` (use the exact target Vercel shows when the domain is added).
- Squarespace URL Mapping: `/audit -> https://audit.thatmusicteacher.com 301`.

## Checks before pushing

`npm test` (scoring) and `npm run screenshots` (full flow at 360/390/768/1024/1280/1440 + landscape;
reports overflow, wrapping rating rows, small touch targets, off-screen radar labels, page errors; saves the PDF).
