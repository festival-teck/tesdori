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
const dataJs = DATA.map(src).join("");
const appJs = src("js/app.js");
const ver = s => crypto.createHash("md5").update(s).digest("hex").slice(0, 8);

/* ブラウザと同じ render.js をここでも動かして、HTML に中身を書き出す */
const ctx = { window: {}, console };
vm.createContext(ctx);
vm.runInContext(dataJs, ctx);
const R = ctx.window.R;

const NAV = [["practice", "index.html", "問題演習"], ["explain", "explain.html", "問題解説"], ["about", "about.html", "JSTQBとは"], ["glossary", "glossary.html", "用語集"]];
const layout = src("layout.html");
const pages = JSON.parse(src("pages.json"));
const out = { "data.js": dataJs, "app.js": appJs };
const fill = (t, v) => t.replace(/\{\{([A-Z_]+)\}\}/g, (m, k) => { if (!(k in v)) throw new Error("未定義の差し込み：" + m); return v[k]; });

for (const p of pages){
  const isTop = p.page.name === "index";
  const url = SITE + (isTop ? "" : p.file);
  const main = fill(src("pages/" + p.body), {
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
  pages.filter(p => !p.noindex).map(p => `  <url><loc>${SITE}${p.page.name === "index" ? "" : p.file}</loc></url>\n`).join("") + "</urlset>\n";

/* 確認用：全ページを1ファイルにまとめたプレビュー（公開しない。計測・広告タグは入れない） */
const pv = process.argv.indexOf("--preview");
if (pv > 0){
  const bodies = [...new Set(pages.map(p => p.body))].map(b => fill(src("pages/" + b), new Proxy({}, { has: () => true, get: () => "" }))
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
