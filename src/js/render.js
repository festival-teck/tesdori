/* 資格ごとの設定と、HTMLを組み立てる共通の関数。
   ブラウザでも、ビルド時（node）でも同じ関数を使うので、書き出したHTMLと画面の表示が必ず一致する。 */
(function(){
  "use strict";
  var W = typeof window !== "undefined" ? window : global.window;

  /* dist は本番の章ごとの出題数（FL：ISTQB CTFL v4.0、TM：ISTQB CTAL-TM v3.0 の試験構成） */
  W.EXAM_CONF = {
    fl: {
      name: "Foundation Level", short: "FL",
      sub: "Foundation Level シラバス 2023V4.0.J02 対応",
      src: "出典：ISTQB® テスト技術者資格制度 Foundation Level シラバス（著作権：International Software Testing Qualifications Board）、日本語翻訳版 Version 2023V4.0.J02（著作権：JSTQB®）。",
      qvar: "QUESTIONS", svar: "MOCK_SETS",
      chapters: { 1: "テストの基礎", 2: "ソフトウェア開発ライフサイクル全体を通してのテスト", 3: "静的テスト",
                  4: "テスト分析と設計", 5: "テスト活動のマネジメント", 6: "テストツール" },
      dist: { 1:8, 2:6, 3:4, 4:11, 5:9, 6:2 }, minutes: 60, points: false,
      storeKey: "jstqb-fl-progress-v1"
    },
    tm: {
      name: "Advanced Level テストマネジメント", short: "AL TM",
      sub: "Advanced Level テストマネジメント シラバス V3.0 対応",
      src: "出典：ISTQB® テスト技術者資格制度 Advanced Level シラバス テストマネジメント（著作権：International Software Testing Qualifications Board）、日本語翻訳版（著作権：JSTQB®）。",
      qvar: "TM_QUESTIONS", svar: "TM_MOCK_SETS",
      chapters: { 1: "テスト活動のマネジメント", 2: "プロダクトのマネジメント", 3: "チームのマネジメント" },
      dist: { 1:26, 2:15, 3:9 }, minutes: 120, points: true,
      storeKey: "jstqb-altm-progress-v1"
    }
  };

  var R = W.R = {};

  /* 選択肢1行分：［正誤の記号］［マークシートの楕円］［選択肢の文］。正誤の記号は CSS（.ok/.ng など）で出す */
  R.mark = function(letter, text){ return '<span class="sym" aria-hidden="true"></span><span class="mk">' + letter + '</span><span class="ot">' + text + '</span>'; };
  /* 赤シート：本文は HTML に入れたまま details で隠す */
  R.sheet = function(body, open){
    return '<details class="sheet"' + (open ? " open" : "") + '><summary><span class="s-close">赤シートをめくって解説を読む</span><span class="s-open">赤シートを戻す</span></summary><div class="under">' + body + '</div></details>';
  };
  /* 章別解説ページがある資格（今は FL だけ）なら、章名をリンクにする */
  R.chapterLink = function(k, ch, text, cls){
    return k === "fl" ? '<a' + (cls ? ' class="' + cls + '"' : '') + ' href="chapter-fl-' + ch + '.html">' + text + '</a>' : (cls ? '<span class="' + cls + '">' + text + '</span>' : text);
  };
  /* 目次の1行 */
  R.tocLine = function(title, page, sub){
    return '<span class="li"><span class="tt">' + title + '</span><span class="ld"></span><span class="pg">' + page + '</span></span>' + (sub ? '<span class="st">' + sub + '</span>' : '');
  };
  /* 誤答の選択肢ごとの「なぜ違うか」。why は options と同じ並びの配列（正解の位置は空文字） */
  R.whyHTML = function(q, order){
    if (!q.why) return "";
    return '<div class="whys-h">ほかの選択肢が違う理由</div><ul class="whys">' + order.map(function(oi, n){
      return q.why[oi] ? '<li><span class="mk">' + "ABCD"[n] + '</span><span>' + q.why[oi] + '</span></li>' : '';
    }).join("") + '</ul>';
  };

  R.exam = function(k){
    var c = W.EXAM_CONF[k], e = {};
    for (var p in c) e[p] = c[p];
    e.key = k;
    e.questions = W[c.qvar] || [];
    e.sets = W[c.svar] || {};
    return e;
  };

  /* 配点：学習目標のKレベルから決める（K2=1点、K3=2点、K4=3点）。k がない問題は1点 */
  R.points = function(e, q){ return e.points ? ({ 3: 2, 4: 3 }[q.k] || 1) : 1; };

  /* 問題IDから毎回同じ並び順を作る（解説ページで正解の位置が偏らないように） */
  R.fixedOrder = function(id, n){
    var h = 2166136261;
    for (var i = 0; i < id.length; i++){ h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
    var rnd = function(){ h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
    var a = []; for (var j = 0; j < n; j++) a.push(j);
    for (var k = n - 1; k > 0; k--){ var r = Math.floor(rnd() * (k + 1)); var t = a[k]; a[k] = a[r]; a[r] = t; }
    return a;
  };

  /* 解説の「1つ目」「2つ目と4つ目」などを、画面に表示している選択肢の記号（A〜D）に置き換える */
  R.explText = function(q, order){
    var s = q.expl;
    if (q.type !== "choice" || !order) return s;
    var L = function(d){ return "ABCD"[order.indexOf(+d - 1)]; };
    s = s.replace(/([1-4])つ目と([1-4])つ目/g, "$1と$2つ目");
    return s.replace(/([1-4](?:[・と][1-4])*)つ目/g, function(m, g){
      var sep = g.indexOf("と") >= 0 ? "と" : "・";
      return "選択肢" + g.split(/[・と]/).map(L).sort().join(sep);
    });
  };

  /* ---------- 問題の誤りの報告 ---------- */
  function stripTags(h){ return String(h).replace(/<br\s*\/?>/g, " ").replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim(); }
  /* 報告用の文面。q は "fl:4-36" の形。問題が見つからなければ null */
  R.reportInfo = function(qparam, where){
    var m = /^([a-z]+):([\w-]+)$/.exec(qparam || "");
    if (!m || !W.EXAM_CONF[m[1]]) return null;
    var e = R.exam(m[1]), q = null;
    e.questions.forEach(function(x){ if (x.id === m[2]) q = x; });
    if (!q) return null;
    var head = stripTags(q.q);
    return "【問題・解説の誤り】\n" +
      "資格：" + e.name + "（" + e.short + "）\n" +
      "問題ID：" + q.id + "（第" + q.ch + "章／シラバス " + q.sec + "）\n" +
      (where ? "表示していた場所：" + String(where).slice(0, 60) + "\n" : "") +
      "問題文の冒頭：" + (head.length > 50 ? head.slice(0, 50) + "…" : head) + "\n" +
      "誤りだと思う点：";
  };
  /* 各問題の「誤りを報告」リンク。Googleフォームの事前入力URL（REPORT_PREFILL）があれば、そこへ直接つなぐ */
  R.reportHTML = function(k, q, where){
    var href;
    if (W.REPORT_PREFILL) href = W.REPORT_PREFILL.replace("__TEXT__", encodeURIComponent(R.reportInfo(k + ":" + q.id, where) || ""));
    else href = "contact.html?q=" + encodeURIComponent(k + ":" + q.id) + "&w=" + encodeURIComponent(where || "");
    return '<div><a class="report" href="' + href + '" target="_blank" rel="noopener">この問題の誤りを報告する（新しいタブ）</a></div>';
  };

  /* ---------- 更新履歴 ---------- */
  function fmtDate(d){ var p = d.split("-"); return +p[0] + "年" + (+p[1]) + "月" + (+p[2]) + "日"; }
  R.lastUpdate = function(){ var c = W.CHANGELOG || []; return c.length ? fmtDate(c[0].date) : ""; };
  R.changelogHTML = function(){
    var c = W.CHANGELOG || [];
    if (!c.length) return '<p class="small muted">まだ記録はありません。</p>';
    return '<dl class="clog">' + c.map(function(x){
      return '<dt><time datetime="' + x.date + '">' + fmtDate(x.date) + '</time></dt><dd><ul>' +
        x.items.map(function(t){ return '<li>' + t + '</li>'; }).join("") + '</ul></dd>';
    }).join("") + '</dl>';
  };

  R.setList = function(e, name){
    var byId = {};
    e.questions.forEach(function(q){ byId[q.id] = q; });
    var list = (e.sets[name] || []).map(function(id){ return byId[id]; }).filter(Boolean);
    return list.sort(function(a, b){ return a.ch - b.ch; });
  };

  /* 問題解説：セット一覧。文章量・節の数・K レベルは問題データから計算する */
  R.setStats = function(e, n){
    var l = R.setList(e, n), k = {}, chars = 0, pts = 0, num = 0;
    l.forEach(function(q){
      chars += stripTags(q.q).length + stripTags(q.options.join("")).length;
      k[q.k] = (k[q.k] || 0) + 1; pts += R.points(e, q);
      if (/<table|<pre/.test(q.q) || q.options.filter(function(o){ o = stripTags(o); return /^\d/.test(o) && o.length <= 22; }).length >= 3) num++;
    });
    return { n: l.length, chars: chars, k: k, pts: pts, num: num };
  };
  function comma(n){ return String(n).replace(/(\d)(?=(\d{3})+$)/g, "$1,"); }
  R.SET_NOTES = {
    fl: { A: "最初の1回に。今の実力と、苦手な章を知るために使います。", B: "苦手な章を解き直した後に。A と同じ配分で、別の問題が出ます。", C: "技法の選び分けを確かめたいときに。デシジョンテーブルの問題が、A・B より1問多くあります。", D: "文章量が最も少ないセットです。時間を短めに区切る練習にも向きます。", E: "文章量が最も多いセットです。本番前に、60分の時間配分を確かめるために残しておきます。" },
    tm: { A: "最初の1回に。4セットの中で文章量が最も少なく、シラバスを一通り読んだ後の確認に向きます。", B: "A の復習が終わった後に。分量と K レベルの構成は A とほぼ同じです。", C: "長い場面設定を読んで判断する練習に。A・B より文章量が3割以上増えます。", D: "仕上げに。K3・K4 の問題が27問と最も多いセットです。120分を計って解いてください。" }
  };
  R.explainListHTML = function(){
    return Object.keys(W.EXAM_CONF).map(function(k){
      var e = R.exam(k), names = Object.keys(e.sets), tm = k === "tm";
      var rows = names.map(function(n){
        var s = R.setStats(e, n);
        return '<tr><td>セット' + n + '</td><td class="n">' + comma(s.chars) + '字</td>' +
          (tm ? '<td class="n">' + (s.k[2] || 0) + '・' + (s.k[3] || 0) + '・' + (s.k[4] || 0) + '</td><td class="n">' + s.pts + '点</td>' : '<td class="n">' + s.num + '問</td>') + '</tr>';
      }).join("");
      return '<div class="card"><h2>' + e.name + '（' + e.short + '）の模擬試験セット</h2><div class="toc">' + names.map(function(n){
          return '<a class="setbtn" href="explain-' + k + '-' + n + '.html">' + R.tocLine("セット" + n, e.sets[n].length + "問", R.SET_NOTES[k][n]) + '</a>';
        }).join("") + '</div>' +
        '<p>どのセットも、章ごとの出題数は同じです（' + Object.keys(e.dist).map(function(c){ return c + '章' + e.dist[c] + '問'; }).join("・") + '）。違うのは、読む量と' + (tm ? '、求められる K レベルです。' : '、数値や図表を扱う問題の数です。') + '</p>' +
        '<table class="dist"><tr><th>セット</th><th class="n">文章量</th>' + (tm ? '<th class="n">K2・K3・K4</th><th class="n">満点</th>' : '<th class="n">数値・図表の問題</th>') + '</tr>' + rows + '</table></div>';
    }).join("");
  };

  /* 問題解説：セットごとの問題と解答・解説 */
  R.explainSetHTML = function(k, name){
    var e = R.exam(k), list = R.setList(e, name);
    var html = '<div class="card"><h1 class="pagetitle">' + e.name + '（' + e.short + '）模擬試験 セット' + name + 'の問題と解説</h1>' +
      '<div class="small muted">全' + list.length + '問。解説は赤シートで隠しています。自分の答えを決めてから、めくって読んでください。</div></div>';
    list.forEach(function(q, i){
      var p = e.points ? R.points(e, q) : 0;
      var ord = R.fixedOrder(q.id, q.options.length);
      html += '<div class="card" id="q' + (i+1) + '"><div class="qhead"><h2 class="qno">問' + (i+1) + '</h2>' + R.chapterLink(k, q.ch, '第' + q.ch + '章 ' + e.chapters[q.ch], "tag") + '<span class="tag">シラバス ' + q.sec + '</span>' +
        (p ? '<span class="tag">' + p + '点</span>' : '') + '<span class="qid">ID ' + q.id + '</span></div>' +
        '<div class="qtext">' + q.q + '</div><ol class="olist">' + ord.map(function(oi, n){
          return '<li data-right="' + (oi === q.answer ? 1 : 0) + '">' + R.mark("ABCD"[n], q.options[oi]) + '</li>';
        }).join("") + '</ol>' +
        R.sheet('<p class="ansline">正解：' + "ABCD"[ord.indexOf(q.answer)] + '　' + q.options[q.answer] + '</p>' +
          '<div>' + R.explText(q, ord) + '</div>' + R.whyHTML(q, ord) + '<p class="basis">根拠：シラバス ' + q.sec + '</p>' +
          R.reportHTML(k, q, "問題解説 セット" + name + " 問" + (i+1))) + '</div>';
    });
    return html;
  };

  /* 用語集 */
  R.glossary = function(){
    return (W.GLOSSARY || []).slice().sort(function(a, b){ return a.yomi.localeCompare(b.yomi, "ja"); });
  };
  R.glossaryCats = function(){
    var cats = ["すべて"];
    (W.GLOSSARY || []).forEach(function(g){ if (cats.indexOf(g.cat) < 0) cats.push(g.cat); });
    return cats;
  };
  R.glossaryCatsHTML = function(cur){
    return R.glossaryCats().map(function(c){
      return '<button class="chip' + (c === cur ? " on" : "") + '" data-cat="' + c + '" aria-pressed="' + (c === cur) + '">' + c + '</button>';
    }).join("");
  };
  R.glossaryListHTML = function(cat, kw){
    var norm = function(t){ return (t.normalize ? t.normalize("NFKC") : t).toLowerCase(); };   /* 全角・半角の違いを無視 */
    kw = norm((kw || "").trim());
    var hit = R.glossary().filter(function(g){
      if (cat !== "すべて" && g.cat !== cat) return false;
      if (!kw) return true;
      return norm([g.term, g.yomi, g.en, g.def, g.note || ""].join(" ")).indexOf(kw) >= 0;
    });
    return hit.length ? hit.map(function(g){
      return '<div class="gl-item" id="gl-' + encodeURIComponent(g.term) + '">' +
        '<div class="gl-head"><h2 class="gl-term">' + g.term + '</h2><span class="gl-en">' + g.en + '</span></div>' +
        '<div class="gl-def">' + g.def + '</div>' +
        (g.note ? '<div class="gl-note"><span class="gl-note-h">現場では</span>' + g.note + '</div>' : '') +
        '<div class="gl-meta"><span class="gl-chip">' + g.cat + '</span><span class="gl-chip">シラバス ' + g.sec + '</span>' +
        (g.see && g.see.length ? '<span class="gl-see">関連：' + g.see.map(function(t){ return '<a href="#gl-' + encodeURIComponent(t) + '" data-see="' + t + '">' + t + '</a>'; }).join("、") + '</span>' : '') + '</div></div>';
    }).join("") : '<div class="small muted">該当する用語がありません。</div>';
  };
})();
