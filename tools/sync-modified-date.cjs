// 記事の上の日付に「更新日」を出す（article:modified_time に合わせる）。
//   node tools/sync-modified-date.cjs   （node tools/gen-sitemap.cjs からも自動で呼ばれます）
// 2026-12-24 SEO：書き直した記事も Google の検索結果で最初の公開日（例：2026/11/28）のまま出ていて、
// まわりの「1日前」の記事より古く見えていた。記事を直して article:modified_time（直した日）を変えたら、
// 見える「更新日」もそろえる。公開日と同じ日なら「更新日」は出さない。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'site');
function walk(d, o = []) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (/^wp-(content|includes)$/.test(f.name)) continue; walk(p, o); } else if (f.name.endsWith('.html')) o.push(p); } return o; }
const ja = d => { const [y, m, dd] = d.split('-').map(Number); return `${y}年${m}月${dd}日`; };
function sync() {
  let changed = 0;
  for (const f of walk(ROOT)) {
    const h = fs.readFileSync(f, 'utf8');
    const box = h.match(/(<div class="p-articleMetas__times c-postTimes u-thin">\s*)([\s\S]*?)(<\/div>)/);
    if (!box) continue;
    const pub = (h.match(/property="article:published_time" content="([^"]+)"/) || [])[1];
    const mod = (h.match(/property="article:modified_time" content="([^"]+)"/) || [])[1];
    if (!pub || !mod) continue;
    const p = pub.slice(0, 10), m = mod.slice(0, 10);
    let inner = box[2].replace(/<time class="c-postTimes__modified[^>]*>[^<]*<\/time>/, '');
    if (m > p) inner = inner.replace(/(<time class="c-postTimes__posted[^>]*>[^<]*<\/time>)/, `$1<time class="c-postTimes__modified icon-modified" datetime="${m}" aria-label="更新日">${ja(m)}</time>`);
    if (inner === box[2]) continue;
    fs.writeFileSync(f, h.replace(box[0], box[1] + inner + box[3]));
    changed++;
  }
  return changed;
}
if (require.main === module) console.log('更新日をそろえたページ', sync());
module.exports = { sync };
