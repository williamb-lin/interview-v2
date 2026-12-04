// Loads the frozen idea snapshot (data/ideas.json). The app never reads the Google Sheet.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(here, "..", "data", "ideas.json");
const snapshot = JSON.parse(fs.readFileSync(file, "utf8"));

export const IDEAS = snapshot.ideas;
export const SNAPSHOT_META = {
  source: snapshot.source,
  snapshot_date: snapshot.snapshot_date,
  source_sha256: snapshot.source_sha256,
  count: snapshot.count,
};
export const IDEA_IDS = IDEAS.map((i) => i.id);
const BY_ID = new Map(IDEAS.map((i) => [i.id, i]));
export const getIdea = (id) => BY_ID.get(id) || null;

// Compact catalog text for the ranking prompt. Deterministic (stable order, no timestamps)
// so the prompt prefix caches. TAM/SAM were never copied into the snapshot.
export const CATALOG_TEXT = IDEAS.map((i) =>
  [
    `id: ${i.id}`,
    `title: ${i.title} (TH: ${i.title_th})`,
    `what: ${i.summary_en} | ${i.summary_th}`,
    `who it serves: ${i.target_audience}`,
    `category: ${i.category} / ${i.subcategory}`,
    `business model: ${i.business_model}`,
    `mvp: ${i.mvp_features}`,
  ].join("\n")
).join("\n\n");

// Public card data only (what the browser may see).
export function publicIdea(i) {
  return {
    id: i.id,
    title: i.title,
    title_th: i.title_th,
    summary_th: i.summary_th,
    summary_en: i.summary_en,
    category: i.category,
    subcategory: i.subcategory,
    business_model: i.business_model,
  };
}
