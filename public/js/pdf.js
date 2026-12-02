// In-browser PDF scorecard (jsPDF, vendored and lazy-loaded). Nothing is uploaded.
// Same US Letter layout whatever device generates it.

import { tagScorecard } from './pdf-structure.js';
import { tieNotes } from './tie-notes.js';
import { CONFIG, SPEAKERS } from './config.js';
import { radarPoint, labelPlacement, tickPoint, GRID_STEPS, MAX_SCORE } from './radar.js';

const PAGE = { w: 612, h: 792, margin: 48 }; // US Letter in points
const INK = [28, 33, 32]; // #1C2120
const MINT = [205, 234, 231]; // #CDEAE7
const GREY = [96, 104, 102];
const FOOTER_H = 52;

let assetsPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}

async function fetchBase64(url) {
  const buf = await (await fetch(url)).arrayBuffer();
  let binary = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

// Normalize the logo (SVG, PNG, JPG or WebP) to a PNG data URL for jsPDF.
// Raster logos take their aspect ratio from the image itself; SVGs from their viewBox
// (an SVG without width/height can report a 0 natural size).
async function rasterizeLogo(src) {
  const blob = await (await fetch(src)).blob();
  const isSvg = blob.type.includes('svg') || /\.svg(\?|$)/i.test(src);
  let aspect = null;
  if (isSvg) {
    const vb = /viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(await blob.text());
    if (vb) aspect = Number(vb[1]) / Number(vb[2]);
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'sync';
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
    if (!aspect) aspect = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 3;
    // Print-sharp but not huge: up to 400px tall (the logo prints about 34pt tall).
    const height = isSvg ? 200 : Math.min(img.naturalHeight || 200, 400);
    const width = Math.round(height * aspect);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(img, 0, 0, width, height);
    return { dataUrl: canvas.toDataURL('image/png'), aspect };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Draw text with the browser's fonts (full Unicode, incl. CJK and RTL) and return it as a PNG.
 * Sizes are in PDF points; the canvas is rendered at 4x for print sharpness.
 */
function renderTextImage(text, sizePt, rgb) {
  try {
    const scale = 4;
    const px = sizePt * scale;
    const font = `500 ${px}px Inter, system-ui, -apple-system, "Segoe UI", "Noto Sans", "Noto Sans CJK JP", "Hiragino Sans", "Microsoft YaHei", Arial, sans-serif`;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = font;
    const width = Math.ceil(ctx.measureText(text).width) + 4;
    const height = Math.ceil(px * 1.45);
    canvas.width = width;
    canvas.height = height;
    ctx.font = font; // resizing the canvas resets its state
    ctx.fillStyle = `rgb(${rgb.join(',')})`;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(text, 2, Math.round(px * 1.12));
    return { dataUrl: canvas.toDataURL('image/png'), width: width / scale, height: height / scale };
  } catch (e) {
    return null;
  }
}

/** Start loading jsPDF, the heading font and the logo. Safe to call repeatedly. */
export function preparePdf() {
  if (!assetsPromise) {
    assetsPromise = Promise.all([
      window.jspdf ? Promise.resolve() : loadScript('/vendor/jspdf-4.2.1.umd.min.js'),
      fetchBase64('/fonts/ArchivoBlack-Regular.ttf').catch(() => null),
      rasterizeLogo('/assets/ten-logo-black.png').catch(() => null),
    ]).then(([, font, logo]) => ({ font, logo }));
    assetsPromise.catch(() => { assetsPromise = null; }); // allow a retry
  }
  return assetsPromise;
}

/**
 * Build and download the scorecard PDF.
 * @param {{scores: Object, growth: string, foundation: string, alsoAttention: string[]}} results
 * @param {string} printName optional name, used only inside the PDF
 */
export async function downloadScorecardPdf(results, printName) {
  const { font, logo } = await preparePdf();
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'letter', compress: true });

  const tags = tagScorecard(doc);
  doc.setProperties({ title: CONFIG.copy.pdf.title });
  const text = (role, ...args) => {
    tags.begin(role, Array.isArray(args[0]) ? args[0].join(' ') : undefined);
    doc.text(...args);
    tags.end();
  };

  let headingFont = ['helvetica', 'bold'];
  if (font) {
    doc.addFileToVFS('ArchivoBlack-Regular.ttf', font);
    doc.addFont('ArchivoBlack-Regular.ttf', 'ArchivoBlack', 'normal');
    headingFont = ['ArchivoBlack', 'normal'];
  }

  const year = new Date().getFullYear();
  const pillars = CONFIG.pillars;
  const bySlug = Object.fromEntries(pillars.map((p) => [p.slug, p]));
  const growth = bySlug[results.growth];
  const foundation = bySlug[results.foundation];
  const contentW = PAGE.w - PAGE.margin * 2;
  const bottomLimit = PAGE.h - FOOTER_H - 6;

  const setHeading = (size) => { doc.setFont(...headingFont); doc.setFontSize(size); doc.setTextColor(...INK); };
  const setBody = (size, style = 'normal', color = INK) => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color); };

  const decorate = () => {
    tags.artifact();
    // Soft mint accents echoing the printed scorecard.
    doc.setFillColor(...MINT);
    doc.circle(PAGE.w - 30, 30, 92, 'F');
    doc.rect(0, PAGE.h - FOOTER_H - 6, 10, FOOTER_H + 6, 'F');
    tags.end();
  };

  const footer = () => {
    tags.artifact();
    const y = PAGE.h - FOOTER_H + 12;
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.5);
    doc.line(PAGE.margin, y - 10, PAGE.w - PAGE.margin, y - 10);
    tags.end();
    setBody(8, 'normal', GREY);
    text('P', CONFIG.copy.pdf.footerCopyright.replace('{year}', year), PAGE.w / 2, y + 4, { align: 'center' });
    setBody(8.5, 'bold', INK);
    text('P', CONFIG.copy.pdf.footerCta, PAGE.w / 2, y + 17, { align: 'center' });
  };

  const newPage = () => { doc.addPage(); decorate(); return PAGE.margin + 10; };
  const ensure = (y, needed) => (y + needed > bottomLimit ? newPage() : y);

  // --- Page 1 header -------------------------------------------------------
  decorate();
  let y = PAGE.margin;
  if (logo) {
    const h = 34;
    tags.begin('Figure', CONFIG.site.logoAlt);
    doc.addImage(logo.dataUrl, 'PNG', PAGE.margin, y - 8, h * logo.aspect, h);
    tags.end();
    y += 40;
  }

  setHeading(22);
  const titleLines = doc.splitTextToSize(CONFIG.copy.pdf.title.toUpperCase(), contentW - 80);
  text('H1', titleLines, PAGE.margin, y + 16);
  y += 16 + titleLines.length * 26;

  const dateStr = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  const name = (printName || '').trim();
  setBody(11, 'normal', GREY);
  // The name can be in any script (Łukasz, 山田, محمد…), which the PDF's built-in fonts can't
  // draw, so it is rendered by the browser onto a canvas and placed as a crisp image.
  const nameImg = name ? renderTextImage(name, 11, GREY) : null;
  if (nameImg) {
    const maxW = contentW - 180;
    const w = Math.min(nameImg.width, maxW);
    const h = nameImg.height * (w / nameImg.width);
    tags.begin('Figure', name);
    doc.addImage(nameImg.dataUrl, 'PNG', PAGE.margin, y - h * 0.78, w, h);
    tags.end();
    text('P', `·  ${dateStr}`, PAGE.margin + w + 8, y);
  } else {
    // Fallback if canvas is unavailable: keep only characters the built-in font can draw.
    const safe = name.normalize('NFKD').replace(/[^\x20-\x7E\xA0-\xFF]/g, '').trim();
    text('P', safe ? `${safe}  ·  ${dateStr}` : dateStr, PAGE.margin, y);
  }
  y += 18;

  // --- Scores panel + radar ------------------------------------------------
  tags.artifact();
  const panelTop = y;
  const panelW = 218;
  const panelH = 196;
  doc.setFillColor(...MINT);
  doc.roundedRect(PAGE.margin, panelTop, panelW, panelH, 10, 10, 'F');
  tags.end();
  setHeading(12);
  text('H2', CONFIG.copy.pdf.scoresHeading.toUpperCase(), PAGE.margin + 18, panelTop + 30);
  let rowY = panelTop + 56;
  pillars.forEach((p) => {
    setBody(10, 'bold');
    text('P', p.name, PAGE.margin + 18, rowY);
    setHeading(14);
    text('P', `${results.scores[p.slug]}/25`, PAGE.margin + panelW - 18, rowY, { align: 'right' });
    rowY += 28;
  });

  tags.artifact(); // The preceding score list contains the same data.
  // Radar (vector), to the right of the panel.
  const cx = PAGE.margin + panelW + (contentW - panelW) / 2 + 4;
  const cy = panelTop + panelH / 2 + 6;
  const r = 78;
  const n = pillars.length;
  const ring = (value) => pillars.map((_, i) => radarPoint(i, n, value, cx, cy, r));
  const drawPoly = (pts, style) => {
    const deltas = pts.slice(1).map((pt, i) => [pt[0] - pts[i][0], pt[1] - pts[i][1]]);
    doc.lines(deltas, pts[0][0], pts[0][1], [1, 1], style, true);
  };
  doc.setDrawColor(190, 198, 196);
  doc.setLineWidth(0.5);
  GRID_STEPS.forEach((step) => {
    if (step === MAX_SCORE) { doc.setDrawColor(...INK); doc.setLineWidth(0.8); }
    drawPoly(ring(step), 'S');
  });
  doc.setDrawColor(190, 198, 196);
  doc.setLineWidth(0.5);
  ring(MAX_SCORE).forEach(([x, yy]) => doc.line(cx, cy, x, yy));
  const shape = pillars.map((p, i) => radarPoint(i, n, results.scores[p.slug], cx, cy, r));
  doc.setFillColor(...MINT);
  doc.setDrawColor(...INK);
  doc.setLineWidth(1.6);
  drawPoly(shape, 'FD');
  doc.setFillColor(...INK);
  shape.forEach(([x, yy]) => doc.circle(x, yy, 2.2, 'F'));
  setBody(6.5, 'normal', GREY);
  GRID_STEPS.forEach((step) => {
    const [x, yy] = tickPoint(step, n, cx, cy, r);
    doc.text(String(step), x, yy + 2.3, { align: 'center' });
  });
  pillars.forEach((p, i) => {
    const pl = labelPlacement(i, n, cx, cy, r, 9);
    const lines = [...p.chartLabel, `${results.scores[p.slug]}/25`];
    const lh = 9;
    let y0;
    if (pl.vertical === 'above') y0 = pl.y - (lines.length - 1) * lh - 3;
    else if (pl.vertical === 'below') y0 = pl.y + 8;
    else y0 = pl.y - ((lines.length - 1) * lh) / 2 + 2.5;
    lines.forEach((line, k) => {
      setBody(7.5, 'bold', INK);
      doc.text(line, pl.x, y0 + k * lh, { align: pl.anchor === 'middle' ? 'center' : pl.anchor === 'start' ? 'left' : 'right' });
    });
  });

  tags.end();
  y = panelTop + panelH + 18;

  // --- Foundation & growth boxes -----------------------------------------
  const boxW = (contentW - 16) / 2;
  const boxH = 69;
  const box = (x, label, pillarName, filled) => {
    doc.setDrawColor(...INK);
    doc.setLineWidth(1);
    tags.artifact();
    if (filled) { doc.setFillColor(...MINT); doc.roundedRect(x, y, boxW, boxH, 8, 8, 'FD'); } else doc.roundedRect(x, y, boxW, boxH, 8, 8, 'S');
    tags.end();
    setBody(9, 'bold', INK);
    text('H2', label.toUpperCase(), x + 16, y + 22);
    setHeading(14);
    text('P', doc.splitTextToSize(pillarName.toUpperCase(), boxW - 32), x + 16, y + 42);
  };
  box(PAGE.margin, 'My Foundation Pillar', foundation.name, false);
  box(PAGE.margin + boxW + 16, 'My Growth Pillar', growth.name, true);
  y += boxH + 17;

  for (const note of tieNotes(results, CONFIG.copy.results, bySlug)) {
    setBody(10);
    const lines = doc.splitTextToSize(note, contentW);
    y = ensure(y, lines.length * 14);
    text('P', lines, PAGE.margin, y);
    y += lines.length * 14 + 8;
  }

  // --- Growth plan -------------------------------------------------------
  setHeading(14);
  text('H2', 'MY GROWTH PLAN', PAGE.margin, y);
  y += 18;
  setBody(10.5);
  const planLines = doc.splitTextToSize(growth.growthCopy, contentW);
  y = ensure(y, planLines.length * 14);
  text('P', planLines, PAGE.margin, y);
  y += planLines.length * 14 + 4;

  if (results.alsoAttention.length) {
    setBody(10, 'italic', GREY);
    const also = `${CONFIG.copy.results.alsoAttentionLabel} ${results.alsoAttention.map((s) => bySlug[s].name).join(', ')}`;
    const alsoLines = doc.splitTextToSize(also, contentW);
    y = ensure(y, alsoLines.length * 13);
    text('P', alsoLines, PAGE.margin, y + 6);
    y += alsoLines.length * 13 + 8;
  }

  y += 6;
  y = ensure(y, 40);
  setHeading(12);
  text('H2', CONFIG.copy.results.trainingsHeading.toUpperCase(), PAGE.margin, y);
  y += 20;

  growth.trainings.forEach((t, i) => {
    setBody(11, 'bold');
    const titleLines2 = doc.splitTextToSize(t.title, contentW - 34);
    setBody(9.5, 'normal', GREY);
    const speakerLines = doc.splitTextToSize(t.speakers.map((id) => SPEAKERS[id].name).join(' and '), contentW - 34);
    const blockH = titleLines2.length * 14 + speakerLines.length * 13 + 12;
    y = ensure(y, blockH);
    doc.setFillColor(...MINT);
    tags.artifact();
    doc.circle(PAGE.margin + 10, y - 4, 10, 'F');
    setHeading(10);
    doc.text(String(i + 1), PAGE.margin + 10, y - 0.5, { align: 'center' });
    tags.end();
    setBody(11, 'bold');
    text('H3', titleLines2, PAGE.margin + 30, y);
    const ty = y + titleLines2.length * 14 - 1;
    setBody(9.5, 'normal', GREY);
    text('P', speakerLines, PAGE.margin + 30, ty);
    y = ty + speakerLines.length * 13 + 8;
  });

  // Footer on every page.
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) { doc.setPage(p); footer(); }

  const filename = CONFIG.copy.pdf.filename;
  try {
    doc.save(filename);
  } catch (e) {
    // Fallback for browsers that refuse the download attribute.
    window.location.href = doc.output('bloburl');
  }
}
