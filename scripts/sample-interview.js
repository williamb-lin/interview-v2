// Runs one scripted interview through the real server code and writes a Markdown transcript.
//   Real Claude:  node --env-file=.env scripts/sample-interview.js     (needs ANTHROPIC_API_KEY; costs ~US$0.10-0.30)
//   Mock (free):  node scripts/sample-interview.js --mock               (scripted test double, NOT Claude)
//   Add --en for an English interview (the Thai persona answers are still used as visitor input).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const mock = process.argv.includes("--mock");
if (mock) {
  const { startMock } = await import("../dev/mock-anthropic.js");
  process.env.MOCK_DELAY_MS = "0";
  const srv = await startMock(4197);
  srv.unref();
  process.env.ANTHROPIC_BASE_URL = "http://127.0.0.1:4197";
  process.env.ANTHROPIC_API_KEY = "mock-local-not-a-real-key";
} else if (!process.env.ANTHROPIC_API_KEY) {
  console.error("ANTHROPIC_API_KEY is not set. Use --mock, or run with --env-file=.env");
  process.exit(1);
}

const { interviewTurn, rankIdeas, MODEL } = await import("../lib/claude.js");
const { OPENING } = await import("../lib/prompts.js");
const LANG = process.argv.includes("--en") ? "en" : "th";
const { getIdea } = await import("../lib/ideas.js");
const { usageSnapshot } = await import("../lib/limits.js");

// Persona: a nurse who likes pets, little time and budget. Answers are given in order;
// if the interviewer asks a follow-up, the next scripted answer still covers the next topic.
const ANSWERS = [
  "ชอบเรื่องสัตว์เลี้ยง เลี้ยงแมว 3 ตัว และชอบดูแลสุขภาพ",
  "เป็นพยาบาลมา 8 ปี เพื่อนๆ ชอบถามเรื่องผลตรวจสุขภาพ ให้ช่วยอ่านผลแล็บให้บ่อยๆ",
  "ประมาณ 5 ชั่วโมงต่อสัปดาห์ ช่วงเสาร์อาทิตย์",
  "หลักพัน ไม่อยากลงทุนเยอะ",
  "คนเลี้ยงหมาแมวในคอนโด และคนที่ดูแลพ่อแม่สูงอายุ",
  "อยากเรียนรู้การใช้ AI และลองทำเป็นโปรเจกต์เสริมก่อน",
  "ขอดูผลเลยครับ",
];

const transcript = [{ role: "assistant", text: OPENING[LANG] }];
for (const a of ANSWERS) {
  transcript.push({ role: "user", text: a });
  const out = await interviewTurn(transcript, LANG);
  transcript.push({ role: "assistant", text: out.reply });
  if (out.done) break;
}
const results = await rankIdeas(transcript, LANG);

const lines = [
  `# Sample interview - ${mock ? "MOCK (scripted test double, NOT Claude)" : `real Claude (${MODEL})`}`,
  "",
  `Generated ${new Date().toISOString()} by \`scripts/sample-interview.js${mock ? " --mock" : ""}\`.`,
  "",
  "## Transcript",
  "",
  ...transcript.map((t) => `**${t.role === "user" ? "Visitor" : "AI"}:** ${t.text.replace(/\n+/g, " ")}\n`),
  "## Recommendations",
  "",
  `_Summary:_ ${results.summary}`,
  "",
  ...results.recommendations.map((r, i) => {
    const idea = getIdea(r.id);
    return `${i + 1}. **${idea.title_th}** (${idea.title}) - id \`${r.id}\`\n   - why: ${r.reason}\n   - first step: ${r.first_step}\n`;
  }),
  `_All ids validated against data/ideas.json. Estimated API cost of this run: US$${usageSnapshot().usd} (${usageSnapshot().calls} calls${mock ? ", mock prices" : ""})._`,
  "",
];
const out = path.join(here, "..", "docs", `sample-transcript-${mock ? "MOCK" : "claude"}${LANG === "en" ? "-en" : ""}.md`);
fs.writeFileSync(out, lines.join("\n"));
console.log("wrote", out);
process.exit(0);
