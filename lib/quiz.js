// Free quiz mode: no AI calls. Visitors tap answers; ideas are scored against tags derived
// from each idea's sheet subcategory/category. Reasons and first steps are filled-in templates,
// so the copy rules always hold (no earnings, no guarantees, no statistics).
import { IDEAS, getIdea, publicIdea, SNAPSHOT_META } from "./ideas.js";

// ---- topics: every idea gets one or two from its subcategory / category ----
const SUB_TOPIC = {
  home: ["Real Estate", "Housing", "Home Services", "Moving", "Property Tax", "Relocation", "Commercial Real Estate"],
  health: ["Healthcare", "Elder Care", "Health", "Male Mental Health", "Sobriety", "Grief", "Bereavement", "Pet Care"],
  money: ["Insurance", "Debt", "Credit", "Tax", "Student Loans", "Financial Services", "Financial Planning", "Benefits", "Subscriptions", "Retirement", "Estate"],
  family: ["Parenting", "Childcare", "Family", "Family Law", "Intergenerational", "Education", "Life Stage", "Life Transition"],
  work: ["Employment", "Career", "Remote Work", "Freelancing", "Creator Economy", "Tax/Gig Economy"],
  business: ["Small Business", "Startups", "Startup Funding", "Consulting", "Franchising", "Restaurant Tech", "Retail", "Software", "Intellectual Property", "Events"],
  rights: ["Consumer Rights", "Consumer Protection", "Legal", "Appeals", "Privacy", "Immigration"],
  people: ["Local Community", "Hobbies", "Male Friendship", "Expat Life", "Personality", "Travel", "Automotive"],
};
const CAT_TOPIC = {
  "Financial Negotiation": "money", "Legal/Rights": "rights", "Business/B2B": "business",
  "Loneliness Solutions": "people", "Life Transitions": "family", "Consumer Protection": "rights",
  "Information Asymmetry": null,
};
// Skills each category leans on.
const CAT_SKILLS = {
  "Information Asymmetry": ["research", "docs"],
  "Consumer Protection": ["docs", "research"],
  "Legal/Rights": ["docs", "writing"],
  "Financial Negotiation": ["numbers", "talk"],
  "Business/B2B": ["sales", "numbers"],
  "Loneliness Solutions": ["talk", "care"],
  "Life Transitions": ["care", "writing"],
};
// Who each topic serves (for the "people you know" question).
const TOPIC_AUDIENCE = {
  home: ["renters"], health: ["elders"], money: ["workers"], family: ["parents"],
  work: ["workers", "young"], business: ["shops"], rights: ["renters", "workers"], people: ["young", "elders"],
};

const subToTopic = {};
for (const [t, subs] of Object.entries(SUB_TOPIC)) for (const s of subs) subToTopic[s] = t;

export const IDEA_TAGS = Object.fromEntries(IDEAS.map((x) => {
  const topics = [...new Set([subToTopic[x.subcategory], CAT_TOPIC[x.category]].filter(Boolean))];
  if (!topics.length) topics.push("rights");
  const audience = [...new Set(topics.flatMap((t) => TOPIC_AUDIENCE[t]))];
  const bm = String(x.business_model || "").toLowerCase();
  // Pay-per-job ideas can start as a hands-on service with free tools; subscriptions need a product.
  const lowStart = /per-|claim|success/.test(bm) && !/^subscription$/.test(bm);
  return [x.id, { topics, skills: CAT_SKILLS[x.category] || ["research"], audience, lowStart }];
}));

// ---- questions (bilingual). `max` > 1 = pick up to that many ----
const O = (id, th, en) => ({ id, th, en });
export const QUESTIONS = [
  {
    id: "interests", max: 3,
    th: "เริ่มจากเรื่องที่คุณสนใจก่อนนะครับ เลือกได้สูงสุด 3 ข้อ",
    en: "Let's start with what interests you. Pick up to 3.",
    options: [
      O("home", "บ้าน คอนโด และที่อยู่อาศัย", "Homes, condos and renting"),
      O("health", "สุขภาพ การดูแลผู้สูงอายุ และสัตว์เลี้ยง", "Health, elder care and pets"),
      O("money", "การเงิน ประกัน และภาษี", "Money, insurance and tax"),
      O("family", "ครอบครัว ลูก และการศึกษา", "Family, kids and education"),
      O("work", "งาน อาชีพ และฟรีแลนซ์", "Jobs, careers and freelancing"),
      O("business", "ธุรกิจและร้านค้า", "Business and shops"),
      O("rights", "สิทธิผู้บริโภคและเอกสารสัญญา", "Consumer rights and contracts"),
      O("people", "ชุมชน งานอดิเรก และการเจอผู้คน", "Community, hobbies and meeting people"),
    ],
  },
  {
    id: "skills", max: 2,
    th: "คุณถนัดอะไรมากที่สุด เลือกได้สูงสุด 2 ข้อ",
    en: "What are you best at? Pick up to 2.",
    options: [
      O("talk", "คุยกับคน ฟัง และให้คำแนะนำ", "Talking with people and giving advice"),
      O("sales", "ขายของและหาลูกค้า", "Selling and finding customers"),
      O("numbers", "ตัวเลข บัญชี และการเปรียบเทียบราคา", "Numbers, budgets and comparing prices"),
      O("docs", "อ่านเอกสาร สัญญา และงานจัดระเบียบ", "Reading documents, contracts and paperwork"),
      O("writing", "เขียนและทำคอนเทนต์", "Writing and making content"),
      O("care", "ดูแลและช่วยเหลือคนอื่น", "Caring for and helping others"),
      O("research", "ค้นข้อมูลและสรุปให้เข้าใจง่าย", "Researching and explaining things simply"),
    ],
  },
  {
    id: "time", max: 1,
    th: "ต่อสัปดาห์ คุณมีเวลาให้โปรเจกต์เสริมประมาณเท่าไหร่",
    en: "About how much time a week do you have for a side project?",
    options: [
      O("low", "ไม่เกิน 3 ชั่วโมง", "Up to 3 hours"),
      O("mid", "3–7 ชั่วโมง", "3–7 hours"),
      O("high", "มากกว่า 7 ชั่วโมง", "More than 7 hours"),
    ],
  },
  {
    id: "budget", max: 1,
    th: "งบที่พร้อมใช้ทดลองช่วงแรกประมาณเท่าไหร่",
    en: "How much would you put into testing it at first?",
    options: [
      O("none", "ไม่อยากลงทุนเลย", "Nothing"),
      O("small", "ไม่เกิน 5,000 บาท", "Under US$150"),
      O("mid", "5,000–20,000 บาท", "US$150–600"),
      O("high", "มากกว่า 20,000 บาท", "More than US$600"),
    ],
  },
  {
    id: "audience", max: 2,
    th: "คุณรู้จักคนกลุ่มไหนเยอะที่สุด เลือกได้สูงสุด 2 ข้อ",
    en: "Which groups of people do you know best? Pick up to 2.",
    options: [
      O("parents", "พ่อแม่ที่มีลูกเล็กหรือวัยเรียน", "Parents of young or school-age kids"),
      O("elders", "ผู้สูงอายุหรือคนที่ดูแลผู้สูงอายุ", "Older people or their carers"),
      O("renters", "คนเช่าบ้านหรือเจ้าของบ้าน/คอนโด", "Renters or home owners"),
      O("shops", "เจ้าของร้านหรือธุรกิจเล็ก", "Shop or small business owners"),
      O("workers", "พนักงานบริษัทและฟรีแลนซ์", "Office workers and freelancers"),
      O("young", "นักศึกษาและคนรุ่นใหม่", "Students and young adults"),
    ],
  },
  {
    id: "goal", max: 1,
    th: "ข้อสุดท้าย เป้าหมายหลักของคุณคืออะไร",
    en: "Last one: what's your main goal?",
    options: [
      O("learn", "อยากเรียนรู้การใช้ AI จากโปรเจกต์จริง", "Learn AI by doing a real project"),
      O("side", "อยากลองทำธุรกิจเสริมเล็กๆ", "Try a small side business"),
      O("help", "อยากช่วยแก้ปัญหาให้คนรอบตัว", "Help solve a problem for people I know"),
    ],
  },
];
export const OPENING = {
  th: "สวัสดีครับ ผมจะถาม 6 ข้อสั้นๆ แค่แตะเลือกคำตอบ แล้วจะเลือก 5 ไอเดียจากลิสต์ของทีม Yaru ที่น่าจะเหมาะกับคุณ",
  en: "Hi! I'll ask 6 quick questions. Just tap your answers, and I'll pick 5 ideas from the Yaru team's list that could suit you.",
};

const label = (qid, oid, lang) => QUESTIONS.find((q) => q.id === qid).options.find((o) => o.id === oid)[lang];

/** Validate raw answers from the browser: only known option ids, within each question's max. */
export function cleanAnswers(raw) {
  const out = {};
  for (const q of QUESTIONS) {
    const v = raw && raw[q.id];
    const ids = [...new Set((Array.isArray(v) ? v : [v]).map(String))].filter((id) => q.options.some((o) => o.id === id));
    if (!ids.length || ids.length > q.max) return null;
    out[q.id] = ids;
  }
  return out;
}

/** Deterministic top 5, at most 2 per topic so the list isn't all one theme. */
export function pickIdeas(a) {
  const scored = IDEAS.map((x, i) => {
    const t = IDEA_TAGS[x.id];
    const topic = t.topics.filter((tp) => a.interests.includes(tp));
    const skill = t.skills.filter((s) => a.skills.includes(s));
    const aud = t.audience.filter((p) => a.audience.includes(p));
    let score = topic.length * 3 + skill.length * 2 + aud.length * 2;
    if ((a.budget[0] === "none" || a.budget[0] === "small") && t.lowStart) score += 1;
    if (a.time[0] === "low" && t.lowStart) score += 1;
    return { id: x.id, i, score, topic, skill, aud };
  }).sort((p, q) => q.score - p.score || p.i - q.i);
  const picks = [], perTopic = {};
  for (const s of scored) {
    const main = IDEA_TAGS[s.id].topics[0];
    if ((perTopic[main] || 0) >= 2) continue;
    perTopic[main] = (perTopic[main] || 0) + 1;
    picks.push(s);
    if (picks.length === 5) break;
  }
  return picks;
}

const join = (arr, lang) => (lang === "th" ? arr.join(" และ") : arr.length > 1 ? arr.slice(0, -1).join(", ") + " and " + arr.at(-1) : arr[0] || "");

function reasonFor(p, a, lang) {
  const parts = [];
  if (p.topic.length) parts.push(lang === "th" ? `ตรงกับเรื่องที่คุณสนใจ (${join(p.topic.map((t) => label("interests", t, lang)), lang)})` : `it matches your interest in ${join(p.topic.map((t) => label("interests", t, lang).toLowerCase()), lang)}`);
  if (p.skill.length) parts.push(lang === "th" ? `ใช้ทักษะที่คุณถนัด (${join(p.skill.map((s) => label("skills", s, lang)), lang)})` : `it uses what you're good at (${join(p.skill.map((s) => label("skills", s, lang).toLowerCase()), lang)})`);
  if (p.aud.length) parts.push(lang === "th" ? `และคุณรู้จักกลุ่มคนที่อาจได้ประโยชน์ (${join(p.aud.map((x) => label("audience", x, lang)), lang)})` : `you already know people it could help (${join(p.aud.map((x) => label("audience", x, lang).toLowerCase()), lang)})`);
  if (IDEA_TAGS[p.id].lowStart && ["none", "small"].includes(a.budget[0])) parts.push(lang === "th" ? "และเริ่มแบบให้บริการเองด้วยเครื่องมือ AI ฟรีได้ก่อน" : "and it can start as a hands-on service using free AI tools");
  if (!parts.length) return lang === "th" ? "เป็นไอเดียที่ใกล้เคียงกับคำตอบของคุณมากที่สุดในลิสต์" : "It's one of the closest ideas on the list to your answers.";
  if (lang === "th") return "ไอเดียนี้" + parts.join(" ");
  const s = "This fits because " + parts.join("; ") + ".";
  return s;
}

function firstStepFor(p, a, lang) {
  const idea = getIdea(p.id);
  const who = label("audience", p.aud[0] || a.audience[0], lang);
  const short = a.time[0] === "low";
  if (lang === "th") {
    const base = `ลองคุยกับ${who} 5 คน ถามว่าเรื่อง "${idea.title_th}" เป็นปัญหาสำหรับเขาไหม และตอนนี้เขาแก้อย่างไร`;
    return short ? base + " ใช้เวลาไม่เกิน 2 ชั่วโมงในสัปดาห์นี้" : base + " แล้วลองใช้ AI ฟรีช่วยทำตัวอย่างง่ายๆ ให้คนหนึ่งในนั้นดู";
  }
  const base = `Talk to 5 ${who.toLowerCase()} and ask whether "${idea.title}" is a real problem for them and how they handle it today.`;
  return short ? base + " Keep it to 2 hours this week." : base + " Then use a free AI tool to make a simple example for one of them.";
}

function summaryFor(a, lang) {
  const i = join(a.interests.map((x) => label("interests", x, lang)), lang);
  const s = join(a.skills.map((x) => label("skills", x, lang)), lang);
  const t = label("time", a.time[0], lang), b = label("budget", a.budget[0], lang);
  return lang === "th"
    ? `คุณสนใจ${i} ถนัด${s} มีเวลาประมาณ${t}ต่อสัปดาห์ และงบช่วงแรก${b === "ไม่อยากลงทุนเลย" ? "ที่ไม่ต้องลงทุน" : b} นี่คือ 5 ไอเดียจากลิสต์ของทีม Yaru ที่ตรงกับคำตอบของคุณมากที่สุด`
    : `You're interested in ${i.toLowerCase()}, good at ${s.toLowerCase()}, have ${t.toLowerCase()} a week and a starting budget of ${b.toLowerCase()}. Here are the 5 ideas from the Yaru team's list that best match your answers.`;
}

/** Same shape as the AI /api/results response, for both languages (same 5 ids, same order). */
export function quizResults(a) {
  const picks = pickIdeas(a);
  const build = (lang) => ({
    lang,
    summary: summaryFor(a, lang),
    recommendations: picks.map((p, i) => ({
      rank: i + 1, ...publicIdea(getIdea(p.id)), reason: reasonFor(p, a, lang), first_step: firstStepFor(p, a, lang),
    })),
    snapshot_date: SNAPSHOT_META.snapshot_date,
  });
  return { th: build("th"), en: build("en") };
}
