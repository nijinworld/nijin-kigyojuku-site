// RSS フィード（https://kigyojuku.nijin.co.jp/feed/）を作る（2026-12-09）。
//   node tools/gen-feed.cjs   … site/feed.xml を作り直す（新しい記事 20 本）
// 元の WordPress には /feed/ があり（全ページの上の RSS のボタンもここを指す）、移したあとはトップへの転送になっていた。
// 記事＝ article:published_time のあるページ。新しい記事を足したら、gen-sitemap.cjs と一緒に走らせる。
// 会社サイト（nijin-company-site）の tools/gen-feed.cjs と同じ作り。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', 'site');
const HOST = 'https://kigyojuku.nijin.co.jp';
const TITLE = '星野起業塾｜教育課題を仕組みから解決するアントレプレナー養成';
const DESC = '教育から世界を照らす';
const ICON = `${HOST}/wp-content/uploads/2026/11/nijin-site-icon-150x150.png`;
function walk(d, o = []) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); f.isDirectory() ? walk(p, o) : o.push(p); } return o; }
const pick = (h, re) => (h.match(re) || [])[1] || '';
const x = s => s.replace(/&(?!(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const items = [];
for (const f of walk(ROOT).filter(f => f.endsWith('index.html'))) {
  const h = fs.readFileSync(f, 'utf8');
  const pub = pick(h, /<meta property="article:published_time" content="([^"]+)"/);
  if (!pub || /noindex/.test(pick(h, /<meta name=["']robots["'] content=["']([^"']*)["']/))) continue;
  const canon = pick(h, /<link rel="canonical" href="([^"]+)"/);
  if (!canon.startsWith(HOST)) continue;
  // 記事の題だけ（後ろにサイト名が付いていたら外す。元のフィードと同じ）
  const title = (pick(h, /<meta property="og:title" content="([^"]*)"/) || pick(h, /<title>([^<]*)<\/title>/)).split(' - ' + TITLE)[0].split(' | ' + TITLE)[0];
  const desc = pick(h, /<meta name="description" content="([^"]*)"/) || pick(h, /<meta property="og:description" content="([^"]*)"/);
  items.push({ pub, link: canon, title, desc, cats: [...new Set([...h.matchAll(/<meta property="article:section" content="([^"]*)"/g)].map(m => m[1]))], img: pick(h, /<meta property="og:image" content="([^"]+)"/) });
}
items.sort((a, b) => Date.parse(b.pub) - Date.parse(a.pub));
const top = items.slice(0, 20);
const rfc = s => new Date(s).toUTCString().replace('GMT', '+0000');
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${x(TITLE)}</title>
<atom:link href="${HOST}/feed/" rel="self" type="application/rss+xml" />
<link>${HOST}/</link>
<description>${x(DESC)}</description>
<lastBuildDate>${rfc(top[0] ? top[0].pub : Date.now())}</lastBuildDate>
<language>ja</language>
<image><url>${ICON}</url><title>${x(TITLE)}</title><link>${HOST}/</link><width>32</width><height>32</height></image>
${top.map(i => `<item>
<title>${x(i.title)}</title>
<link>${x(i.link)}</link>
<guid isPermaLink="true">${x(i.link)}</guid>
<pubDate>${rfc(i.pub)}</pubDate>
${i.cats.map(c => `<category>${x(c)}</category>`).join('\n')}
<description>${x(i.desc)}</description>${i.img ? `\n<enclosure url="${x(i.img)}" type="image/${/\.png$/i.test(i.img) ? 'png' : /\.webp$/i.test(i.img) ? 'webp' : 'jpeg'}" length="0" />` : ''}
</item>`).join('\n')}
</channel>
</rss>
`;
fs.writeFileSync(path.join(ROOT, 'feed.xml'), xml);
console.log(`feed.xml：記事 ${items.length} 本のうち新しい ${top.length} 本`);
