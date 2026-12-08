/* よく読まれている記事のランキング（2026-12-08）。
 * 数は Studio が毎朝 GA4（Googleアナリティクス）の表示回数から作り直す：https://studio.nijin.app/api/public/site-ranking?site=…
 * このファイルは nginx がすべてのページの </body> の前に入れる（<script src="/site-ranking.js" data-site="…" defer>）。
 * ページの中のランキングの部品（WordPress から移したときの一覧）を、新しい数に差しかえる。読めないときは、移したときの一覧のまま。
 * 直したいときは、この GitHub のファイルを直す（どのサイトも同じ中身。正本は nijin-company-site の site/site-ranking.js）。
 */
(function () {
  var me = document.currentScript;
  var SITE = me && me.getAttribute("data-site");
  if (!SITE || !window.fetch) return;
  var API = (me.getAttribute("data-api") || "https://studio.nijin.app/api/public/site-ranking") + "?site=" + encodeURIComponent(SITE);
  var MAX = 10;
  var got = fetch(API, { credentials: "omit" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });

  // 放課後PJ・会社：ページの中の部品が /data/rank.json を読む。その答えを新しい数にかえる（新着とカテゴリーの名前は元のファイルのまま）。
  var nativeFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === "string" ? input : (input && input.url) || "";
    if (url !== "/data/rank.json" && !/^https?:\/\/[^/]+\/data\/rank\.json$/.test(url)) return nativeFetch.apply(this, arguments);
    var base = nativeFetch.apply(this, arguments).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return Promise.all([base, got]).then(function (both) {
      var merged = mergeRankFile(both[0], both[1]);
      return new Response(JSON.stringify(merged), { status: merged ? 200 : 404, headers: { "content-type": "application/json" } });
    });
  };

  function list(bucket, order) {
    if (!bucket) return [];
    for (var i = 0; i < order.length; i++) { var a = bucket[order[i]]; if (a && a.length >= 3) return a; }
    for (var j = 0; j < order.length; j++) { var b = bucket[order[j]]; if (b && b.length) return b; }
    return [];
  }
  function lite(it) { return { title: it.title, link: it.link, thumb: it.thumb || "" }; }
  function mergeRankFile(file, d) {
    if (!d || !d.overall) return file;
    // 会社（1 本の一覧）：タブごとの一覧はこのファイルの apply() が作るので、ページの部品には空を返す（二重に足さない）。
    var ownPanes = !!document.querySelector(".nijin-rank .nrp");
    if (Array.isArray(file) || !file) return ownPanes ? [] : list(d.overall, ["monthly", "yearly", "total"]).slice(0, MAX).map(lite);
    // 会社の新しい形 { monthly, yearly, all }（overall が無い）
    if (!file.overall && (file.monthly || file.yearly || file.all)) {
      if (ownPanes) return { monthly: [], yearly: [], all: [] };
      return { monthly: list(d.overall, ["monthly", "yearly"]).slice(0, MAX).map(lite), yearly: list(d.overall, ["yearly", "total"]).slice(0, MAX).map(lite), all: list(d.overall, ["total", "yearly"]).slice(0, MAX).map(lite) };
    }
    var out = JSON.parse(JSON.stringify(file));
    ["weekly", "monthly", "yearly"].forEach(function (w) {
      if (d.overall[w] && d.overall[w].length >= 3) (out.overall = out.overall || {})[w] = d.overall[w].map(lite);
    });
    Object.keys(out.categories || {}).forEach(function (slug) {
      var c = (d.categories || {})[slug];
      if (!c) return;
      ["weekly", "monthly", "yearly"].forEach(function (w) { if (c[w] && c[w].length >= 3) out.categories[slug][w] = c[w].map(lite); });
    });
    out.updatedAt = d.updatedAt || out.updatedAt;
    return out;
  }

  // ページの中のカテゴリーのリンク（/category/…/slug/）の文字から、名前 → slug の表を作る。
  var names = null;
  function catNames() {
    if (names) return names;
    names = {};
    [].forEach.call(document.querySelectorAll("a[href*=\"/category/\"]"), function (a) {
      var t = (a.textContent || "").trim(), m = (a.getAttribute("href") || "").match(/\/category\/(?:[^?#]*\/)?([^\/?#]+)\/?(?:[?#]|$)/);
      if (t && m && !names[t]) names[t] = decodeURIComponent(m[1]);
    });
    return names;
  }
  function bucketForPage(d) {
    if (!d.langs) return d.overall;
    var seg = location.pathname.split("/")[1] || "";
    return d.langs[seg] || d.langs.ja || d.overall;
  }
  function esc(s) { return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  // 一覧の 1 行目を型にして、新しい行を作る（見た目はサイトのまま）。
  function fill(listEl, items, count) {
    var tpl = listEl.querySelector("li");
    if (!tpl || !items.length) return false;
    var n = Math.min(items.length, count || listEl.querySelectorAll(":scope > li").length || MAX);
    var frag = document.createDocumentFragment();
    for (var i = 0; i < n; i++) {
      var it = items[i], li = tpl.cloneNode(true);
      [].forEach.call(li.querySelectorAll("a"), function (a) { a.setAttribute("href", it.link); });
      var t = li.querySelector(".p-postList__title, .wpp-post-title, .tj-rank__t, .pj-rank__t, [class*='title']") || li.querySelector("a");
      if (t) { if (t.children.length && t.tagName === "A") { var inner = t.querySelector("[class*='title'], span:last-child"); (inner || t).textContent = it.title; } else t.textContent = it.title; }
      [].forEach.call(li.querySelectorAll("img"), function (img) {
        if (it.thumb) { img.setAttribute("src", it.thumb); img.removeAttribute("srcset"); img.removeAttribute("data-srcset"); img.setAttribute("data-src", it.thumb); img.setAttribute("alt", ""); }
        else img.style.visibility = "hidden";
      });
      [].forEach.call(li.querySelectorAll(".p-postList__meta, .wpp-meta, .wpp-date, .wpp-views, time"), function (m) { m.parentNode && m.parentNode.removeChild(m); });
      var no = li.querySelector("[class*='__no']");
      if (no) { no.textContent = String(i + 1); no.className = no.className.replace(/(\S+__no)--\d+/g, "$1--" + (i + 1)); }
      frag.appendChild(li);
    }
    listEl.innerHTML = "";
    listEl.appendChild(frag);
    listEl.setAttribute("data-ranking", "studio");
    return true;
  }

  function apply(d) {
    var b = bucketForPage(d);
    // 1) SWELL の「人気記事」（ニジ高・授業てらす など）：月間（少なければ年間・総合）。
    [].forEach.call(document.querySelectorAll(".widget_swell_popular_posts .p-postList, .p-postList.-type-rank, .p-postList[data-rank]"), function (el) {
      fill(el, list(b, ["monthly", "yearly", "total"]));
    });
    // 2) 会社サイトの「アクセスランキング」（月間・年間・総合のタブ）。
    [].forEach.call(document.querySelectorAll(".nijin-rank .nrp"), function (pane) {
      var w = { "0": ["monthly", "yearly", "total"], "1": ["yearly", "total"], "2": ["total", "yearly"] }[pane.getAttribute("data-i")] || ["monthly", "yearly"];
      var items = list(b, w).slice(0, MAX);
      if (!items.length) return;
      pane.innerHTML = '<ul class="wpp-list">' + items.map(function (it) {
        return "<li>" + (it.thumb ? '<img class="wpp-thumbnail" src="' + esc(it.thumb) + '" alt="" loading="lazy">' : '<span class="wpp-thumbnail" style="background:#eee;"></span>') +
          '<a class="wpp-post-title" href="' + esc(it.link) + '">' + esc(it.title) + "</a></li>";
      }).join("") + "</ul>";
    });
    // 3) タブつきの箱（ニジ高の .njr/.njk・NGA の .tj-blk・起業塾の .kjr-b）：週間・月間・年間。総合の箱と、カテゴリーの名前が同じ箱だけ差しかえる（ほかは移したときのまま）。
    [].forEach.call(document.querySelectorAll(".njr, .njk, .tj-blk, .kjr-b"), function (blk) {
      var ttl = ((blk.querySelector(".njr__ttl, .njk__ttl, .tj-blk__ttl, .kjr-t") || {}).textContent || "").trim();
      var box = blk.closest(".tj-rankbox");
      var bb = box && d.langs ? (box.classList.contains("tjr-en") ? d.langs.en : box.classList.contains("tjr-ja") ? d.langs.ja : b) : b;
      if (!/総合|Overall|Popular|Ranking/i.test(ttl)) bb = (d.categories || {})[ttl] || (d.categories || {})[catNames()[ttl]];
      if (!bb) return;
      [["w", ["weekly", "monthly"]], ["m", ["monthly", "yearly"]], ["y", ["yearly", "total"]]].forEach(function (p) {
        var ol = blk.querySelector("[class*=\"__pan-" + p[0] + "\"] ol, [class*=\"__pan-" + p[0] + "\"] ul, .tj-pan-" + p[0] + " ol, .tj-pan-" + p[0] + " ul, .kjr-p-" + p[0] + " ol");
        if (ol) fill(ol, list(bb, p[1]));
      });
      // 「○○から集計 ／ 日付 更新」の小さな説明（起業塾の .kjr-l など）も、いまの数にあわせる。
      var note = blk.querySelector(".kjr-l, .njr__lead, .njk__lead");
      if (note && d.updatedAt && blk.querySelector("[data-ranking]")) note.textContent = "ページの表示回数から集計 ／ " + d.updatedAt.replace(/-/g, ".") + " 更新";
    });
    // 4) 部品の無いサイト（data-insert="sidebar"）：記事のページのサイドバーの上に「よく読まれている記事」を足す。
    // 記事のページ＝ article:published_time があるページ（移したサイトは body の class が無いので、こちらで見る）。日本語のページだけ（数は日本語の記事）。
    var isArticle = !!document.querySelector("meta[property=\"article:published_time\"]") || /(^|\s)single-post(\s|$)/.test(document.body.className);
    var isJa = !document.documentElement.lang || /^ja/i.test(document.documentElement.lang);
    if (me.getAttribute("data-insert") === "sidebar" && isArticle && isJa && !document.querySelector("[data-ranking]")) {
      var side = document.querySelector("#sidebar, .l-sidebar");
      var items = list(b, ["monthly", "yearly", "total"]).filter(function (it) { return it.link !== location.pathname; }).slice(0, 5);
      if (side && items.length >= 3) {
        var box2 = document.createElement("div");
        box2.className = "c-widget nijin-autorank";
        box2.setAttribute("data-ranking", "studio");
        box2.innerHTML = '<div class="c-widget__title -side">' + esc(me.getAttribute("data-title") || "よく読まれている記事") + "</div><ol>" + items.map(function (it, i) {
          return '<li><a href="' + esc(it.link) + '"><span class="nar-no nar-no--' + (i + 1) + '">' + (i + 1) + "</span><span class=\"nar-t\">" + esc(it.title) + "</span></a></li>";
        }).join("") + "</ol>";
        var css = document.createElement("style");
        css.textContent = ".nijin-autorank ol{list-style:none;margin:0;padding:0}.nijin-autorank li{border-bottom:1px solid rgba(0,0,0,.08)}.nijin-autorank a{display:flex;gap:10px;align-items:flex-start;padding:10px 2px;text-decoration:none;color:inherit}" +
          ".nijin-autorank a:hover .nar-t{text-decoration:underline}.nar-no{flex:0 0 22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;color:#fff;background:#a9b4bb}" +
          ".nar-no--1{background:#e8b300}.nar-no--2{background:#9aa0a6}.nar-no--3{background:#cd7f32}.nar-t{font-size:.86em;font-weight:700;line-height:1.55}";
        box2.appendChild(css);
        // いちばん上の部品（採用サイトの「NIJIN で働く」など）の下に入れる。
        var first = side.querySelector(":scope > .c-widget");
        side.insertBefore(box2, first ? first.nextSibling : side.firstChild);
      }
    }
  }
  got.then(function (d) {
    if (!d || !d.overall) return;
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { apply(d); });
    else apply(d);
  });
})();
