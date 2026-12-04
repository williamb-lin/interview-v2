// Yaru AI interview page - DRAFT, not live. Separate from start.yaru.ai.
import express from "express";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { interviewTurn, rankIdeas, AIError, MODEL } from "./lib/claude.js";
import { OPENING, CLOSING, normLang } from "./lib/prompts.js";
import { getIdea, publicIdea, SNAPSHOT_META } from "./lib/ideas.js";
import { buildResultsPdf } from "./lib/pdf.js";
import { QUESTIONS, OPENING as QUIZ_OPENING, cleanAnswers, quizResults } from "./lib/quiz.js";
import { addLeadInBackground, CIRCLE_TEST_MODE } from "./lib/circle.js";
import {
  LIMITS, allow, budgetExceeded, sessionCapReached, countSession, usageSnapshot,
} from "./lib/limits.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 4310);
// Optional link to the workshop page at the end (decision pending). Empty = no link.
const WORKSHOP_URL = process.env.WORKSHOP_URL || "";
const PREVIEW_BANNER = process.env.PREVIEW_BANNER || "";
// MODE=quiz (default): tap-to-answer quiz, no AI calls, costs nothing per visitor.
// MODE=ai: the Claude interview (needs ANTHROPIC_API_KEY, ~US$0.15-0.30 per interview).
const MODE = process.env.MODE === "ai" ? "ai" : "quiz";

if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || 1);
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set({
    "Content-Security-Policy":
      "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    // Kept out of search engines unless ALLOW_INDEXING=1 (decide at launch).
    ...(process.env.ALLOW_INDEXING === "1" ? {} : { "X-Robots-Tag": "noindex" }),
  });
  next();
});
app.use(express.json({ limit: "8kb" }));
app.use(express.static(path.join(here, "public"), {
  extensions: ["html"],
  // html/css/js revalidate every load (ETag) so a deploy is never masked by a stale cache.
  setHeaders: (res, file) => res.set("Cache-Control", /\.(html|css|js)$/.test(file) ? "no-cache" : "public, max-age=86400"),
}));

// --- sessions (memory only; nothing is written to disk or a database) ---
const sessions = new Map();
setInterval(() => {
  const now = Date.now();
  for (const [id, s] of sessions) if (now - s.updated > LIMITS.sessionTtlMs) sessions.delete(id);
}, 60_000).unref();

const ip = (req) => req.ip || req.socket.remoteAddress || "unknown";
const userTurns = (s) => s.transcript.filter((t) => t.role === "user").length;

// Every error carries both languages; the browser shows the one the visitor picked.
const MSG = {
  busy: ["ตอนนี้มีผู้ใช้งานจำนวนมาก กรุณาลองใหม่อีกครั้งในอีกสักครู่", "We're very busy right now. Please try again in a moment."],
  rate: ["คุณส่งข้อความถี่เกินไป กรุณารอสักครู่แล้วลองใหม่", "You're sending messages too quickly. Please wait a moment and try again."],
  closed: ["วันนี้ระบบสัมภาษณ์รับผู้ใช้ครบแล้ว กรุณากลับมาใหม่พรุ่งนี้", "The interview is full for today. Please come back tomorrow."],
  expired: ["เซสชันหมดเวลาแล้ว กรุณาเริ่มใหม่อีกครั้ง", "Your session has expired. Please start again."],
  long: [`ข้อความยาวเกินไป (ไม่เกิน ${LIMITS.maxMessageChars} ตัวอักษร)`, `That message is too long (max ${LIMITS.maxMessageChars} characters).`],
  empty: ["กรุณาพิมพ์คำตอบก่อนส่ง", "Please type an answer first."],
  ai: ["ขออภัย ระบบ AI ขัดข้องชั่วคราว กรุณาลองส่งอีกครั้ง", "Sorry, the AI is having a problem. Please try sending again."],
  refusal: ["ขออภัย ผมตอบคำถามนี้ไม่ได้ ลองเล่าเกี่ยวกับตัวคุณในมุมอื่นดูนะครับ", "Sorry, I can't respond to that. Could you tell me about yourself in a different way?"],
  few: [`ขอข้อมูลอีกนิดนะครับ ตอบอย่างน้อย ${LIMITS.minTurnsForResults} ข้อก่อนดูผล`, `Please answer at least ${LIMITS.minTurnsForResults} questions before seeing results.`],
  consent: ["กรุณายอมรับเงื่อนไขก่อนเริ่ม", "Please accept the consent statement to start."],
  pending: ["กำลังประมวลผลข้อความก่อนหน้าอยู่", "Still working on your previous message."],
  notfound: ["ไม่พบ", "Not found"],
  email: ["กรุณาใส่อีเมลให้ถูกต้อง", "Please enter a valid email address."],
  name: ["กรุณาใส่ชื่อของคุณ", "Please enter your name."],
  emailConsent: ["กรุณาติ๊กยินยอมรับอีเมลจาก Yaru ก่อนดาวน์โหลด", "Please tick the box to agree to emails from Yaru before downloading."],
  noresults: ["ยังไม่มีผลลัพธ์ให้ดาวน์โหลด", "There are no results to download yet."],
  pdf: ["สร้างไฟล์ PDF ไม่สำเร็จ กรุณาลองอีกครั้ง", "Couldn't create the PDF. Please try again."],
};
function fail(res, status, key, code = key) {
  const [th, en] = MSG[key];
  return res.status(status).json({ error: code, message_th: th, message_en: en });
}

function aiFail(res, err) {
  console.error("[ai]", err.code || "", err.message);
  if (err instanceof AIError && err.code === "refusal") return fail(res, 422, "refusal");
  if (err instanceof AIError && err.code === "busy") return fail(res, 503, "busy");
  return fail(res, 502, "ai", "ai_error");
}

app.get("/healthz", (req, res) =>
  res.json({ ok: true, model: MODEL, ideas: SNAPSHOT_META.count, snapshot: SNAPSHOT_META.snapshot_date, sessions: sessions.size, today: usageSnapshot() })
);

app.get("/api/config", (req, res) =>
  res.json({
    maxUserTurns: LIMITS.maxUserTurns,
    minTurnsForResults: LIMITS.minTurnsForResults,
    maxMessageChars: LIMITS.maxMessageChars,
    ideasCount: SNAPSHOT_META.count,
    workshopUrl: WORKSHOP_URL || null,
    previewBanner: PREVIEW_BANNER || null,
    emailConsent: EMAIL_CONSENT,
    mode: MODE,
    quiz: MODE === "quiz" ? { opening: QUIZ_OPENING, questions: QUESTIONS } : null,
  })
);

// Quiz mode: the browser sends all answers at once; results are computed here (no AI) for both
// languages, then the normal /api/results and /api/lead endpoints serve them from the session.
app.post("/api/quiz", (req, res) => {
  if (MODE !== "quiz") return fail(res, 404, "notfound", "not_found");
  if (!allow("q:" + ip(req), LIMITS.sessionsPerIpPerHour * 5)) return fail(res, 429, "rate");
  if (sessions.size >= LIMITS.maxSessions) return fail(res, 503, "busy");
  const answers = cleanAnswers(req.body?.answers);
  if (!answers) return fail(res, 400, "few", "bad_answers");
  const lang = normLang(req.body?.lang);
  const id = crypto.randomBytes(16).toString("hex");
  const results = quizResults(answers);
  sessions.set(id, { lang, transcript: [], done: true, results, busy: false, updated: Date.now(), answers });
  res.json({ sessionId: id, ...results[lang] });
});

app.post("/api/session", (req, res) => {
  if (MODE !== "ai") return fail(res, 404, "notfound", "not_found");
  if (req.body?.consent !== true) return fail(res, 400, "consent");
  if (budgetExceeded() || sessionCapReached()) return fail(res, 503, "closed");
  if (!allow("s:" + ip(req), LIMITS.sessionsPerIpPerHour)) return fail(res, 429, "rate");
  if (sessions.size >= LIMITS.maxSessions) return fail(res, 503, "busy");
  const lang = normLang(req.body?.lang);
  const id = crypto.randomBytes(16).toString("hex");
  const s = { lang, transcript: [{ role: "assistant", text: OPENING[lang] }], done: false, results: {}, busy: false, updated: Date.now() };
  sessions.set(id, s);
  countSession();
  res.json({ sessionId: id, reply: OPENING[lang], turn: 0, lang });
});

function getSession(req, res) {
  const id = String(req.body?.sessionId || "");
  const s = /^[0-9a-f]{32}$/.test(id) && sessions.get(id);
  if (!s) { fail(res, 404, "expired"); return null; }
  if (s.busy) { fail(res, 409, "pending", "busy"); return null; }
  // The visitor may switch TH/EN at any point; later replies follow the latest choice.
  if (req.body?.lang) s.lang = normLang(req.body.lang);
  return s;
}

app.post("/api/message", async (req, res) => {
  const s = getSession(req, res);
  if (!s) return;
  if (!allow("m:" + ip(req), LIMITS.messagesPerIpPerHour)) return fail(res, 429, "rate");
  if (budgetExceeded()) return fail(res, 503, "closed");
  if (s.done) return res.json({ reply: null, done: true, turn: userTurns(s) });
  const text = String(req.body?.text ?? "").replace(/\s+/g, " ").trim();
  if (!text) return fail(res, 400, "empty");
  if (text.length > LIMITS.maxMessageChars) return fail(res, 400, "long", "too_long");

  s.busy = true;
  s.updated = Date.now();
  s.transcript.push({ role: "user", text });
  try {
    const turn = userTurns(s);
    if (turn >= LIMITS.maxUserTurns) {
      // Hard cap: stop asking, go to results. No API call needed for the closing line.
      const reply = CLOSING[s.lang];
      s.transcript.push({ role: "assistant", text: reply });
      s.done = true;
      return res.json({ reply, done: true, turn });
    }
    const out = await interviewTurn(s.transcript, s.lang);
    s.transcript.push({ role: "assistant", text: out.reply });
    s.done = out.done && turn >= LIMITS.minTurnsForResults;
    res.json({ reply: out.reply, done: s.done, turn });
  } catch (err) {
    s.transcript.pop(); // let the visitor resend the same answer
    aiFail(res, err);
  } finally {
    s.busy = false;
  }
});

// Results are cached per language: switching TH/EN on the results page costs at most one more ranking call.
app.post("/api/results", async (req, res) => {
  const s = getSession(req, res);
  if (!s) return;
  const lang = s.lang;
  if (s.results[lang]) return res.json(s.results[lang]);
  if (userTurns(s) < LIMITS.minTurnsForResults) return fail(res, 400, "few", "too_few");
  if (!allow("r:" + ip(req), 10)) return fail(res, 429, "rate");
  if (budgetExceeded()) return fail(res, 503, "closed");
  s.busy = true;
  s.done = true;
  s.updated = Date.now();
  try {
    const other = s.results[lang === "th" ? "en" : "th"];
    const r = await rankIdeas(s.transcript, lang, other ? other.recommendations.map((x) => x.id) : null);
    s.results[lang] = {
      lang,
      summary: r.summary,
      recommendations: r.recommendations.map((x, i) => ({
        rank: i + 1, ...publicIdea(getIdea(x.id)), reason: x.reason, first_step: x.first_step,
      })),
      snapshot_date: SNAPSHOT_META.snapshot_date,
    };
    res.json(s.results[lang]);
  } catch (err) {
    aiFail(res, err);
  } finally {
    s.busy = false;
  }
});

// Email gate for the PDF. The exact consent wording the visitor saw is stored with the lead.
export const EMAIL_CONSENT = {
  th: "ฉันยินยอมให้ Yaru ส่งอีเมลถึงฉันเกี่ยวกับเวิร์กช็อป ข่าวสาร และไอเดีย AI Side Hustle (ยกเลิกรับได้ทุกเมื่อ) และยอมรับนโยบายความเป็นส่วนตัว",
  en: "I agree that Yaru may email me about workshops, news and AI side hustle ideas (unsubscribe any time), and I accept the privacy policy.",
};
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

app.post("/api/lead", async (req, res) => {
  const s = getSession(req, res);
  if (!s) return;
  const results = s.results[s.lang] || Object.values(s.results)[0];
  if (!results) return fail(res, 400, "noresults", "no_results");
  if (String(req.body?.website || "")) return fail(res, 400, "email", "invalid"); // honeypot: bots fill hidden fields
  const email = String(req.body?.email || "").trim().toLowerCase();
  const name = String(req.body?.name || "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!s.lead) {
    if (!name) return fail(res, 400, "name", "no_name");
    if (email.length > 254 || !EMAIL_RE.test(email)) return fail(res, 400, "email", "bad_email");
    if (req.body?.consent !== true) return fail(res, 400, "emailConsent", "consent");
    if (!allow("l:" + ip(req), LIMITS.leadsPerIpPerHour)) return fail(res, 429, "rate");
    s.lead = { email, name };
    addLeadInBackground({
      email, name, lang: results.lang,
      ideas: results.recommendations.map((x) => x.id),
      consent_text: EMAIL_CONSENT[results.lang],
      source: "ai-interview",
      utm: String(req.body?.utm || "").slice(0, 300),
    });
  } else if (!allow("d:" + ip(req), 30)) return fail(res, 429, "rate");
  // Later downloads in the same session (e.g. after switching TH/EN) skip the form and Circle.
  try {
    const pdf = await buildResultsPdf(results);
    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="yaru-ai-side-hustle-ideas-${results.lang}.pdf"`,
      "Cache-Control": "no-store",
    });
    res.send(pdf);
  } catch (err) {
    console.error("[pdf]", err.message);
    fail(res, 500, "pdf", "pdf_error");
  }
});

app.use("/api", (req, res) => fail(res, 404, "notfound", "not_found"));

// Production safety: refuse to start live without the real keys, so visitors never hit a dead AI
// and no email is silently written to a throwaway file instead of Circle.
const IS_PROD = process.env.NODE_ENV === "production" || process.env.REPLIT_DEPLOYMENT === "1";
if (IS_PROD) {
  const missing = [];
  if (MODE === "ai" && !process.env.ANTHROPIC_API_KEY) missing.push("ANTHROPIC_API_KEY");
  if (MODE === "ai" && process.env.ANTHROPIC_BASE_URL) missing.push("ANTHROPIC_BASE_URL must NOT be set in production (it points at the mock)");
  if (CIRCLE_TEST_MODE) missing.push("CIRCLE_API_TOKEN");
  if (!Number(process.env.CIRCLE_TAG_ID)) missing.push("CIRCLE_TAG_ID");
  if (PREVIEW_BANNER) missing.push("PREVIEW_BANNER must not be set in production");
  if (missing.length) {
    console.error("REFUSING TO START IN PRODUCTION. Fix these Replit Secrets:\n - " + missing.join("\n - "));
    process.exit(1);
  }
} else if (MODE === "ai" && !process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_BASE_URL) {
  console.warn("WARNING: ANTHROPIC_API_KEY is not set. Set it as an env var / Replit Secret (never in code).");
}
if (CIRCLE_TEST_MODE) console.warn("Circle: TEST MODE (no CIRCLE_API_TOKEN) - emails are written to dev/test-leads.jsonl, nothing is sent to Circle.");
export const server = app.listen(PORT, () => console.log(`interview-v2 on http://localhost:${PORT} (mode ${MODE}${MODE === "ai" ? ", model " + MODEL : ", no AI calls"})`));
export default app;
