// 新しい記事（コラム）を1本足す道具。
//
// 使い方：
//   node tools/new-post.cjs <入力.json>          … 記事を作り、一覧に足し、サイトマップとチェックまで動かす
//   node tools/new-post.cjs <入力.json> --dry    … 何をどこに書くかを表示するだけ（ファイルは変えない）
//
// 入力（JSON）の例（日本語の記事）：
//   {
//     "slug": "kyoshi-blog-hajimekata",                      ← 住所。https://kigyojuku.nijin.co.jp/<slug>/ になる
//     "title": "教師のブログの始め方｜…",                      ← <title>・h1・OGP・構造化データに入る
//     "description": "（110〜120字）…",                       ← meta description・OGP・構造化データ
//     "excerpt": "（任意）カテゴリの一覧のカードに出す短い紹介。無ければ description",
//     "category": "teacher-entrepreneur",                    ← site/category/ のフォルダ名
//     "date": "2026-12-09",                                  ← 公開日（YYYY-MM-DD）
//     "lang": "ja",                                          ← ja か en
//     "bodyHtml": "<article class=\"kjc\">…</article>",       ← 本文（<div class="post_content"> の中身）
//     "eyecatch": "/images/2026-12/kjk-thumb3-kyoshi-blog-hajimekata.jpg",  ← site/ からの道。ファイルを先に置いておく
//     "eyecatchAlt": "教師のブログの始め方（星野起業塾 起業コラム）",
//     "keyphrase": "教師 ブログ"                              ← 任意（今は記録だけ。ページには入れない）
//   }
//   bodyHtml の代わりに "bodyFile": "本文.html"（入力.json からの道）でもよい。
//
// 英語の記事（lang: "en"）：
//   - 住所は https://kigyojuku.nijin.co.jp/en/<slug>/（ファイルは site/en/<slug>/index.html）。
//   - category は、英語のコラム一覧（site/en/column/）の見出しの名前か id（例 "Teacher to Entrepreneur" や "c1"）。
//   - 英語の記事は WordPress の「固定ページ」だったので、日付・アイキャッチの表示・カテゴリ・前後の記事はページに出ない（見本と同じ）。
//
// この道具がすること：
//   1. 同じ言語・同じカテゴリのいちばん新しい記事を見本にして、site/<slug>/index.html を作る
//      （題・説明・canonical・OGP・構造化データ・h1・日付・アイキャッチ・本文・カテゴリ・パンくず・シェアボタン・前後の記事・関連記事を入れかえる）。
//      最後に、見本の記事の題・スラッグ・説明文・画像が残っていないかを確かめ、残っていたら何も書かずに止まる。
//   2. 一覧に足す：
//      - 日本語：起業コラム一覧（site/column/）のそのカテゴリの欄の先頭、カテゴリの一覧（site/category/<category>/）の1ページ目の先頭
//        （あふれたカードは次のページの先頭へ順に送る）、ひとつ前の新しい記事の「次の記事」
//      - 英語：英語のコラム一覧（site/en/column/）のその見出しの欄の先頭
//   3. node tools/gen-sitemap.cjs と node tools/check-site.cjs を動かす。
// くわしくは README.md の「新しい記事を足す」。
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..', 'site');
const HOST = 'https://kigyojuku.nijin.co.jp';
const COLUMN_GROUP = 8; // 起業コラム一覧の1つの箱に入るカードの数
const SUB_PREFIX = ['', 'さらに、', 'また、', 'そのほか、', 'あわせて、', 'ほかにも、'];

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const inputPath = args.find(a => !a.startsWith('--'));
if (!inputPath) { console.error('使い方：node tools/new-post.cjs <入力.json> [--dry]'); process.exit(2); }

function fail(msg) { console.error('だめ：' + msg); process.exit(1); }
function warn(msg) { console.log('注意：' + msg); }
const read = p => fs.readFileSync(p, 'utf8');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const escText = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const rel = p => path.relative(path.join(ROOT, '..'), p).split(path.sep).join('/');
// 置きかえは必ず関数で（本文に $ があっても壊れないように）
function sub(h, re, fn, label, { optional = false } = {}) {
  let n = 0;
  const out = h.replace(re, (...m) => { n++; return typeof fn === 'function' ? fn(...m) : fn; });
  if (!n && !optional) fail(`見本の中に「${label}」が見つかりません（見本の形が変わった？）`);
  return out;
}

// ---------- 入力 ----------
let input;
try { input = JSON.parse(read(inputPath)); } catch (e) { fail('入力の JSON が読めません：' + e.message); }
if (input.bodyFile && !input.bodyHtml) input.bodyHtml = read(path.resolve(path.dirname(inputPath), input.bodyFile));
for (const k of ['slug', 'title', 'description', 'category', 'date', 'lang', 'bodyHtml', 'eyecatch', 'eyecatchAlt']) if (!input[k] || !String(input[k]).trim()) fail(`入力に ${k} がありません`);
const P = {
  slug: input.slug.trim(), title: input.title.trim(), description: input.description.trim(),
  excerpt: (input.excerpt || input.description).trim(), category: input.category.trim(), date: input.date.trim(),
  lang: input.lang.trim(), body: input.bodyHtml, eyecatch: input.eyecatch.trim(), eyecatchAlt: input.eyecatchAlt.trim(),
};
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(P.slug)) fail('slug は半角の小文字・数字・ハイフンだけにしてください：' + P.slug);
if (!/^\d{4}-\d{2}-\d{2}$/.test(P.date) || isNaN(Date.parse(P.date))) fail('date は YYYY-MM-DD：' + P.date);
if (!['ja', 'en'].includes(P.lang)) fail('lang は ja か en：' + P.lang);
if (!P.eyecatch.startsWith('/')) fail('eyecatch は site/ からの道で、/ から始めてください（例 /images/2026-12/xxx.jpg）');
const eyeFile = path.join(ROOT, decodeURI(P.eyecatch));
if (!fs.existsSync(eyeFile)) fail('アイキャッチの画像がありません：site' + P.eyecatch + '（先に画像を置いてください）');
if (P.lang === 'ja' && (P.description.length < 110 || P.description.length > 120)) warn(`description が ${P.description.length} 字です（目安は110〜120字）`);
if (!/<\/?[a-z]/i.test(P.body)) warn('bodyHtml に HTML のタグがありません');
const EN = P.lang === 'en';
const pagePath = (EN ? '/en/' : '/') + P.slug + '/';
const pageUrl = HOST + pagePath;
const outFile = path.join(ROOT, ...pagePath.split('/').filter(Boolean), 'index.html');
if (fs.existsSync(outFile)) fail('もうあります：' + rel(outFile) + '（同じ slug の記事は作れません）');
const imgUrl = HOST + P.eyecatch;

// ---------- 画像の大きさ ----------
function imageSize(file) {
  const b = fs.readFileSync(file);
  if (b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), type: 'image/png' };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = b.readUInt16BE(i + 2);
      if ((m >= 0xc0 && m <= 0xcf) && ![0xc4, 0xc8, 0xcc].includes(m)) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7), type: 'image/jpeg' };
      i += 2 + len;
    }
  }
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const c = b.toString('ascii', 12, 16);
    if (c === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3), type: 'image/webp' };
    if (c === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff, type: 'image/webp' };
    if (c === 'VP8L') { const v = b.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1, type: 'image/webp' }; }
  }
  fail('アイキャッチの画像の大きさが読めません（jpg・png・webp にしてください）：' + file);
}
const IMG = imageSize(eyeFile);
// WordPress が作った小さい版（-300x169 など）があれば使う。無ければ元の画像
function variant(src, w, h) {
  const v = src.replace(/(\.[a-z]+)$/i, `-${w}x${h}$1`);
  return fs.existsSync(path.join(ROOT, decodeURI(v))) ? { src: v, w, h } : null;
}
function thumbFor(src, w, h, full) { return variant(src, w, h) || { src, w: full.w, h: full.h }; }
function srcsetFor(src, full, sizes) {
  const list = [];
  for (const [w, h] of sizes) { const v = variant(src, w, h); if (v) list.push(`${v.src} ${w}w`); }
  list.push(`${src} ${full.w}w`);
  return list.join(', ');
}
const WP_SIZES = [[1024, 576], [300, 169], [768, 432], [1536, 864]];

// ---------- 日付 ----------
function isoFor(date) {
  const now = new Date();
  const todayJst = new Date(now.getTime() + 9 * 3600e3).toISOString().slice(0, 10);
  if (date === todayJst) return now.toISOString().replace(/\.\d+Z$/, '+00:00');
  return date + 'T08:00:00+00:00'; // 17:00（日本の時間）
}
const ISO = isoFor(P.date);
const [Y, M, D] = P.date.split('-');
const jaDate = `${+Y}年${+M}月${+D}日`;

// ---------- 今ある記事を読む ----------
function postContentRange(h) {
  const open = '<div class="post_content">';
  const s = h.indexOf(open);
  if (s < 0) return null;
  const re = /<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>|<!--[\s\S]*?-->|<div\b[^>]*>|<\/div>/g;
  re.lastIndex = s + open.length;
  let depth = 1, m;
  while ((m = re.exec(h))) {
    if (m[0].startsWith('<div')) depth++;
    else if (m[0] === '</div>' && !--depth) return [s + open.length, m.index];
  }
  return null;
}
const getMeta = (h, prop) => (h.match(new RegExp(`<meta (?:property|name)="${reEsc(prop)}" content="([^"]*)"`)) || [])[1];
const unesc = s => String(s).replace(/&#8217;/g, '’').replace(/&#038;/g, '&').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

const cats = {}; // フォルダ名 → { name, id }
for (const c of fs.readdirSync(path.join(ROOT, 'category'))) {
  const f = path.join(ROOT, 'category', c, 'index.html');
  if (!fs.existsSync(f)) continue;
  const h = read(f);
  // 12/23〜カテゴリのページの見出しが「〇〇の記事一覧」の h1 になったので、そちらからも読む（2026-12-24）
  const nm = (h.match(/c-pageTitle__inner">([^<]+)/) || [])[1] || (h.match(/<h1[^>]*>([^<]+?)の記事一覧<\/h1>/) || [])[1] || (h.match(/<title>([^｜<]+)｜/) || [])[1] || '';
  cats[c] = { name: unesc(nm).trim(), id: (h.match(/data-cat-id="(\d+)"/) || [])[1] };
  if (!cats[c].name) fail(`カテゴリ ${c} の名前が読めません（カテゴリのページの形が変わった？）`);
}
let maxId = 0;
const jaPosts = [];
for (const d of fs.readdirSync(ROOT)) {
  const f = path.join(ROOT, d, 'index.html');
  if (!fs.existsSync(f) || ['category', 'column', 'en', 'author', 'wp-content', 'wp-includes'].includes(d)) continue;
  const h = read(f);
  const id = +((h.match(/\bpostid-(\d+)|\bpage-id-(\d+)/) || []).slice(1).find(Boolean) || 0); if (id > maxId) maxId = id;
  const pub = getMeta(h, 'article:published_time');
  const sec = (h.match(/"articleSection":\["([^"]+)"/) || [])[1];
  if (!pub || !sec || !/\bsingle-post\b/.test(h)) continue;
  const thumb = h.match(/<figure class="p-articleThumb"><img width="(\d+)" height="(\d+)"\s+src="([^"]+)" alt="([^"]*)"/);
  const catSlug = (h.match(/c-categoryList__link[^"]*" href="\/category\/([^/]+)\//) || [])[1];
  jaPosts.push({ slug: d, file: f, pub, title: unesc((h.match(/<h1 class="c-postTitle__ttl">([^<]*)<\/h1>/) || [])[1] || ''),
    catSlug, catName: sec, thumb: thumb ? { src: thumb[3], w: +thumb[1], h: +thumb[2], alt: unesc(thumb[4]) } : null });
}
jaPosts.sort((a, b) => b.pub.localeCompare(a.pub));
const enColumnFile = path.join(ROOT, 'en', 'column', 'index.html');
const enColumn = read(enColumnFile);
const enSlugs = [...new Set([...enColumn.matchAll(/<a class="kb-card" href="\/en\/([^/"]+)\/"/g)].map(m => m[1]))];
const enPosts = [];
for (const s of enSlugs) {
  const f = path.join(ROOT, 'en', s, 'index.html');
  if (!fs.existsSync(f)) continue;
  const h = read(f);
  const id = +((h.match(/\bpage-id-(\d+)|\bpostid-(\d+)/) || []).slice(1).find(Boolean) || 0); if (id > maxId) maxId = id;
  enPosts.push({ slug: s, file: f, pub: (h.match(/"datePublished":"([^"]+)"/) || [])[1] || '' });
}
enPosts.sort((a, b) => b.pub.localeCompare(a.pub));
const NEW_ID = maxId + 1;

// カテゴリ
let cat, enSection;
if (!EN) {
  cat = cats[P.category];
  if (!cat) fail(`category「${P.category}」がありません。使えるもの：${Object.keys(cats).join('、')}`);
  cat.slug = P.category;
} else {
  const secs = [...enColumn.matchAll(/<h2 class="kb-cat" id="([^"]+)">([^<]+)<\/h2>/g)].map(m => ({ id: m[1], name: unesc(m[2]) }));
  enSection = secs.find(s => s.id === P.category || s.name.toLowerCase() === P.category.toLowerCase());
  if (!enSection) fail(`英語の category「${P.category}」がありません。使えるもの：${secs.map(s => `${s.name}（${s.id}）`).join('、')}`);
}

// 見本
const sample = EN ? enPosts[0] : (jaPosts.find(p => p.catSlug === P.category) || jaPosts[0]);
if (!sample) fail('見本にする記事が見つかりません');
const S = read(sample.file);
const sUrl = getMeta(S, 'og:url') || (S.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
const sTitle = unesc((S.match(/<title>([^<]*)<\/title>/) || [])[1] || '');
const sDesc = unesc(getMeta(S, 'description') || '');
const sOgImage = getMeta(S, 'og:image') || '';
const sImgBase = sOgImage.replace(/^.*\//, '').replace(/\.[a-z]+$/i, '');
const sId = (S.match(/data-postid="(\d+)"/) || [])[1];
console.log(`見本：${rel(sample.file)}（${sTitle}）`);
if (!sUrl || !sTitle || !sDesc || !sImgBase || !sId) fail('見本の題・説明・画像・番号が読めません');

// ---------- 1. 記事のページを作る ----------
const R = postContentRange(S);
if (!R) fail('見本の本文（post_content）の場所がわかりません');
// 見本の本文の後ろにある、サイト共通のスクリプト（英語のメニュー kjk-en-menu など）は残す
const keepScripts = [...S.slice(R[0], R[1]).matchAll(/<script id="(kjk-[^"]+)">[\s\S]*?<\/script>/g)].filter(m => !P.body.includes(`id="${m[1]}"`)).map(m => m[0]);
let h = S.slice(0, R[0]) + '\n' + P.body.trim() + '\n' + (keepScripts.length ? keepScripts.join('\n') + '\n' : '') + '\t\t' + S.slice(R[1]);
let head = h.slice(0, h.indexOf('</head>'));
let rest = h.slice(head.length);

// 読む時間（目安）
const plain = P.body.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ');
const words = EN ? plain.split(/\s+/).filter(Boolean).length : plain.replace(/\s+/g, '').length;
const minutes = Math.max(1, Math.ceil(EN ? words / 200 : words / 500));

// <head>
head = sub(head, /<title>[^<]*<\/title>/, () => `<title>${escText(P.title)}</title>`, 'title');
// 見本が「記事の整理 B」で noindex にした記事でも、新しい記事は必ず検索に出す（12/18：noindex が写って 50dai-kigyo・godo-kaisha-setsuritsu・kabushiki-kaisha-setsuritsu が検索に出なかった）
head = head.replace(/<meta name=['"]robots['"][^>]*>/i, "<meta name='robots' content='index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1' />");
head = sub(head, /(<meta name="description" content=")[^"]*(")/, (m, a, b) => a + esc(P.description) + b, 'meta description');
head = sub(head, /(<link rel="canonical" href=")[^"]*(")/, (m, a, b) => a + pageUrl + b, 'canonical');
head = sub(head, /(<meta property="og:title" content=")[^"]*(")/, (m, a, b) => a + esc(P.title) + b, 'og:title');
head = sub(head, /(<meta property="og:description" content=")[^"]*(")/, (m, a, b) => a + esc(P.description) + b, 'og:description');
head = sub(head, /(<meta property="og:url" content=")[^"]*(")/, (m, a, b) => a + pageUrl + b, 'og:url');
head = sub(head, /(<meta property="og:type" content=")[^"]*(")/, (m, a, b) => a + 'article' + b, 'og:type');
head = sub(head, /(<meta property="article:published_time" content=")[^"]*(")/, (m, a, b) => a + ISO + b, 'published_time', { optional: EN });
head = sub(head, /(<meta property="article:modified_time" content=")[^"]*(")/, (m, a, b) => a + ISO + b, 'modified_time');
head = sub(head, /(<meta property="og:image" content=")[^"]*(")/, (m, a, b) => a + imgUrl + b, 'og:image');
head = sub(head, /(<meta property="og:image:width" content=")[^"]*(")/, (m, a, b) => a + IMG.w + b, 'og:image:width');
head = sub(head, /(<meta property="og:image:height" content=")[^"]*(")/, (m, a, b) => a + IMG.h + b, 'og:image:height');
head = sub(head, /(<meta property="og:image:type" content=")[^"]*(")/, (m, a, b) => a + IMG.type + b, 'og:image:type');
head = sub(head, /(<meta name="twitter:label(\d)" content="推定読み取り時間" \/>\s*<meta name="twitter:data\2" content=")[^"]*(")/, (m, a, n, b) => a + minutes + '分' + b, '推定読み取り時間', { optional: true });
head = sub(head, /(<script type="application\/ld\+json" class="yoast-schema-graph">)([\s\S]*?)(<\/script>)/, (m, a, json, b) => {
  const data = JSON.parse(json);
  const swap = v => typeof v === 'string' ? v.split(sUrl).join(pageUrl) : Array.isArray(v) ? v.map(swap) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swap(x)])) : v;
  data['@graph'] = data['@graph'].map(swap);
  for (const n of data['@graph']) {
    const t = n['@type'];
    if (t === 'Article') Object.assign(n, { headline: P.title, datePublished: ISO, dateModified: ISO, thumbnailUrl: imgUrl, wordCount: words, articleSection: cat ? [cat.name] : n.articleSection });
    if (t === 'WebPage') { Object.assign(n, { name: P.title, description: P.description, thumbnailUrl: imgUrl, datePublished: ISO, dateModified: ISO }); }
    if (t === 'ImageObject' && String(n['@id']).endsWith('#primaryimage')) Object.assign(n, { url: imgUrl, contentUrl: imgUrl, width: IMG.w, height: IMG.h, caption: P.eyecatchAlt });
    if (t === 'BreadcrumbList') { const it = n.itemListElement; it[it.length - 1].name = P.title; }
  }
  return a + JSON.stringify(data).replace(/\//g, '\\/') + b;
}, '構造化データ');

// <body>
rest = sub(rest, /<div id="body_wrap" class="[^"]*"/, tag => tag.replace(/\b(postid-|page-id-|id_)\d+\b/g, (m, k) => k + NEW_ID), 'ページの番号');
rest = sub(rest, /data-postid="\d+"/, () => `data-postid="${NEW_ID}"`, 'data-postid');
if (!EN) {
  rest = sub(rest, /(<h1 class="c-postTitle__ttl">)[^<]*(<\/h1>)/, (m, a, b) => a + escText(P.title) + b, 'h1');
  rest = sub(rest, /(<time class="c-postTitle__date u-thin" datetime=")[^"]*(" aria-hidden="true">\s*<span class="__y">)\d+(<\/span>\s*<span class="__md">)[^<]*(<\/span>)/,
    (m, a, b, c, d) => `${a}${P.date}${b}${Y}${c}${M}/${D}${d}`, '見出しの日付');
  rest = sub(rest, /(<div class="p-articleMetas__times c-postTimes u-thin">\s*<time class="c-postTimes__posted icon-posted" datetime=")[^"]*(" aria-label="公開日">)[^<]*(<\/time>)/,
    (m, a, b, c) => a + P.date + b + jaDate + c, '公開日');
  rest = sub(rest, /(<a class="c-categoryList__link hov-flash-up" href=")\/category\/[^/]+\/(" data-cat-id=")\d+(">\s*)[^<]*?(\s*<\/a>)/g,
    (m, a, b, c, d) => `${a}/category/${cat.slug}/${b}${cat.id}${c}${escText(cat.name)}${d}`, 'カテゴリ');
  const tSrcset = srcsetFor(P.eyecatch, IMG, [[300, 169], [1024, 576], [768, 432], [1536, 864]]);
  rest = sub(rest, /<figure class="p-articleThumb">[\s\S]*?<\/figure>/, () =>
    `<figure class="p-articleThumb"><img width="${IMG.w}" height="${IMG.h}"  src="${P.eyecatch}" alt="${esc(P.eyecatchAlt)}" class="p-articleThumb__img" srcset="${tSrcset}" sizes="(min-width: 960px) 960px, 100vw" ></figure>`, 'アイキャッチ');
  // パンくず
  rest = sub(rest, /(<li class="p-breadcrumb__item"><a href=")\/category\/[^/]+\/(" class="p-breadcrumb__text"><span>)[^<]*(<\/span><\/a><\/li><li class="p-breadcrumb__item"><span class="p-breadcrumb__text">)[^<]*(<\/span>)/,
    (m, a, b, c, d) => `${a}/category/${cat.slug}/${b}${escText(cat.name)}${c}${escText(P.title)}${d}`, 'パンくず');
  // シェアボタン
  const encOld = encodeURIComponent(sUrl), encNew = encodeURIComponent(pageUrl);
  rest = sub(rest, /<div class="c-shareBtns[\s\S]*?<\/ul>/g, blk => blk.split(encOld).join(encNew)
    .replace(/(&#038;(?:text|title)=)[^"&]*/g, (m, a) => a + encodeURIComponent(P.title))
    .split(`data-clipboard-text="${sUrl}"`).join(`data-clipboard-text="${pageUrl}"`), 'シェアボタン', { optional: true });
  // 前後の記事・関連記事は、あとで入れる（見本のものが残っていないかを先に確かめるため、いったん外す）
  rest = sub(rest, /<ul class="p-pnLinks[\s\S]*?<\/ul>/, '@@PNLINKS@@', '前後の記事', { optional: true });
  rest = sub(rest, /<ul class="p-postList p-relatedPosts[\s\S]*?<\/ul>/, '@@RELATED@@', '関連記事', { optional: true });
} else {
  rest = sub(rest, /(<h1 class="c-pageTitle"[^>]*><span class="c-pageTitle__inner">)[^<]*(<\/span><\/h1>)/, (m, a, b) => a + escText(P.title) + b, 'h1');
  rest = sub(rest, /(<li class="p-breadcrumb__item"><span class="p-breadcrumb__text">)[^<]*(<\/span><\/li><\/ol>)/, (m, a, b) => a + escText(P.title) + b, 'パンくず');
}
h = head + rest;

// よくある質問の構造化データ（kjk-faq-schema・12/23〜）：見本のものは写さず、新しい本文の kjc-faq の Q&A から作り直す（2026-12-24）
{
  const faqRe = /<script type="application\/ld\+json" class="kjk-faq-schema">[\s\S]*?<\/script>\s*/;
  if (faqRe.test(h)) {
    const strip = s => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/\s+/g, ' ').trim();
    const qa = [...P.body.matchAll(/<details><summary>([\s\S]*?)<\/summary><div>([\s\S]*?)<\/div><\/details>/g)]
      .map(m => ({ '@type': 'Question', name: strip(m[1]), acceptedAnswer: { '@type': 'Answer', text: strip(m[2]) } })).filter(q => q.name && q.acceptedAnswer.text);
    const js = qa.length ? JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', '@id': pageUrl + '#faq', url: pageUrl, mainEntity: qa }).replace(/</g, '\\u003c') : '';
    const keep = (h.match(faqRe)[0].match(/\s*$/) || [''])[0];
    h = h.replace(faqRe, () => js ? `<script type="application/ld+json" class="kjk-faq-schema">${js}</script>${keep}` : '');
  }
}

// 見本のものが残っていないか（本文・サイドバー・フッターは、ほかの記事への案内があってよいので外して見る）
{
  const r2 = postContentRange(h);
  let look = h.slice(0, r2[0]) + h.slice(r2[1]);
  look = look.replace(/<aside id="sidebar"[\s\S]*?<\/aside>/, '').replace(/<footer id="footer"[\s\S]*$/, '');
  const needles = [
    ['スラッグ', new RegExp(`(?<![a-z0-9-])${reEsc(sample.slug)}(?![a-z0-9-])`)],
    ['題', sTitle], ['題（シェア用）', encodeURIComponent(sTitle)], ['説明文', sDesc], ['画像', sImgBase],
    ['番号', new RegExp(`(postid-|page-id-|id_|data-postid=")${sId}\\b`)],
  ];
  if (!EN) {
    const sThumbAlt = (S.match(/<figure class="p-articleThumb"><img[^>]* alt="([^"]*)"/) || [])[1];
    const sH1 = (S.match(/<h1 class="c-postTitle__ttl">([^<]*)<\/h1>/) || [])[1];
    if (sThumbAlt) needles.push(['アイキャッチの説明', sThumbAlt]);
    if (sH1) needles.push(['見出し', sH1]);
  }
  const left = needles.filter(([, n]) => typeof n === 'string' ? n && look.includes(n) && !P.title.includes(n) && !P.description.includes(n) : n.test(look.replace(new RegExp(`/${reEsc(P.slug)}/`, 'g'), '')));
  if (left.length) {
    for (const [k, n] of left) { const s = typeof n === 'string' ? n : n.source; const i = typeof n === 'string' ? look.indexOf(n) : look.search(n); console.error(`  残っている：${k}「${s.slice(0, 60)}」… ${look.slice(Math.max(0, i - 80), i + 40).replace(/\s+/g, ' ')}`); }
    fail('見本の記事のものが残っています。何も書かずに止めました。');
  }
}

// ---------- カードの形（今のページと同じ形） ----------
const TRANSPARENT = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const self = { slug: P.slug, pub: ISO, title: P.title, catSlug: P.category, catName: cat && cat.name, thumb: { src: P.eyecatch, w: IMG.w, h: IMG.h, alt: P.eyecatchAlt } };
function relatedCard(p) { // 記事の下の「関連記事」
  const t = thumbFor(p.thumb.src, 300, 169, p.thumb);
  const d = p.pub.slice(0, 10), [y, m, dd] = d.split('-');
  return `<li class="p-postList__item">
	<a href="/${p.slug}/" class="p-postList__link">
		<div class="p-postList__thumb c-postThumb">
			<figure class="c-postThumb__figure">
			<img width="${t.w}" height="${t.h}"  src="${TRANSPARENT}" alt="${esc(p.thumb.alt)}" class="c-postThumb__img u-obf-cover lazyload" sizes="(min-width: 600px) 320px, 50vw" data-src="${t.src}" data-srcset="${srcsetFor(p.thumb.src, p.thumb, [[300, 169], [1024, 576], [768, 432], [1536, 864]])}" data-aspectratio="${t.w}/${t.h}" ><noscript><img src="${t.src}" class="c-postThumb__img u-obf-cover" alt=""></noscript>			</figure>
		</div>
		<div class="p-postList__body">
			<div class="p-postList__title">${escText(p.title)}</div>
				<div class="p-postList__meta"><div class="p-postList__times c-postTimes u-thin">
	<time class="c-postTimes__posted icon-posted" datetime="${d}" aria-label="公開日">${+y}年${+m}月${+dd}日</time></div>
</div>		</div>
	</a>
</li>
`;
}
function categoryCard(p, excerpt) { // カテゴリの一覧
  const t = thumbFor(p.thumb.src, 1024, 576, p.thumb);
  const d = p.pub.slice(0, 10), [y, m, dd] = d.split('-');
  return `<li class="p-postList__item">
	<a href="/${p.slug}/" class="p-postList__link">
		<div class="p-postList__thumb c-postThumb">
	<figure class="c-postThumb__figure">
		<img width="${t.w}" height="${t.h}"  src="${TRANSPARENT}" alt="${esc(p.thumb.alt)}" class="c-postThumb__img u-obf-cover lazyload" sizes="(min-width: 960px) 400px, 100vw" data-src="${t.src}" data-srcset="${srcsetFor(p.thumb.src, p.thumb, WP_SIZES)}" data-aspectratio="${t.w}/${t.h}" ><noscript><img src="${t.src}" class="c-postThumb__img u-obf-cover" alt=""></noscript>	</figure>
			<span class="c-postThumb__cat icon-folder" data-cat-id="${cat.id}">${escText(cat.name)}</span>
	</div>
					<div class="p-postList__body">
				<h2 class="p-postList__title">${escText(p.title)}</h2>									<div class="p-postList__excerpt">
						${escText(excerpt)}					</div>
								<div class="p-postList__meta">
					<div class="p-postList__times c-postTimes u-thin">
	<time class="c-postTimes__posted icon-posted" datetime="${d}" aria-label="公開日">${+y}年${+m}月${+dd}日</time></div>
				</div>
			</div>
			</a>
</li>
`;
}
function columnCard(p) { // 起業コラム一覧（site/column/）
  const t = thumbFor(p.thumb.src, 768, 432, p.thumb);
  return `<li><a class="kjk-card" href="/${p.slug}/"><span class="kjk-card-img"><img src="${TRANSPARENT}" data-src="${t.src}" alt="${esc(p.title)}" width="${t.w}" height="${t.h}" loading="lazy" decoding="async" data-aspectratio="${t.w}/${t.h}" class="lazyload" ><noscript><img src="${t.src}" alt="${esc(p.title)}" width="${t.w}" height="${t.h}" loading="lazy" decoding="async"></noscript></span><span class="kjk-card-t">${escText(p.title)}</span></a></li>`;
}
function enCard() { // 英語のコラム一覧（site/en/column/）
  const t = thumbFor(P.eyecatch, 768, 432, IMG);
  return `<a class="kb-card" href="/en/${P.slug}/"><img decoding="async" src="${TRANSPARENT}" data-src="${t.src}" alt="${esc(P.title)}" loading="lazy" width="${t.w}" height="${t.h}" data-aspectratio="${t.w}/${t.h}" class="lazyload" ><noscript><img decoding="async" src="${t.src}" alt="${esc(P.title)}" loading="lazy" width="${t.w}" height="${t.h}"></noscript><div class="kb-body"><b>${escText(P.title)}</b><span>${escText(P.excerpt.slice(0, 110))}</span></div></a>`;
}
function pnItem(kind, p) {
  return `${kind === 'prev' ? '\t\t\t' : '\t\t\t\t'}<li class="p-pnLinks__item -${kind}">
				<a href="/${p.slug}/" rel="${kind}" class="p-pnLinks__link">
				<span class="p-pnLinks__title">${escText(p.title)}</span>
	</a>
			</li>
`;
}

// ---------- 書くものを集める ----------
const writes = []; // { file, content, note }
const plan = (file, content, note) => writes.push({ file, content, note });

if (!EN) {
  const prevPost = jaPosts[0]; // いちばん新しい記事（この記事のひとつ前）
  const pn = prevPost ? `<ul class="p-pnLinks -style-normal">\n${pnItem('prev', prevPost)}\t\t</ul>` : '';
  const relatedList = jaPosts.filter(p => p.catSlug === P.category && p.thumb).slice(0, 8);
  const related = `<ul class="p-postList p-relatedPosts -type-card">${relatedList.map(relatedCard).join('')}</ul>`;
  h = h.replace('@@PNLINKS@@', () => pn).replace('@@RELATED@@', () => related);
  plan(outFile, h, `記事のページを作る（見本 ${sample.slug}・番号 ${NEW_ID}・前の記事 ${prevPost ? prevPost.slug : 'なし'}・関連記事 ${relatedList.length}本）`);

  // ひとつ前の記事に「次の記事」を足す
  if (prevPost) {
    const ph = read(prevPost.file);
    const m = ph.match(/<ul class="p-pnLinks -style-normal">([\s\S]*?)<\/ul>/);
    if (m && !/p-pnLinks__item -next/.test(m[1])) {
      const prevLi = (m[1].match(/\t*<li class="p-pnLinks__item -prev">[\s\S]*?<\/li>\n?/) || [''])[0];
      const nu = `<ul class="p-pnLinks -style-normal">\n${prevLi.replace(/\n?$/, '\n')}${pnItem('next', self)}\t</ul>`;
      plan(prevPost.file, ph.replace(m[0], () => nu), `ひとつ前の記事（${prevPost.slug}）に「次の記事」を足す`);
    } else if (m) warn(`${prevPost.slug} にはもう「次の記事」があるので、そのままにします`);
  }

  // カテゴリの一覧：1ページ目の先頭に足し、あふれた最後のカードを次のページの先頭へ送る
  const catDir = path.join(ROOT, 'category', P.category);
  const catPages = [path.join(catDir, 'index.html')];
  if (fs.existsSync(path.join(catDir, 'page'))) for (const n of fs.readdirSync(path.join(catDir, 'page')).filter(n => /^\d+$/.test(n)).sort((a, b) => a - b)) catPages.push(path.join(catDir, 'page', n, 'index.html'));
  let carry = categoryCard(self, P.excerpt), perPage = null;
  for (let i = 0; i < catPages.length && carry; i++) {
    const ch = read(catPages[i]);
    const um = ch.match(/(<ul class="p-postList -type-card[^"]*">)([\s\S]*?)(<\/ul>)/);
    if (!um) fail('カテゴリの一覧のカードの場所がわかりません：' + rel(catPages[i]));
    const items = um[2].match(/<li class="p-postList__item">[\s\S]*?<\/li>\n?/g) || [];
    if (perPage === null) perPage = items.length;
    items.unshift(carry);
    carry = (items.length > perPage && i < catPages.length - 1) ? items.pop() : null;
    plan(catPages[i], ch.replace(um[0], () => um[1] + items.join('') + um[3]), i === 0 ? `カテゴリの一覧の先頭に足す（${cat.name}）` : `あふれたカードを ${i + 1} ページ目の先頭へ送る`);
    if (i === catPages.length - 1 && items.length > perPage) warn(`カテゴリの一覧の最後のページ（${i + 1}ページ目）が ${items.length} 枚になりました（1ページ ${perPage} 枚）。新しいページは作っていません。`);
  }

  // 起業コラム一覧（site/column/）
  const colFile = path.join(ROOT, 'column', 'index.html');
  let col = read(colFile);
  const secRe = new RegExp(`<section class="kjk-sec[^"]*" id="([^"]+)"[^>]*><span class="kjk-eb"[^>]*><\\/span><span class="kjk-catname" data-eb="${reEsc(cat.name)}（(\\d+)本）"[\\s\\S]*?<\\/section>`);
  const sm = col.match(secRe);
  if (!sm) warn(`起業コラム一覧に「${cat.name}」の欄が見つからないので、足していません`);
  else {
    let sec = sm[0];
    const secId = sm[1], count = +sm[2];
    const a = sec.indexOf('<ul class="kjk-grid">'), b = sec.lastIndexOf('</ul>') + 5;
    const region = sec.slice(a, b);
    const items = region.match(/<li><a class="kjk-card"[\s\S]*?<\/a><\/li>/g) || [];
    const build = list => {
      let out = '';
      for (let i = 0; i < list.length; i += COLUMN_GROUP) {
        const g = Math.floor(i / COLUMN_GROUP);
        if (g) out += `<h3 class="kjk-sub">${SUB_PREFIX[Math.min(g, SUB_PREFIX.length - 1)]}「${cat.name}」の記事（${i + 1}〜${Math.min(i + COLUMN_GROUP, list.length)}本目）</h3>`;
        out += `<ul class="kjk-grid">${list.slice(i, i + COLUMN_GROUP).join('')}</ul>`;
      }
      return out;
    };
    let newRegion;
    if (build(items) === region) newRegion = build([columnCard(self), ...items]);
    else { warn('起業コラム一覧の欄の形がいつもと違うので、最初の箱の先頭に足すだけにします（「○〜○本目」の見出しは直していません）'); newRegion = region.replace('<ul class="kjk-grid">', () => '<ul class="kjk-grid">' + columnCard(self)); }
    sec = sec.slice(0, a) + newRegion + sec.slice(b);
    sec = sec.replace(`data-eb="${cat.name}（${count}本）"`, () => `data-eb="${cat.name}（${count + 1}本）"`);
    col = col.replace(sm[0], () => sec);
    col = col.replace(new RegExp(`(<a href="#${reEsc(secId)}"[^>]*>${reEsc(cat.name)}<span>)(\\d+)(<\\/span>)`), (m, x, n, y) => x + (+n + 1) + y);
    col = col.replace(/(起業コラム<b>)(\d+)(本<\/b>)/, (m, x, n, y) => x + (+n + 1) + y);
    col = col.replace(/(<p class="kjk-hero-metric-num">)(\d+)(<span class="kjk-unit">本<\/span><span class="kjk-hero-metric-label">起業コラム<\/span>)/, (m, x, n, y) => x + (+n + 1) + y);
    plan(colFile, col, `起業コラム一覧の「${cat.name}」の欄の先頭に足し、本数を1つふやす（${count}→${count + 1}本）`);
  }
} else {
  plan(outFile, h, `英語の記事のページを作る（見本 en/${sample.slug}・番号 ${NEW_ID}）`);
  const re = new RegExp(`(<h2 class="kb-cat" id="${reEsc(enSection.id)}">[^<]*<\\/h2><div class="kb-grid">)`);
  if (!re.test(enColumn)) fail('英語のコラム一覧の欄の場所がわかりません：' + enSection.id);
  plan(enColumnFile, enColumn.replace(re, (m, a) => a + enCard()), `英語のコラム一覧の「${enSection.name}」の欄の先頭に足す`);
}

// ---------- 書く ----------
console.log(`\n${DRY ? '【ためし（--dry）】書くつもりのもの' : '書いたもの'}：`);
for (const w of writes) {
  console.log(`  ${rel(w.file)} … ${w.note}`);
  if (!DRY) { fs.mkdirSync(path.dirname(w.file), { recursive: true }); fs.writeFileSync(w.file, w.content); }
}
console.log('  （トップ site/index.html には記事のカードの欄が無く、site/en/index.html の9枚は選んだ記事なので、どちらも変えません）');
console.log('  （サイドバーは「ランキング」だけで「新着記事」の部品が無いので、変えません）');
console.log(`\nページ：${pageUrl}（確認：http://localhost:8790${pagePath}）`);
if (DRY) { console.log('\n--dry なので、ファイルは変えていません。サイトマップとチェックも動かしていません。'); process.exit(0); }

// ---------- 4. サイトマップとチェック ----------
console.log('');
execFileSync(process.execPath, [path.join(__dirname, 'gen-sitemap.cjs')], { stdio: 'inherit' });
try { execFileSync(process.execPath, [path.join(__dirname, 'check-site.cjs')], { stdio: 'inherit' }); }
catch { console.error('\nチェックで「だめ」がありました。上の一覧を直してから PR にしてください。'); process.exit(1); }
