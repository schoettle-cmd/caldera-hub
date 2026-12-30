// @ts-nocheck
/**
 * The time-lapse on arrival (tag cal-day-night-v1; design caldera-studio/design/day-night): 30 s for one half of the day, on the
 * map as it is, then the live map. By day last night's battle, from 20:00 to 08:00 PT today's build. "Today's build" and "Last
 * night's battle" play either half again; one tap on the map skips. It starts by itself once per half per browser.
 *   - The hub's clock rules: /v1/world/clock gives the hub's time (window.CALDERA_SKEW = hub minus device) and the next moment
 *     something changes; at that moment the page gets "caldera:edge" and the clients load the new state.
 *   - Pictures and captions come only from GET /v1/world/film (growthhub.film): real events, counts and handles; private work is a
 *     size. A half with nothing in it says so.
 *   - Reduced motion: still frames. A weak device: the live map at once; the buttons still work.
 * The drawing is the renderer's (citydyn.ts, window.CALDERA_FILM).
 */

export const FILM_CSS = `
.w-main .f-bar,.w-main .f-clock,.w-main .f-stills,.w-main .f-feed p,.w-main .f-tally{background:rgba(10,14,24,.8);border:1px solid rgba(244,239,230,.14);border-radius:12px;color:#f4efe6;box-sizing:border-box}
.c-stage{--f-acc:#ffb057;--f-mono:'IBM Plex Mono',ui-monospace,Menlo,monospace}.c-stage.f-battle{--f-acc:#8fd3ff}
.f-skip{position:absolute;inset:0;z-index:20;border:0;padding:0;margin:0;background:transparent;cursor:pointer;width:100%;height:100%}
.f-skip:focus-visible{outline:2px solid var(--f-acc);outline-offset:-4px}
.f-bar{position:absolute;z-index:22;left:50%;bottom:12px;transform:translateX(-50%);display:flex;gap:6px;align-items:center;padding:5px}
.f-bar button,.f-stills button{font:500 14px/1.2 'IBM Plex Sans',sans-serif;color:#f4efe6;background:rgba(244,239,230,.08);border:1px solid rgba(244,239,230,.14);border-radius:8px;min-height:44px;min-width:44px;padding:0 14px;cursor:pointer;white-space:nowrap}
.f-bar button:hover,.f-stills button:hover{background:rgba(244,239,230,.16)}
.f-bar button:focus-visible,.f-stills button:focus-visible,.f-scrub:focus-visible{outline:2px solid var(--f-acc);outline-offset:2px}
.f-bar button[aria-pressed="true"]{border-color:var(--f-acc);color:var(--f-acc)}
.f-bar .f-play{padding:0;display:grid;place-items:center}.f-play svg{width:16px;height:16px;fill:currentColor}
.f-clock,.f-feed,.f-stills,.f-bar .f-play,.f-scrub{display:none}
html.w-film .f-clock,html.w-film .f-scrub{display:block}html.w-film .f-feed{display:flex}html.w-film .f-bar .f-play{display:grid}
html.w-film .f-bar{width:min(900px,calc(100% - 24px));display:grid;grid-template-columns:auto 44px 1fr auto;gap:8px}
html.w-film.f-rm .f-stills{display:flex}html.w-film.f-rm .f-bar .f-play,html.w-film.f-rm .f-scrub{display:none}
html.w-film.f-rm .f-bar{width:auto;display:flex}
.f-clock{position:absolute;z-index:21;left:12px;top:12px;padding:12px 16px;min-width:212px;pointer-events:none}
.f-row{display:flex;align-items:center;justify-content:space-between;gap:12px}
.f-ph{display:inline-flex;align-items:center;gap:8px;font:600 15px/1.2 'IBM Plex Sans',sans-serif;color:var(--f-acc)}.f-ph i{width:8px;height:8px;border-radius:50%;background:var(--f-acc)}
.f-tag{font:12px/1.3 var(--f-mono);border:1px solid rgba(244,239,230,.14);border-radius:6px;padding:2px 6px}
.f-time{font:500 48px/1 var(--f-mono);font-variant-numeric:tabular-nums;letter-spacing:-.02em;margin:8px 0 6px}.f-time small{font:500 14px var(--f-mono);color:#c3c8d4;margin-left:6px;letter-spacing:0}
.f-meta{display:flex;flex-direction:column;gap:2px;font:13px/1.4 'IBM Plex Sans',sans-serif;color:#c3c8d4}.f-meta .f-nx{color:#f4efe6}
.f-feed{position:absolute;z-index:21;left:12px;bottom:84px;flex-direction:column;gap:6px;align-items:flex-start;max-width:min(560px,calc(100% - 24px));pointer-events:none}
.w-main .f-feed p{margin:0;padding:7px 12px;font:13px/1.35 var(--f-mono);border-radius:8px}.w-main .f-feed p:empty,.f-tally:empty{display:none}
.w-main .f-feed .f-c0{border-left:3px solid var(--f-acc)}.w-main .f-feed .f-c1{color:#c3c8d4}
.w-main .f-tally{padding:5px 10px;font:12px/1.3 var(--f-mono);color:var(--f-acc);border-radius:8px}
.f-stills{position:absolute;z-index:22;left:50%;top:14px;transform:translateX(-50%);align-items:center;gap:10px;padding:4px 6px;font:13px/1.2 'IBM Plex Sans',sans-serif;white-space:nowrap}
.f-scrub{height:44px;position:relative;cursor:pointer;touch-action:none;margin:0 14px;border-radius:8px}
.f-trk{position:absolute;left:0;right:0;top:14px;height:4px;border-radius:2px;background:rgba(244,239,230,.25)}
.f-fill{position:absolute;left:0;top:0;height:4px;border-radius:2px;background:#f4efe6}.f-knob{position:absolute;top:-5px;width:14px;height:14px;margin-left:-7px;border-radius:50%;background:#f4efe6;box-shadow:0 0 0 3px rgba(10,14,24,.8)}
.f-ticks span{position:absolute;top:27px;transform:translateX(-50%);font:11px/1 var(--f-mono);color:#c3c8d4}.f-ticks span::before{content:"";position:absolute;left:50%;top:-6px;width:1px;height:5px;background:#c3c8d4}
html.w-film .c-stage>:not(canvas):not(.f-skip):not(.f-bar):not(.f-clock):not(.f-feed):not(.f-stills){visibility:hidden!important}
html.w-battle .f-bar,html.w-grow .f-bar,html.w-replay .f-bar{display:none}
.c-stage:has(.f-bar) .c-today{bottom:76px!important}
html:not(.w-battle):not(.w-grow):not(.w-replay) .c-stage:has(.f-bar) .c-bnote{top:auto!important;bottom:76px!important}
@media (min-width:701px) and (max-width:1100px){html:not(.w-film) .f-bar~.c-hint,html:not(.w-film) .c-stage:has(.f-bar) .c-hint{display:none}}
@media (max-width:700px){
 html:not(.w-battle):not(.w-grow):not(.w-replay) .c-stage:has(.f-bar) .c-live{bottom:76px}
 .f-bar{bottom:8px}.f-bar button{font-size:13px;padding:0 10px}
 html.w-film .f-bar{width:calc(100% - 16px);grid-template-columns:44px 1fr 1fr;grid-template-areas:"s s s" "p a b";gap:4px 6px;padding:6px 8px 8px}
 .f-scrub{grid-area:s;margin:0 10px}.f-bar .f-play{grid-area:p}.f-bar [data-f="build"]{grid-area:a}.f-bar [data-f="battle"]{grid-area:b}
 .f-clock{left:8px;top:8px;right:8px;padding:8px 12px;grid-template-columns:auto 1fr;grid-template-areas:"t r" "t m";column-gap:14px;align-items:center;min-width:0}
 html.w-film .f-clock{display:grid}.f-row{grid-area:r;white-space:nowrap;gap:6px}.f-time{grid-area:t;font-size:38px;margin:0}.f-time small{font-size:12px;margin-left:4px}.f-meta{grid-area:m;font-size:12px}.f-ph{font-size:13px}.f-tag{font-size:11px;padding:1px 5px}
 .f-feed{left:8px;bottom:122px;max-width:calc(100% - 16px)}html.f-rm .f-feed{bottom:72px}.w-main .f-feed p{font-size:12px;padding:6px 9px}.f-stills{top:92px}
}`;

/** Pure: the caption line of a film, in time order. [ms, words][] (tests use it too) */
export function filmCaptions(f, hm) {
  function n(x, a, b) { return x + ' ' + (x === 1 ? a : b); }
  var by = new Map(), out = [];
  function at(t) { if (!by.has(t)) by.set(t, []); return by.get(t); }
  if (f.k === 'build') {
    (f.ev || []).forEach(function (e) {
      var L = { push: ['push', 'pushes'], pr: ['pull request merged', 'pull requests merged'], release: ['release', 'releases'], newrepo: ['new repository', 'new repositories'], issue: ['issue closed', 'issues closed'] }[e[4]];
      if (e[1] === 'land') { if (L) at(e[0]).push(e[2] + ' · ' + n(e[3], L[0], L[1]) + ' · from public GitHub activity, not a member'); return; }
      at(e[0]).push(e[1] === 'priv' ? n(e[4] || 1, 'private site', 'private sites') + ' at work · ' + n(e[3], 'commit', 'commits') + ' of private work'
        : e[1] === 'com' ? e[2] + ' · ' + n(e[3], 'commit', 'commits') : e[1] === 'pr' ? 'Pull request merged in ' + e[2] + "'s city" : 'New release in ' + e[2] + "'s city");
    });
    by.forEach(function (l, t) { l.forEach(function (w) { out.push([t, hm(t) + ' · ' + w]); }); });
  } else if (f.night) {
    (f.battles || []).forEach(function (b) {
      var w = new Map();
      b.shots.forEach(function (s) { var t = f.night.at + s[0] * 1000, m = Math.floor(t / 6e5) * 6e5, k = m + '|' + s[1], o = w.get(k) || { t: t, n: 0, d: s[1] }; o.t = Math.min(o.t, t); o.n++; w.set(k, o); });
      w.forEach(function (o) { out.push([o.t, hm(o.t) + ' · ' + n(o.n, 'launch', 'launches') + ' from ' + (o.d > 0 ? b.a : b.d) + ' at ' + (o.d > 0 ? b.d : b.a)]); });
    });
    if (out.length) out.push([f.night.dawn, hm(f.night.dawn) + ' · Cranes rebuild the hits']);
  }
  out.sort(function (a, b) { return a[0] - b[0]; });
  if (!out.length) out.push([f.from, f.k === 'build' ? 'A quiet day. Nothing built.' : 'A quiet night. No launches.']);
  return out;
}
/** Pure: which half plays by itself at a hub time: by day last night's battle, from 20:00 to 08:00 today's build. key = once per half */
export function filmHalf(C, now) { return now >= C.whole && now < C.next.t0 ? { k: 'battle', key: 'b' + C.whole } : { k: 'build', key: 'd' + (now < C.whole ? C.t0 : C.next.t0) }; }
/** Pure: the still frames of a film (reduced motion) */
export function filmStills(f) {
  var H = 36e5, l = f.k === 'build' ? [0, 3, 6, 9, 12].map(function (h) { return f.from + h * H; }).filter(function (t) { return t < f.to; }).concat([f.to])
    : (f.n || []).map(function (x) { return f.night.at + x[0] * 1000 + 12e5; }).concat([f.night.dawn + H, f.to]);
  l.sort(function (a, b) { return a - b; }); return l.filter(function (t, i) { return !i || t - l[i - 1] >= 12e5 || i === l.length - 1; });
}

export function worldFilm(filmCaptions, filmHalf, filmStills) {
  'use strict';
  var stage = document.getElementById('stage'), html = document.documentElement, KEY = 'caldera.film', DUR = 30000;
  if (!stage || !window.CALDERA_GROWTH) return;
  var C = null, F = null, caps = [], t = 0, raf = 0, last = 0, paused = false, auto = false, capAt = 0, capIx = -1, stills = null, six = 0, stT = 0, busy = false, edgeT = 0;
  var rm = false; try { rm = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  // under 4 cores or under 4 GB. Exactly 4 is no sign of a weak device: Safari says 4 cores for each device with fewer than 8,
  // and many good Android phones say 4 GB. A device that is too slow after all leaves the film in step().
  var weak = (navigator.deviceMemory || 8) < 4 || (navigator.hardwareConcurrency || 8) < 4;
  function A() { return window.CALDERA_FILM; }
  function ev(e, many) { if (window.CALDERA_WEV) window.CALDERA_WEV(e, many); }
  function hubNow() { return Date.now() + (window.CALDERA_SKEW || 0); }
  function fmt(o) { o.timeZone = 'America/Los_Angeles'; return new Intl.DateTimeFormat('en-US', o); }
  var HM = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), DT = fmt({ weekday: 'short', month: 'short', day: 'numeric' });
  function hm(x) { return HM.format(new Date(x)); }
  function day(x) { return DT.format(new Date(x)).replace(',', ''); }

  // ---------------------------------------------------------------- the hub's clock: the skew and the next change
  function clock() {
    var a = Date.now();
    return fetch('/v1/world/clock', { cache: 'no-store', credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (c) {
      var b = Date.now(); window.CALDERA_SKEW = Math.round(c.now - (a + b) / 2); C = c; arm(); document.dispatchEvent(new CustomEvent('caldera:clock')); return c;
    });
  }
  function arm() { clearTimeout(edgeT); if (!C) return; edgeT = setTimeout(edge, Math.min(2e9, Math.max(0, C.edge - hubNow()) + 1000 + Math.random() * 3000)); }   // 1 to 4 s after it, so the hub is not asked by all pages at once
  function edge() { if (!C || hubNow() < C.edge) return arm(); if (document.hidden) return; clock().then(function () { document.dispatchEvent(new CustomEvent('caldera:edge')); }).catch(function () { edgeT = setTimeout(edge, 30000); }); }
  document.addEventListener('visibilitychange', function () { last = 0; if (!document.hidden) edge(); });

  // ---------------------------------------------------------------- the parts on the map
  function el(tag, cls, inner) { var e = document.createElement(tag); e.className = cls; if (inner != null) e.innerHTML = inner; stage.appendChild(e); return e; }
  var skip = null, bar = el('div', 'f-bar', '<button type="button" data-f="build" aria-pressed="false">Today\'s build</button><button type="button" class="f-play" aria-label="Pause"></button>'
    + '<div class="f-scrub" role="slider" tabindex="0" aria-label="Time of day" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="f-trk"><i class="f-fill"></i><i class="f-knob"></i></div><div class="f-ticks" aria-hidden="true"></div></div>'
    + '<button type="button" data-f="battle" aria-pressed="false">Last night\'s battle</button>');
  bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Film controls');
  var ck = el('section', 'f-clock', '<div class="f-row"><span class="f-ph"><i></i><b></b></span><span class="f-tag">time-lapse</span></div><div class="f-time"><span></span><small>PT</small></div><div class="f-meta"><span class="f-dt"></span><span class="f-nx"></span></div>');
  ck.setAttribute('aria-label', 'City clock');
  var feed = el('section', 'f-feed', '<div class="f-tally"></div><p class="f-c0" aria-live="polite"></p><p class="f-c1" aria-hidden="true"></p>');
  var st = el('nav', 'f-stills', '<button type="button" data-s="-1" aria-label="Previous still">&#8249;</button><span></span><button type="button" data-s="1" aria-label="Next still">&#8250;</button>'); st.setAttribute('aria-label', 'Still frames');
  var bB = bar.querySelector('[data-f="build"]'), bN = bar.querySelector('[data-f="battle"]'), bP = bar.querySelector('.f-play'), sc = bar.querySelector('.f-scrub'), T = ck.querySelector('.f-time span');
  function txt(e, v) { if (e.textContent !== v) e.textContent = v; }
  function icon() { bP.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="' + (paused ? 'M4 2.500 13 8l-9 5.500z' : 'M4 3h3v10H4zM9 3h3v10H9z') + '"/></svg>'; bP.setAttribute('aria-label', paused ? 'Play' : 'Pause'); }

  function show(jump) {
    A().at(t); var now = performance.now(), night = F.k === 'battle';
    txt(T, hm(t)); txt(ck.querySelector('.f-dt'), day(t));
    var p = Math.max(0, Math.min(1, (t - F.from) / (F.full - F.from))) * 100; bar.querySelector('.f-fill').style.width = p + '%'; bar.querySelector('.f-knob').style.left = p + '%';
    sc.setAttribute('aria-valuenow', String(Math.round(p))); sc.setAttribute('aria-valuetext', hm(t) + ' PT');
    var i = -1; while (i + 1 < caps.length && caps[i + 1][0] <= t) i++;
    if (i !== capIx && (jump || capIx < 0 || now - capAt > 1100)) { capIx = i; capAt = now; txt(feed.querySelector('.f-c0'), i >= 0 ? caps[i][1] : ''); txt(feed.querySelector('.f-c1'), i > 0 ? caps[i - 1][1] : ''); }
    if (night) { var n = 0, m = 0; (F.n || []).forEach(function (x) { m += x[1]; if (F.night.at + x[0] * 1000 <= t) n += x[1]; }); txt(feed.querySelector('.f-tally'), m ? 'Launches ' + n + '/' + m : ''); } else txt(feed.querySelector('.f-tally'), '');
  }
  function step() {
    raf = 0; if (!F) return; if (!A().on() || !A().can()) return end('');
    var now = performance.now(), dt = last ? Math.min(100, now - last) : 0; last = now;
    if (auto && A().slow()) { ev('filmslow'); return end(''); }   // too slow for a film: the live map
    if (!paused) { t = Math.min(F.to, t + dt * (F.to - F.from) / F.ms); show(false); if (t >= F.to) return end('filmdone'); }
    raf = requestAnimationFrame(step);
  }
  function still(d) {
    if (six + d < 0) return; if (six + d >= stills.length) return end('filmdone');
    six += d; t = stills[six]; show(true); txt(st.querySelector('span'), 'Still ' + (six + 1) + ' of ' + stills.length + ' · ' + ck.querySelector('.f-ph b').textContent);
  }
  function stillNext() { clearTimeout(stT); stT = setTimeout(function () { if (!F) return; if (document.hidden) return stillNext(); stillNext(); still(1); }, 5000); }
  function end(e) {
    if (!F) return; if (e && auto) ev(e);
    F = null; cancelAnimationFrame(raf); clearTimeout(stT); html.classList.remove('w-film', 'f-rm'); stage.classList.remove('f-battle'); bB.setAttribute('aria-pressed', 'false'); bN.setAttribute('aria-pressed', 'false');
    if (skip) { var had = document.activeElement === skip; skip.remove(); skip = null; if (had) bB.focus({ preventScroll: true }); }
    A().stop(); document.dispatchEvent(new CustomEvent('caldera:filmend'));
  }
  function play(k, self, key) {
    if (busy) return; busy = true;
    fetch('/v1/world/film?k=' + k, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (f) {
      busy = false; if (self && !(f.end > f.from)) ev('filmnodata');
      if (!(f.end > f.from) || !A() || (self && (F || !A().can() || document.hidden))) return;
      if (F) end('');
      f.full = f.to; f.to = f.end; f.ms = Math.max(10000, Math.round(DUR * (f.to - f.from) / (f.full - f.from)));
      if (!A().start(f)) return;
      F = f; auto = !!self; paused = false; last = 0; t = f.from; caps = filmCaptions(f, hm); capIx = -1; capAt = 0;
      if (self) { try { localStorage.setItem(KEY, key); } catch (e) {} ev('filmstart'); if (rm) ev('filmreduced'); }
      html.classList.add('w-film'); html.classList.toggle('f-rm', rm); stage.classList.toggle('f-battle', k === 'battle'); bB.setAttribute('aria-pressed', String(k === 'build')); bN.setAttribute('aria-pressed', String(k === 'battle'));
      txt(ck.querySelector('.f-ph b'), k === 'build' ? 'Build day' : 'Battle night'); txt(ck.querySelector('.f-nx'), k === 'build' ? 'Next: battle starts 20:00 PT' : 'Next: build starts 08:00 PT');
      bar.querySelector('.f-ticks').innerHTML = (k === 'build' ? [f.from, f.from + 144e5, f.from + 288e5, f.full] : [0, 2, 4, 6, 8, 10].map(function (h) { return h === 10 ? f.night.dawn : f.from + h * 36e5; }).concat([f.full])).map(function (x) { return '<span style="left:' + (100 * (x - f.from) / (f.full - f.from)).toFixed(2) + '%">' + hm(x).slice(0, 2) + '</span>'; }).join('');
      icon(); txt(feed.querySelector('.f-c0'), ''); txt(feed.querySelector('.f-c1'), '');
      skip = document.createElement('button'); skip.type = 'button'; skip.className = 'f-skip'; skip.setAttribute('aria-label', 'Skip to the live map'); skip.onclick = function () { end('filmskip'); }; stage.appendChild(skip);
      if (rm) { stills = filmStills(f); six = 0; still(0); stillNext(); } else { show(true); raf = requestAnimationFrame(step); }
    }).catch(function () { busy = false; if (self && !F) ev('filmnodata'); });
  }
  function pause(v) { paused = v; last = 0; icon(); }
  function seek(x) { t = Math.max(F.from, Math.min(F.to - 1, x)); show(true); }
  bar.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var k = b.getAttribute('data-f');
    if (k) { ev(k === 'build' ? 'replaybuild' : 'replaynight', true); play(k, false); } else if (F) pause(!paused); });
  st.addEventListener('click', function (e) { var b = e.target.closest('[data-s]'); if (b && F) { clearTimeout(stT); still(+b.getAttribute('data-s')); } });
  document.addEventListener('keydown', function (e) { if (F && e.key === 'Escape') end('filmskip'); });
  var drag = false; function at(e) { var r = sc.getBoundingClientRect(); if (F && r.width) seek(F.from + (F.full - F.from) * Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))); }
  sc.addEventListener('pointerdown', function (e) { drag = true; try { sc.setPointerCapture(e.pointerId); } catch (x) {} pause(true); at(e); });
  sc.addEventListener('pointermove', function (e) { if (drag) at(e); }); ['pointerup', 'pointercancel'].forEach(function (n) { sc.addEventListener(n, function () { if (drag) { drag = false; pause(false); } }); });
  sc.addEventListener('keydown', function (e) { if (!F) return; var d = { ArrowRight: 9e5, ArrowUp: 9e5, ArrowLeft: -9e5, ArrowDown: -9e5, PageUp: 72e5, PageDown: -72e5 }[e.key], x = e.key === 'Home' ? F.from : e.key === 'End' ? F.to : d ? t + d : null; if (x == null) return; e.preventDefault(); e.stopPropagation(); pause(true); seek(x); });

  // ---------------------------------------------------------------- arrival: once per half per browser, on the Now view
  // Why it did not play by itself is counted once per page view, only for a tab that was seen (as "view" is).
  function arrive(tries) {
    if (!C) return; if (document.hidden) return later(tries);
    if (weak) return ev('filmweak'); var h = filmHalf(C, hubNow()), seen = null; try { seen = localStorage.getItem(KEY); } catch (e) {}
    if (seen === h.key) return ev('filmseen');
    if (!A()) return later(tries);
    if (A().can()) play(h.k, true, h.key);
  }
  function later(tries) { if (tries < 600) setTimeout(function () { arrive(tries + 1); }, 1000); }
  clock().then(function () { arrive(0); }).catch(function () { if (!C && !document.hidden) ev('filmnodata'); edgeT = setTimeout(edge, 60000); });
}
export const WORLD_FILM_JS = `(${worldFilm.toString()})(${filmCaptions.toString()},${filmHalf.toString()},${filmStills.toString()});`;
