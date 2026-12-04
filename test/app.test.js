// End-to-end tests against the local mock Claude endpoint (no real API calls, no analytics).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startMock } from "../dev/mock-anthropic.js";

let mock, server, base;
before(async () => {
  mock = await startMock(4198);
  process.env.ANTHROPIC_BASE_URL = "http://127.0.0.1:4198";
  process.env.ANTHROPIC_API_KEY = "mock-local-not-a-real-key";
  process.env.MOCK_DELAY_MS = "0";
  process.env.MODE = "ai"; // this file tests the AI interview; test/quiz.test.js covers quiz mode
  process.env.PORT = "4397";
  process.env.SESSIONS_PER_IP_PER_HOUR = "50";
  process.env.CIRCLE_TEST_FILE = path.join(os.tmpdir(), `yaru-test-leads-${process.pid}.jsonl`);
  delete process.env.CIRCLE_API_TOKEN; // tests must never reach the real Circle
  ({ server } = await import("../server.js"));
  base = "http://127.0.0.1:4397";
});
after(() => { server.close(); mock.close(); });

const post = (p, b) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })
  .then(async (r) => ({ status: r.status, body: await r.json() }));

const ANSWERS = [
  "ชอบเรื่องสัตว์เลี้ยง เลี้ยงแมว 3 ตัว",
  "ทำงานเป็นพยาบาลมา 8 ปี เพื่อนชอบถามเรื่องสุขภาพ",
  "ประมาณ 5 ชั่วโมงต่อสัปดาห์",
  "หลักพัน ไม่อยากลงทุนเยอะ",
  "คนเลี้ยงหมาแมวในคอนโด",
  "อยากเรียนรู้การใช้ AI และลองทำโปรเจกต์เสริม",
];

async function fullInterview(lang) {
  const s = await post("/api/session", { consent: true, lang });
  assert.equal(s.status, 200);
  let last;
  for (const a of ANSWERS) {
    last = await post("/api/message", { sessionId: s.body.sessionId, text: a });
    assert.equal(last.status, 200, JSON.stringify(last.body));
  }
  return { id: s.body.sessionId, last };
}

test("consent is required to start", async () => {
  const r = await post("/api/session", {});
  assert.equal(r.status, 400);
});

test("full interview returns 5 recommendations, all from the snapshot, no duplicates", async () => {
  const { id, last } = await fullInterview();
  assert.equal(last.body.done, true);
  const r = await post("/api/results", { sessionId: id });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const { IDEA_IDS } = await import("../lib/ideas.js");
  const ids = r.body.recommendations.map((x) => x.id);
  assert.equal(ids.length, 5);
  assert.equal(new Set(ids).size, 5);
  ids.forEach((i) => assert.ok(IDEA_IDS.includes(i), i));
  // request shape sent to Claude
  const req = mock.lastRequest;
  assert.equal(req.model, "claude-opus-5-5");
  assert.equal(req.output_config.format.type, "json_schema");
  assert.deepEqual(req.output_config.format.schema.properties.recommendations.items.properties.id.enum, IDEA_IDS);
  assert.equal(req.fallbacks, "default");
  // results are cached: second call does not hit the model again
  const before = mock.lastRequest;
  const again = await post("/api/results", { sessionId: id });
  assert.deepEqual(again.body, r.body);
  assert.equal(mock.lastRequest, before);
});

test("public results do not leak TAM/SAM or raw sheet stats", async () => {
  const { id } = await fullInterview();
  const r = await post("/api/results", { sessionId: id });
  const s = JSON.stringify(r.body);
  assert.ok(!/TAM|SAM|\$\d|80%/.test(s), s.slice(0, 200));
});

test("validateRanking rejects invented ids, duplicates and copy-rule breaks", async () => {
  const { validateRanking } = await import("../lib/claude.js");
  const ok = { reason: "เหมาะเพราะ…", first_step: "คุยกับ 5 คน" };
  const v = validateRanking({
    summary_th: "x",
    recommendations: [
      { id: "invented-thing", ...ok },
      { id: "vet-bill-audit", ...ok },
      { id: "vet-bill-audit", ...ok },
      { id: "lab-test-decoder", reason: "สร้างรายได้ 50,000 บาทต่อเดือนแน่นอน", first_step: "x" },
      { id: "pet-insurance-decoder", reason: "เป็นต้นแบบที่ดี", first_step: "x" },
      { id: "utility-bill-auditor", reason: "Guaranteed to earn 2000 a month", first_step: "x" },
    ],
  });
  assert.equal(v.ok, false);
  assert.deepEqual(v.recommendations.map((x) => x.id), ["vet-bill-audit"]);
});

test("server retries once when the model returns an id outside the list", async () => {
  const { control } = await import("../dev/mock-anthropic.js");
  const { id } = await fullInterview();
  control.badIdOnce = true;
  const calls = control.rankingCalls;
  const r = await post("/api/results", { sessionId: id });
  assert.equal(r.status, 200);
  assert.equal(control.rankingCalls - calls, 2, "expected one retry");
  assert.equal(r.body.recommendations.length, 5);
  assert.ok(!r.body.recommendations.some((x) => x.id === "invented-idea-not-in-list"));
});

test("message length and empty checks", async () => {
  const s = await post("/api/session", { consent: true });
  const long = await post("/api/message", { sessionId: s.body.sessionId, text: "ก".repeat(600) });
  assert.equal(long.status, 400);
  const empty = await post("/api/message", { sessionId: s.body.sessionId, text: "   " });
  assert.equal(empty.status, 400);
  const bad = await post("/api/message", { sessionId: "nope", text: "hi" });
  assert.equal(bad.status, 404);
});

test("results need at least 3 answers", async () => {
  const s = await post("/api/session", { consent: true });
  await post("/api/message", { sessionId: s.body.sessionId, text: "ชอบทำอาหาร" });
  const r = await post("/api/results", { sessionId: s.body.sessionId });
  assert.equal(r.status, 400);
});

test("refusal is shown as a friendly Thai message and the answer can be resent", async () => {
  const s = await post("/api/session", { consent: true });
  const r = await post("/api/message", { sessionId: s.body.sessionId, text: "MOCK_REFUSE" });
  assert.equal(r.status, 422);
  assert.match(r.body.message_th, /ขออภัย/);
  const ok = await post("/api/message", { sessionId: s.body.sessionId, text: "ชอบเรื่องบ้าน" });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.turn, 1);
});

test("no API key or ad tags are exposed to the browser", async () => {
  const html = await fetch(base + "/").then((r) => r.text());
  const js = await fetch(base + "/app.js").then((r) => r.text());
  const cfg = await fetch(base + "/api/config").then((r) => r.text());
  for (const s of [html, js, cfg]) {
    assert.ok(!/sk-ant|mock-local-not-a-real-key|ANTHROPIC/.test(s));
    assert.ok(!/ttq\.load|gtag\(|_lt\(|fbq\(/.test(s));
  }
});

test("English: opening, questions and results come back in English", async () => {
  const s = await post("/api/session", { consent: true, lang: "en" });
  assert.equal(s.body.lang, "en");
  assert.match(s.body.reply, /^Hi/);
  const m = await post("/api/message", { sessionId: s.body.sessionId, text: "I like pets" });
  assert.match(m.body.reply, /work/);
  for (const a of ["nurse", "5 hours", "a little", "pet owners", "learn AI"]) await post("/api/message", { sessionId: s.body.sessionId, text: a });
  const r = await post("/api/results", { sessionId: s.body.sessionId });
  assert.equal(r.body.lang, "en");
  assert.match(r.body.summary, /Summary/);
  assert.ok(r.body.recommendations.every((x) => x.summary_en && x.summary_th));
});

test("switching language on results keeps the same 5 ideas, in the same order", async () => {
  const { id } = await fullInterview("th");
  const th = await post("/api/results", { sessionId: id });
  const en = await post("/api/results", { sessionId: id, lang: "en" });
  assert.equal(en.status, 200);
  assert.equal(en.body.lang, "en");
  assert.deepEqual(en.body.recommendations.map((x) => x.id), th.body.recommendations.map((x) => x.id));
  // switching back is served from cache
  const { control } = await import("../dev/mock-anthropic.js");
  const calls = control.rankingCalls;
  const back = await post("/api/results", { sessionId: id, lang: "th" });
  assert.deepEqual(back.body, th.body);
  assert.equal(control.rankingCalls, calls);
});

test("switching language mid-interview changes the next reply's language; errors carry both languages", async () => {
  const s = await post("/api/session", { consent: true, lang: "th" });
  const a = await post("/api/message", { sessionId: s.body.sessionId, text: "ชอบแมว", lang: "en" });
  assert.match(a.body.reply, /work/);
  const e = await post("/api/message", { sessionId: s.body.sessionId, text: "" });
  assert.ok(e.body.message_th && e.body.message_en);
  const bad = await post("/api/session", { consent: true, lang: "fr" });
  assert.equal(bad.body.lang, "th");
});

test("every idea has Thai and English display text", async () => {
  const { IDEAS } = await import("../lib/ideas.js");
  for (const i of IDEAS) assert.ok(i.title_th && i.summary_th && i.summary_en, i.id);
});

test("currency: Thai results must use THB, English results must use USD; costs allowed, earnings blocked", async () => {
  const { validateRanking } = await import("../lib/claude.js");
  const mk = (reason) => ({ summary: "s", recommendations: [{ id: "vet-bill-audit", reason, first_step: "x" }] });
  assert.equal(validateRanking(mk("ลองทำหน้าเว็บง่ายๆ งบไม่เกิน 500 บาท"), 1, "th").ok, true);
  assert.equal(validateRanking(mk("ลองทำหน้าเว็บ งบไม่เกิน $20"), 1, "th").ok, false);
  assert.equal(validateRanking(mk("Build a simple page for under US$20"), 1, "en").ok, true);
  assert.equal(validateRanking(mk("Build a simple page for under 500 baht"), 1, "en").ok, false);
  assert.equal(validateRanking(mk("Could bring revenue of US$2,000 a month"), 1, "en").ok, false);
  assert.equal(validateRanking(mk("มีรายได้ 20,000 บาทต่อเดือน"), 1, "th").ok, false);
});

test("mock budget question uses THB in Thai and USD in English", async () => {
  for (const [lang, re] of [["th", /บาท/], ["en", /US\$/]]) {
    const s = await post("/api/session", { consent: true, lang });
    let last;
    for (const a of ["x1", "x2", "x3"]) last = await post("/api/message", { sessionId: s.body.sessionId, text: a });
    assert.match(last.body.reply, re);
  }
});

test("PDF download is gated by a valid email + required consent, and records one test lead", async () => {
  const { id } = await fullInterview();
  const none = await post("/api/lead", { sessionId: id, email: "a@b.co", consent: true });
  assert.equal(none.status, 400); // no results yet
  await post("/api/results", { sessionId: id });
  assert.equal((await post("/api/lead", { sessionId: id, name: "Nok", email: "not-an-email", consent: true })).status, 400);
  const noName = await post("/api/lead", { sessionId: id, name: "   ", email: "a@b.co", consent: true });
  assert.equal(noName.status, 400);
  assert.equal(noName.body.error, "no_name");
  const noConsent = await post("/api/lead", { sessionId: id, name: "Nok", email: "a@b.co" });
  assert.equal(noConsent.status, 400);
  assert.ok(noConsent.body.message_th && noConsent.body.message_en);
  assert.equal((await post("/api/lead", { sessionId: id, name: "Nok", email: "a@b.co", consent: true, website: "spam" })).status, 400);

  const file = process.env.CIRCLE_TEST_FILE;
  const countLeads = () => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").trim().split("\n").filter(Boolean).length : 0);
  const before = countLeads();
  const get = (b) => fetch(base + "/api/lead", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
  const r = await get({ sessionId: id, email: " Person@Example.com ", name: "Nok", consent: true });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "application/pdf");
  assert.match(r.headers.get("content-disposition"), /attachment; filename="yaru-ai-side-hustle-ideas-th\.pdf"/);
  assert.equal(Buffer.from(await r.arrayBuffer()).subarray(0, 5).toString(), "%PDF-");
  await new Promise((res) => setTimeout(res, 50));
  assert.equal(countLeads(), before + 1);
  const lead = JSON.parse(fs.readFileSync(file, "utf8").trim().split("\n").pop());
  assert.equal(lead.email, "person@example.com");
  assert.equal(lead.name, "Nok");
  assert.equal(lead.ideas.length, 5);
  assert.match(lead.consent_text, /อีเมล/);

  // A second download in the same session (e.g. English) needs no form and adds no new lead.
  const en = await get({ sessionId: id, lang: "en" });
  assert.equal(en.status, 200);
  await new Promise((res) => setTimeout(res, 50));
  assert.equal(countLeads(), before + 1);
});

test("PDF line wrapping never splits a Thai word and every line fits", async () => {
  const PDFDocument = (await import("pdfkit")).default;
  const { wrapLines } = await import("../lib/pdf.js");
  const doc = new PDFDocument();
  doc.font(fileURLToPath(new URL("../public/fonts/SukhumvitSet-Text.ttf", import.meta.url))).fontSize(10);
  const text = "คุณบอกว่าชอบคุยกับคนและมีเพื่อนที่ทำร้านอาหารหลายคน ไอเดียนี้ใช้ทักษะนั้นได้ตรงๆ และทดลองได้ในเวลาว่างช่วงเย็นของวันธรรมดา";
  const lines = wrapLines(doc, text, 150);
  assert.ok(lines.length > 2);
  assert.equal(lines.join("").replace(/\s/g, ""), text.replace(/\s/g, ""));
  lines.forEach((l) => assert.ok(doc.widthOfString(l) <= 150.01, l));
  const words = new Set([...new Intl.Segmenter("th", { granularity: "word" }).segment(text)].map((x) => x.index));
  let pos = 0;
  for (const l of lines.slice(0, -1)) { pos = text.indexOf(l.trim(), pos) + l.trim().length; assert.ok(words.has(pos) || text[pos] === " ", `break at ${pos}`); }
});
