// LOCAL TEST DOUBLE for the Claude Messages API - NOT Claude. Used only for click-through
// previews and automated tests when no ANTHROPIC_API_KEY is available. It speaks the
// /v1/messages wire format so the real server code path (SDK, schema, validation) runs.
// Interview questions are scripted; ranking is a naive keyword score over the snapshot.
import http from "node:http";
import { IDEAS } from "../lib/ideas.js";

const QUESTIONS = [
  "ขอบคุณครับ ฟังดูน่าสนใจ 😊 แล้วงานที่ทำอยู่หรือประสบการณ์ที่ผ่านมาของคุณคืออะไรครับ? มีเรื่องไหนที่คนรอบตัวชอบมาขอให้ช่วยบ้าง?",
  "เยี่ยมเลยครับ ต่อไป: ต่อสัปดาห์คุณมีเวลาให้โปรเจกต์นี้ได้ประมาณกี่ชั่วโมงครับ? (เช่น 2–3 ชม. / 5–10 ชม. / มากกว่า 10 ชม.)",
  "รับทราบครับ แล้วงบที่สบายใจจะลงทุนช่วงเริ่มต้นประมาณเท่าไหร่ครับ? (เช่น ไม่อยากลงทุนเลย / ไม่เกิน 5,000 บาท / 5,000–20,000 บาท / มากกว่า 20,000 บาท)",
  "โอเคครับ คุณรู้จักหรืออยากช่วยคนกลุ่มไหนเป็นพิเศษครับ? (เช่น พ่อแม่มือใหม่ เจ้าของร้านเล็กๆ ฟรีแลนซ์ ผู้สูงอายุ)",
  "ข้อสุดท้ายครับ: คุณหวังอะไรจากการเริ่มไอเดียนี้มากที่สุด? (เช่น อยากเรียนรู้การใช้ AI / ทำเป็นโปรเจกต์เสริม / สร้างเป็นธุรกิจจริงจัง / ช่วยชุมชน)",
];
const QUESTIONS_EN = [
  "Thanks, that sounds interesting 😊 What do you do for work, or what experience do you have? Is there anything people often ask you for help with?",
  "Great. Next: roughly how many hours a week could you spend on a project like this? (e.g. 2–3 h / 5–10 h / more than 10 h)",
  "Got it. How much would you be comfortable investing to get started? (e.g. nothing / under US$150 / US$150–600 / more than US$600)",
  "OK. Which group of people do you know well or want to help? (e.g. new parents, small shop owners, freelancers, older people)",
  "Last one: what do you most hope to get out of this? (e.g. learn to use AI / a side project / a real business / help a community)",
];
const CLOSING = { th: "ขอบคุณมากครับ ได้ข้อมูลครบแล้ว กำลังเลือกไอเดียที่เหมาะกับคุณ…", en: "Thank you, that's everything I need. Picking the ideas that suit you…" };

// Thai/English keyword -> words to look for in idea fields.
const MAP = [
  [/สุขภาพ|หมอ|พยาบาล|โรงพยาบาล|ยา|health|nurse|clinic/i, ["health", "medical", "lab", "surgery", "chronic"]],
  [/สัตว์|หมา|แมว|pets?\b|dogs?\b|cats?\b|vet/i, ["pet", "vet"]],
  [/บ้าน|คอนโด|อสังหา|เช่า|real estate|home|rent|condo/i, ["home", "real estate", "lease", "tenant", "rent", "hoa", "housing"]],
  [/กฎหมาย|ทนาย|สัญญา|law|legal|contract/i, ["legal", "contract", "lease", "rights", "law"]],
  [/การเงิน|บัญชี|ภาษี|หนี้|ลงทุน|finance|account|tax|debt/i, ["tax", "debt", "financial", "credit", "loan", "insurance"]],
  [/ลูก|เด็ก|พ่อแม่|แม่|ครู|โรงเรียน|parent|kid|child|school|teacher/i, ["parent", "child", "school", "daycare", "college", "education", "mom", "camp"]],
  [/ร้านอาหาร|อาหาร|คาเฟ่|restaurant|food|cafe/i, ["restaurant", "pos", "wholesale"]],
  [/ฟรีแลนซ์|freelance|รับจ้าง/i, ["freelance", "gig", "consult"]],
  [/คอนเทนต์|ครีเอเตอร์|tiktok|youtube|influencer|creator|โซเชียล/i, ["creator", "influencer", "brand"]],
  [/ผู้สูงอายุ|พ่อแม่แก่|เกษียณ|elder|senior|retire/i, ["elder", "senior", "retire", "nursing"]],
  [/เที่ยว|ท่องเที่ยว|travel|trip|เดินทาง/i, ["travel", "airline", "cruise", "expat"]],
  [/รถ|car|ช่าง|mechanic/i, ["car", "auto"]],
  [/hr|เงินเดือน|สมัครงาน|เปลี่ยนงาน|career|salary|job/i, ["salary", "career", "employment", "severance", "dismissal", "apprentice"]],
  [/ประกัน|insurance/i, ["insurance", "claim"]],
  [/ธุรกิจ|sme|ร้าน|ค้าขาย|business|shop|retail/i, ["small business", "retail", "b2b", "vendor", "franchise"]],
  [/ชุมชน|เหงา|หาเพื่อน|community|lonely/i, ["loneliness", "community", "connect", "friend"]],
];

function rank(lines) {
  const wants = lines.flatMap((line, n) => {
    const w = MAP.filter(([re]) => re.test(line)).flatMap(([, ws]) => ws);
    return n < 2 ? [...w, ...w] : w; // interests + skills count double
  });
  const scored = IDEAS.map((idea, i) => {
    const hay = `${idea.title} ${idea.description} ${idea.target_audience} ${idea.category} ${idea.subcategory}`.toLowerCase();
    // whole-word matches only, earlier interview answers (interests, skills) weigh more
    const score = wants.reduce((s, w) => s + (new RegExp("\\b" + w + "s?\\b", "i").test(hay) ? 1 : 0), 0);
    return { idea, score, i };
  });
  scored.sort((a, b) => b.score - a.score || a.i - b.i);
  return scored.slice(0, 5).map(({ idea }) => idea);
}

function lastVisitorLines(text) {
  return [...text.matchAll(/Visitor: (.+)/g)].map((m) => m[1]);
}

export const control = { badIdOnce: process.env.MOCK_BAD_ID_ONCE === "1", rankingCalls: 0 };

export function handle(body) {
  const schemaProps = body?.output_config?.format?.schema?.properties || {};
  const isRanking = "recommendations" in schemaProps;
  let payload;
  if (!isRanking) {
    const en = /chose ENGLISH/.test(JSON.stringify(body.system || ""));
    const Q = en ? QUESTIONS_EN : QUESTIONS;
    const users = body.messages.filter((m) => m.role === "user").length - 1; // minus the page-open stub
    const last = String(body.messages.at(-1)?.content || "");
    if (/MOCK_REFUSE/.test(last)) return { refusal: true };
    if (/ดูผล|results/i.test(last) || users > Q.length) payload = { reply: CLOSING[en ? "en" : "th"], done: true };
    else payload = { reply: Q[users - 1], done: false };
  } else {
    control.rankingCalls++;
    const t = String(body.messages[0].content);
    const en = /Output language: English/.test(t);
    const lines = lastVisitorLines(t);
    const fixed = t.match(/Return exactly these ids in this order and only write the text: (.+)/);
    const picks = fixed ? fixed[1].split(", ").map((id) => IDEAS.find((i) => i.id === id)) : rank(lines);
    const quote = (lines[0] || "").slice(0, 50);
    const recs = picks.map((idea) => ({
      id: idea.id,
      reason: en
        ? `[MOCK] The test double matched keywords from your answers, e.g. "${quote}", to the ${idea.subcategory} category (real Claude writes a more personal reason).`
        : `[MOCK] ตัวจำลองจับคำสำคัญจากคำตอบของคุณ เช่น “${quote}” ได้ตรงกับหมวด ${idea.subcategory} (Claude จริงจะเขียนเหตุผลเฉพาะตัวกว่านี้)`,
      first_step: en
        ? "[MOCK] Talk to 5 people in your target group: how often does this problem happen, and how do they handle it today?"
        : "[MOCK] คุยกับคนในกลุ่มเป้าหมาย 5 คน ถามว่าปัญหานี้เกิดบ่อยแค่ไหน และตอนนี้แก้อย่างไร",
    }));
    if (control.badIdOnce) { control.badIdOnce = false; recs[0] = { ...recs[0], id: "invented-idea-not-in-list" }; }
    payload = {
      summary: en
        ? `[MOCK] Summary of your ${lines.length} answers (this text comes from the test double, not Claude).`
        : `[MOCK] สรุปจากคำตอบ ${lines.length} ข้อของคุณ (ข้อความนี้มาจากตัวจำลอง ไม่ใช่ Claude)`,
      recommendations: recs,
    };
  }
  return { payload };
}

export function startMock(port = 4199) {
  const srv = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      if (req.method !== "POST" || !req.url.startsWith("/v1/messages")) {
        res.writeHead(404, { "content-type": "application/json" });
        return res.end(JSON.stringify({ type: "error", error: { type: "not_found_error", message: "mock" } }));
      }
      const body = JSON.parse(raw || "{}");
      srv.lastRequest = body;
      const r = handle(body);
      const msg = {
        id: "msg_mock_" + Date.now(), type: "message", role: "assistant", model: body.model,
        content: r.refusal ? [] : [{ type: "text", text: JSON.stringify(r.payload) }],
        stop_reason: r.refusal ? "refusal" : "end_turn", stop_sequence: null,
        usage: { input_tokens: 1200, output_tokens: 300, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
      };
      setTimeout(() => {
        res.writeHead(200, { "content-type": "application/json", "request-id": "req_mock" });
        res.end(JSON.stringify(msg));
      }, Number(process.env.MOCK_DELAY_MS || 400));
    });
  });
  return new Promise((ok) => srv.listen(port, () => ok(srv)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startMock(Number(process.env.MOCK_PORT || 4199)).then(() => console.log("mock Claude API on :4199 (NOT Claude)"));
}
