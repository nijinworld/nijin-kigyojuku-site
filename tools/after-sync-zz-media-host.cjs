// にじいろの古い住所 media.nijin.co.jp は、2026-12-09 の校長の決定で「住所ごと消す」（転送も残さない）。
// このサイトの中の media.nijin.co.jp へのリンクを、にじいろの今の住所 https://nijin.jp/ に書きかえる。
//   - 古い住所の中の記事・一覧は nijin.jp に同じ住所が無いので、どれもトップ https://nijin.jp/ にする。
//   - WordPress から写しなおす（sync-from-wordpress.cjs）と古い住所が戻ってくるので、写したあとに自動で動く（tools/after-sync-*.cjs）。
//   node tools/after-sync-zz-media-host.cjs        （何度動かしても同じ結果）
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const DIRS = ['site', 'nginx'].map(d => path.join(ROOT, d)).filter(d => fs.existsSync(d));
const EXT = /\.(html?|css|js|mjs|cjs|json|xml|txt|conf|svg|webmanifest)$/i;
const RULES = [
  // https://・http://・//（www. 付きも）と、その後ろの住所（パス・?・#）
  [/(?:https?:)?\/\/(?:www\.)?media\.nijin\.co\.jp(?:\/[^\s"'<>)\\]*)?/gi, 'https://nijin.jp/'],
  // JSON の中（https:\/\/…）
  [/(?:https?:)?\\\/\\\/(?:www\.)?media\.nijin\.co\.jp(?:\\\/[^\s"'<>)]*)?/gi, 'https:\\/\\/nijin.jp\\/'],
  // URL の中に入った住所（https%3A%2F%2F…）
  [/https?%3A%2F%2F(?:www\.)?media\.nijin\.co\.jp[^\s"'<>&]*/gi, 'https%3A%2F%2Fnijin.jp%2F'],
  // 文字だけの住所
  [/(?<![\/\w.%-])media\.nijin\.co\.jp/gi, 'nijin.jp'],
];
function walk(d, o = []) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== '.git' && e.name !== 'node_modules') walk(p, o); } else if (EXT.test(e.name)) o.push(p); } return o; }
let files = 0, n = 0;
for (const f of DIRS.flatMap(d => walk(d))) {
  const s = fs.readFileSync(f, 'utf8');
  if (!/media\.nijin\.co\.jp/i.test(s)) continue;
  let t = s, c = 0;
  for (const [re, to] of RULES) t = t.replace(re, () => { c++; return to; });
  if (c) { fs.writeFileSync(f, t); files++; n += c; }
}
console.log(`にじいろの古い住所 media.nijin.co.jp → https://nijin.jp/：${files} ファイル・${n} か所`);
