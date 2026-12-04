// Quiz mode (default): no AI calls at all. Runs in its own process (node --test isolates files).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";

let server, base;
before(async () => {
  delete process.env.MODE;
  delete process.env.ANTHROPIC_API_KEY;
  process.env.ANTHROPIC_BASE_URL = "http://127.0.0.1:9"; // would fail loudly if anything tried to call an AI
  process.env.PORT = "4396";
  process.env.CIRCLE_TEST_FILE = path.join(os.tmpdir(), `yaru-quiz-leads-${process.pid}.jsonl`);
  delete process.env.CIRCLE_API_TOKEN;
  ({ server } = await import("../server.js"));
  base = "http://127.0.0.1:4396";
});
after(() => server.close());

const post = (p, b) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })
  .then(async (r) => ({ status: r.status, body: r.headers.get("content-type")?.includes("json") ? await r.json() : null, headers: r.headers }));

const A = { interests: ["family", "health"], skills: ["care", "talk"], time: ["low"], budget: ["none"], audience: ["parents", "elders"], goal: ["help"] };

test("config exposes quiz questions; AI interview endpoint is off", async () => {
  const cfg = await (await fetch(base + "/api/config")).json();
  assert.equal(cfg.mode, "quiz");
  assert.equal(cfg.quiz.questions.length, 6);
  assert.equal((await post("/api/session", { consent: true })).status, 404);
});

test("quiz returns 5 unique ideas from the snapshot, same ids in both languages", async () => {
  const { IDEA_IDS } = await import("../lib/ideas.js");
  const { copyViolations, currencyViolation } = await import("../lib/prompts.js");
  const r = await post("/api/quiz", { answers: A, lang: "th" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const ids = r.body.recommendations.map((x) => x.id);
  assert.equal(new Set(ids).size, 5);
  ids.forEach((i) => assert.ok(IDEA_IDS.includes(i), i));
  const en = await post("/api/results", { sessionId: r.body.sessionId, lang: "en" });
  assert.deepEqual(en.body.recommendations.map((x) => x.id), ids);
  for (const [lang, res] of [["th", r.body], ["en", en.body]]) {
    for (const x of res.recommendations) {
      assert.deepEqual(copyViolations(x.reason + " " + x.first_step), [], x.reason);
      assert.ok(!currencyViolation(x.reason + x.first_step + res.summary, lang));
    }
  }
});

test("answers drive the picks: different answers give different ideas", async () => {
  const a = await post("/api/quiz", { answers: A, lang: "en" });
  const b = await post("/api/quiz", { answers: { interests: ["business", "money"], skills: ["sales", "numbers"], time: ["high"], budget: ["mid"], audience: ["shops"], goal: ["side"] }, lang: "en" });
  const ia = a.body.recommendations.map((x) => x.id), ib = b.body.recommendations.map((x) => x.id);
  assert.notDeepEqual(ia, ib);
  assert.ok(ia.some((id) => /elder|grief|empty-nest|divorce/.test(id)), ia.join());
});

test("bad answers are rejected (unknown option, too many picks, missing question)", async () => {
  assert.equal((await post("/api/quiz", { answers: { ...A, interests: ["hacking"] } })).status, 400);
  assert.equal((await post("/api/quiz", { answers: { ...A, interests: ["home", "health", "money", "work"] } })).status, 400);
  const { goal, ...noGoal } = A;
  assert.equal((await post("/api/quiz", { answers: noGoal })).status, 400);
});

test("quiz results work with the email-for-PDF gate", async () => {
  const r = await post("/api/quiz", { answers: A, lang: "th" });
  const pdf = await post("/api/lead", { sessionId: r.body.sessionId, name: "Nok", email: "nok@example.com", consent: true });
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get("content-type"), "application/pdf");
});
