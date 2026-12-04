// Interview page client. Talks only to this server's /api/* (the Claude key never reaches the browser).
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);

  // ---- UI text (Thai first). HTML strings below are fixed constants, never user/model text. ----
  const T = {
    th: {
      title: "Yaru: หาไอเดียธุรกิจ AI ที่เหมาะกับคุณ",
      eyebrow: "คุยสั้นๆ 3–5 นาที",
      h1: "หาไอเดียธุรกิจ AI<br />ที่เหมาะกับคุณ",
      lead: "ตอบคำถามประมาณ 6 ข้อกับผู้ช่วย AI เรื่องความสนใจ ทักษะ เวลา งบ กลุ่มคนที่คุณรู้จัก และเป้าหมาย แล้วรับ <b>5 ไอเดีย</b> ที่คัดจากลิสต์ <b>{n} ไอเดีย</b> ของทีม Yaru พร้อมเหตุผลว่าทำไมถึงเหมาะกับคุณ",
      step1: "คุยกับ AI", step2: "AI เลือกจากลิสต์ที่คัดไว้", step3: "รับ 5 ไอเดีย + ขั้นแรกที่ลองได้",
      consent: 'ฉันยินยอมให้ส่งคำตอบของฉันไปประมวลผลด้วยบริการ AI ของ Anthropic (Claude) เพื่อสร้างคำแนะนำ ระบบไม่บันทึกบทสนทนาหลังจบเซสชัน อ่าน<a href="https://yaru.ai/privacy" data-privacy>นโยบายความเป็นส่วนตัว</a>',
      start: "เริ่มคุยกับ AI",
      fineprint: "ไอเดียเป็นจุดเริ่มต้นสำหรับการทดลอง ไม่ใช่คำแนะนำทางการเงิน ภาษี หรือกฎหมาย และไม่มีการรับประกันผลลัพธ์ กรุณาอย่าใส่ข้อมูลส่วนตัวที่อ่อนไหวในคำตอบ",
      photoAlt: "บรรยากาศเวิร์กช็อปของ Yaru",
      assistant: "ผู้ช่วย AI ของ Yaru", assistantSub: "สัมภาษณ์เพื่อหาไอเดียที่เหมาะกับคุณ",
      progress: (n) => `คำถามที่ ${n} จากประมาณ 6`, almost: "เกือบเสร็จแล้ว",
      placeholder: "พิมพ์คำตอบของคุณ…", send: "ส่ง", finish: "ดูผลเลย →",
      switched: "AI จะตอบเป็นภาษาไทยตั้งแต่ข้อความถัดไป",
      loading: "กำลังเลือก 5 ไอเดียจากลิสต์ของทีม Yaru ให้เหมาะกับคำตอบของคุณ…",
      loadingSub: "อาจใช้เวลาประมาณ 20–40 วินาที",
      resultsEyebrow: "ผลการสัมภาษณ์", resultsH2: "5 ไอเดียที่น่าจะเหมาะกับคุณ",
      why: "ทำไมถึงเหมาะกับคุณ", firstStep: "ขั้นแรกที่ลองได้สัปดาห์นี้",
      sourceNote: "ไอเดียทั้งหมดมาจากลิสต์ที่ทีม Yaru คัดไว้ (ข้อมูล ณ {d}) เหตุผลเขียนโดย AI จากคำตอบของคุณ ควรทดสอบกับลูกค้าจริงก่อนตัดสินใจลงทุน",
      q_eyebrow: "ตอบ 6 ข้อ ใช้เวลาประมาณ 1 นาที",
      q_lead: "แตะเลือกคำตอบ 6 ข้อ เรื่องความสนใจ ทักษะ เวลา งบ กลุ่มคนที่คุณรู้จัก และเป้าหมาย แล้วรับ <b>5 ไอเดีย</b> ที่ตรงกับคุณที่สุดจากลิสต์ <b>{n} ไอเดีย</b> ของทีม Yaru พร้อมเหตุผลและขั้นแรกที่ลองได้",
      q_step1: "ตอบ 6 คำถาม", q_step2: "ระบบจับคู่กับลิสต์ที่คัดไว้", q_step3: "รับ 5 ไอเดีย + ขั้นแรกที่ลองได้",
      q_start: "เริ่มเลย",
      q_fineprint: "ไอเดียเป็นจุดเริ่มต้นสำหรับการทดลอง ไม่ใช่คำแนะนำทางการเงิน ภาษี หรือกฎหมาย และไม่มีการรับประกันผลลัพธ์",
      q_assistant: "Yaru Idea Finder", q_assistantSub: "6 คำถามสั้นๆ เพื่อหาไอเดียที่เหมาะกับคุณ",
      q_progress: (n) => `คำถามที่ ${n} จาก 6`,
      q_loading: "กำลังจับคู่คำตอบของคุณกับลิสต์ของทีม Yaru…", q_loadingSub: "",
      q_sourceNote: "ไอเดียทั้งหมดมาจากลิสต์ที่ทีม Yaru คัดไว้ (ข้อมูล ณ {d}) จับคู่จากคำตอบของคุณ ควรทดสอบกับลูกค้าจริงก่อนตัดสินใจลงทุน",
      q_restart: "ทำแบบทดสอบใหม่", q_resultsEyebrow: "ผลจากคำตอบของคุณ",
      q_privacyTitle: "ความเป็นส่วนตัวในแบบทดสอบนี้",
      q_privacyBody: "<ul><li>คำตอบของคุณใช้เพื่อเลือกไอเดียเท่านั้น ระบบเก็บไว้ในหน่วยความจำของเซิร์ฟเวอร์ระหว่างเซสชัน และลบทิ้งอัตโนมัติภายใน 30 นาที ไม่ส่งให้บริการ AI ภายนอก</li><li>หากคุณต้องการดาวน์โหลดผลเป็น PDF เราจะขอชื่อและอีเมลของคุณ และเพิ่มในรายชื่อผู้รับอีเมลของ Yaru (บน Circle) ตามที่คุณยินยอม ยกเลิกรับได้ทุกเมื่อ</li><li>หน้านี้ไม่มีโค้ดติดตามโฆษณา</li></ul>",
      pickUpTo: (n) => `เลือกได้สูงสุด ${n} ข้อ แล้วกด "ต่อไป"`, next: "ต่อไป →",
      download: "ดาวน์โหลดผลเป็น PDF",
      leadTitle: "รับผลของคุณเป็น PDF", leadBody: "ใส่ชื่อและอีเมลของคุณ แล้วไฟล์ PDF จะดาวน์โหลดทันที",
      leadEmail: "อีเมล", leadName: "ชื่อ", privacyShort: "อ่านนโยบายความเป็นส่วนตัว ↗",
      leadSubmit: "ดาวน์โหลด PDF", leadCancel: "ยกเลิก", leadBusy: "กำลังสร้าง PDF…",
      leadDoneTitle: "ไฟล์ PDF ของคุณกำลังดาวน์โหลด", leadDoneBody: "ถ้าไฟล์ไม่ขึ้น กดปุ่มด้านล่างเพื่อดาวน์โหลดอีกครั้ง",
      leadAgain: "ดาวน์โหลดอีกครั้ง", leadClose: "ปิด",
      restart: "เริ่มสัมภาษณ์ใหม่", workshop: "ดูเวิร์กช็อปของ Yaru", retry: "ลองอีกครั้ง",
      company: "© บริษัท ยารุ จำกัด | Yaru Co., Ltd.", privacy: "นโยบายความเป็นส่วนตัว",
      privacyTitle: "ความเป็นส่วนตัวในการสัมภาษณ์นี้",
      privacyBody: "<ul><li>คำตอบของคุณจะถูกส่งไปประมวลผลด้วยบริการ AI ของ Anthropic (Claude) เพื่อสร้างคำแนะนำเท่านั้น</li><li>ระบบเก็บบทสนทนาไว้ในหน่วยความจำของเซิร์ฟเวอร์ระหว่างเซสชัน และลบทิ้งอัตโนมัติภายใน 30 นาที ไม่บันทึกลงฐานข้อมูล</li><li>ระหว่างสัมภาษณ์เราไม่ขอชื่อหรือข้อมูลติดต่อ หากคุณต้องการดาวน์โหลดผลเป็น PDF เราจะขออีเมลของคุณ และเพิ่มอีเมลนั้นในรายชื่อผู้รับอีเมลของ Yaru (บน Circle) ตามที่คุณยินยอม ยกเลิกรับได้ทุกเมื่อ</li><li>หน้านี้ไม่มีโค้ดติดตามโฆษณา</li><li>กรุณาอย่าใส่ข้อมูลส่วนตัวที่อ่อนไหว เช่น ข้อมูลสุขภาพ เลขบัตรประชาชน หรือข้อมูลการเงิน</li></ul>",
      privacyFull: "อ่านนโยบายฉบับเต็มที่ yaru.ai ↗", privacyClose: "กลับไปที่หน้าสัมภาษณ์",
      offline: "เชื่อมต่อไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่", generic: "เกิดข้อผิดพลาด กรุณาลองใหม่",
    },
    en: {
      title: "Yaru: find an AI side hustle idea that suits you",
      eyebrow: "A short 3–5 minute chat",
      h1: "Find an AI Side Hustle that suits you",
      lead: "Answer about 6 questions from our AI assistant about your interests, skills, time, budget, the people you know and your goals. You'll get <b>5 side hustle ideas</b> picked from the Yaru team's list of <b>{n} ideas</b>, with the reasons each one could fit you.",
      step1: "Chat with the AI", step2: "AI picks from the curated list", step3: "Get 5 ideas + a first step to try",
      consent: 'I agree that my answers are sent to Anthropic\'s AI service (Claude) to create the recommendations. The conversation is not kept after the session. Read the <a href="https://yaru.ai/privacy" data-privacy>privacy policy</a>.',
      start: "Start the chat",
      fineprint: "The ideas are a starting point to test, not financial, tax or legal advice, and results are not guaranteed. Please don't include sensitive personal information in your answers.",
      photoAlt: "A Yaru workshop in progress",
      assistant: "Yaru AI assistant", assistantSub: "A short interview to find ideas that suit you",
      progress: (n) => `Question ${n} of about 6`, almost: "Almost done",
      placeholder: "Type your answer…", send: "Send", finish: "See results →",
      switched: "The AI will reply in English from your next message.",
      loading: "Picking 5 side hustle ideas from the Yaru team's list to match your answers…",
      loadingSub: "This can take about 20–40 seconds",
      resultsEyebrow: "Your interview results", resultsH2: "5 side hustle ideas that could suit you",
      why: "Why it could suit you", firstStep: "A first step to try this week",
      sourceNote: "All ideas come from the list curated by the Yaru team (as of {d}). The reasons were written by AI from your answers. Test with real customers before you invest.",
      q_eyebrow: "6 questions, about 1 minute",
      q_lead: "Tap your answers to 6 questions about your interests, skills, time, budget, the people you know and your goals. You'll get the <b>5 side hustle ideas</b> that best match you from the Yaru team's list of <b>{n} ideas</b>, with reasons and a first step to try.",
      q_step1: "Answer 6 questions", q_step2: "We match you with the curated list", q_step3: "Get 5 ideas + a first step to try",
      q_start: "Start",
      q_fineprint: "The ideas are a starting point to test, not financial, tax or legal advice, and results are not guaranteed.",
      q_assistant: "Yaru Idea Finder", q_assistantSub: "6 quick questions to find ideas that suit you",
      q_progress: (n) => `Question ${n} of 6`,
      q_loading: "Matching your answers with the Yaru team's list…", q_loadingSub: "",
      q_sourceNote: "All ideas come from the list curated by the Yaru team (as of {d}), matched to your answers. Test with real customers before you invest.",
      q_restart: "Take the quiz again", q_resultsEyebrow: "Based on your answers",
      q_privacyTitle: "Privacy in this quiz",
      q_privacyBody: "<ul><li>Your answers are only used to pick ideas. They're kept in server memory during your session and deleted automatically within 30 minutes. They're not sent to any outside AI service.</li><li>If you want your results as a PDF, we ask for your name and email and, with your consent, add them to Yaru's email list (on Circle). You can unsubscribe any time.</li><li>This page has no ad-tracking code.</li></ul>",
      pickUpTo: (n) => `Pick up to ${n}, then tap "Next".`, next: "Next →",
      download: "Download my results (PDF)",
      leadTitle: "Get your results as a PDF", leadBody: "Enter your name and email and your PDF downloads straight away.",
      leadEmail: "Email", leadName: "Name", privacyShort: "Read the privacy policy ↗",
      leadSubmit: "Download PDF", leadCancel: "Cancel", leadBusy: "Creating your PDF…",
      leadDoneTitle: "Your PDF is downloading", leadDoneBody: "If it didn't appear, use the button below to download it again.",
      leadAgain: "Download again", leadClose: "Close",
      restart: "Start a new interview", workshop: "See Yaru's workshop", retry: "Try again",
      company: "© Yaru Co., Ltd. | บริษัท ยารุ จำกัด", privacy: "Privacy policy",
      privacyTitle: "Privacy in this interview",
      privacyBody: "<ul><li>Your answers are sent to Anthropic's AI service (Claude) only to create your recommendations.</li><li>The conversation is kept in server memory during your session and deleted automatically within 30 minutes. It is not saved to a database.</li><li>We don't ask for your name or contact details during the interview. If you want your results as a PDF, we ask for your email and, with your consent, add it to Yaru's email list (on Circle). You can unsubscribe any time.</li><li>This page has no ad-tracking code.</li><li>Please don't include sensitive personal information such as health details, ID numbers or financial details.</li></ul>",
      privacyFull: "Read the full policy on yaru.ai ↗", privacyClose: "Back to the interview",
      offline: "Can't connect. Please check your internet and try again.", generic: "Something went wrong. Please try again.",
    },
  };

  function initialLang() {
    const q = new URLSearchParams(location.search).get("lang");
    if (q === "th" || q === "en") return q;
    try { const s = localStorage.getItem("yaru_interview_lang"); if (s === "th" || s === "en") return s; } catch (e) {}
    return "th"; // Thai-first
  }
  const state = { sessionId: null, turn: 0, cfg: null, results: null, sending: false, lang: initialLang(), snapshotDate: "" };
  const quiz = () => !!(state.cfg && state.cfg.mode === "quiz");
  const pick = (L, k) => (quiz() && L["q_" + k] !== undefined ? L["q_" + k] : L[k]);
  const t = (k) => pick(T[state.lang], k);

  function applyLang() {
    const L = T[state.lang];
    document.documentElement.lang = state.lang;
    document.title = L.title;
    const n = state.cfg ? state.cfg.ideasCount : 98;
    document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = pick(L, el.dataset.i18n)));
    document.querySelectorAll("[data-i18n-html]").forEach((el) => (el.innerHTML = pick(L, el.dataset.i18nHtml).replace("{n}", n)));
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => (el.placeholder = L[el.dataset.i18nPlaceholder]));
    document.querySelectorAll("[data-i18n-aria]").forEach((el) => el.setAttribute("aria-label", L[el.dataset.i18nAria]));
    document.querySelectorAll("[data-i18n-alt]").forEach((el) => (el.alt = L[el.dataset.i18nAlt]));
    document.querySelectorAll(".lang-toggle button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === state.lang)));
    if (state.cfg && state.cfg.emailConsent) $("lead-consent-text").textContent = state.cfg.emailConsent[state.lang];
    document.querySelectorAll(".source-note span").forEach((el) => (el.textContent = pick(L, "sourceNote").replace("{d}", state.snapshotDate)));
    updateProgress();
  }

  function setLang(lang) {
    if (lang === state.lang) return;
    state.lang = lang;
    try { localStorage.setItem("yaru_interview_lang", lang); } catch (e) {}
    applyLang();
    ["intro-error", "chat-error", "results-error"].forEach((id) => err(id));
    if (quiz() && !$("chat").hidden && state.q) return askQuestion(state.q.i);
    if (!$("chat").hidden && state.sessionId) addNote(t("switched"));
    if (!$("results").hidden && state.sessionId && !state.sending) goResults();
  }
  document.querySelectorAll(".lang-toggle button").forEach((b) => b.addEventListener("click", () => setLang(b.dataset.lang)));

  // Privacy links open an on-page notice so the visitor never loses their interview.
  // The full yaru.ai policy opens in a new tab from inside the notice.
  document.addEventListener("click", (e) => {
    const link = e.target.closest("a[data-privacy]");
    if (!link) return;
    e.preventDefault();
    const d = $("privacy-dialog");
    if (typeof d.showModal === "function") d.showModal(); else window.open(link.href, "_blank", "noopener");
  });
  $("privacy-close").addEventListener("click", () => $("privacy-dialog").close());
  $("privacy-dialog").addEventListener("click", (e) => { if (e.target === $("privacy-dialog")) $("privacy-dialog").close(); });

  function show(id) {
    ["intro", "chat", "results"].forEach((s) => ($(s).hidden = s !== id));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function err(el, msg) { $(el).textContent = msg || ""; $(el).hidden = !msg; }
  const msgOf = (e) => (state.lang === "en" ? e.message_en : e.message_th) || t("generic");

  async function api(path, body) {
    let res;
    try {
      res = await fetch(path, { method: body ? "POST" : "GET", headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    } catch (e) {
      throw { message_th: T.th.offline, message_en: T.en.offline };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw { status: res.status, ...data };
    return data;
  }

  function addMsg(role, text) {
    const div = document.createElement("div");
    div.className = "msg " + (role === "user" ? "me" : "ai");
    div.textContent = text;
    $("messages").appendChild(div);
    $("messages").scrollTop = $("messages").scrollHeight;
    return div;
  }
  function addNote(text) {
    const div = document.createElement("div");
    div.className = "note";
    div.textContent = text;
    $("messages").appendChild(div);
    $("messages").scrollTop = $("messages").scrollHeight;
  }
  function typing(on) {
    let el = document.querySelector(".msg.typing");
    if (on && !el) { el = addMsg("ai", ""); el.classList.add("typing"); el.innerHTML = "<i></i><i></i><i></i>"; }
    if (!on && el) el.remove();
  }
  function updateProgress() {
    if (quiz()) {
      const i = state.q ? state.q.i : 0;
      $("progress-text").textContent = t("progress")(Math.min(i + 1, 6));
      $("progress-bar").style.width = (i / 6) * 100 + "%";
      $("finish").hidden = true;
      return;
    }
    const n = Math.min(state.turn + 1, 6);
    $("progress-text").textContent = state.turn >= 6 ? t("almost") : t("progress")(n);
    $("progress-bar").style.width = Math.min(100, (state.turn / 6) * 100) + "%";
    $("finish").hidden = state.turn < (state.cfg ? state.cfg.minTurnsForResults : 3);
  }
  function setSending(on) {
    state.sending = on;
    $("send").disabled = on; $("input").disabled = on; $("finish").disabled = on;
  }

  // ---- init ----
  applyLang();
  api("/api/config").then((cfg) => {
    state.cfg = cfg;
    $("input").maxLength = cfg.maxMessageChars;
    if (cfg.previewBanner) { $("preview-banner").textContent = cfg.previewBanner; $("preview-banner").hidden = false; }
    if (cfg.workshopUrl) { $("workshop").href = cfg.workshopUrl; $("workshop").hidden = false; }
    if (quiz()) { $("consent-row").hidden = true; $("start").disabled = false; }
    applyLang();
  }).catch(() => {});

  $("consent").addEventListener("change", (e) => ($("start").disabled = !e.target.checked));

  $("start").addEventListener("click", async () => {
    err("intro-error");
    if (quiz()) return startQuiz();
    $("start").disabled = true;
    try {
      const r = await api("/api/session", { consent: $("consent").checked, lang: state.lang });
      state.sessionId = r.sessionId; state.turn = 0; state.results = null;
      $("messages").innerHTML = "";
      show("chat");
      addMsg("ai", r.reply);
      updateProgress();
      $("input").focus();
    } catch (e) {
      err("intro-error", msgOf(e));
    } finally {
      $("start").disabled = !$("consent").checked;
    }
  });

  async function send(text) {
    if (state.sending) return;
    err("chat-error");
    addMsg("user", text);
    $("input").value = ""; updateCount();
    setSending(true); typing(true);
    try {
      const r = await api("/api/message", { sessionId: state.sessionId, text, lang: state.lang });
      typing(false);
      state.turn = r.turn;
      if (r.reply) addMsg("ai", r.reply);
      updateProgress();
      if (r.done) return goResults();
    } catch (e) {
      typing(false);
      const mine = document.querySelectorAll(".msg.me"); if (mine.length) mine[mine.length - 1].remove();
      $("input").value = text; updateCount();
      err("chat-error", msgOf(e));
      if (e.error === "expired") setTimeout(() => show("intro"), 1500);
    } finally {
      setSending(false);
      if (!$("chat").hidden) $("input").focus();
    }
  }

  $("composer").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = $("input").value.trim();
    if (text) send(text);
  });
  $("input").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); $("composer").requestSubmit(); }
  });
  function updateCount() {
    const max = state.cfg ? state.cfg.maxMessageChars : 500, n = $("input").value.length;
    $("char-count").textContent = n > max * 0.7 ? `${n}/${max}` : "";
  }
  $("input").addEventListener("input", updateCount);
  $("finish").addEventListener("click", () => { if (!state.sending) goResults(); });

  // ---- quiz mode (no AI): tap answers, results computed on the server ----
  function startQuiz() {
    state.q = { i: 0, answers: {} }; state.sessionId = null; state.results = null;
    $("messages").innerHTML = "";
    $("composer").hidden = true; $("finish").hidden = true;
    document.querySelector(".chat-card").classList.add("quiz");
    show("chat");
    addMsg("ai", state.cfg.quiz.opening[state.lang]);
    askQuestion(0);
  }
  function askQuestion(i) {
    const q = state.cfg.quiz.questions[i], box = $("options");
    state.q.i = i; updateProgress();
    addMsg("ai", q[state.lang]);
    box.innerHTML = ""; box.hidden = false;
    const chosen = new Set();
    let next;
    q.options.forEach((o) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "opt"; b.textContent = o[state.lang]; b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", () => {
        if (q.max === 1) return answer(q, [o.id]);
        if (chosen.has(o.id)) chosen.delete(o.id);
        else { if (chosen.size >= q.max) return; chosen.add(o.id); }
        b.setAttribute("aria-pressed", String(chosen.has(o.id)));
        next.disabled = chosen.size === 0;
      });
      box.appendChild(b);
    });
    if (q.max > 1) {
      const hint = document.createElement("p"); hint.className = "hint caption"; hint.textContent = t("pickUpTo")(q.max);
      box.prepend(hint);
      next = document.createElement("button");
      next.type = "button"; next.className = "btn btn-red next"; next.textContent = t("next"); next.disabled = true;
      next.addEventListener("click", () => answer(q, [...chosen]));
      box.appendChild(next);
    }
    const first = box.querySelector(".opt"); if (first) first.focus({ preventScroll: true });
    $("messages").scrollTop = $("messages").scrollHeight;
  }
  function answer(q, ids) {
    state.q.answers[q.id] = ids;
    addMsg("user", ids.map((id) => q.options.find((o) => o.id === id)[state.lang]).join(", "));
    const i = state.q.i + 1;
    if (i < state.cfg.quiz.questions.length) return askQuestion(i);
    $("options").hidden = true;
    finishQuiz();
  }
  async function finishQuiz() {
    show("results");
    $("loading").hidden = false; $("result-body").hidden = true;
    err("results-error"); $("retry-results").hidden = true;
    try {
      const r = await api("/api/quiz", { answers: state.q.answers, lang: state.lang });
      state.sessionId = r.sessionId; state.results = r;
      await new Promise((res) => setTimeout(res, 700)); // a short beat so the matching step registers
      renderResults(r);
    } catch (e) {
      $("loading").hidden = true;
      err("results-error", msgOf(e));
    }
  }

  // ---- results ----
  async function goResults() {
    show("results");
    $("loading").hidden = false; $("result-body").hidden = true;
    err("results-error"); $("retry-results").hidden = true;
    state.sending = true;
    try {
      const r = await api("/api/results", { sessionId: state.sessionId, lang: state.lang });
      state.results = r;
      renderResults(r);
    } catch (e) {
      $("loading").hidden = true;
      err("results-error", msgOf(e));
      $("retry-results").hidden = e.error === "expired";
    } finally {
      state.sending = false;
    }
  }
  $("retry-results").addEventListener("click", goResults);

  function renderResults(r) {
    const en = r.lang === "en";
    state.snapshotDate = r.snapshot_date || "";
    $("summary").textContent = r.summary || "";
    const ol = $("cards"); ol.innerHTML = "";
    r.recommendations.forEach((x) => {
      const li = $("card-tpl").content.firstElementChild.cloneNode(true);
      li.querySelector(".rank").textContent = x.rank;
      li.querySelector(".title-main").textContent = en ? x.title : x.title_th || x.title;
      li.querySelector(".title-sub").textContent = en ? x.title_th : x.title;
      li.querySelector(".what").textContent = en ? x.summary_en : x.summary_th;
      li.querySelector(".reason").textContent = x.reason;
      li.querySelector(".first-step").textContent = x.first_step;
      const chips = li.querySelector(".chips");
      [x.subcategory, x.business_model].filter(Boolean).forEach((c) => {
        const s = document.createElement("span"); s.textContent = c; chips.appendChild(s);
      });
      ol.appendChild(li);
    });
    applyLang(); // fills the card labels and the source note in the current language
    $("loading").hidden = true; $("result-body").hidden = false;
  }

  // ---- email-for-PDF pop-up ----
  // The first download asks for an email (+ required consent). Later downloads in the same
  // session (e.g. after switching TH/EN) skip the form; the server remembers the email.
  const lead = { sent: false, url: null, lang: null };
  const leadValid = () => $("lead-name").value.trim().length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test($("lead-email").value.trim()) && $("lead-consent").checked;
  ["input", "change"].forEach((ev) => $("lead-form").addEventListener(ev, () => { $("lead-submit").disabled = !leadValid(); }));

  function saveBlob(blob) {
    if (lead.url) URL.revokeObjectURL(lead.url);
    lead.url = URL.createObjectURL(blob);
    const a = $("lead-again");
    a.href = lead.url;
    a.download = `yaru-ai-side-hustle-ideas-${state.lang}.pdf`;
    a.click();
  }
  async function fetchPdf(body) {
    let res;
    try {
      res = await fetch("/api/lead", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    } catch (e) { throw { message_th: T.th.offline, message_en: T.en.offline }; }
    if (!res.ok) throw { status: res.status, ...(await res.json().catch(() => ({}))) };
    return res.blob();
  }
  function openLead() {
    const d = $("lead-dialog");
    err("lead-error");
    $("lead-form").hidden = lead.sent; $("lead-done").hidden = !lead.sent;
    if (typeof d.showModal === "function") d.showModal(); else d.setAttribute("open", "");
    if (!lead.sent) $("lead-name").focus();
  }
  $("download").addEventListener("click", async () => {
    if (!state.results) return;
    if (!lead.sent) return openLead();
    if (lead.lang === state.lang && lead.url) return openLead(); // same file again
    $("download").disabled = true;
    try { saveBlob(await fetchPdf({ sessionId: state.sessionId, lang: state.lang })); lead.lang = state.lang; openLead(); }
    catch (e) { err("results-error", msgOf(e)); }
    finally { $("download").disabled = false; }
  });
  $("lead-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!leadValid()) return;
    err("lead-error");
    $("lead-submit").disabled = true; $("lead-submit").textContent = t("leadBusy");
    try {
      const blob = await fetchPdf({
        sessionId: state.sessionId, lang: state.lang,
        email: $("lead-email").value.trim(), name: $("lead-name").value.trim(),
        consent: $("lead-consent").checked, website: $("lead-website").value,
        utm: location.search.slice(1),
      });
      lead.sent = true; lead.lang = state.lang;
      $("lead-form").hidden = true; $("lead-done").hidden = false;
      saveBlob(blob);
    } catch (e2) {
      err("lead-error", msgOf(e2));
    } finally {
      $("lead-submit").textContent = t("leadSubmit"); $("lead-submit").disabled = !leadValid();
    }
  });
  const closeLead = () => $("lead-dialog").close();
  $("lead-cancel").addEventListener("click", closeLead);
  $("lead-close").addEventListener("click", closeLead);
  $("lead-dialog").addEventListener("click", (e) => { if (e.target === $("lead-dialog")) closeLead(); });

  $("restart").addEventListener("click", () => {
    state.sessionId = null; state.turn = 0; state.results = null;
    lead.sent = false; lead.lang = null; if (lead.url) URL.revokeObjectURL(lead.url); lead.url = null;
    $("lead-form").reset(); $("lead-submit").disabled = true;
    if (quiz()) return startQuiz();
    show("intro");
  });
})();
