// Headless check of the full flow at phone / tablet / desktop widths.
// Serves public/ locally, walks intro -> 5 pillars -> gate -> results, checks for
// horizontal overflow, downloads the PDF, and saves screenshots to screenshots/.
//
// Usage: npm run screenshots   (after npm ci and npx playwright install chromium)
//   WIDTHS=390,768,1440 npm run screenshots

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pub = path.join(root, 'public');
const outDir = path.join(root, 'screenshots');
fs.mkdirSync(outDir, { recursive: true });

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.json': 'application/json',
};
// Send the same headers Vercel would (vercel.json), so CSP violations show up here too.
const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
const hostMatches = (rule, host) => rule.type === 'host' && new RegExp(`^(?:${rule.value})$`).test(host);
const headersFor = (pathname, host) => Object.fromEntries((vercel.headers || [])
  .filter((rule) => new RegExp(`^${rule.source}$`).test(pathname))
  .filter((rule) => (rule.has || []).every((condition) => hostMatches(condition, host)) &&
    (rule.missing || []).every((condition) => !hostMatches(condition, host)))
  .flatMap((rule) => rule.headers.map((h) => [h.key, h.value])));

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  Object.entries(headersFor(url.pathname, req.headers.host?.split(':')[0] || '')).forEach(([k, v]) => res.setHeader(k, v));
  let file = path.join(pub, decodeURIComponent(url.pathname));
  if (!file.startsWith(pub)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const widths = (process.env.WIDTHS || '360,390,768,1024,1280,1440').split(',').map(Number);
const heights = { 360: 740, 375: 667, 390: 844, 768: 1024, 1024: 768, 1280: 800, 1440: 900 };
// Respect an outbound HTTPS proxy (e.g. CI / cloud sandboxes) but keep the local server direct.
const args = process.env.HTTPS_PROXY ? [`--proxy-server=${process.env.HTTPS_PROXY}`, '--proxy-bypass-list=127.0.0.1;localhost'] : [];
let executablePath = process.env.CHROMIUM_EXECUTABLE;
if (process.env.VERCEL && !executablePath) {
  const { default: buildBrowser } = await import('@sparticuz/chromium');
  executablePath = await buildBrowser.executablePath();
}
const browser = await chromium.launch({ args, executablePath });
const problems = [];
const cspViolations = new Set();

async function checkOverflow(page, label) {
  const o = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  if (o.sw > o.cw) problems.push(`${label}: horizontal overflow (${o.sw} > ${o.cw})`);
}

async function shot(page, w, name) {
  await page.waitForTimeout(350); // let transitions settle
  await checkOverflow(page, `${w}px ${name}`);
  await page.screenshot({ path: path.join(outDir, `${w}-${name}.png`), fullPage: true });
}

async function checkMobileControls(page, label) {
  const row = page.locator('.statement').last().locator('.rating label');
  try {
    for (const rating of await row.all()) await rating.click({ trial: true, timeout: 2500 });
    await page.locator('[data-action="back"]').click({ trial: true, timeout: 2500 });
    const next = page.locator('[data-action="next"]');
    // Next is intentionally aria-disabled until every statement is answered.
    await next.scrollIntoViewIfNeeded();
    const reachable = await next.evaluate((button) => {
      const r = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
    if (!reachable) problems.push(`${label}: Next is covered`);
  } catch (error) {
    problems.push(`${label}: a rating or Back was unreachable (${error.message.split('\n')[0]})`);
  }
}

const FLODESK = 'https://assets.flodesk.com/universal*';
const formFixture = `
  const queued = window.fd.q || [];
  window.fd = (_, { containerEl }) => {
    document.querySelector(containerEl).innerHTML = '<form></form>';
    setTimeout(() => {
      const host = document.querySelector(containerEl);
      if (!host) return;
      host.innerHTML = '<form><input name="postal" value="12345"><label>First name<span hidden>x</span><input type="text" name="fixture-name-field" value="Ada"></label><label>Email address<input type="text" value="audit@example.invalid" required></label><button type="submit">Submit</button></form>';
      host.querySelector('button').addEventListener('click', (e) => {
        e.preventDefault();
        if (host.dataset.fail === 'true') {
          host.querySelector('input[autocomplete=email]').setAttribute('aria-invalid', 'true');
          return;
        }
        host.querySelector('input[autocomplete=email]').removeAttribute('aria-invalid');
        if (host.dataset.silent === 'true') return;
        setTimeout(() => { host.innerHTML = '<p data-ff-stage="success">Signed up</p>'; }, 2000);
      });
    }, 8200);
  };
  queued.forEach((args) => window.fd(...args));
`;

// Answer pattern -> scores 23, 17, 12, 17, 21: growth = Inclusion & Differentiation.
const PATTERN = [[5, 5, 4, 4, 5], [4, 3, 4, 3, 3], [2, 3, 2, 3, 2], [3, 4, 3, 4, 3], [4, 5, 4, 4, 4]];

for (const w of widths) {
  const context = await browser.newContext({
    viewport: { width: w, height: heights[w] || 900 },
    deviceScaleFactor: w < 768 ? 2 : 1,
    hasTouch: w < 1024,
    ignoreHTTPSErrors: true,
    acceptDownloads: true,
  });
  const page = await context.newPage();
  await page.route(FLODESK, (route) => w === 390
    ? route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: formFixture })
    : route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: '// Simulate a form that never loads.' }));
  page.on('pageerror', (e) => problems.push(`${w}px page error: ${e.message}`));
  // Tracker scripts are stubbed so the check doesn't depend on network access to Meta/Google.
  // The CSP still applies to these requests, so a missing origin is still caught.
  await page.route(/^https:\/\/(connect\.facebook\.net|www\.googletagmanager\.com|[a-z0-9.-]*\.clarity\.ms)\//,
    (route) => route.fulfill({ contentType: 'text/javascript', body: '/* tracker stub */' }));
  page.on('console', (m) => {
    const text = m.text();
    if (/Content Security Policy|Report Only/i.test(text)) cspViolations.add(text.replace(/\s+/g, ' ').slice(0, 300));
    else if (m.type() === 'error') problems.push(`${w}px console error: ${text}`);
  });

  await page.goto(base, { waitUntil: 'networkidle' }).catch(() => page.goto(base));
  await page.evaluate(() => document.fonts.ready);
  await shot(page, w, '1-intro');

  await page.click('[data-action="start"]');
  await page.waitForSelector('.screen--about');
  await shot(page, w, '1b-about');
  await page.click('[data-action="begin"]');
  for (let step = 0; step < 5; step += 1) {
    const next = page.locator('[data-action="next"]');
    const isOff = async () => (await next.getAttribute('aria-disabled')) === 'true';
    if (!(await isOff())) problems.push(`${w}px pillar ${step + 1}: Next not marked disabled before answering`);
    if (step === 0) {
      // Tapping Next early must explain why and highlight what's missing, without advancing.
      // (force: Playwright treats aria-disabled as unclickable; real browsers don't.)
      await next.click({ force: true });
      const warn = await page.locator('.quiz-nav__status.is-warning').count();
      const missing = await page.locator('.statement--missing').count();
      if (!warn || missing !== 5) problems.push(`${w}px: early Next gave no feedback (warning=${warn}, missing=${missing})`);
      if (!(await page.locator('.screen--question').count())) problems.push(`${w}px: early Next advanced`);
      await page.evaluate(() => window.scrollTo(0, 0));
      await shot(page, w, '2a-next-feedback');
    }
    if (step === 0 && (w === 360 || w === 390)) {
      await checkMobileControls(page, `${w}px with cookie notice`);
      await page.locator('#cookie-bar button').click();
      await checkMobileControls(page, `${w}px after cookie notice`);
    }
    for (let i = 0; i < 5; i += 1) {
      await page.locator(`.statement >> nth=${i}`).locator(`label >> nth=${PATTERN[step][i] - 1}`).click();
    }
    if (await isOff()) problems.push(`${w}px pillar ${step + 1}: Next still disabled after answering`);
    if (step === 4 && (await next.innerText()).trim() !== 'See My Results') problems.push(`${w}px: last button isn't "See My Results"`);
    if (step === 0) {
      // Rating row must fit on one line without wrapping.
      const tops = await page.locator('.statement >> nth=0').locator('.rating label').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
      if (new Set(tops.map(Math.round)).size !== 1) problems.push(`${w}px: rating buttons wrap`);
      const sizes = await page.locator('.rating label').evaluateAll((els) => els.map((e) => [e.offsetWidth, e.offsetHeight]));
      if (sizes.some(([sw, sh]) => sw < 44 || sh < 44)) problems.push(`${w}px: rating touch target < 44px`);
      await page.evaluate(() => window.scrollTo(0, 0));
      await shot(page, w, '2-question');
    }
    if (step === 2) await shot(page, w, '3-question-inclusion');
    await next.click();
  }

  // Gate: Flodesk may be blocked here, so wait for either the form or the fallback.
  await page.waitForSelector('#screen-heading');
  await shot(page, w, '4-gate');
  if (w === 390) {
    await page.locator('[data-gate-blocked]:visible').waitFor();
    assert.equal(await page.locator('.fd-container form button').count(), 0);
  }
  await page.waitForSelector('[data-gate-blocked]:not([hidden]), .fd-container form', { timeout: 15000 }).catch(() => {});
  await shot(page, w, '5-gate-after-wait');
  if (w === 390) {
    await page.locator('.fd-container button').waitFor();
    assert.equal(await page.locator('.fd-container input[autocomplete=email]').getAttribute('inputmode'), 'email');
    assert.equal(await page.locator('.fd-container input[autocomplete=given-name]').inputValue(), 'Ada');
    if (await page.locator('[data-gate-blocked]:visible').count()) problems.push('late form did not hide the load fallback');
    await page.locator('.fd-container').evaluate((host) => { host.dataset.fail = 'true'; });
    await page.locator('.fd-container button').click();
    await page.locator('[data-gate-unconfirmed]').waitFor();
    if (await page.locator('.screen--results').count()) problems.push('failed submission opened results');
    await page.locator('.fd-container').evaluate((host) => {
      host.dataset.fail = 'false';
      host.dataset.silent = 'true';
    });
    await page.locator('.fd-container button').click();
    await page.locator('[data-gate-unconfirmed]').waitFor({ timeout: 12000 });
    if (await page.locator('.screen--results').count()) problems.push('unconfirmed submission opened results');
    await page.locator('.fd-container').evaluate((host) => { host.dataset.silent = 'false'; });
    await page.locator('.fd-container button').click();
    if (await page.locator('[data-gate-unconfirmed]:visible').count()) problems.push('retry did not clear the error prompt');
    await page.locator('.screen--results').waitFor();
    if (await page.locator('#print-name').inputValue() !== 'Ada') problems.push('recognized name was not prefilled');
  } else {
    await page.locator('[data-action="skip-gate"]').click();
  }

  await page.waitForSelector('.screen--results', { timeout: 5000 }).catch(() => problems.push(`${w}px: results not shown`));
  await page.evaluate(() => document.fonts.ready);
  await shot(page, w, '6-results');
  await page.locator('[data-chart]').screenshot({ path: path.join(outDir, `${w}-7-chart.png`) });
  const clipped = await page.locator('[data-chart] .radar-label').evaluateAll((els) => els.some((e) => {
    const r = e.getBoundingClientRect();
    return r.left < 0 || r.right > document.documentElement.clientWidth;
  }));
  if (clipped) problems.push(`${w}px: radar label runs off screen`);

  // Cookie bar dismiss + PDF download (once, at 390).
  if (w === 390) {
    // Progress survives a brand-new tab on the same device.
    const tab2 = await context.newPage();
    await tab2.goto(base);
    if (!(await tab2.locator('.screen--results').count())) problems.push('results did not survive opening a new tab');
    await tab2.close();

    // Browser Back from results returns to the last pillar (skipping the gate); Forward returns.
    await page.goBack();
    await page.waitForTimeout(200);
    const back = await page.locator('#screen-heading').innerText();
    if (!/fulfillment/i.test(back)) problems.push(`browser Back from results went to "${back}"`);
    await page.goForward();
    await page.waitForSelector('.screen--results');
    if (await page.locator('#print-name').inputValue()) problems.push('name survived leaving results');

    if (await page.locator('[data-action="retake"]').count()) problems.push('Retake still appears on results');

    // Browser Back and a repeat final submission must leave funnel counts unchanged.
    await page.goBack();
    await page.locator('[data-action=next]').click();
    const events = await page.evaluate(() => (window.dataLayer || []).filter((e) => e[0] === 'event').map((e) => e[1]));
    assert.equal(events.filter((e) => e === 'quiz_complete').length, 1);
    assert.equal(events.filter((e) => e === 'pillar_complete').length, 5);

    // Non-Latin names in the PDF (rendered as an image, so they can't garble).
    await page.fill('#print-name', 'Łukasz 山田 太郎');
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('[data-action="download"]')]);
    const pdfPath = path.join(outDir, download.suggestedFilename());
    await download.saveAs(pdfPath);
    const size = fs.statSync(pdfPath).size;
    console.log(`PDF saved: ${pdfPath} (${size} bytes)`);
    if (download.suggestedFilename() !== 'My-Elementary-Music-Success-Scorecard.pdf') problems.push(`bad PDF filename ${download.suggestedFilename()}`);

    // Resume an all-equal attempt and explicitly choose a Growth Pillar before signup.
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('ten-scorecard-v1'));
      for (const answers of Object.values(saved.answers)) answers.fill(3);
      localStorage.setItem('ten-scorecard-v1', JSON.stringify({ ...saved, screen: 'tie', unlocked: false, growthChoice: null }));
    });
    await page.reload();
    await page.locator('input[value="teacher-fulfillment"]').check();
    await page.locator('[data-action=next]').click();
    await page.locator('[data-action=skip-gate]').click();
    const note = await page.locator('.tie-note').innerText();
    assert.equal(await page.locator('#screen-heading .pillar-name').textContent(), 'Teacher Fulfillment', 'chosen Growth Pillar');
    const [tieDownload] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action=download]').click()]);
    const tiePath = path.join(outDir, 'tied-scorecard.pdf');
    await tieDownload.saveAs(tiePath);
    const pdf = await getDocument({ data: new Uint8Array(fs.readFileSync(tiePath)), useSystemFonts: true }).promise;
    const text = [];
    const roles = [];
    function collectRoles(node) {
      if (node.role) roles.push(node.role);
      for (const child of node.children || []) collectRoles(child);
    }
    for (let i = 1; i <= pdf.numPages; i++) {
      const pdfPage = await pdf.getPage(i);
      const content = await pdfPage.getTextContent();
      text.push(...content.items.map((item) => item.str));
      collectRoles(await pdfPage.getStructTree());
    }
    assert.ok(text.join(' ').replace(/\s+/g, ' ').includes(note), 'PDF explains the chosen tie');
    assert.ok(roles.includes('H1') && roles.includes('H2') && roles.includes('H3'), 'PDF has navigable headings');
    await pdf.destroy();
  }
  await context.close();
}

// Landscape phone + tablet spot checks of a question screen.
for (const [w, h] of [[844, 390], [1180, 820]]) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, ignoreHTTPSErrors: true });
  const page = await context.newPage();
  await page.route('https://**/*', (route) => route.fulfill({contentType:'text/javascript', body:''}));
  await page.goto(base).catch(() => {});
  await page.click('[data-action="start"]');
  await page.click('[data-action="begin"]');
  await page.waitForSelector('.statement');
  await shot(page, `${w}x${h}`, 'landscape-question');
  if (h === 390) {
    await checkMobileControls(page, 'landscape with cookie notice');
    await page.locator('#cookie-bar button').click();
    await checkMobileControls(page, 'landscape after cookie notice');
  }
  await context.close();
}

// Legacy progress is preserved, while malformed or expired snapshots cannot unlock results.
const recovery = await browser.newPage();
await recovery.route('https://**/*', (route) => route.fulfill({contentType:'text/javascript', body:''}));
await recovery.goto(base);
for (const [label, raw, screen] of [
  ['broken JSON', '{', '.screen--intro'],
  ['expired', JSON.stringify({ screen: 'results', unlocked: true, savedAt: 1 }), '.screen--intro'],
  ['incomplete results', JSON.stringify({ screen: 'results', step: 4, unlocked: true, savedAt: Date.now() }), '.screen--question'],
  ['invalid step', JSON.stringify({ screen: 'question', step: 2.5, savedAt: Date.now() }), '.screen--question'],
]) {
  await recovery.evaluate((value) => localStorage.setItem('ten-scorecard-v1', value), raw);
  await recovery.reload();
  if (!(await recovery.locator(screen).count())) problems.push(`${label}: failed to recover to ${screen}`);
}
await recovery.close();

await browser.close();
server.close();
console.log(cspViolations.size ? `\nCSP violations:\n- ${[...cspViolations].join('\n- ')}` : '\nNo CSP violations.');
console.log(problems.length ? `\nIssues:\n- ${problems.join('\n- ')}` : '\nNo issues found.');
console.log(`Screenshots in ${outDir}`);

if (problems.length || cspViolations.size) process.exitCode = 1;
