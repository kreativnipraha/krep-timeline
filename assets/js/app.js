/* Kreativní Praha · časová osa. Bez závislostí.
   Aplikace neobsahuje žádná data. Milníky se načítají z publikovaného CSV (Google Sheets),
   viz assets/js/config.js a README.md. */
(function () {
  "use strict";
  var CFG = window.KREP_TIMELINE_CONFIG || {};
  var $ = function (s) { return document.querySelector(s); };
  var params = new URLSearchParams(location.search);
  var EMBED = params.get("embed") === "1";
  var DEBUG = params.get("debug") === "1" || params.get("debug") === "2";
  var DEBUG2 = params.get("debug") === "2"; /* zápatí s údaji o načtení jen s ?debug=2 */
  var DAY = 864e5;
  var state = { items: [], skipped: [], lines: new Set(), detail: params.get("all") === "1", open: null, loadedAt: null, lineLabels: {}, yearsTouched: false };

  if (EMBED) {
    document.body.classList.add("embed");
    if (params.get("filter") === "1") document.body.classList.add("with-filter");
  }

  /* ---------- pomocné ---------- */
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fmtDate(t) { var d = new Date(t); return d.getDate() + ". " + (d.getMonth() + 1) + ". " + d.getFullYear(); }
  function safeUrl(u) { if (!u || !String(u).trim()) return ""; try { var x = new URL(u, location.href); return x.protocol === "https:" ? x.href : ""; } catch (e) { return ""; } }
  function lineName(code) { return state.lineLabels[code] || (CFG.LINE_LABELS && CFG.LINE_LABELS[code]) || code; }
  function plural(n, one, few, many) { return n === 1 ? one : (n >= 2 && n <= 4 ? few : many); }

  function sourceUrl() {
    var s = params.get("src");
    if (s) {
      try {
        var u = new URL(s, location.href);
        if (u.hostname === "docs.google.com" || u.origin === location.origin) return u.href;
      } catch (e) { /* ignorovat */ }
    }
    return CFG.DATA_URL || "";
  }

  /* ---------- CSV ---------- */
  function parseCSV(t) {
    t = t.replace(/^﻿/, "");
    var rows = [], r = [], f = "", q = false, i, ch;
    for (i = 0; i < t.length; i++) {
      ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"') q = true;
      else if (ch === ",") { r.push(f); f = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; r.push(f); f = ""; if (r.length > 1 || r[0] !== "") rows.push(r); r = []; }
      else f += ch;
    }
    if (f !== "" || r.length) { r.push(f); rows.push(r); }
    if (!rows.length) return { head: [], rows: [] };
    var head = rows.shift().map(function (s) { return s.trim().toUpperCase(); });
    return { head: head, rows: rows.map(function (a) { var o = {}; head.forEach(function (k, j) { o[k] = (a[j] || "").trim(); }); return o; }) };
  }

  function normalise(r, idx) {
    var od = new Date(r.OD + "T00:00:00").getTime();
    if (isNaN(od) || !r.NAZEV || !r.LINIE) return { bad: "řádek " + (idx + 2) + ": chybí platné OD, NAZEV nebo LINIE" };
    var run = r.DO === "PROBIHA", yo = (r.PRESNOST || "").toLowerCase() === "rok";
    var doo = run ? Date.now() : (r.DO ? new Date(r.DO + "T00:00:00").getTime() : null);
    var when;
    if (yo) when = "rok " + new Date(od).getFullYear();
    else if (run) when = "od " + fmtDate(od) + ", probíhá";
    else if (doo && doo > od) when = fmtDate(od) + " – " + fmtDate(doo);
    else when = fmtDate(od);
    if (r.LINIE_NAZEV) state.lineLabels[r.LINIE] = r.LINIE_NAZEV;
    return { ok: {
      id: r.ID_MILNIK || ("r" + idx), line: r.LINIE, lvl: r.UROVEN === "2" ? 2 : 1, title: r.NAZEV, od: od, year: new Date(od).getFullYear(),
      when: when, mc: r.MC || "", desc: r.POPIS || "", link: safeUrl(r.ODKAZ || "") || safeUrl((CFG.LINE_URLS || {})[r.LINIE] || ""), img: safeUrl(r.FOTO || ""), stav: (r.STAV_DAT || "").toLowerCase()
    } };
  }

  /* ---------- načtení ---------- */
  function setState(html) { $("#tl").innerHTML = '<div class="state">' + html + "</div>"; $("#layout").classList.add("nodata"); $("#layout").setAttribute("aria-busy", "false"); renderFoot(); }

  function load() {
    var url = sourceUrl();
    $("#layout").classList.remove("nodata");
    $("#layout").setAttribute("aria-busy", "true");
    $("#tl").innerHTML = '<div class="state"><div class="skeleton" aria-hidden="true"><i></i><i></i><i></i><i></i></div><p>Načítám milníky…</p></div>';
    if (!url) {
      setState("<h3>Zdroj dat zatím není nastaven</h3><p>V souboru <code>assets/js/config.js</code> vyplňte <code>DATA_URL</code> odkazem na publikovaný list MILNIKY (Google Sheets, Publikovat na webu, CSV).</p>");
      return;
    }
    var ctl = ("AbortController" in window) ? new AbortController() : null;
    var timer = setTimeout(function () { ctl && ctl.abort(); }, 15000);
    function get(u) {
      return fetch(u, { cache: "no-store", signal: ctl ? ctl.signal : undefined })
        .then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.text(); });
    }
    /* Power BI (sandboxovaný iframe, Origin: null) blokuje CORS u Google Sheets;
       v tom případě se použije kopie CSV z tohoto webu (data/milniky.csv, obnovuje GitHub Action). */
    var fb = CFG.FALLBACK_URL ? new URL(CFG.FALLBACK_URL, location.href).href : "";
    get(url)
      .catch(function (e) { if (!fb || params.get("src")) throw e; if (DEBUG) console.warn("Primární zdroj selhal, používám zálohu:", e); return get(fb); })
      .then(function (txt) {
        clearTimeout(timer);
        var p = parseCSV(txt), need = ["OD", "NAZEV", "LINIE"].filter(function (k) { return p.head.indexOf(k) < 0; });
        if (need.length) { setState("<h3>List nemá očekávané sloupce</h3><p>Chybí: <code>" + esc(need.join(", ")) + "</code>. Zkontrolujte, že odkaz míří na list MILNIKY.</p>" + retryBtn()); return; }
        state.items = []; state.skipped = [];
        p.rows.forEach(function (r, i) { var n = normalise(r, i); if (n.ok) state.items.push(n.ok); else state.skipped.push(n.bad); });
        state.items.sort(function (a, b) { return a.od - b.od || a.lvl - b.lvl; });
        state.loadedAt = new Date();
        var q = (params.get("line") || "").split(",").filter(Boolean);
        state.lines = new Set(q.filter(function (c) { return state.items.some(function (i) { return i.line === c; }); }));
        var h = decodeURIComponent(location.hash.slice(1));
        var hit = state.items.filter(function (i) { return i.id === h; })[0];
        if (hit) { state.open = hit.id; if (hit.lvl === 2) state.detail = true; }
        if (!state.items.length) { setState("<h3>List neobsahuje žádné milníky</h3><p>Zkontrolujte, že řádky mají vyplněné sloupce OD, NAZEV a LINIE.</p>" + retryBtn()); return; }
        $("#layout").setAttribute("aria-busy", "false");
        renderAll();
        if (hit) scrollToId(hit.id);
      })
      .catch(function (e) {
        clearTimeout(timer);
        setState("<h3>Data se nepodařilo načíst</h3><p>" + (location.protocol === "file:" ? "Stránka je otevřená přímo ze souboru a prohlížeč v tom případě blokuje načtení dat z Google. Spusťte ji přes webový server (např. <code>python -m http.server</code> a adresa <code>http://localhost:8000</code>) nebo ji nasaďte na GitHub Pages." : "Zkontrolujte připojení, nebo že je list MILNIKY publikovaný na webu jako CSV.") + "</p>" + (DEBUG ? "<p><code>" + esc(e.message || e) + "</code></p>" : "") + retryBtn());
      });
  }
  function retryBtn() { return '<button class="btn" data-act="retry">Zkusit znovu</button>'; }

  /* ---------- odvozené ---------- */
  function visible() {
    return state.items.filter(function (i) { return (!state.lines.size || state.lines.has(i.line)) && (i.lvl === 1 || state.detail); });
  }
  function lineCodes() { var seen = [], out = []; state.items.forEach(function (i) { if (seen.indexOf(i.line) < 0) { seen.push(i.line); out.push(i.line); } }); return out; }

  /* ---------- vykreslení ---------- */
  function renderAll() { $("#layout").classList.remove("nodata"); /* Filtr, KPI, přehled po letech a shrnutí zůstávají v kódu pro budoucí použití, zatím se nevykreslují: renderFilter(); renderKpi(); renderYears(); renderCallout(); */ renderTimeline(); renderFoot(); fit(); syncUrl(); postHeight(); }

  function renderFilter() {
    var codes = lineCodes(), vis = state.items.filter(function (i) { return i.lvl === 1 || state.detail; });
    var chips = codes.map(function (c) {
      var n = vis.filter(function (i) { return i.line === c; }).length;
      return '<button class="chip" data-line="' + esc(c) + '" aria-pressed="' + state.lines.has(c) + '">' + esc(lineName(c)) + " <small>" + n + "</small></button>";
    }).join("");
    $("#filter").innerHTML = '<span class="kicker">Filtr<span>podle linie projektů</span></span><div class="chips" role="group" aria-label="Linie projektů">' + chips + "</div>" +
      '<button class="switch" role="switch" aria-checked="' + state.detail + '" data-act="detail"><span class="tr"></span>Zobrazit i dílčí milníky</button>' +
      (state.lines.size ? '<button class="clear" data-act="clear">Zrušit filtr</button>' : "");
  }

  function renderKpi() {
    var v = visible(), l1 = v.filter(function (i) { return i.lvl === 1; }).length, y0 = v.length ? Math.min.apply(null, v.map(function (i) { return i.year; })) : "";
    $("#kpi").innerHTML = '<div class="tile" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg></div><div><div class="lbl">Evidujeme</div><div class="num">' + v.length + '</div><div class="sm">' + plural(v.length, "milník", "milníky", "milníků") + (y0 ? " od roku " + y0 : "") + (state.detail && l1 !== v.length ? ", z toho " + l1 + " hlavních" : "") + "</div></div>";
  }

  function yearCounts(v) { var m = {}; v.forEach(function (i) { m[i.year] = (m[i.year] || 0) + 1; }); return m; }
  function renderYears() {
    var v = visible(), el = $("#years");
    if (!v.length) { el.innerHTML = ""; return; }
    var m = yearCounts(v), ys = Object.keys(m).map(Number), a = Math.min.apply(null, ys), b = Math.max.apply(null, ys), max = Math.max.apply(null, ys.map(function (y) { return m[y]; })), rows = "";
    for (var y = a; y <= b; y++) {
      var n = m[y] || 0;
      rows += '<li class="' + (n ? "" : "z") + '"><button data-year="' + y + '"' + (n ? "" : " disabled") + ' aria-label="' + y + ": " + n + " " + plural(n, "milník", "milníky", "milníků") + '"><span class="y">' + y + '</span><span class="b"><i style="width:' + Math.round(n / max * 100) + '%"></i></span><span class="n">' + n + "</span></button></li>";
    }
    var keepOpen = el.hasAttribute("open");
    el.innerHTML = "<summary>Milníky podle roku</summary><ul class=\"bars\">" + rows + "</ul>";
    if (!state.yearsTouched) { if (window.matchMedia("(min-width:760px)").matches) el.setAttribute("open", ""); else el.removeAttribute("open"); }
    else if (keepOpen) el.setAttribute("open", "");
  }

  function renderCallout() {
    var v = visible(), el = $("#callout");
    if (!v.length) { el.hidden = true; return; }
    var m = yearCounts(v), top = Object.keys(m).sort(function (a, b) { return m[b] - m[a] || b - a; })[0];
    var txt = "Nejvíc milníků (<b>" + m[top] + "</b>) připadá na rok <b>" + top + "</b>.";
    var lm = {}; v.forEach(function (i) { lm[i.line] = (lm[i.line] || 0) + 1; });
    var ls = Object.keys(lm).sort(function (a, b) { return lm[b] - lm[a]; });
    if (ls.length > 1) txt += " Nejpočetnější linií je <b>" + esc(lineName(ls[0])) + "</b> (" + lm[ls[0]] + ").";
    el.hidden = false; el.innerHTML = txt;
  }

  function renderTimeline() {
    var v = visible(), by = {}, ys = [];
    v.forEach(function (i) { if (!by[i.year]) { by[i.year] = []; ys.push(i.year); } by[i.year].push(i); });
    ys.sort(function (a, b) { return a - b; });
    var rows = ys.map(function (y, k) {
      var gap = k < ys.length - 1 && ys[k + 1] - y > 1;
      return '<li class="y-row' + (gap ? " gap" : "") + '" id="y-' + y + '"><div class="yr">' + y + '</div><div class="rail"><i></i></div><div class="txt">' +
        by[y].map(function (i) {
          var open = state.open === i.id;
          var det = "";
          if (open) {
            det = '<div class="det" id="d-' + esc(i.id) + '" role="region" aria-label="Detail milníku"><div class="tags"><span>' + esc(lineName(i.line)) + "</span><span>" + esc(i.when) + "</span>" + (i.mc ? "<span>" + esc(i.mc) + "</span>" : "") + "</div>" +
              (i.desc ? "<p>" + esc(i.desc) + "</p>" : "") +
              (i.stav === "doplnit" ? '<span class="flag">Popis zatím chybí</span>' : i.stav === "overit" ? '<span class="flag">Údaj čeká na ověření</span>' : "") +
              (i.img ? '<img src="' + esc(i.img) + '" alt="" loading="lazy">' : "") +
              (i.link ? '<a class="more" href="' + esc(i.link) + '" target="_blank" rel="noopener">Více informací</a>' : "") + "</div>";
          }
          return '<div><button class="it ' + (i.lvl === 2 ? "l2" : "l1") + '" data-id="' + esc(i.id) + '" aria-expanded="' + open + '"' + (open ? ' aria-controls="d-' + esc(i.id) + '"' : "") + '><span class="t">' + esc(i.title) + '</span>' + (CFG.SHOW_SUBLINE ? '<span class="m">' + esc(lineName(i.line)) + " · " + esc(i.when) + "</span>" : "") + "</button>" + det + "</div>";
        }).join("") + "</div></li>";
    }).join("");
    $("#tl").innerHTML = (v.length ? "<ol>" + rows + "</ol>" : '<div class="state"><p>Pro zvolený filtr nejsou žádné milníky.</p></div>');
  }

  function renderFoot() {
    var f = $("#foot"); if (!f || (!DEBUG2 && state.items.length)) { if (f) f.innerHTML = ""; return; }
    var when = state.loadedAt ? state.loadedAt.toLocaleDateString("cs-CZ") + " " + state.loadedAt.toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit" }) : "";
    var dbg = DEBUG2 ? " · přeskočeno řádků: " + state.skipped.length + " · k doplnění: " + state.items.filter(function (i) { return i.stav === "doplnit"; }).length + " · k ověření: " + state.items.filter(function (i) { return i.stav === "overit"; }).length : "";
    f.innerHTML = "<span>zdroj: <i>Kreativní Praha</i></span>" + (when ? "<span>načteno: " + esc(when) + dbg + "</span>" : "");
    if (DEBUG2 && state.skipped.length) console.warn("Přeskočené řádky:\n" + state.skipped.join("\n"));
  }

  /* ---------- URL a rozměry ---------- */
  function syncUrl() {
    var p = new URLSearchParams(location.search);
    if (state.lines.size) p.set("line", Array.from(state.lines).join(",")); else p.delete("line");
    if (state.detail) p.set("all", "1"); else p.delete("all");
    var qs = p.toString(), h = state.open ? "#" + encodeURIComponent(state.open) : "";
    try { history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + h); } catch (e) { /* ignorovat */ }
  }
  /* Přizpůsobení výšky oknu: osa se zmenší/zvětší (zoom) tak, aby se při zavřených detailech vešla bez posuvníku.
     Při otevřeném detailu zůstává poslední měřítko a osa se posouvá. */
  var baseScale = 1;
  function fit() {
    var b = document.body, app = $(".app");
    if (!app || !window.innerHeight) return;
    if (!state.open) {
      b.style.zoom = 1;
      var h = app.offsetHeight, s = h ? Math.min(1.3, Math.max(.55, (window.innerHeight - 2) / h)) : 1;
      baseScale = Math.floor(s * 100) / 100;
    }
    b.style.zoom = baseScale;
  }
  window.addEventListener("resize", fit);
  function postHeight() {
    if (!EMBED || window.parent === window) return;
    try { window.parent.postMessage({ type: "krep-timeline:height", height: document.documentElement.scrollHeight }, "*"); } catch (e) { /* ignorovat */ }
  }
  function scrollToId(id) {
    var b = document.querySelector('.it[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'); if (!b) return;
    b.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
  }

  /* ---------- události ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target;
    var chip = t.closest("[data-line]");
    if (chip) { var c = chip.dataset.line; state.lines.has(c) ? state.lines.delete(c) : state.lines.add(c); state.open = null; renderAll(); return; }
    var act = t.closest("[data-act]");
    if (act) {
      var a = act.dataset.act;
      if (a === "detail") { state.detail = !state.detail; if (!state.detail) { var o = state.items.filter(function (i) { return i.id === state.open; })[0]; if (o && o.lvl === 2) state.open = null; } renderAll(); }
      else if (a === "clear") { state.lines.clear(); renderAll(); }
      else if (a === "retry") load();
      return;
    }
    var more = t.closest("a.more");
    if (more) { /* v sandboxu (Power BI) může být target=_blank blokován; zkus window.open, pak navigaci okna */
      var w = null; try { w = window.open(more.href, "_blank"); } catch (err) { /* ignorovat */ }
      if (w) { e.preventDefault(); return; }
      try { window.top.location.href = more.href; e.preventDefault(); } catch (err2) { /* ponechat výchozí chování odkazu */ }
      return;
    }
    var it = t.closest(".it");
    if (it) {
      var id = it.dataset.id; state.open = state.open === id ? null : id; renderTimeline(); fit(); syncUrl(); postHeight();
      var again = document.querySelector('.it[data-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]'); again && again.focus({ preventScroll: true }); return;
    }
    var yb = t.closest("[data-year]");
    if (yb) {
      var row = document.getElementById("y-" + yb.dataset.year);
      if (row) { row.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); row.classList.add("flash"); setTimeout(function () { row.classList.remove("flash"); }, 1400); }
    }
  });
  document.addEventListener("click", function (e) { if (e.target.closest("#years summary")) state.yearsTouched = true; }, true);
  if (window.ResizeObserver) new ResizeObserver(postHeight).observe(document.body);

  load();
})();
