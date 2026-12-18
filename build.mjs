// テスドリのビルド：  node build.mjs          … src/ から公開用ファイルをリポジトリ直下へ書き出す
//                     node build.mjs --preview 出力先.html … 全ページ入りの確認用1ファイル
//                     node build.mjs --check  … 書き出さずに、今あるファイルと一致するかだけ確認する
// 直下の *.html・data.js・app.js・sitemap.xml は生成物。直接編集せず、src/ を直してビルドすること。
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const src = f => fs.readFileSync(path.join(ROOT, "src", f), "utf8");
const SITE = "https://tesdori.labfond.com/";
const ADS = '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-8669900012623128" crossorigin="anonymous"></script>\n';

/* data.js に連結する順番 */
const DATA = [
  "data/fl-questions-1.js", "data/fl-questions-2.js", "data/fl-questions-3.js", "data/fl-questions-calc.js",
  "data/fl-questions-4.js", "data/fl-questions-calc2.js", "data/fl-mock-sets.js",
  "data/tm-questions-1.js", "data/tm-questions-2.js", "data/tm-questions-3.js", "data/tm-mock-sets.js",
  "data/glossary.js", "data/changelog.js", "data/report-prefill.js", "js/render.js"
];
/* 誤答の理由：src/data/fl-why/ch*.txt。「問題ID」の行の下に「選択肢の番号（0始まり） 理由」を並べる。
   問題データと突き合わせ、正解に理由がある・誤答の理由が抜けている場合は止める */
function whyJs(base){
  const c = { window: {} }; vm.createContext(c); vm.runInContext(base, c);
  const byId = Object.fromEntries(c.window.QUESTIONS.map(q => [q.id, q])), out = {};
  for (const f of fs.readdirSync(path.join(ROOT, "src/data/fl-why")).sort()){
    let id = null;
    for (const line of src("data/fl-why/" + f).split("\n").filter(Boolean)){
      const m = /^([0-3]) (.+)$/.exec(line);
      if (!m){ id = line.trim(); if (!byId[id] || out[id]) throw new Error(f + "：問題IDが誤りか重複：" + line); out[id] = ["", "", "", ""]; continue; }
      if (+m[1] === byId[id].answer || out[id][+m[1]]) throw new Error(f + "：" + id + " の " + m[1] + " は正解か重複");
      out[id][+m[1]] = m[2].replace(/&/g, "&amp;").replace(/</g, "&lt;");
    }
  }
  for (const id of Object.values(c.window.MOCK_SETS).flat())
    if (!out[id] || out[id].filter(Boolean).length !== 3) throw new Error("誤答の理由が足りない：" + id);
  return "/* 誤答の選択肢ごとの理由（options と同じ並び。正解の位置は空） */\nwindow.FL_WHY = " + JSON.stringify(out) + ";\nwindow.QUESTIONS.forEach(function(q){ if (window.FL_WHY[q.id]) q.why = window.FL_WHY[q.id]; });\n";
}
const base = DATA.map(src);
base.splice(DATA.indexOf("js/render.js"), 0, whyJs(base.join("")));
const dataJs = base.join("");
const appJs = src("js/app.js");
const ver = s => crypto.createHash("md5").update(s).digest("hex").slice(0, 8);

/* ブラウザと同じ render.js をここでも動かして、HTML に中身を書き出す */
const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(dataJs, ctx);
const R = ctx.window.R;

const NAV = [["practice", "index.html", "問題演習"], ["explain", "explain.html", "問題解説"], ["about", "about.html", "JSTQBとは"], ["glossary", "glossary.html", "用語集"]];
/* 検索エンジンに伝える URL。Cloudflare が /about.html を /about へ転送するので、転送先の .html なしにそろえる */
const pageUrl = p => SITE + (p.page.name === "index" ? "" : p.file.replace(/\.html$/, ""));
const layout = src("layout.html");
const pages = JSON.parse(src("pages.json"));
const out = { "data.js": dataJs, "app.js": appJs };
const fill = (t, v) => t.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => { if (!(k in v)) throw new Error("未定義の差し込み：" + m); return v[k]; });

/* 本文中の [[用語]] を用語集へのリンクにする（用語集にない言葉は止める） */
const terms = new Set(ctx.window.GLOSSARY.map(g => g.term));
const gloss = s => s.replace(/\[\[(.+?)\]\]/g, (m, t) => { if (!terms.has(t)) throw new Error("用語集にない：" + t); return `<a class="gt" href="glossary.html#gl-${encodeURIComponent(t)}">${t}</a>`; });
/* 章別解説ページの枠（見出し・出題数の表・関連リンク）。数字は data から計算する */
const FL_K = { 1: [2, 6, 0], 2: [2, 4, 0], 3: [2, 2, 0], 4: [0, 6, 5], 5: [1, 5, 3], 6: [1, 1, 0] };   /* ISTQB Exam Structures and Rules Tables v1.18（2026-05-27） */
const FL_MIN = { 1: 180, 2: 130, 3: 80, 4: 390, 5: 335, 6: 20 };   /* シラバス 2023V4.0.J02 の学習時間 */
function chapterPage(p, body){
  const n = p.chapter, e = R.exam("fl"), all = e.questions.filter(q => q.ch === n), by = t => all.filter(q => q.type === t).length;
  const k = FL_K[n].map((c, i) => c ? `K${i + 1} が${c}問` : "").filter(Boolean).join("、");
  const sets = Object.keys(e.sets).map(s => { const l = R.setList(e, s), at = l.findIndex(q => q.ch === n) + 1; return `<li><a href="explain-fl-${s}.html#q${at}">セット${s} の問${at}〜${at + l.filter(q => q.ch === n).length - 1}</a></li>`; }).join("");
  const tl = i => pages.find(x => x.chapter === i);
  return `  <section id="view-${p.page.name}">
    <div class="topbar"><a class="linkbtn" href="explain.html">← 問題解説の一覧へ</a></div>
    <article class="card prose">
      <h1 class="pagetitle">${p.heading}</h1>
      <table class="facts">
        <tr><th>本番の出題数</th><td>40問中 ${e.dist[n]}問（${k}）</td></tr>
        <tr><th>シラバスの学習時間</th><td>${FL_MIN[n]}分</td></tr>
        <tr><th>当サイトの問題</th><td>4択 ${by("choice")}問${by("calc") ? "、計算 " + by("calc") + "問" : ""}${by("written") ? "、記述 " + by("written") + "問" : ""}</td></tr>
      </table>
${gloss(body)}
      <h2>この章の問題を解く</h2>
      <p><a class="btn primary bigbtn" href="index.html#fl/ch${n}">第${n}章の4択 ${by("choice")}問を解く</a></p>
      <p>模擬試験のセットでは、次の位置にこの章の問題があります。</p>
      <ul class="cols">${sets}</ul>
      <nav class="chnav" aria-label="前後の章">${n > 1 ? `<a href="${tl(n - 1).file}">前の章：${tl(n - 1).heading.replace(/：.*/, "")}</a>` : "<span></span>"}${n < 6 ? `<a href="${tl(n + 1).file}">次の章：${tl(n + 1).heading.replace(/：.*/, "")}</a>` : ""}</nav>
      <p class="small muted">この解説は、JSTQB Foundation Level シラバス Version 2023V4.0.J02 をもとに当サイトが独自に書いたものです。かっこ内の数字はシラバスの節番号です。出題数と K レベルの内訳は、ISTQB の Exam Structures and Rules Tables v1.18（2026年5月27日付）によります。正式な内容は<a href="https://jstqb.jp/dl/JSTQB-SyllabusFoundation_VersionV40.J02.pdf" target="_blank" rel="noopener">公式シラバス</a>でご確認ください。例題はすべてオリジナルです。</p>
    </article>
  </section>
`;
}
const CHAPTERS_TOC = () => pages.filter(p => p.chapter).map(p => `<a class="chapter" href="${p.file}"><span class="t">${p.heading.replace(/^FL /, "")}</span><span class="small muted">本番${R.exam("fl").dist[p.chapter]}問</span></a>`).join("");
const bodyOf = p => p.chapter ? chapterPage(p, src("pages/" + p.body)) : gloss(src("pages/" + p.body));

for (const p of pages){
  const isTop = p.page.name === "index";
  const url = pageUrl(p);
  const main = fill(bodyOf(p), {
    get CHAPTERS_TOC(){ return CHAPTERS_TOC(); },
    get EXPLAIN_SET(){ return R.explainSetHTML(p.page.exam, p.page.set); },
    get EXPLAIN_LIST(){ return R.explainListHTML(); },
    get CHANGELOG(){ return R.changelogHTML(); },
    get GLOSSARY_CATS(){ return R.glossaryCatsHTML("すべて"); },
    get GLOSSARY_LIST(){ return R.glossaryListHTML("すべて", ""); }
  });
  out[p.file] = fill(layout, {
    TITLE: p.title, DESC: p.description, OGTYPE: isTop ? "website" : "article",
    BASE: p.file === "404.html" ? `<base href="${SITE}">\n` : "",
    HEADLINKS: p.noindex ? '<meta name="robots" content="noindex">\n' : `<link rel="canonical" href="${url}">\n<meta property="og:url" content="${url}">\n`,
    CSS: src("style.css"),
    ADS: p.ads ? ADS : "",
    SITENAME: (t => isTop ? `<h1>${t}</h1>` : `<div>${t}</div>`)('<a class="sitename" id="home-link" href="index.html">テスドリ</a>'),
    NAV: NAV.map(([k, h, t]) => `    <a href="${h}" data-nav="${k}"${k === p.nav ? ' class="on" aria-current="page"' : ""}>${t}</a>\n`).join(""),
    MAIN: main, UPDATED: R.lastUpdate(),
    PAGE: JSON.stringify(p.page).replace(/":/g, '": ').replace(/,"/g, ', "'),
    DATA_V: ver(dataJs), APP_V: ver(appJs)
  });
  if (p.noindex && p.ads) throw new Error(p.file + "：noindex のページに AdSense を置いている");
}
out["sitemap.xml"] = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  pages.filter(p => !p.noindex).map(p => `  <url><loc>${pageUrl(p)}</loc></url>\n`).join("") + "</urlset>\n";

/* 確認用：全ページを1ファイルにまとめたプレビュー（公開しない。計測・広告タグは入れない） */
const pv = process.argv.indexOf("--preview");
if (pv > 0){
  const bodies = pages.filter((p, i) => pages.findIndex(x => x.body === p.body) === i).map(p => fill(bodyOf(p), new Proxy({ CHAPTERS_TOC: CHAPTERS_TOC() }, { has: () => true, get: (t, k) => t[k] || "" }))
    .replace(/(<section id="view-(?!top")[^"]*")(?: class="hidden")?/g, '$1 class="hidden"')).join("\n");
  let h = out["index.html"].replace(/<!-- Google tag[\s\S]*?<\/script>\s*<script>[\s\S]*?<\/script>\n/, "").replace(ADS, "").replace(/<link rel="canonical".*\n/, "");
  h = h.replace(/(<main id="main">)[\s\S]*?(<\/main>)/, (m, a, b) => a + "\n" + bodies + b)
    .replace(/<script src="data\.js[\s\S]*?<script src="app\.js.*\n/, () => `<script>window.PREVIEW=true;</script>\n<script>${dataJs}</script>\n<script>${appJs}</script>\n`);
  fs.writeFileSync(process.argv[pv + 1], h);
  console.log("プレビュー：" + process.argv[pv + 1]);
  process.exit(0);
}

const check = process.argv.includes("--check");
let diff = 0;
for (const [f, s] of Object.entries(out)){
  const to = path.join(ROOT, f), same = fs.existsSync(to) && fs.readFileSync(to, "utf8") === s;
  if (!same){ diff++; console.log((check ? "不一致：" : "更新：") + f); if (!check) fs.writeFileSync(to, s); }
}
console.log(`${Object.keys(out).length}ファイル中、${diff}ファイルが${check ? "不一致" : "変わりました"}`);
if (check && diff) process.exit(1);
