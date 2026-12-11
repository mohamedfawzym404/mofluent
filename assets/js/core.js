/* ============================================================
   MOFLUENT — core.js
   i18n · storage · chrome (nav/footer) · speech · quiz · popup
   ============================================================ */
(function () {
  "use strict";

  const MF = (window.MF = window.MF || {});
  const LS = "mofluent.v1";

  /* ---------------- language ---------------- */
  MF.lang = () => localStorage.getItem("mofluent.lang") || "en";
  MF.setLang = (l) => {
    localStorage.setItem("mofluent.lang", l);
    MF.applyLang();
  };
  MF.applyLang = () => {
    const l = MF.lang();
    document.documentElement.lang = l;
    document.documentElement.dir = l === "ar" ? "rtl" : "ltr";
    document.body.setAttribute("dir", l === "ar" ? "rtl" : "ltr");
    document.querySelectorAll("[data-en][data-ar]").forEach((el) => {
      const v = el.getAttribute("data-" + l);
      if (v == null) return;
      if (el.hasAttribute("data-html")) el.innerHTML = v;
      else el.textContent = v;
    });
    document.querySelectorAll("[data-ph-en][data-ph-ar]").forEach((el) => {
      el.placeholder = el.getAttribute("data-ph-" + l) || "";
    });
    document.querySelectorAll(".lang-toggle button").forEach((b) => {
      b.setAttribute("aria-pressed", String(b.dataset.lang === l));
    });
    document.dispatchEvent(new CustomEvent("mf:lang", { detail: l }));
  };
  MF.t = (en, ar) => (MF.lang() === "ar" ? ar : en);

  /* ---------------- storage ---------------- */
  const blank = () => ({
    version: 1,
    name: "",
    level: "a1",
    xp: 0,
    streak: { count: 0, last: null, best: 0 },
    minutes: 0,
    words: {},        // word -> {seen,correct,wrong,status,next,due}
    favourites: [],
    reading: {},      // id -> {done,score,total,at}
    listening: {},
    grammar: {},
    speaking: {},
    writing: {},
    tests: {},
    activity: [],
    badges: [],
    placement: null,
  });

  MF.store = {
    read() {
      try {
        const raw = localStorage.getItem(LS);
        if (!raw) return blank();
        return Object.assign(blank(), JSON.parse(raw));
      } catch (e) {
        return blank();
      }
    },
    write(s) {
      try {
        localStorage.setItem(LS, JSON.stringify(s));
      } catch (e) {
        MF.toast(MF.t("Could not save progress on this device.", "مش قادر أحفظ تقدمك على الجهاز ده."));
      }
      document.dispatchEvent(new CustomEvent("mf:store"));
      return s;
    },
    patch(fn) {
      const s = MF.store.read();
      fn(s);
      return MF.store.write(s);
    },
    reset() {
      localStorage.removeItem(LS);
      document.dispatchEvent(new CustomEvent("mf:store"));
    },
  };

  /* ---------------- date helpers ---------------- */
  const today = () => new Date().toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);

  MF.progress = {
    touchStreak() {
      MF.store.patch((s) => {
        const t = today();
        if (s.streak.last === t) return;
        s.streak.count = s.streak.last && daysBetween(s.streak.last, t) === 1 ? s.streak.count + 1 : 1;
        s.streak.last = t;
        s.streak.best = Math.max(s.streak.best || 0, s.streak.count);
      });
    },
    xp(n) {
      MF.store.patch((s) => {
        s.xp = (s.xp || 0) + n;
      });
      MF.progress.touchStreak();
      MF.progress.checkBadges();
    },
    activity(type, id, label) {
      MF.store.patch((s) => {
        s.activity.unshift({ type, id, label, at: new Date().toISOString() });
        s.activity = s.activity.slice(0, 60);
      });
      MF.progress.touchStreak();
    },
    minutes(n) {
      MF.store.patch((s) => {
        s.minutes = Math.round(((s.minutes || 0) + n) * 10) / 10;
      });
    },
    /* spaced repetition: 1, 3, 7, 16, 35 days */
    word(word, correct, key) {
      const INTERVALS = [1, 3, 7, 16, 35];
      MF.store.patch((s) => {
        const w = s.words[key || word] || { seen: 0, correct: 0, wrong: 0, step: 0 };
        w.seen++;
        if (correct) {
          w.correct++;
          w.step = Math.min((w.step || 0) + 1, INTERVALS.length);
          w.status = w.step >= 2 ? "known" : "learning";
        } else {
          w.wrong++;
          w.step = 0;
          w.status = "learning";
        }
        const d = new Date();
        d.setDate(d.getDate() + INTERVALS[Math.max(0, (w.step || 1) - 1)]);
        w.next = d.toISOString().slice(0, 10);
        s.words[key || word] = w;
      });
    },
    fav(word, on) {
      MF.store.patch((s) => {
        const set = new Set(s.favourites);
        on ? set.add(word) : set.delete(word);
        s.favourites = [...set];
      });
    },
    isFav(word) {
      return MF.store.read().favourites.includes(word);
    },
    checkBadges() {
      const s = MF.store.read();
      const got = new Set(s.badges || []);
      const known = Object.values(s.words).filter((w) => w.status === "known").length;
      const readings = Object.keys(s.reading).length;
      const add = (id, cond) => {
        if (cond && !got.has(id)) got.add(id);
      };
      add("first-step", s.xp >= 20);
      add("word-collector", known >= 25);
      add("word-master", known >= 75);
      add("reader", readings >= 3);
      add("bookworm", readings >= 8);
      add("streak-3", (s.streak.best || 0) >= 3);
      add("streak-7", (s.streak.best || 0) >= 7);
      add("grammar-fan", Object.keys(s.grammar).length >= 5);
      add("tester", Object.keys(s.tests).length >= 1);
      if (got.size !== (s.badges || []).length) {
        MF.store.patch((x) => {
          x.badges = [...got];
        });
      }
    },
  };

  /* ---------------- toast ---------------- */
  MF.toast = (msg, ms) => {
    let el = document.querySelector(".toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "toast";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), ms || 2600);
  };

  /* ---------------- speech ---------------- */
  const synth = window.speechSynthesis;
  let voices = [];
  function loadVoices() {
    if (!synth) return;
    voices = synth.getVoices() || [];
  }
  if (synth) {
    loadVoices();
    synth.onvoiceschanged = loadVoices;
  }
  function pickVoice(lang, accent) {
    const want = lang || "en-US";
    const base = want.slice(0, 2);
    let list = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(base));
    if (accent === "en-GB") list = list.filter((v) => /en[-_]GB/i.test(v.lang)).concat(list);
    if (accent === "en-US") list = list.filter((v) => /en[-_]US/i.test(v.lang)).concat(list);
    const prefer = list.find((v) => /natural|google|samantha|daniel|aria|jenny|zira/i.test(v.name));
    return prefer || list[0] || null;
  }
  MF.speech = {
    supported: !!synth,
    say(text, opts) {
      if (!synth) {
        MF.toast(MF.t("This browser cannot speak text.", "المتصفح ده مش بيدعم النطق الصوتي."));
        return;
      }
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const o = opts || {};
      u.lang = o.lang || "en-US";
      u.rate = o.rate || 0.95;
      const v = pickVoice(u.lang, o.accent);
      if (v) u.voice = v;
      synth.speak(u);
    },
    stop() {
      if (synth) synth.cancel();
    },
  };

  /* Sentence-by-sentence player: exact highlighting, seekable */
  MF.Player = function (opts) {
    const state = {
      sentences: opts.sentences || [],
      index: 0,
      playing: false,
      rate: 1,
      accent: opts.accent || "en-US",
      onIndex: opts.onIndex || function () {},
      onEnd: opts.onEnd || function () {},
    };
    function speakFrom(i) {
      if (!synth) {
        MF.toast(MF.t("This browser cannot speak text. Read the text instead.", "المتصفح ده مش بيدعم النطق. اقرأ النص بدل الصوت."));
        state.playing = false;
        opts.onState && opts.onState(false);
        return;
      }
      synth.cancel();
      if (i >= state.sentences.length) {
        state.playing = false;
        state.index = 0;
        opts.onState && opts.onState(false);
        state.onIndex(0, state.sentences.length);
        state.onEnd();
        return;
      }
      state.index = i;
      state.onIndex(i, state.sentences.length);
      const u = new SpeechSynthesisUtterance(state.sentences[i]);
      u.lang = state.accent;
      u.rate = state.rate;
      const v = pickVoice(state.accent, state.accent);
      if (v) u.voice = v;
      u.onend = () => {
        if (!state.playing) return;
        speakFrom(i + 1);
      };
      u.onerror = () => {
        if (!state.playing) return;
        speakFrom(i + 1);
      };
      synth.speak(u);
    }
    return {
      play(from) {
        state.playing = true;
        opts.onState && opts.onState(true);
        speakFrom(typeof from === "number" ? from : state.index);
      },
      pause() {
        state.playing = false;
        if (synth) synth.cancel();
        opts.onState && opts.onState(false);
      },
      toggle() {
        state.playing ? this.pause() : this.play();
      },
      stop() {
        state.playing = false;
        if (synth) synth.cancel();
        state.index = 0;
        state.onIndex(0, state.sentences.length);
        opts.onState && opts.onState(false);
      },
      seek(i) {
        const was = state.playing;
        state.playing = false;
        if (synth) synth.cancel();
        state.index = Math.max(0, Math.min(i, state.sentences.length - 1));
        state.onIndex(state.index, state.sentences.length);
        if (was) {
          state.playing = true;
          speakFrom(state.index);
        }
      },
      setRate(r) {
        state.rate = r;
        if (state.playing) {
          state.playing = false;
          if (synth) synth.cancel();
          state.playing = true;
          speakFrom(state.index);
        }
      },
      get index() {
        return state.index;
      },
      get playing() {
        return state.playing;
      },
      get total() {
        return state.sentences.length;
      },
    };
  };

  /* ---------------- text → sentences / words ---------------- */
  MF.splitSentences = (text) => {
    const out = [];
    const re = /[^.!?…]+[.!?…]+["')\]]*\s*/g;
    let m;
    while ((m = re.exec(text)) !== null) out.push(m[0].trim());
    if (!out.length && text.trim()) out.push(text.trim());
    return out.filter(Boolean);
  };

  MF.escape = (s) =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* wrap words for click-to-look-up */
  MF.markWords = (sentence) =>
    String(sentence)
      .split(/([A-Za-z][A-Za-z'’-]*)/)
      .map((part, i) => (i % 2 ? '<span class="word">' + MF.escape(part) + "</span>" : MF.escape(part)))
      .join("");

  /* ---------------- word popup ---------------- */
  MF.dict = null; // loaded per level
  MF.setDict = (entries) => {
    MF.dict = new Map();
    (entries || []).forEach((e) => MF.dict.set(e.word.toLowerCase(), e));
  };
  MF.lookup = (w) => {
    if (!MF.dict) return null;
    const k = String(w).toLowerCase().replace(/[^a-z'’-]/g, "");
    return MF.dict.get(k) || null;
  };

  MF.popup = {
    el: null,
    ensure() {
      if (this.el) return this.el;
      const d = document.createElement("div");
      d.className = "popup";
      d.innerHTML = '<div id="popup-body"></div>';
      document.body.appendChild(d);
      this.el = d;
      document.addEventListener("click", (e) => {
        if (!d.contains(e.target) && !e.target.closest(".word")) d.classList.remove("show");
      });
      window.addEventListener("scroll", () => d.classList.remove("show"), { passive: true });
      return d;
    },
    show(word, anchor) {
      const el = this.ensure();
      const entry = MF.lookup(word);
      const body = el.querySelector("#popup-body");
      if (!entry) {
        body.innerHTML =
          '<h4>' + MF.escape(word) + "</h4>" +
          '<p class="ar">' + MF.t("Not in the A1 dictionary yet.", "الكلمة دي مش موجودة في قاموس A1 لسه.") + "</p>" +
          '<div class="popup-actions">' +
          '<button class="btn btn--sm btn--soft" data-say>' + MF.t("Pronounce", "انطقها") + "</button>" +
          '<button class="btn btn--sm btn--ghost" data-save>' + MF.t("Save to My Words", "احفظها في كلماتي") + "</button>" +
          "</div>";
      } else {
        const fav = MF.progress.isFav(entry.word);
        body.innerHTML =
          '<h4>' + MF.escape(entry.word) + ' <span class="type">' + MF.escape(entry.type) + "</span></h4>" +
          '<div class="ar">' + MF.escape(entry.ar) + "</div>" +
          '<div class="ex">' + MF.escape(entry.example) + "<em>" + MF.escape(entry.exampleAr) + "</em></div>" +
          '<div class="popup-actions">' +
          '<button class="btn btn--sm btn--soft" data-say>' + MF.t("Pronounce", "انطقها") + "</button>" +
          '<button class="btn btn--sm ' + (fav ? "btn--navy" : "btn--ghost") + '" data-fav>' +
          (fav ? MF.t("Saved ★", "محفوظة ★") : MF.t("Save word", "احفظ الكلمة")) + "</button>" +
          "</div>";
      }
      const r = anchor.getBoundingClientRect();
      el.classList.add("show");
      const w = el.offsetWidth, h = el.offsetHeight;
      let left = r.left + window.scrollX + r.width / 2 - w / 2;
      left = Math.max(12 + window.scrollX, Math.min(left, window.scrollX + document.documentElement.clientWidth - w - 12));
      let top = r.bottom + window.scrollY + 10;
      if (r.bottom + h + 30 > window.innerHeight) top = r.top + window.scrollY - h - 10;
      el.style.left = left + "px";
      el.style.top = top + "px";
      body.querySelector("[data-say]").onclick = () => MF.speech.say(word, { rate: 0.85 });
      const saveBtn = body.querySelector("[data-save]");
      if (saveBtn)
        saveBtn.onclick = () => {
          MF.progress.word(word, false, "custom:" + word.toLowerCase());
          MF.toast(MF.t("Saved to My Words", "اتحفظت في كلماتي"));
          el.classList.remove("show");
        };
      const favBtn = body.querySelector("[data-fav]");
      if (favBtn)
        favBtn.onclick = () => {
          const on = !MF.progress.isFav(entry.word);
          MF.progress.fav(entry.word, on);
          MF.toast(on ? MF.t("Added to favourites", "اتضافت للمفضلة") : MF.t("Removed from favourites", "اتشالت من المفضلة"));
          el.classList.remove("show");
        };
    },
  };

  /* ---------------- quiz engine ---------------- */
  MF.quiz = function (root, questions, onDone) {
    const state = { answered: {}, score: 0 };
    root.innerHTML =
      '<div class="q-list"></div>' +
      '<div style="display:flex;gap:10px;align-items:center;margin-top:18px;flex-wrap:wrap">' +
      '<button class="btn btn--primary" data-check>' + MF.t("Check answers", "صحّح الإجابات") + "</button>" +
      '<button class="btn btn--ghost btn--sm" data-retry>' + MF.t("Try again", "حاول تاني") + "</button>" +
      "</div>" +
      '<div class="quiz-result" role="status"></div>';

    const list = root.querySelector(".q-list");
    const render = () => {
      state.answered = {};
      state.score = 0;
      list.innerHTML = questions
        .map(
          (q, i) =>
            '<div class="q" data-q="' + i + '">' +
            '<div class="q-stem"><span class="n">' + (i + 1) + "</span><span>" + MF.escape(q.q) + "</span></div>" +
            '<div class="options">' +
            q.options
              .map(
                (o, j) =>
                  '<button class="option" type="button" data-i="' + j + '"><span class="mark">✓</span><span>' + MF.escape(o) + "</span></button>"
              )
              .join("") +
            "</div>" +
            (q.explain ? '<div class="q-feedback" hidden>' + MF.escape(q.explain) + "</div>" : "") +
            "</div>"
        )
        .join("");
      root.querySelector(".quiz-result").classList.remove("show");
    };
    render();

    list.addEventListener("click", (e) => {
      const btn = e.target.closest(".option");
      if (!btn) return;
      const qEl = btn.closest(".q");
      const qi = +qEl.dataset.q;
      if (state.answered[qi] != null) return;
      state.answered[qi] = +btn.dataset.i;
      qEl.querySelectorAll(".option").forEach((o) => (o.disabled = true));
      btn.dataset.state = "correct";
    });

    root.querySelector("[data-check]").onclick = () => {
      let score = 0;
      questions.forEach((q, i) => {
        const qEl = list.querySelector('[data-q="' + i + '"]');
        const picked = state.answered[i];
        const opts = qEl.querySelectorAll(".option");
        opts.forEach((o, j) => {
          o.dataset.state = "";
          if (j === q.answer) o.dataset.state = "correct";
          else if (j === picked) o.dataset.state = "wrong";
          o.disabled = true;
        });
        const fb = qEl.querySelector(".q-feedback");
        if (fb) fb.hidden = false;
        if (picked === q.answer) score++;
      });
      state.score = score;
      const box = root.querySelector(".quiz-result");
      box.textContent =
        MF.t("Score: ", "النتيجة: ") + score + " / " + questions.length + " — " +
        (score === questions.length
          ? MF.t("Perfect. ", "كامل. ") : score >= questions.length * 0.6
          ? MF.t("Good work. ", "شغل حلو. ")
          : MF.t("Review the lesson and try again. ", "راجع الدرس وحاول تاني. "));
      box.classList.add("show");
      onDone && onDone(score, questions.length);
    };

    root.querySelector("[data-retry]").onclick = () => {
      render();
    };
  };

  /* ---------------- chrome: nav + footer ---------------- */
  const FB = "https://www.facebook.com/mohamedfawzyelsisy1";
  const ICON = {
    fb: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 21v-7h2.4l.4-2.9h-2.8V9.3c0-.8.2-1.4 1.4-1.4h1.5V5.3c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.1H8v2.9h2.5V21h3z"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    search:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  };

  const NAV_ITEMS = [
    { href: "level.html", en: "Levels", ar: "المستويات" },
    { href: "vocabulary.html", en: "Vocabulary", ar: "المفردات" },
    { href: "reading.html", en: "Reading", ar: "القراءة" },
    { href: "listening.html", en: "Listening", ar: "الاستماع" },
    { href: "grammar.html", en: "Grammar", ar: "القواعد" },
    { href: "speaking.html", en: "Speaking", ar: "التحدث" },
    { href: "writing.html", en: "Writing", ar: "الكتابة" },
    { href: "challenges.html", en: "Challenges", ar: "التحديات" },
    { href: "tests.html", en: "Tests", ar: "الاختبارات" },
    { href: "https://wa.me/201101318719", en: "Contact", ar: "للتواصل", external: true },
  ];

  MF.mountChrome = function (active) {
    const code = MF.levelCode();
    const lvl = MF.currentLevel();
    document.querySelectorAll("[data-bc-level]").forEach(function (a) {
      a.textContent = code;
      a.setAttribute("href", "level.html?level=" + lvl);
    });
    if (document.title.indexOf("A1") > -1) document.title = document.title.replace("A1", code);
    const header = document.getElementById("site-header");
    if (header) {
      header.innerHTML =
        '<div class="author-strip"><div class="container">' +
        '<span data-en="Created by: Mohamed Fawzy" data-ar="إنشاء: Mohamed Fawzy">Created by: Mohamed Fawzy</span>' +
        '<span class="dot">·</span>' +
        '<a href="' + FB + '" target="_blank" rel="noopener">' + ICON.fb +
        '<span data-en="Facebook" data-ar="فيسبوك">Facebook</span></a>' +
        "</div></div>" +
        '<nav class="nav" id="nav"><div class="container">' +
        '<a class="brand" href="index.html"><span class="brand-mark">M</span>' +
        '<span>MOFLUENT<small data-en="Your English Journey Starts Here." data-ar="رحلتك في الإنجليزي تبدأ هنا">Your English Journey Starts Here.</small></span></a>' +
        '<div class="nav-links">' +
        NAV_ITEMS.map(
          (n) =>
            '<a href="' + (n.external ? n.href : n.href + "?level=" + MF.currentLevel()) + '"' +
            (n.external ? ' target="_blank" rel="noopener"' : "") +
            (n.href === active ? ' aria-current="page"' : "") +
            ' data-en="' + n.en + '" data-ar="' + n.ar + '">' + n.en + "</a>"
        ).join("") +
        "</div>" +
        '<div class="nav-actions">' +
        '<div class="lang-toggle" role="group" aria-label="Language">' +
        '<button type="button" data-lang="en" aria-pressed="true">EN</button>' +
        '<button type="button" data-lang="ar" aria-pressed="false">AR</button>' +
        "</div>" +
        '<a class="btn btn--sm btn--primary" href="dashboard.html" data-en="My progress" data-ar="تقدمي">My progress</a>' +
        '<button class="icon-btn nav-toggle" type="button" aria-label="Menu" aria-expanded="false">' + ICON.menu + "</button>" +
        "</div></div></nav>";
      header.querySelectorAll(".lang-toggle button").forEach((b) => {
        b.addEventListener("click", () => MF.setLang(b.dataset.lang));
      });
      const nav = header.querySelector("#nav");
      header.querySelector(".nav-toggle").addEventListener("click", () => {
        nav.classList.toggle("open");
        const open = nav.classList.contains("open");
        header.querySelector(".nav-toggle").setAttribute("aria-expanded", String(open));
      });
    }

    const footer = document.getElementById("site-footer");
    if (footer) {
      const col = (titleEn, titleAr, items) =>
        "<div><h5 data-en=\"" + titleEn + "\" data-ar=\"" + titleAr + "\">" + titleEn + "</h5>" +
        items.map((i) => '<a href="' + i[0] + '" data-en="' + i[1] + '" data-ar="' + i[2] + '">' + i[1] + "</a>").join("") +
        "</div>";
      footer.innerHTML =
        '<div class="container"><div class="footer-grid">' +
        "<div>" +
        '<a class="brand" href="index.html"><span class="brand-mark">M</span><span>MOFLUENT<small data-en="Your English Journey Starts Here." data-ar="رحلتك في الإنجليزي تبدأ هنا">Your English Journey Starts Here.</small></span></a>' +
        '<p style="margin-top:14px;font-size:.9rem;max-width:320px" data-en="A complete English learning platform from A1 to C2, built around real reading, real listening and steady daily practice." data-ar="منصة تعلّم إنجليزي كاملة من A1 لـ C2، مبنية على قراءة حقيقية واستماع حقيقي وممارسة يومية ثابتة.">A complete English learning platform from A1 to C2, built around real reading, real listening and steady daily practice.</p>' +
        "</div>" +
        col("Learn", "اتعلم", [
          ["level.html", "Levels A1–C2", "المستويات A1–C2"],
          ["vocabulary.html", "Vocabulary", "المفردات"],
          ["reading.html", "Reading library", "مكتبة القراءة"],
          ["listening.html", "Listening lab", "معمل الاستماع"],
        ]) +
        col("Practice", "اتمرن", [
          ["grammar.html", "Grammar academy", "أكاديمية القواعد"],
          ["speaking.html", "Speaking", "التحدث"],
          ["writing.html", "Writing lab", "الكتابة"],
          ["challenges.html", "Challenges", "التحديات"],
        ]) +
        col("Progress", "تقدمك", [
          ["dashboard.html", "My dashboard", "لوحة تقدمي"],
          ["revision.html", "Smart revision", "المراجعة الذكية"],
          ["tests.html", "Tests & exams", "الاختبارات"],
          ["placement.html", "Find my level", "حدد مستواك"],
        ]) +
        "</div>" +
        '<div class="footer-bottom"><span data-en="MOFLUENT — Your English Journey Starts Here." data-ar="MOFLUENT — رحلتك في الإنجليزي تبدأ هنا">MOFLUENT — Your English Journey Starts Here.</span>' +
        '<span><span data-en="Created by" data-ar="إنشاء">Created by</span> Mohamed Fawzy · <a href="' + FB + '" target="_blank" rel="noopener">Facebook</a></span></div>' +
        "</div>";
    }

    /* reveal on scroll: only below-the-fold items start hidden, and a
       timer guarantees nothing can stay invisible if the observer never fires */
    const revealEls = [].slice.call(document.querySelectorAll(".reveal"));
    if ("IntersectionObserver" in window) {
      const vh = window.innerHeight;
      revealEls.forEach((el) => { if (el.getBoundingClientRect().top > vh * 0.92) el.classList.add("pending"); });
      const io = new IntersectionObserver(
        (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }),
        { threshold: 0.08, rootMargin: "0px 0px -30px 0px" }
      );
      revealEls.forEach((el) => { if (el.classList.contains("pending")) io.observe(el); });
      setTimeout(() => revealEls.forEach((el) => el.classList.add("in")), 4000);
    }

    /* count reading time while the tab is visible */
    let last = Date.now();
    setInterval(() => {
      const now = Date.now();
      if (document.visibilityState === "visible" && now - last < 70000) MF.progress.minutes((now - last) / 60000);
      last = now;
    }, 30000);

    MF.applyLang();
  };

  MF.ready = (fn) => {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn);
    else fn();
  };

  /* shared helpers for pages */
  MF.levelMeta = {
    a1: { code: "A1", en: "Beginner", ar: "مبتدئ" },
    a2: { code: "A2", en: "Elementary", ar: "أساسي" },
    b1: { code: "B1", en: "Intermediate", ar: "متوسط" },
    b2: { code: "B2", en: "Upper Intermediate", ar: "فوق المتوسط" },
    c1: { code: "C1", en: "Advanced", ar: "متقدم" },
    c2: { code: "C2", en: "Proficiency", ar: "إتقان" },
  };
  MF.currentLevel = () => new URLSearchParams(location.search).get("level") || MF.store.read().level || "a1";
  MF.levelCode = () => (MF.levelMeta[MF.currentLevel()] || MF.levelMeta.a1).code;
  MF.data = (name, level) => "data/" + (level || MF.currentLevel()) + "/" + name + ".json";

  /* A level whose lessons are not published yet: say so plainly instead of showing an empty page. */
  MF.levelSoon = function () {
    if (document.getElementById("level-soon")) return;
    var code = MF.levelCode();
    var box = document.createElement("div");
    box.id = "level-soon";
    box.style.cssText = "max-width:1100px;margin:18px auto 0;padding:14px 18px;border:1px solid #cfe3f7;background:#eef7ff;border-radius:12px;font-size:15px;line-height:1.55;color:#0f2a44";
    box.innerHTML = "<b>" + MF.t(code + " is still being written.", "المستوى " + code + " لسه بيتكتب.") + "</b> " +
      MF.t("There is no placeholder content on this page: this level simply has no lessons published yet.", "مفيش محتوى وهمي هنا: المستوى ده لسه مفيش له دروس منشورة.") +
      ' <a href="level.html" style="font-weight:700">' + MF.t("See which levels are ready", "شوف المستويات الجاهزة") + "</a>";
    var main = document.querySelector("main") || document.body;
    main.insertBefore(box, main.firstChild);
  };

  MF.loadJSON = (path) => fetch(path).then((r) => {
    if (r.ok) return r.json();
    if (/^data\/(a2|b1|b2|c1|c2)\//.test(path)) MF.levelSoon();
    return Promise.reject(new Error(path + " " + r.status));
  });
})();
