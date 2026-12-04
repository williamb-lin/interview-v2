// Builds the results PDF on the server from the session's cached results (no extra AI call).
// Thai has no spaces between words, so PDFKit's own wrapping would break Thai mid-syllable.
// We wrap lines ourselves at word boundaries from Intl.Segmenter (the font has no
// zero-width-space glyph, so inserting U+200B would print boxes).
import PDFDocument from "pdfkit";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const FONT = {
  bold: path.join(root, "public/fonts/SukhumvitSet-Bold.ttf"),
  text: path.join(root, "public/fonts/SukhumvitSet-Text.ttf"),
  thin: path.join(root, "public/fonts/SukhumvitSet-Thin.ttf"),
};
const LOGO = path.join(root, "public/assets/yaru-logo-red.png");
const RED = "#c62a35", INK = "#23170d", MUTED = "#6b5a49", LINE = "#e2d6c3", CREAM = "#f6f1e7";

const seg = new Intl.Segmenter("th", { granularity: "word" });

/** Split text into lines that fit `width` with the current font/size, breaking only between words. */
export function wrapLines(doc, text, width) {
  const lines = [];
  for (const para of String(text ?? "").split(/\n+/)) {
    let line = "";
    for (const { segment } of seg.segment(para)) {
      const next = line + segment;
      if (!line || doc.widthOfString(next) <= width) { line = next; continue; }
      if (segment.trim() === "") { lines.push(line.trimEnd()); line = ""; continue; }
      lines.push(line.trimEnd());
      line = segment;
      // A single word wider than the line (rare): split by grapheme so marks stay on their letter.
      while (doc.widthOfString(line) > width) {
        let cut = "";
        for (const { segment: g } of new Intl.Segmenter("th", { granularity: "grapheme" }).segment(line)) {
          if (doc.widthOfString(cut + g) > width) break;
          cut += g;
        }
        lines.push(cut);
        line = line.slice(cut.length);
      }
    }
    if (line.trim()) lines.push(line.trimEnd());
  }
  return lines;
}

const GAP = 1.5;
function block(doc, font, size, text, width) {
  doc.font(font).fontSize(size);
  const lines = wrapLines(doc, text, width);
  return { font, size, lines, h: lines.length * (doc.currentLineHeight(true) + GAP) };
}
/** Draw a measured block at (x, y); returns the y after it. */
function draw(doc, b, x, y, color, opts = {}) {
  doc.font(b.font).fontSize(b.size).fillColor(color);
  const lh = doc.currentLineHeight(true) + GAP;
  b.lines.forEach((ln, i) => doc.text(ln, x, y + i * lh, { lineBreak: false, ...opts }));
  return y + b.h;
}

const L = {
  th: {
    title: "5 ไอเดียที่น่าจะเหมาะกับคุณ",
    eyebrow: "ผลการสัมภาษณ์ Yaru AI Interview",
    why: "ทำไมถึงเหมาะกับคุณ",
    step: "ขั้นแรกที่ลองได้สัปดาห์นี้",
    note: (d) => `ไอเดียทั้งหมดมาจากลิสต์ที่ทีม Yaru คัดไว้ (ข้อมูล ณ ${d}) เหตุผลเขียนโดย AI จากคำตอบของคุณ ไอเดียเป็นจุดเริ่มต้นสำหรับการทดลอง ไม่ใช่คำแนะนำทางการเงิน ภาษี หรือกฎหมาย และไม่มีการรับประกันผลลัพธ์ ควรทดสอบกับลูกค้าจริงก่อนตัดสินใจลงทุน`,
    made: (d) => `สร้างเมื่อ ${d}`,
  },
  en: {
    title: "5 side hustle ideas that could suit you",
    eyebrow: "Your Yaru AI Interview results",
    why: "Why it could suit you",
    step: "A first step to try this week",
    note: (d) => `All ideas come from the list curated by the Yaru team (as of ${d}). The reasons were written by AI from your answers. The ideas are a starting point to test, not financial, tax or legal advice, and results are not guaranteed. Test with real customers before you invest.`,
    made: (d) => `Created ${d}`,
  },
};

/** results = the object /api/results returns. Resolves to a PDF Buffer. */
export function buildResultsPdf(results) {
  const lang = results.lang === "en" ? "en" : "th";
  const t = L[lang];
  const doc = new PDFDocument({
    size: "A4", margins: { top: 50, bottom: 50, left: 54, right: 54 },
    info: { Title: t.title, Author: "Yaru", Subject: "Yaru AI Interview" },
  });
  doc.registerFont("B", FONT.bold);
  doc.registerFont("T", FONT.text);
  doc.registerFont("H", FONT.thin);
  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => { doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject); });

  const left = doc.page.margins.left;
  const width = doc.page.width - left - doc.page.margins.right;
  const bottom = () => doc.page.height - doc.page.margins.bottom;

  // Header
  doc.image(LOGO, left, 46, { height: 30 });
  const today = new Date().toISOString().slice(0, 10);
  const made = block(doc, "H", 9, t.made(today), width);
  draw(doc, made, left, 56, MUTED, { width, align: "right" });
  let y = 100;
  y = draw(doc, block(doc, "T", 11, t.eyebrow, width), left, y, RED);
  y = draw(doc, block(doc, "B", 24, t.title, width), left, y + 2, INK);
  if (results.summary) y = draw(doc, block(doc, "T", 11, results.summary, width), left, y + 6, INK);
  y += 16;

  // One card per idea; a card is never split across pages.
  const pad = 13, numW = 32, inner = width - pad * 2 - numW;
  for (const x of results.recommendations) {
    const parts = [
      [block(doc, "B", 13.5, lang === "en" ? x.title : x.title_th || x.title, inner), INK, 0],
      [block(doc, "H", 9, lang === "en" ? x.title_th : x.title, inner), MUTED, 0],
      [block(doc, "T", 10, lang === "en" ? x.summary_en : x.summary_th, inner), INK, 4],
      [block(doc, "B", 9, t.why, inner), RED, 6],
      [block(doc, "T", 10, x.reason, inner), INK, 0],
      [block(doc, "B", 9, t.step, inner), RED, 6],
      [block(doc, "T", 10, x.first_step, inner), INK, 0],
    ];
    const h = parts.reduce((sum, [b, , gap]) => sum + b.h + gap, 0) + pad * 2;
    if (y + h > bottom()) { doc.addPage(); y = doc.page.margins.top; }
    doc.roundedRect(left, y, width, h, 10).fillAndStroke(CREAM, LINE);
    doc.circle(left + pad + 11, y + pad + 11, 11).fill(RED);
    doc.font("B").fontSize(12).fillColor("#ffffff").text(String(x.rank), left + pad, y + pad + 3, { width: 22, align: "center", lineBreak: false });
    let cy = y + pad;
    for (const [b, color, gap] of parts) cy = draw(doc, b, left + pad + numW, cy + gap, color);
    y += h + 10;
  }

  // Footer note
  const note = block(doc, "H", 8.5, t.note(results.snapshot_date || ""), width);
  if (y + note.h + 34 > bottom()) { doc.addPage(); y = doc.page.margins.top; }
  doc.moveTo(left, y + 4).lineTo(left + width, y + 4).strokeColor(LINE).stroke();
  y = draw(doc, note, left, y + 12, MUTED);
  doc.font("B").fontSize(10).fillColor(RED).text("yaru.ai", left, y + 6, { link: "https://yaru.ai", width: 60, lineBreak: false });

  doc.end();
  return done;
}
