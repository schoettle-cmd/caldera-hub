// @ts-nocheck
/**
 * "Today in the world" (cal-product-world-dynamic-v1; design caldera-studio/design/world-dynamic/spec.md part 1b, 1c):
 * the strip above the map (counts and kinds only, Pacific date, the battle chip), "Since your last visit" from a
 * client-side snapshot (localStorage, this hub page only; sandboxed city pages never run this), and the list
 * "Cities that changed today" under the map (the keyboard and screen-reader path to the same facts).
 *   - WORLD_SEEN_JS runs before the city renderer: it reads the snapshot and sets window.CALDERA_SEEN (the levels at the
 *     viewer's last visit before today) for the gold lot outlines, then stores today's snapshot.
 *   - worldDay() renders the strip and the list from window.CALDERA_GROWTH, and again on each "caldera:worldday" event
 *     (growthclient.ts refreshes the day state every 120 s on the Now view).
 * Phones (under 760 px): the strip is one line; a tap opens the counts.
 */

export const WORLD_DAY_CSS = `
.w-today{margin:2px 0 8px;padding:8px 12px;border:1px solid rgba(255,255,255,.09);border-radius:10px;background:#0F1016;color:rgba(244,246,250,.78);font:400 13px/1.45 'IBM Plex Sans',sans-serif;min-width:0}
.w-td-top{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;min-width:0}
.w-td-tog{all:unset;display:flex;align-items:baseline;gap:10px;min-width:0;flex:1 1 auto;cursor:default}
.w-td-tog h2{margin:0;font:600 13px/1.3 'IBM Plex Sans',sans-serif;color:#F4F6FA;white-space:nowrap}
.w-td-date{color:rgba(244,246,250,.52);white-space:nowrap}
.w-td-sum{display:none}
.w-td-chev{display:none}
.w-td-chip{margin-left:auto;font:500 12px/1.3 'IBM Plex Mono',ui-monospace,monospace;color:#FFB199;white-space:nowrap}
.w-td-chip.live{color:#FF6A3D}
.w-td-body p{margin:4px 0 0}
.w-td-c b{color:#F4F6FA;font-weight:600}
.w-td-since{display:flex;align-items:center;gap:10px;flex-wrap:wrap;color:rgba(244,246,250,.68)}
.w-td-since[hidden],.w-today[hidden],.w-changed[hidden],.w-td-chip-m[hidden]{display:none!important}
.w-td-since b{color:#FFC83D;font-weight:600}
.w-td-next{font:600 12px/1 'IBM Plex Sans',sans-serif;min-height:28px;padding:0 10px;border-radius:999px;border:1px solid rgba(255,200,61,.45);background:transparent;color:#FFC83D;cursor:pointer}
.w-td-next:focus-visible,.w-td-tog:focus-visible,.w-ch-go:focus-visible{outline:2px solid #B9A6FF;outline-offset:2px}
.w-changed{margin:10px 0 0;border:1px solid rgba(255,255,255,.09);border-radius:10px;color:rgba(244,246,250,.68);font:400 12.5px/1.45 'IBM Plex Sans',sans-serif}
.w-changed summary{cursor:pointer;padding:9px 12px;font:600 12.5px/1.3 'IBM Plex Sans',sans-serif;color:#F4F6FA}
.w-changed ul{list-style:none;margin:0;padding:0 12px 10px;display:grid;gap:4px;max-height:320px;overflow:auto}
.w-ch-go{all:unset;cursor:pointer;color:#C4B5FF;font-weight:600;margin-right:6px}
html.w-grow .w-today,html.w-battle .w-today{display:none}
@media (max-width:759px){
 .w-today{padding:6px 10px;margin:0 0 6px}
 .w-td-tog{cursor:pointer;min-height:32px;align-items:center;overflow:hidden}
 .w-td-date{display:none}
 .w-td-sum{display:block;flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:rgba(244,246,250,.68)}
 .w-td-chev{display:block;flex:none;color:rgba(244,246,250,.52);transition:transform .15s}
 .w-td-tog[aria-expanded="true"] .w-td-chev{transform:rotate(180deg)}
 .w-td-chip{display:none}
 .w-today:not(.open) .w-td-body{display:none}
 .w-today.open .w-td-chip-m{display:block}
 .w-td-c{columns:2;column-gap:12px}.w-td-c span{display:block;break-inside:avoid}.w-td-c i{display:none}
}
.w-td-chip-m{display:none;margin:4px 0 0;font:500 12px/1.3 'IBM Plex Mono',ui-monospace,monospace;color:#FFB199}
@media (prefers-reduced-motion:reduce){.w-td-chev{transition:none}}
`;

export function worldDayMarkup(): string {
  return `<section class="w-today" id="w-today" aria-labelledby="w-td-h" hidden><div class="w-td-top"><button type="button" class="w-td-tog" aria-expanded="false" aria-controls="w-td-body"><h2 id="w-td-h">Today in the world</h2><span class="w-td-date"></span><span class="w-td-sum"></span><span class="w-td-chev" aria-hidden="true">&#9662;</span></button><span class="w-td-chip" aria-live="polite"></span></div>
<div class="w-td-body" id="w-td-body"><p class="w-td-c"></p><p class="w-td-chip-m"></p><p class="w-td-since" hidden><span class="w-td-st"></span><button type="button" class="w-td-next">Show next change</button></p></div></section>`;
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
  var box = document.getElementById('w-today'), list = document.getElementById('w-changed'); if (!box || !window.CALDERA_GROWTH) return;
  var FL = [0, 0, 0, 1, 3, 5, 8, 11], LV = [0, 0, 0, 1, 2, 3, 4, 5], BT = !!window.CALDERA_BATTLE_ON, nextIx = 0, per = [];
  var q = function (s) { return box.querySelector(s); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pl(n, a, b) { return n === 1 ? a : b; }
  function num(n) { return Number(n || 0).toLocaleString('en-US'); }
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
  function since(G) {
    var S = window.CALDERA_SEEN; if (!S || !S.l) return null;
    var out = { b: 0, f: 0, c: 0 }; per = [];
    for (var h in G.members) {
      var m = G.members[h], a = S.l[h], cur = String(m.l || ''), n = 0;
      if (a == null) { out.c++; per.push(h); continue; }
      for (var i = 0; i < cur.length; i++) { var p = +(a[i] || 0), x = +cur[i]; if (x > p) { if (!LV[p] && LV[x]) out.b++; out.f += FL[x] - FL[p]; n++; } }
      if (n) per.push(h);
    }
    out.n = G.night && G.night.at > (S.at || 0) ? (G.totals && G.totals.b || 0) : 0;
    var y = pt(hubNow() - 864e5), s = pt(S.at || 0);
    out.label = s.mon === y.mon && s.day === y.day ? 'Since yesterday' : 'Since ' + s.wd + ', ' + s.mon + ' ' + s.day;
    return out;
  }
  function render(G) {
    if (!G || !G.members) return;
    var t = G.totals || {}, now = hubNow(), p = pt(now), late = p.h >= 20 || p.h < 8;
    var parts = [];
    if (t.c) parts.push([t.c, pl(t.c, 'commit', 'commits')]);
    if (t.z) parts.push([t.z, pl(t.z, 'lot broke ground', 'lots broke ground')]);
    if (t.up) parts.push([t.up, pl(t.up, 'building grew', 'buildings grew')]);
    if (t.b) parts.push([t.b, pl(t.b, 'battle', 'battles') + (late ? ' tonight' : ' last night')]);
    if (t.am) parts.push([t.am, pl(t.am, 'agent move', 'agent moves')]);
    if (t.rel) parts.push([t.rel, pl(t.rel, 'release', 'releases')]);
    q('.w-td-date').textContent = p.wd + ', ' + p.mon + ' ' + p.day + ', Pacific time';
    q('.w-td-c').innerHTML = parts.length ? parts.map(function (x) { return '<span><b>' + num(x[0]) + '</b> ' + esc(x[1]) + '</span>'; }).join('<i> &middot; </i>') : 'A quiet day so far. Nothing built yet.';
    q('.w-td-sum').textContent = parts.length ? parts.slice(0, 3).map(function (x) { return num(x[0]) + ' ' + x[1]; }).join(' · ') : 'A quiet day so far.';
    var ch = BT ? chip(p) : null, c1 = q('.w-td-chip'), c2 = q('.w-td-chip-m');
    c1.textContent = ch ? ch.t : ''; c1.classList.toggle('live', !!(ch && ch.live)); c2.textContent = ch ? ch.t : ''; c2.hidden = !ch;
    var sn = since(G), sl = q('.w-td-since');
    if (sn && (sn.b || sn.f || sn.c || sn.n)) {
      var bits = [];
      if (sn.b) bits.push('+' + sn.b + ' ' + pl(sn.b, 'building', 'buildings'));
      if (sn.f) bits.push('+' + sn.f + ' ' + pl(sn.f, 'floor', 'floors'));
      if (sn.c) bits.push(sn.c + ' ' + pl(sn.c, 'new city', 'new cities'));
      if (sn.n) bits.push(sn.n + ' ' + pl(sn.n, 'battle', 'battles'));
      q('.w-td-st').innerHTML = esc(sn.label) + ' <b>' + esc(bits.join(' · ')) + '</b>';
      q('.w-td-next').hidden = !per.length; sl.hidden = false;
    } else sl.hidden = true;
    box.hidden = false; if (window.innerWidth >= 760) q('.w-td-tog').setAttribute('aria-expanded', 'true');
    if (list) renderList(G, late);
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
  q('.w-td-tog').addEventListener('click', function () { if (window.innerWidth >= 760) return; var o = !box.classList.contains('open'); box.classList.toggle('open', o); this.setAttribute('aria-expanded', String(o)); });
  q('.w-td-next').addEventListener('click', function () { if (!per.length) return; fly(per[nextIx % per.length]); nextIx++; });
  if (list) list.addEventListener('click', function (ev) { var b = ev.target.closest && ev.target.closest('[data-h]'); if (b) fly(b.getAttribute('data-h')); });
  var G = window.CALDERA_GROWTH; render(G);
  document.addEventListener('caldera:worldday', function (ev) { if (ev.detail && ev.detail.members) { G = ev.detail; render(G); } });
  document.addEventListener('caldera:clock', function () { render(G); });   // the hub's time arrived (worldfilm.ts)
  var iv = setInterval(function () { if (!document.hidden) render(G); }, 60000); if (iv && iv.unref) iv.unref();   // (unref: tests run this in node)   // the date and the battle chip move with the clock
}

export const WORLD_SEEN_JS = `(${worldSeen.toString()})();`;
export const WORLD_DAY_JS = `(${worldDay.toString()})();`;
