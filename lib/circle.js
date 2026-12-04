// Adds the visitor's email to Yaru's Circle community as a non-member contact ("lead") with a tag,
// so a Circle automation can email them. Server-only; the token comes from an env var / Replit Secret.
//
// TEST MODE (no CIRCLE_API_TOKEN): nothing is sent to Circle. Leads are appended to
// dev/test-leads.jsonl (git-ignored) so you can see exactly what would have been sent.
//
// NOTE: the two endpoint paths below follow Circle's Admin API v2 naming (community_leads,
// tagged_members) and must be checked with a real token before launch - see docs/DECISIONS.md.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const TOKEN = process.env.CIRCLE_API_TOKEN || "";
const BASE = (process.env.CIRCLE_API_BASE || "https://app.circle.so/api/admin/v2").replace(/\/$/, "");
const tagId = (k) => (Number(process.env[k]) > 0 ? Number(process.env[k]) : null);
const TAGS = { all: tagId("CIRCLE_TAG_ID"), th: tagId("CIRCLE_TAG_ID_TH"), en: tagId("CIRCLE_TAG_ID_EN") };
export const CIRCLE_TEST_MODE = !TOKEN;
export const TEST_LEADS_FILE = process.env.CIRCLE_TEST_FILE || path.join(root, "dev", "test-leads.jsonl");

const mask = (e) => e.replace(/^(.).*(@.*)$/, "$1***$2"); // logs never contain the full address

async function call(method, p, body) {
  const res = await fetch(BASE + p, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  return { status: res.status, ok: res.ok };
}

/** lead = { email, name, lang, ideas: [ids], consent_text }. Resolves to "test" | "created" | "tagged". */
export async function addLead(lead) {
  const tags = [TAGS.all, TAGS[lead.lang]].filter(Boolean);
  if (CIRCLE_TEST_MODE) {
    fs.mkdirSync(path.dirname(TEST_LEADS_FILE), { recursive: true });
    fs.appendFileSync(TEST_LEADS_FILE, JSON.stringify({ at: new Date().toISOString(), ...lead, circle_tag_ids: tags }) + "\n");
    console.log(`[circle:test] would add ${mask(lead.email)} (${lead.lang}) - nothing sent`);
    return "test";
  }
  const created = await call("POST", "/community_leads", { email: lead.email, name: lead.name || undefined, member_tag_ids: tags });
  if (created.ok) return "created";
  // 422 = this email is already a member or contact in Circle: just add the tag(s) to that person.
  if (created.status === 422) {
    for (const id of tags) {
      const r = await call("POST", "/tagged_members", { member_tag_id: id, user_email: lead.email });
      if (!r.ok) throw new Error(`circle tag failed (${r.status})`);
    }
    return "tagged";
  }
  throw new Error(`circle lead failed (${created.status})`);
}

/** Fire-and-forget with retries, so a slow or failing Circle never blocks the visitor's download. */
export function addLeadInBackground(lead, tries = 3) {
  addLead(lead).then(
    (r) => r !== "test" && console.log(`[circle] ${r} ${mask(lead.email)}`),
    (err) => {
      console.error(`[circle] ${err.message} for ${mask(lead.email)}${tries > 1 ? " - retrying" : " - GAVE UP"}`);
      if (tries > 1) setTimeout(() => addLeadInBackground(lead, tries - 1), 30_000).unref();
    }
  );
}
