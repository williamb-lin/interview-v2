// Abuse + cost controls (in-memory; fine for a single Replit/Node instance).
const num = (k, d) => (process.env[k] !== undefined && process.env[k] !== "" ? Number(process.env[k]) : d);

export const LIMITS = {
  maxUserTurns: num("MAX_USER_TURNS", 8),          // answers per interview; then results are forced
  minTurnsForResults: num("MIN_TURNS_FOR_RESULTS", 3),
  maxMessageChars: num("MAX_MESSAGE_CHARS", 500),
  sessionTtlMs: num("SESSION_TTL_MIN", 30) * 60_000,
  maxSessions: num("MAX_SESSIONS", 2000),
  sessionsPerIpPerHour: num("SESSIONS_PER_IP_PER_HOUR", 6),
  messagesPerIpPerHour: num("MESSAGES_PER_IP_PER_HOUR", 60),
  leadsPerIpPerHour: num("LEADS_PER_IP_PER_HOUR", 10),
  dailySessionCap: num("DAILY_SESSION_CAP", 300),
  dailyBudgetUsd: num("DAILY_BUDGET_USD", 25),
};

// USD per 1M tokens. Opus 5.5 list prices; unknown models are priced at Opus 5.5 rates
// (fallback models are Opus 5 / 4.8 at $5/$25 - close enough for a safety cap).
const PRICES = { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 };

const day = () => new Date().toISOString().slice(0, 10);
let counters = { day: day(), sessions: 0, usd: 0, calls: 0 };
function roll() { if (counters.day !== day()) counters = { day: day(), sessions: 0, usd: 0, calls: 0 }; }

export function recordUsage(u) {
  if (!u) return;
  roll();
  const usd =
    ((u.input_tokens || 0) * PRICES.input +
      (u.output_tokens || 0) * PRICES.output +
      (u.cache_read_input_tokens || 0) * PRICES.cacheRead +
      (u.cache_creation_input_tokens || 0) * PRICES.cacheWrite) / 1e6;
  counters.usd += usd;
  counters.calls += 1;
}
export function budgetExceeded() { roll(); return counters.usd >= LIMITS.dailyBudgetUsd; }
export function sessionCapReached() { roll(); return counters.sessions >= LIMITS.dailySessionCap; }
export function countSession() { roll(); counters.sessions += 1; }
export function usageSnapshot() { roll(); return { ...counters, usd: Math.round(counters.usd * 1000) / 1000 }; }

// Sliding-window per-IP limiter.
const hits = new Map(); // key -> [timestamps]
export function allow(key, max, windowMs = 3_600_000) {
  const now = Date.now();
  const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) { hits.set(key, arr); return false; }
  arr.push(now);
  hits.set(key, arr);
  return true;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, arr] of hits) if (!arr.some((t) => now - t < 3_600_000)) hits.delete(k);
}, 600_000).unref();
