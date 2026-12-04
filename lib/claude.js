// Server-side Claude calls. The API key is read by the SDK from ANTHROPIC_API_KEY
// (env var / Replit Secret) and never leaves the server.
import Anthropic from "@anthropic-ai/sdk";
import { getIdea, IDEA_IDS } from "./ideas.js";
import {
  interviewSystem, INTERVIEW_SCHEMA, RANKING_SYSTEM, RANKING_SCHEMA, copyViolations, currencyViolation, normLang,
} from "./prompts.js";
import { recordUsage } from "./limits.js";

export const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
const INTERVIEW_EFFORT = process.env.INTERVIEW_EFFORT || "low";
const RANKING_EFFORT = process.env.RANKING_EFFORT || "medium";
// Server-side refusal fallback (beta). Set CLAUDE_FALLBACKS=off to disable.
const USE_FALLBACKS = (process.env.CLAUDE_FALLBACKS || "on") !== "off";

let client;
function getClient() {
  if (!client) client = new Anthropic({ timeout: 90_000, maxRetries: 2 });
  return client;
}

export class AIError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

async function callJSON({ system, messages, schema, effort, maxTokens }) {
  const params = {
    model: MODEL,
    max_tokens: maxTokens,
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages,
    output_config: { effort, format: { type: "json_schema", schema } },
  };
  if (USE_FALLBACKS) {
    params.betas = ["server-side-fallback-2026-07-01"];
    params.fallbacks = "default";
  }
  let res;
  try {
    res = await getClient().beta.messages.create(params);
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) throw new AIError("busy", "rate limited upstream");
    if (err instanceof Anthropic.AuthenticationError) throw new AIError("config", "bad API key");
    if (err instanceof Anthropic.BadRequestError) throw new AIError("bad_request", err.message);
    if (err instanceof Anthropic.APIError) throw new AIError("upstream", `API ${err.status}: ${err.message}`);
    throw new AIError("upstream", String(err && err.message || err));
  }
  recordUsage(res.usage, res.model);
  if (res.stop_reason === "refusal") throw new AIError("refusal", "model declined");
  if (res.stop_reason === "max_tokens") throw new AIError("truncated", "hit max_tokens");
  const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  try {
    return JSON.parse(text);
  } catch {
    throw new AIError("bad_json", "could not parse model JSON");
  }
}

// transcript: [{role:"assistant"|"user", text}] - first entry is the static opening question.
function toMessages(transcript) {
  // The API needs the first message to be a user turn; the static opener is replayed as context.
  const msgs = [{ role: "user", content: "(visitor opened the interview page)" }];
  for (const t of transcript) msgs.push({ role: t.role, content: t.text });
  return msgs;
}

export async function interviewTurn(transcript, lang = "th") {
  const out = await callJSON({
    system: interviewSystem(lang),
    messages: toMessages(transcript),
    schema: INTERVIEW_SCHEMA,
    effort: INTERVIEW_EFFORT,
    maxTokens: 4000,
  });
  if (typeof out.reply !== "string" || !out.reply.trim()) throw new AIError("bad_json", "empty reply");
  return { reply: out.reply.trim().slice(0, 1200), done: out.done === true };
}

// Validate a ranking: only snapshot IDs, no duplicates, copy rules respected.
export function validateRanking(out, want = 5, lang = "th") {
  const problems = [];
  const seen = new Set();
  const recs = [];
  for (const r of Array.isArray(out?.recommendations) ? out.recommendations : []) {
    if (!r || typeof r.id !== "string" || !getIdea(r.id)) { problems.push(`unknown id ${r && r.id}`); continue; }
    if (seen.has(r.id)) { problems.push(`duplicate id ${r.id}`); continue; }
    const reason = String(r.reason || "").trim();
    const step = String(r.first_step || "").trim();
    if (!reason || !step) { problems.push(`missing text for ${r.id}`); continue; }
    const v = copyViolations(reason + " " + step);
    if (v.length) { problems.push(`copy rule ${v.join(",")} in ${r.id}`); continue; }
    if (currencyViolation(reason + " " + step, lang)) { problems.push(`wrong currency in ${r.id} (use ${lang === "en" ? "USD" : "THB"})`); continue; }
    seen.add(r.id);
    recs.push({ id: r.id, reason: reason.slice(0, 600), first_step: step.slice(0, 400) });
  }
  if (recs.length < want) problems.push(`only ${recs.length} valid recommendations`);
  let summary = String(out?.summary || "").trim().slice(0, 600);
  if (copyViolations(summary).length || currencyViolation(summary, lang)) { problems.push("copy rule or wrong currency in summary"); summary = ""; }
  return { ok: problems.length === 0, problems, summary, recommendations: recs.slice(0, want) };
}

// fixedIds: when the visitor switches language on the results page, keep the same 5 ideas
// (same order) and only rewrite the text in the new language.
export async function rankIdeas(transcript, lang = "th", fixedIds = null) {
  const outLang = normLang(lang) === "en" ? "English" : "Thai";
  const convo = transcript
    .map((t) => `${t.role === "user" ? "Visitor" : "Interviewer"}: ${t.text}`)
    .join("\n");
  const base = [{ role: "user", content: `Interview transcript:\n<transcript>\n${convo}\n</transcript>\n\nOutput language: ${outLang}. Write summary, reason and first_step in ${outLang}. Any money amount must be in ${outLang === "English" ? "US dollars (US$)" : "Thai baht (บาท)"}.${outLang === "English" ? ' Refer to the ideas as "side hustles" / "side hustle ideas", not "business ideas".' : ""}\n${fixedIds ? `These 5 ideas were already chosen. Return exactly these ids in this order and only write the text: ${fixedIds.join(", ")}` : "Pick the 5 best-fitting ideas."}` }];
  let messages = base;
  let best = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const out = await callJSON({
      system: RANKING_SYSTEM, messages, schema: RANKING_SCHEMA, effort: RANKING_EFFORT, maxTokens: 12000,
    });
    const v = validateRanking(out, 5, lang);
    if (fixedIds && v.recommendations.map((r) => r.id).join() !== fixedIds.join()) {
      v.ok = false;
      v.problems.push(`ids must be exactly ${fixedIds.join(", ")} in that order`);
      v.recommendations = v.recommendations.filter((r) => fixedIds.includes(r.id))
        .sort((x, y) => fixedIds.indexOf(x.id) - fixedIds.indexOf(y.id));
    }
    if (v.ok) return v;
    if (!best || v.recommendations.length > best.recommendations.length) best = v;
    console.warn("[rank] retrying, problems:", v.problems.join("; "));
    messages = [
      ...base,
      { role: "assistant", content: JSON.stringify(out) },
      { role: "user", content: `That answer broke these rules: ${v.problems.join("; ")}. Return a corrected answer with exactly 5 different catalog ids, following every copy rule.` },
    ];
  }
  if (best && best.recommendations.length >= 3) return best; // partial but every item is valid
  throw new AIError("invalid_output", "could not get valid recommendations");
}

export { IDEA_IDS };
