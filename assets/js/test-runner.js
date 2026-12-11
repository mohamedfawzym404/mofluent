/* MOFLUENT — test runner (shared by tests.html and placement.html) */
(function () {
  var MF = window.MF;

  MF.runTest = function (t, body, opts) {
    opts = opts || {};
    var answers = {};
    var html = "";

    t.sections.forEach(function (sec, si) {
      html += '<div class="card" style="margin-bottom:16px">';
      html += '<div class="card-meta" style="margin-bottom:10px">' +
        (sec.level ? '<span class="badge badge--sky">' + sec.level.toUpperCase() + "</span>" : "") +
        "<h3 style='margin:0'>" + MF.escape(MF.lang() === "ar" ? (sec.nameAr || sec.name) : sec.name) + "</h3></div>";
      if (sec.passage)
        html += '<div class="reader" style="font-size:1rem;background:var(--sky-50);border:1px solid var(--sky-100);border-radius:14px;padding:14px;margin-bottom:14px">' + MF.escape(sec.passage) + "</div>";
      if (sec.script)
        html += '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:14px">' +
          '<button class="btn btn--soft btn--sm" data-play-script="' + si + '">' + MF.t("Play the audio", "شغّل الصوت") + "</button>" +
          '<span style="font-size:.82rem;color:var(--muted)">' + MF.t("You can play it twice.", "تقدر تشغله مرتين.") + "</span></div>";
      sec.questions.forEach(function (q, qi) {
        html += '<div class="q" data-q="' + si + "-" + qi + '">' +
          '<div class="q-stem"><span class="n">' + (qi + 1) + "</span><span>" + MF.escape(q.q) + "</span></div>" +
          '<div class="options">' + q.options.map(function (o, oi) {
            return '<button class="option" type="button" data-i="' + oi + '"><span class="mark">✓</span><span>' + MF.escape(o) + "</span></button>";
          }).join("") + "</div></div>";
      });
      html += "</div>";
    });
    html += '<button class="btn btn--primary" id="submit-test" style="margin-bottom:30px">' +
      MF.t(opts.placement ? "See my level" : "Finish and see my result", opts.placement ? "شوف مستواي" : "خلص وشوف نتيجتي") + "</button>";
    html += '<div id="test-result" style="margin-top:4px"></div>';
    body.innerHTML = html;

    body.addEventListener("click", function (e) {
      var play = e.target.closest("[data-play-script]");
      if (play) {
        MF.speech.say(t.sections[+play.dataset.playScript].script, { rate: 0.85 });
        return;
      }
      var opt = e.target.closest(".option");
      if (opt && !opt.disabled) {
        var qEl = opt.closest(".q");
        qEl.querySelectorAll(".option").forEach(function (o) { o.dataset.state = ""; });
        opt.dataset.state = "correct";
        answers[qEl.dataset.q] = +opt.dataset.i;
      }
    });

    body.querySelector("#submit-test").onclick = function () {
      var groups = {}, order = [];
      t.sections.forEach(function (sec, si) {
        var key = opts.placement ? sec.level : si;
        if (!groups[key]) { groups[key] = { name: opts.placement ? sec.level.toUpperCase() : (MF.lang() === "ar" ? (sec.nameAr || sec.name) : sec.name), score: 0, total: 0 }; order.push(key); }
        sec.questions.forEach(function (q, qi) {
          var el = body.querySelector('[data-q="' + si + "-" + qi + '"]');
          var picked = answers[si + "-" + qi];
          el.querySelectorAll(".option").forEach(function (o, oi) {
            o.disabled = true; o.dataset.state = "";
            if (oi === q.answer) o.dataset.state = "correct";
            else if (oi === picked) o.dataset.state = "wrong";
          });
          groups[key].total++;
          if (picked === q.answer) groups[key].score++;
        });
      });

      var res = document.getElementById("test-result");
      var totalScore = 0, totalQ = 0;
      order.forEach(function (k) { totalScore += groups[k].score; totalQ += groups[k].total; });

      if (opts.placement) {
        var lvls = ["a1", "a2", "b1", "b2", "c1", "c2"];
        var recommend = "a1";
        /* walk up and stop at the first level not passed: a lucky guess at C2
           should not skip the levels underneath */
        for (var i = 0; i < lvls.length; i++) {
          var g = groups[lvls[i]];
          if (g && g.score >= 3) recommend = lvls[i];
          else break;
        }
        var meta = MF.levelMeta[recommend];
        var idx = lvls.indexOf(recommend);
        var next = lvls[Math.min(idx + 1, lvls.length - 1)];
        res.innerHTML =
          '<div class="card card--tint"><h2 style="margin-bottom:6px">' + MF.t("Your starting point: ", "نقطة بدايتك: ") + meta.code + " — " + (MF.lang() === "ar" ? meta.ar : meta.en) + "</h2>" +
          '<p style="color:var(--ink-soft)">' + MF.t("This is an approximate starting point from 24 questions, not a CEFR certificate.", "دي نقطة بداية تقريبية من ٢٤ سؤال، مش شهادة CEFR.") + "</p>" +
          bars(lvls.map(function (l) { return groups[l]; })) +
          '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">' +
          '<a class="btn btn--primary" href="level.html?level=' + recommend + '">' + MF.t("Start " + meta.code, "ابدأ " + meta.code) + "</a>" +
          (next !== recommend ? '<a class="btn btn--ghost" href="level.html?level=' + next + '">' + MF.t("Peek at " + next.toUpperCase(), "بص على " + next.toUpperCase()) + "</a>" : "") +
          "</div></div>";
        MF.store.patch(function (s) { s.placement = { level: recommend, at: new Date().toISOString(), detail: groups }; });
        MF.progress.activity("placement", recommend, "Placement test → " + recommend.toUpperCase());
        MF.progress.xp(15);
      } else {
        var pct = Math.round(totalScore / totalQ * 100);
        var weak = order.map(function (k) { return groups[k]; }).filter(function (p) { return p.score / p.total < 0.6; });
        var strong = order.map(function (k) { return groups[k]; }).filter(function (p) { return p.score / p.total >= 0.8; });
        var pass = totalScore >= (t.passMark || Math.ceil(totalQ * 0.7));
        res.innerHTML =
          '<div class="card card--tint"><h2 style="margin-bottom:6px">' + totalScore + " / " + totalQ + " · " + pct + "%</h2>" +
          '<p style="color:var(--ink-soft)">' + (pass
            ? MF.t("You are ready to move on to A2.", "إنت جاهز تنتقل لـ A2.")
            : MF.t("Keep going: review the weak areas below and try again.", "كمّل: راجع النقاط الضعيفة تحت وحاول تاني.")) + "</p>" +
          bars(order.map(function (k) { return groups[k]; })) +
          (strong.length ? '<p style="font-size:.88rem"><b>' + MF.t("Strong in: ", "قوي في: ") + "</b>" + strong.map(function (x) { return MF.escape(x.name); }).join(", ") + "</p>" : "") +
          (weak.length ? '<p style="font-size:.88rem"><b>' + MF.t("Work on: ", "اشتغل على: ") + "</b>" + weak.map(function (x) { return MF.escape(x.name); }).join(", ") + "</p>" : "") +
          '<p style="font-size:.8rem;color:var(--muted)">' + MF.t("Saved to your progress. This is a progress check, not a CEFR certificate.", "اتحفظ في تقدمك. ده قياس تقدم، مش شهادة CEFR.") + "</p></div>";
        MF.store.patch(function (s) {
          var prev = s.tests[t.id];
          if (!prev || totalScore >= prev.score) s.tests[t.id] = { score: totalScore, total: totalQ, at: new Date().toISOString() };
        });
        MF.progress.xp(totalScore);
        MF.progress.activity("test", t.id, t.title + " " + totalScore + "/" + totalQ);
      }
      res.scrollIntoView({ behavior: "smooth", block: "center" });
    };

    function bars(list) {
      return '<div style="display:grid;gap:10px;margin:14px 0">' + list.map(function (p) {
        var w = Math.round(p.score / p.total * 100);
        return '<div><div style="display:flex;justify-content:space-between;font-size:.85rem;margin-bottom:4px"><b>' + MF.escape(p.name) + "</b><span>" + p.score + "/" + p.total + "</span></div>" +
          '<div class="progress-track" style="background:var(--sky-100)"><div class="progress-fill" style="width:' + w + '%;background:linear-gradient(90deg,var(--sky-400),var(--sky-600))"></div></div></div>';
      }).join("") + "</div>";
    }
  };
})();
