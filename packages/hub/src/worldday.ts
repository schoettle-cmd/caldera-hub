// @ts-nocheck
/**
 * "Today in the world": the daily paper above the map (cal-product-daily-paper-v1; design caldera-studio/design/daily-paper), and the
 * list "Cities that changed today" under it (cal-product-world-dynamic-v1; the keyboard and screen-reader path to the same facts).
 *   - WORLD_SEEN_JS runs before the city renderer: it reads the snapshot of the last visit (localStorage) and sets
 *     window.CALDERA_SEEN for the gold lot outlines, then stores today's snapshot.
 *   - worldDay() draws the paper from window.CALDERA_GROWTH.paper (at most 3 lines, made on the server: paper.ts), and again on
 *     each "caldera:worldday" event (growthclient.ts refreshes the day state every 120 s on the Now view).
 *     No paper key = switched off (CALDERA_PAPER=0): the block hides. paper null = failed: "Try again".
 * Phones (under 760 px): line 1 and a button for the other lines.
 */

export const WORLD_DAY_CSS = `
.w-today{--pp-sheet:#f3ecdc;--pp-ink:#1b1a17;--pp-meta:#4a463d;--pp-rule:#b9b09a;--pp-hair:rgba(27,26,23,.16);--pp-link:#5A38D6;--pp-am:#17597a;--pp-pm:#8a4b00;--pp-btn:#1b1a17;--pp-btn-ink:#f3ecdc;--pp-focus:#5A38D6;--pp-skel:rgba(27,26,23,.10);--serif:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;--sans:"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif;--mono:"IBM Plex Mono",ui-monospace,Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){.w-today{--pp-sheet:#0F1016;--pp-ink:#f4efe6;--pp-meta:#c3c8d4;--pp-rule:rgba(244,239,230,.34);--pp-hair:rgba(255,255,255,.09);--pp-link:#C4B5FF;--pp-am:#8fd3ff;--pp-pm:#ffb057;--pp-btn:#f4efe6;--pp-btn-ink:#0F1016;--pp-focus:#B9A6FF;--pp-skel:rgba(244,239,230,.10)}}
.w-today{background:var(--pp-sheet);color:var(--pp-ink);border:1px solid var(--pp-hair);border-radius:10px;padding:16px 20px 16px;max-width:720px;font:13px/1.45 var(--sans)}
.w-today h2{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.pp-mast{display:flex;align-items:baseline;justify-content:space-between;gap:8px 16px;flex-wrap:wrap;padding-bottom:8px;border-bottom:2px solid var(--pp-ink)}
.pp-ed{font:600 20px/1.2 var(--serif);margin:0;letter-spacing:-.005em}
.pp-date{font:12px/1.4 var(--mono);color:var(--pp-meta);font-variant-numeric:tabular-nums;margin:0}
.pp-sub{display:flex;justify-content:space-between;gap:4px 16px;flex-wrap:wrap;font:12px/1.4 var(--mono);color:var(--pp-meta);padding:8px 0;border-bottom:1px solid var(--pp-rule);font-variant-numeric:tabular-nums}
.pp-sub .pp-chip{color:var(--pp-edc)}
.pp-am{--pp-edc:var(--pp-am)} .pp-pm{--pp-edc:var(--pp-pm)}

.pp-lines{list-style:none;margin:0;padding:0;counter-reset:l}
.pp-line{display:grid;grid-template-columns:24px 1fr;column-gap:8px;padding:12px 0;border-bottom:1px solid var(--pp-hair);counter-increment:l}
.pp-line::before{content:counter(l);font:500 12px/28px var(--mono);color:var(--pp-edc)}
.pp-line:first-child::before{line-height:32px}
.pp-t{margin:0;font:400 17px/1.4 var(--serif);text-wrap:pretty}
.pp-line:first-child .pp-t{font-size:22px;line-height:1.28;text-wrap:balance}
.pp-t b{font-weight:600;font-variant-numeric:tabular-nums}
.pp-go{grid-column:2;justify-self:start;display:inline-flex;align-items:center;min-height:44px;margin:-4px 0 -12px;padding:0 8px 0 0;font:500 13px/1 var(--sans);color:var(--pp-link);text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px;cursor:pointer}
.pp-go:hover{text-decoration-thickness:2px}
.pp-go svg{width:14px;height:14px;margin-left:4px;flex:none}
.w-today a:focus-visible,.w-today button:focus-visible,.w-today input:focus-visible{outline:2px solid var(--pp-focus);outline-offset:2px;border-radius:4px}

.pp-quiet{margin:0;padding:20px 0 20px 32px;font:400 17px/1.4 var(--serif);border-bottom:1px solid var(--pp-hair)}
.pp-foot{display:flex;justify-content:space-between;gap:4px 16px;flex-wrap:wrap;padding-top:12px;font:12px/1.4 var(--mono);color:var(--pp-meta)}
.pp-more{display:none}

/* first load */
.pp-skel{padding:16px 0 4px 32px;border-bottom:1px solid var(--pp-hair)}
.pp-skel i{display:block;height:14px;border-radius:3px;background:var(--pp-skel);margin:0 0 12px}
.pp-skel i:nth-child(1){height:20px;width:92%} .pp-skel i:nth-child(2){height:20px;width:64%;margin-bottom:28px}
.pp-skel i:nth-child(3){width:88%} .pp-skel i:nth-child(4){width:40%;margin-bottom:28px}
.pp-skel i:nth-child(5){width:80%} .pp-skel i:nth-child(6){width:52%;margin-bottom:16px}
@media (prefers-reduced-motion: no-preference){.pp-skel i{animation:ppk 1.4s ease-in-out infinite alternate}}
@keyframes ppk{from{opacity:.55}to{opacity:1}}

/* no data */
.pp-fail{padding:20px 0 16px 32px;border-bottom:1px solid var(--pp-hair)}
.pp-fail p{margin:0 0 12px;font:400 17px/1.4 var(--serif)}
.pp-btn{appearance:none;border:0;border-radius:8px;min-height:44px;padding:0 16px;background:var(--pp-btn);color:var(--pp-btn-ink);font:500 14px/1 var(--sans);cursor:pointer}
.pp-btn:hover{opacity:.88}
.pp-btn.pp-ghost{background:transparent;color:var(--pp-ink);box-shadow:inset 0 0 0 1px var(--pp-rule)}
.pp-btn[disabled]{opacity:.55;cursor:default}
.w-today{margin:2px 0 8px}
.w-today[hidden],.w-changed[hidden]{display:none!important}
.w-ch-go:focus-visible{outline:2px solid #B9A6FF;outline-offset:2px}
.w-changed{margin:10px 0 0;border:1px solid rgba(255,255,255,.09);border-radius:10px;color:rgba(244,246,250,.68);font:400 12.5px/1.45 'IBM Plex Sans',sans-serif}
.w-changed summary{cursor:pointer;padding:9px 12px;font:600 12.5px/1.3 'IBM Plex Sans',sans-serif;color:#F4F6FA}
.w-changed ul{list-style:none;margin:0;padding:0 12px 10px;display:grid;gap:4px;max-height:320px;overflow:auto}
.w-ch-go{all:unset;cursor:pointer;color:#C4B5FF;font-weight:600;margin-right:6px}
html.w-grow .w-today,html.w-battle .w-today{display:none}
@media (max-width:759px){
@media (max-width:759px){
  .w-today{padding:12px 16px 12px;border-radius:10px}
  .pp-ed{font-size:18px}
  .pp-line:first-child .pp-t{font-size:20px}
  .w-today[data-shut] .pp-line:nth-child(n+2),.w-today[data-shut] .pp-foot{display:none}
  .w-today[data-shut] .pp-line:first-child{border-bottom:0;padding-bottom:4px}
  .w-today[data-shut] .pp-more{display:flex;align-items:center;justify-content:space-between;width:100%;min-height:44px;margin:4px 0 -8px;padding:0;border:0;border-top:1px solid var(--pp-hair);background:none;color:var(--pp-meta);font:12px/1 var(--mono);cursor:pointer}
  .pp-more svg{width:16px;height:16px}
 .w-today{margin:0 0 6px}
}
`;

/** First load: the client part fills it at once from the state in the page, so this shows only while the scripts load. */
export function worldDayMarkup(): string {
  return `<section class="w-today" id="w-today" aria-labelledby="w-td-h" aria-busy="true"><h2 id="w-td-h">Today in the world</h2><div class="pp-skel" role="status"><span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Loading the paper</span><i></i><i></i><i></i><i></i><i></i><i></i></div></section>`;
}

export function worldChangedMarkup(): string {
  return `<details class="w-changed" id="w-changed" hidden><summary>Cities that changed today</summary><ul></ul></details>`;
}

/** Before the renderer: the snapshot of everyone's levels at this viewer's last visit (spec 1c). */
export function worldSeen() {
  try {
    var G = window.CALDERA_GROWTH; if (!G || !G.members) return;
    var f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' });
    var day = f.format(new Date()), K = 'caldera.world.seen', raw = localStorage.getItem(K), o = raw ? JSON.parse(raw) : {};
    if (!o || typeof o !== 'object') o = {};
    if (o.cur && o.cur.day !== day) o.prev = o.cur;
    var l = {}; for (var h in G.members) { var m = G.members[h]; if (m && typeof m.l === 'string') l[h] = m.l; }
    o.cur = { day: day, at: Date.now(), l: l };
    if (o.prev && o.prev.l) window.CALDERA_SEEN = { day: o.prev.day, at: o.prev.at, l: o.prev.l };
    localStorage.setItem(K, JSON.stringify(o));
  } catch (e) { /* storage missing or full: a first visit */ }
}

export function worldDay() {
  'use strict';
  var box = document.getElementById('w-today'), list = document.getElementById('w-changed'); if (!box) return;
  var BT = !!window.CALDERA_BATTLE_ON, shut = true, last = '', body = null, busy = false;
  var q = function (s) { return box.querySelector(s); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pl(n, a, b) { return n === 1 ? a : b; }
  var PT = null;
  function pt(ms) {
    try { if (!PT) PT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hourCycle: 'h23', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: 'numeric' });
      var o = {}; PT.formatToParts(new Date(ms)).forEach(function (p) { o[p.type] = p.value; }); return { wd: o.weekday, mon: o.month, day: +o.day, h: +o.hour % 24, mi: +o.minute };
    } catch (e) { var d = new Date(ms); return { wd: '', mon: '', day: d.getDate(), h: d.getHours(), mi: d.getMinutes() }; }
  }
  function hubNow() { return Date.now() + (window.CALDERA_SKEW || 0); }
  function chip(p) {
    var hrs = p.h + p.mi / 60;   // waves until 04:00 PT, whole at 08:00 PT (cal-day-night-v1)
    if (hrs >= 20 || hrs < 6) return { t: 'Battle live now', live: true };
    if (hrs < 8) return { t: 'Rebuilding, whole by 08:00 PT' };
    var m = Math.round((20 - hrs) * 60); return { t: 'Battle at 8 PM PT, in ' + Math.floor(m / 60) + ' h ' + (m % 60) + ' min' };
  }
  var ARROW = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 8h10M9 4l4 4-4 4"/></svg>', CHEV = ARROW.replace('M3 8h10M9 4l4 4-4 4', 'M4 6l4 4 4-4');
  function wev(e, many) { if (window.CALDERA_WEV) window.CALDERA_WEV(e, many); }
  /** the paper: lines from the server (paper.ts); odd parts of a line are bold; every part is escaped here */
  function paperHtml(P, ch, bad) {
    var am = P.ed === 'am', ls = (P.lines || []).slice(0, 3), more = ls.length - 1;
    var h = '<div class="pp-mast"><p class="pp-ed">' + (am ? 'Morning' : 'Evening') + ' paper</p><p class="pp-date">' + esc(P.date) + (P.night > 0 ? ' · night ' + (+P.night) : '') + '</p></div>'
      + '<div class="pp-sub"><span>' + (am ? 'Last night\'s battle' : 'Built today, 08:00 to 20:00 PT') + '</span>' + (ch ? '<span class="pp-chip"></span>' : '') + '</div>';
    if (bad) h += bad; else
    if (!ls.length) h += '<p class="pp-quiet">' + (am ? 'A quiet night. No city fired.' : 'A quiet day so far. Nothing built yet.') + '</p>';
    else h += '<ol class="pp-lines">' + ls.map(function (l, i) {
      return '<li class="pp-line"><p class="pp-t">' + (l.t || []).map(function (t, k) { return k % 2 ? '<b>' + esc(t) + '</b>' : esc(t); }).join('') + '</p>'
        + (l.href && /^\/(?!\/)/.test(l.href) ? '<a class="pp-go" href="' + esc(l.href) + '" data-ev="paperl' + (i + 1) + '">' + esc(l.go) + ' ' + ARROW + '</a>' : '') + '</li>'; }).join('') + '</ol>'
      + (more > 0 ? '<button class="pp-more" type="button" aria-expanded="false" data-ev="papermore"><span>' + more + pl(more, ' more line', ' more lines') + '</span>' + CHEV + '</button>' : '');
    return h + '<div class="pp-foot"><span>Real events only</span><span>' + (am ? 'Next paper 20:00 PT: what was built today' : 'Next paper 08:00 PT: the battle result') + '</span></div>';
  }
  function render(G) {
    var p = pt(hubNow()), late = p.h >= 20 || p.h < 8, ch = BT ? chip(p) : null; if (!G || !G.members) { if (last !== 'x') fail(late, ch); return; }
    var P = G.paper;
    if (list) renderList(G, late);
    if (P === undefined) { box.hidden = true; return; }   // switched off on the hub
    box.hidden = false; if (!P) { if (last !== 'x') fail(late, ch); return; }
    var h = paperHtml(P, ch);
    if (h !== last) { last = h; put(h); edition(P.ed === 'am'); }
    if (shut && (P.lines || []).length > 1) box.setAttribute('data-shut', ''); else box.removeAttribute('data-shut');
    var c = q('.pp-chip'); if (c && ch) c.textContent = ch.t;
  }
  function put(h) { if (!body) { body = document.createElement('div'); while (box.children.length > 1) box.removeChild(box.lastElementChild); box.appendChild(body); } body.innerHTML = h; box.removeAttribute('aria-busy'); }
  function edition(am) { box.classList.toggle('pp-am', am); box.classList.toggle('pp-pm', !am); }
  /** no data: the head from the clock (the evening paper keeps the date of its build day until 08:00 PT), then "Try again" */
  function fail(late, ch) {
    var d = pt(hubNow() - 288e5); last = 'x'; box.removeAttribute('data-shut'); edition(!late);
    put(paperHtml({ ed: late ? 'pm' : 'am', date: (d.wd ? d.wd + ', ' + d.mon + ' ' : '') + d.day }, ch, '<div class="pp-fail"><p>The paper did not load.</p><button class="pp-btn pp-ghost" type="button" data-ev="paperretry">Try again</button></div>'));
    var c = q('.pp-chip'); if (c && ch) c.textContent = ch.t;
  }
  function retry(b) {
    if (busy) return; busy = true; b.disabled = true;
    fetch('/v1/world/state?window=day', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (d) {
      busy = false; b.disabled = false; if (d && d.members) { G = d; render(G); } });
  }
  function renderList(G, late) {
    var rows = [], bt = {};
    (G.battles || []).forEach(function (b) { bt[b.a] = b.d; bt[b.d] = b.a; });
    for (var h in G.members) {
      var m = G.members[h], w = m.w || {}, ag = m.ag && m.ag.n || 0, ph = [], score = 0;
      if (w.c) { ph.push(w.c + ' ' + pl(w.c, 'commit', 'commits')); score += w.c; }
      if (w.z) { ph.push(w.z + ' ' + pl(w.z, 'lot broke ground', 'lots broke ground')); score += 5 * w.z; }
      if (w.up) { ph.push(w.up + ' ' + pl(w.up, 'building grew', 'buildings grew')); score += 5 * w.up; }
      if (ag) { ph.push('agent moves today: ' + ag); score += 3 * ag; }
      if (bt[h]) { ph.push('battle ' + (late ? 'tonight' : 'last night') + ' with ' + bt[h]); score += 1; }
      if (ph.length) rows.push([score, h, ph]);
    }
    rows.sort(function (a, b) { return b[0] - a[0] || (a[1] < b[1] ? -1 : 1); });
    var ul = list.querySelector('ul');
    ul.innerHTML = rows.slice(0, 80).map(function (r) { return '<li><button type="button" class="w-ch-go" data-h="' + esc(r[1]) + '" aria-label="Show ' + esc(r[1]) + ' on the map">' + esc(r[1]) + '</button>' + esc(r[2].join(' · ')) + '</li>'; }).join('');
    list.querySelector('summary').textContent = 'Cities that changed today' + (rows.length ? ' (' + rows.length + ')' : '');
    list.hidden = !rows.length;
  }
  function fly(h) { var a = window.CALDERA_GROWTH_API; if (a && a.fly && a.fly(h)) { var st = document.getElementById('stage'); if (st && st.scrollIntoView) st.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } }
  box.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('[data-ev]'); if (!b) return; var e = b.getAttribute('data-ev'); wev(e, true);
    if (e === 'papermore') { shut = false; box.removeAttribute('data-shut'); var a = box.querySelectorAll('.pp-go')[1]; if (a) a.focus({ preventScroll: true }); }
    else if (e === 'paperretry') retry(b);
  });
  if (window.IntersectionObserver) { var seenT = 0, io = new IntersectionObserver(function (es) {
    clearTimeout(seenT); if (es[es.length - 1].intersectionRatio >= .5) seenT = setTimeout(function () { if (last && last !== 'x') { wev('paperview'); io.disconnect(); } }, 1000); }, { threshold: [0, .5] }); io.observe(box); }
  if (list) list.addEventListener('click', function (ev) { var b = ev.target.closest && ev.target.closest('[data-h]'); if (b) fly(b.getAttribute('data-h')); });
  var G = window.CALDERA_GROWTH; render(G);
  document.addEventListener('caldera:worldday', function (ev) { if (ev.detail && ev.detail.members) { G = ev.detail; render(G); } });
  document.addEventListener('caldera:clock', function () { render(G); });   // the hub's time arrived (worldfilm.ts)
  var iv = setInterval(function () { if (!document.hidden) render(G); }, 60000); if (iv && iv.unref) iv.unref();   // (unref: tests run this in node)   // the date and the battle chip move with the clock
}

export const WORLD_SEEN_JS = `(${worldSeen.toString()})();`;
export const WORLD_DAY_JS = `(${worldDay.toString()})();`;
