// 起業塾のページが、採用サイト（https://recruit.nijin.co.jp/ と昔の https://nijin.co.jp/recruit/）の画像を直に使っているところを、
// 起業塾のサイトの中の写し（site/images/recruit/年/月/…）に向けかえる（2026-12-08 採用の WordPress を消して、画像が消えたため）。
// 写しの画像は 1 回だけ入れた（新しい採用サイトの写し・Web Archive から）。何度動かしても同じ結果。
//   node tools/after-sync-localize-recruit-images.cjs（sync-from-wordpress.cjs のあとに自動で動きます）
const fs = require('fs'), path = require('path');
const SITE = path.join(__dirname, '..', 'site');
const LOCAL = '/images/recruit/';
function walk(d, o = []) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : o.push(p); } return o; }
const dec = s => { try { return decodeURI(s); } catch { return s; } };
const have = rel => fs.existsSync(path.join(SITE, 'images', 'recruit', dec(rel)));
const RE = /(?:https?:)?\/\/(?:recruit\.nijin\.co\.jp|(?:www\.)?nijin\.co\.jp\/recruit)\/wp-content\/uploads\/([^"'\s),<>]+?\.(?:jpe?g|png|webp|gif))/g;
// 採用の WordPress にしか無く、どこにも残っていなかった画像は、リンク先の起業塾の記事のアイキャッチに替える
const SUBST = {
  '2026/11/social-business-kyouiku-768x432.jpg': '/wp-content/uploads/2026/11/kjk-thumb3-kyoiku-shakai-kigyoka-1-768x432.jpg', // → /kyoiku-shakai-kigyoka/
  '2026/11/kyouiku-gyoukai-jigyou-kaihatsu-768x432.jpg': '/wp-content/uploads/2026/11/kjk-thumb3-shinki-jigyo-sekininsha-768x432.jpg', // → /shinki-jigyo-sekininsha/
};
let files = 0, n = 0; const missing = new Set();
for (const f of walk(SITE).filter(f => f.endsWith('.html'))) {
  const s = fs.readFileSync(f, 'utf8');
  // 画像を出すところ（src・srcset など）は「/」から始まる形、そのほか（OGP・構造化データ）は絶対の住所
  let t = s.replace(/<(img|source|a|link)\b[^>]*>/g, tag => tag.replace(RE, (m, rel) => { if (SUBST[dec(rel)]) { n++; return SUBST[dec(rel)]; } if (!have(rel)) { missing.add(dec(rel)); return m; } n++; return LOCAL + rel; }));
  t = t.replace(RE, (m, rel) => { if (SUBST[dec(rel)]) { n++; return 'https://kigyojuku.nijin.co.jp' + SUBST[dec(rel)]; } if (!have(rel)) { missing.add(dec(rel)); return m; } n++; return 'https://kigyojuku.nijin.co.jp' + LOCAL + rel; });
  if (t !== s) { fs.writeFileSync(f, t); files++; }
}
console.log('直したファイル', files, '置きかえ', n, '写しが無い画像', missing.size, [...missing].slice(0, 20));
