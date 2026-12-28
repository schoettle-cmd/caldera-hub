/** "Challenge a GitHub user" on the signed-in home (order cal-product-challenge-place-v1; Fable design
 *  ~/.claude/cockpit/designs/caldera-challenge-home). It sits in the stage after the "Open tonight's battle" row, only for a member
 *  who may challenge. Same POST /v1/challenges as /world and /gh, with place "home". The section ships hidden: no script, no form. */
import { battleAt, lastNight, lockAt } from "./battle";

const HC_HTML = String.raw`<section class="hc" id="home-challenge" aria-labelledby="hc-h" data-n0="{{n0}}" data-at0="{{at0}}" data-lock0="{{lock0}}" data-left="{{left}}" hidden>
  <form class="hc-f" novalidate>
    <h2 class="hc-h" id="hc-h"><label for="hc-in">Challenge a GitHub user</label></h2>
    <div class="hc-row">
      <span class="hc-field"><span aria-hidden="true">@</span><input id="hc-in" name="login" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="80" placeholder="GitHub username" aria-describedby="hc-hint hc-msg hc-left"></span>
      <button type="submit" class="hc-go">Challenge</button>
    </div>
    <p class="hc-msg" id="hc-msg" role="status"></p>
    <p class="hc-p" id="hc-hint"><span data-hc-lock hidden>Tonight's battle locked at 19:45 PT. </span>Their public GitHub city joins <span data-hc-when>tonight's battle</span> as your target. You send them the link. We never contact them.</p>
    <p class="hc-left" id="hc-left" hidden><i></i><i></i><i></i><span></span></p>
  </form>
  <div class="hc-made" role="group" aria-labelledby="hc-made-h" hidden>
    <div class="hc-made-top">
      <img class="hc-card" alt="" width="1200" height="630" decoding="async" hidden>
      <div class="hc-made-t" role="status">
        <h3 class="hc-made-h" id="hc-made-h"></h3>
        <p class="hc-made-p"></p>
      </div>
    </div>
    <div class="hc-link">
      <input type="text" readonly value="" aria-label="Challenge link" onfocus="this.select()">
      <button type="button" class="hc-copy" data-hc-copy>Copy link</button>
    </div>
    <div class="hc-acts">
      <button type="button" data-hc-share hidden>Share</button>
      <a data-hc-x href="#" target="_blank" rel="noopener">Post on X</a>
      <a class="hc-see" data-hc-see href="#">See the page</a>
    </div>
  </div>
</section>`;
const HC_CSS = String.raw`/* Home challenge form (cal-product-challenge-place-v1). Lives in .stage-copy, right after .cta-row, for a signed-in member.
   Uses the tokens of main.hb2 only. Amber stays with the stage CTA: nothing here is amber. */
.hc{--hc-err:var(--danger,#F0716A);margin-top:28px;padding-top:24px;max-width:560px;border-top:1px solid var(--line-strong);font-family:var(--font-body)}
.hc[hidden],.hc [hidden]{display:none!important}
.hb2 .hc .hc-h{margin:0;max-width:none;font:500 18px/1.3 var(--font-body);letter-spacing:0;color:var(--text-strong)}
.hb2 .hc .hc-p{margin:12px 0 0;max-width:34em;font-size:15px;line-height:1.5;color:var(--text)}
.hc-row{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.hc-field{flex:1 1 200px;min-width:0;display:flex;align-items:center;height:48px;padding:0 12px 0 14px;border:1px solid var(--line-strong);border-radius:var(--r-ctl);background:var(--ink);transition:border-color .18s ease}
.hc-field>span{flex:none;font:400 16px/1 var(--font-mono);color:var(--muted)}
.hc-field input{flex:1;min-width:0;height:100%;margin:0;padding:0 0 0 2px;border:0;border-radius:0;background:none;color:var(--text-strong);font:400 16px/1 var(--font-mono);outline:0}
.hb2 .hc .hc-field input:focus-visible{outline:0}   /* the ring is on .hc-field; homebattle.css sets one on every input */
.hc-field input::placeholder{color:var(--muted);opacity:1}
.hc-field:focus-within{border-color:var(--text-strong);box-shadow:0 0 0 1px var(--text-strong)}
.hc-field.bad{border-color:var(--hc-err)}
.hc-go,.hc-copy,.hc-acts button,.hc-acts a{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;border-radius:var(--r-ctl);font:500 15px/1 var(--font-body);text-decoration:none;white-space:nowrap;cursor:pointer;transition:background-color .18s ease,border-color .18s ease,color .18s ease}
.hc-go{flex:0 0 auto;min-width:120px;min-height:48px;padding:0 20px;border:1px solid var(--line-strong);background:var(--surface-2);color:var(--text-strong);font-size:16px}
.hc-go:hover{border-color:var(--text-strong)}
.hc-go:disabled{border-color:var(--line);background:var(--surface);color:var(--muted);cursor:not-allowed}
.hc.is-zero .hc-field{border-color:var(--line);background:var(--surface)}
.hc.is-zero .hc-field input{cursor:not-allowed}
.hc-msg{display:flex;align-items:flex-start;gap:8px;margin:8px 0 0;font-size:14px;line-height:1.45;color:var(--text)}
.hc-msg:empty{display:none}
.hc-msg.err{color:var(--hc-err)}
.hc-msg svg{flex:none;width:16px;height:16px;margin-top:2px}
.hc-msg.sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.hc-left{display:flex;align-items:center;gap:6px;margin:8px 0 0;font-size:14px;line-height:1.4;color:var(--muted)}
.hc-left i{flex:none;width:8px;height:8px;border-radius:50%;background:var(--text-strong)}
.hc-left i.used{background:none;border:1px solid var(--muted)}
.hc-left span{margin-left:4px}

/* made: the link to send */
.hc-made{scroll-margin:16px 0 96px;margin-top:16px;padding:16px;border:1px solid var(--line-strong);border-radius:var(--r-panel);background:var(--surface)}
.hc-made-top{display:flex;align-items:flex-start;gap:16px}
.hc-card{flex:none;display:block;width:132px;height:auto;aspect-ratio:1200/630;border-radius:6px;border:1px solid var(--line);background:var(--ink);object-fit:cover}
.hc-made-t{flex:1;min-width:0}
.hb2 .hc .hc-made-h{margin:0;max-width:none;letter-spacing:0;font:500 17px/1.3 var(--font-body);color:var(--text-strong);overflow-wrap:anywhere}
.hb2 .hc .hc-made-p{margin:4px 0 0;max-width:none;font-size:15px;line-height:1.5;color:var(--text)}
.hc-link{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;margin-top:16px}
.hc-link input{min-width:0;height:44px;margin:0;padding:0 12px;border:1px solid var(--line-strong);border-radius:var(--r-ctl);background:var(--ink);color:var(--text-strong);font:400 14px/1 var(--font-mono);text-overflow:ellipsis}
.hc-copy{min-width:108px;padding:0 18px;border:0;background:var(--text-strong);color:var(--ink)}
.hc-copy:hover{background:var(--text)}
.hc-acts{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px}
.hc-acts button,.hc-acts a{padding:0 16px;border:1px solid var(--line-strong);background:none;color:var(--text-strong)}
.hc-acts button:hover,.hc-acts a:hover{border-color:var(--text-strong)}
.hc-acts a.hc-see{padding:0 8px;border-color:transparent;text-decoration:underline;text-decoration-color:var(--line-strong);text-underline-offset:4px}
.hc-acts a.hc-see:hover{border-color:transparent;text-decoration-color:var(--text-strong)}
.hc :is(button,a,.hc-link input):focus-visible{outline:2px solid var(--text-strong);outline-offset:3px}
@media (max-width:767px){.hc{margin-top:20px;padding-top:20px;max-width:none}}
@media (max-width:479px){.hc-card{width:96px}.hc-made-top{gap:12px}}
@media (prefers-reduced-motion:no-preference){.hc-made:not([hidden]){animation:hc-in .2s ease-out both}@keyframes hc-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}}
@media (prefers-reduced-motion:reduce){.hc *{transition:none!important}}
@media (forced-colors:active){.hc-left i{background:CanvasText}.hc-left i.used{background:none;border-color:CanvasText}}`;
const HC_JS = String.raw`/* Home challenge form (cal-product-challenge-place-v1). No dependencies. One instance on the home: #home-challenge. */
(function () {
  if (!window.fetch) return;
  var DAY = 864e5, FAIL = 'That did not work. Try again.';
  var WARN = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5v4.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="11.2" r="1" fill="currentColor"/></svg>';
  function ptDay(t) { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date(t)); } catch (e) { return ''; } }
  function init(root) {
    var $ = function (s) { return root.querySelector(s); };
    var f = $('form'), inp = $('input[name=login]'), field = $('.hc-field'), go = $('.hc-go'), msg = $('.hc-msg'), leftP = $('.hc-left'), made = $('.hc-made');
    var whenS = $('[data-hc-when]'), lockS = $('[data-hc-lock]'), copyB = $('[data-hc-copy]'), shareB = $('[data-hc-share]'), linkIn = $('.hc-link input'), img = $('.hc-card');
    var n0 = +root.dataset.n0, at0 = +root.dataset.at0, lock0 = +root.dataset.lock0, left = parseInt(root.dataset.left, 10), busy = false, share = '', shareWhen = '';
    /** tonight | tomorrow | next: the PT day of night n's battle against today's PT day */
    function day(n) { var now = Date.now(), d = n0 && at0 ? ptDay(at0 + (n - n0) * DAY) : ''; return !d ? 'next' : d === ptDay(now) ? 'tonight' : d === ptDay(now + DAY) ? 'tomorrow' : 'next'; }
    function battle(n) { var d = day(n); return d === 'tonight' ? "tonight's battle" : d === 'tomorrow' ? "tomorrow night's battle" : 'the next battle'; }
    function at(n) { var d = day(n); return (d === 'tonight' ? 'tonight ' : d === 'tomorrow' ? 'tomorrow night ' : '') + 'at 20:00 PT'; }
    function hint() { var late = !!lock0 && Date.now() >= lock0, n = late ? n0 + 1 : n0; whenS.textContent = battle(n); lockS.hidden = !(late && day(n) === 'tomorrow'); }
    function say(text, kind) { msg.className = 'hc-msg' + (kind ? ' ' + kind : ''); msg.textContent = text || ''; if (kind === 'err' && text) msg.insertAdjacentHTML('afterbegin', WARN);
      field.classList.toggle('bad', kind === 'err'); if (kind === 'err') inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid'); }
    function setLeft(n) { if (typeof n !== 'number' || isNaN(n)) return; left = Math.max(0, Math.min(3, Math.floor(n)));
      var dots = leftP.querySelectorAll('i'); for (var i = 0; i < 3; i++) dots[i].className = i < left ? '' : 'used';
      leftP.querySelector('span').textContent = left ? left + ' of 3 left today' : 'No challenges left today. You get 3 more tomorrow.';
      leftP.hidden = false; root.classList.toggle('is-zero', !left); inp.disabled = !left; go.disabled = !left || busy; }
    function idle() { busy = false; inp.readOnly = false; go.textContent = 'Challenge'; go.disabled = left === 0; f.removeAttribute('aria-busy'); }
    function show(login, j, user) {
      var n = +j.night || n0, late = !!n0 && n !== n0 && day(n) === 'tomorrow';
      share = String(j.share); shareWhen = at(n);
      $('.hc-made-h').textContent = '@' + login + ' is in ' + battle(n) + '.';
      $('.hc-made-p').textContent = (late ? "Tonight's battle locked at 19:45 PT, so this counts for tomorrow night. " : '') + 'Only your missiles can hit that city. Send the link so they can claim it and fire back.';
      linkIn.value = share.replace(/^https?:\/\//, '');
      $('[data-hc-x]').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent('I challenged ' + login + "'s GitHub city. Battle is " + shareWhen + '.') + '&url=' + encodeURIComponent(share);
      $('[data-hc-see]').href = j.url;
      img.onerror = function () { img.hidden = true; }; img.alt = 'The card people see when you share the link'; img.src = j.card || (j.url + '/card.png'); img.hidden = false;
      if (navigator.share) shareB.hidden = false;
      copyB.textContent = 'Copy link'; inp.value = ''; say(''); setLeft(j.left); made.hidden = false; hint();
      if (user) { try { copyB.focus({ preventScroll: true }); made.scrollIntoView({ block: 'nearest' }); } catch (x) { copyB.focus(); } }
    }
    f.addEventListener('submit', function (e) {
      e.preventDefault(); if (busy || left === 0) return; var user = e.isTrusted !== false;
      var v = String(inp.value || '').trim().replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/^@/, '').replace(/[\/?#].*$/, '');
      if (!/^[A-Za-z0-9-]{1,39}$/.test(v)) { say('Type a GitHub username.', 'err'); inp.focus(); return; }
      busy = true; go.disabled = true; inp.readOnly = true; go.textContent = 'Sending...'; f.setAttribute('aria-busy', 'true'); say('Sending...', 'sr');
      fetch('/v1/challenges', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: v, place: 'home' }) })
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .then(function (j) { idle();
          if (!j || !j.ok || !j.share) { if (j && typeof j.left === 'number') setLeft(j.left); say((j && j.error) || FAIL, 'err'); if (left !== 0) inp.focus(); return; }
          show(v, j, user); })
        .catch(function () { idle(); say(FAIL, 'err'); });
    });
    inp.addEventListener('input', function () { if (msg.classList.contains('err')) say(''); });
    inp.addEventListener('focus', hint);
    made.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-hc-copy],[data-hc-share]') : null; if (!t || !share) return;
      if (t === shareB && navigator.share) { navigator.share({ text: 'I challenged your GitHub city on Caldera. Battle is ' + shareWhen + '. Claim it and fire back:', url: share }).catch(function () {}); return; }
      var ok = function () { copyB.textContent = 'Copied'; say('Link copied.', 'sr'); setTimeout(function () { copyB.textContent = 'Copy link'; }, 1600); };
      var old = function () { try { linkIn.focus(); linkIn.select(); document.execCommand('copy'); } catch (x) {} ok(); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(share).then(ok, old); else old();
    });
    // challenge_button_seen, place home: once, when the button is 60% on screen (the same signal as /gh)
    var sent = false, seen = function () { if (sent) return; sent = true; try { fetch('/v1/challenges/seen', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'content-type': 'application/json' }, body: '{"place":"home"}' }).catch(function () {}); } catch (e) {} };
    root.hidden = false; hint(); setLeft(left);
    if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (es) { for (var i = 0; i < es.length; i++) if (es[i].isIntersecting) { seen(); io.disconnect(); return; } }, { threshold: 0.6 }); io.observe(go); } else seen();
  }
  var roots = document.querySelectorAll('.hc[data-n0]'); for (var i = 0; i < roots.length; i++) init(roots[i]);
})();`;

/** left = challenges this member may still send today. The script turns the night numbers into "tonight" or "tomorrow night". */
export function homeChallenge(left: number, now = Date.now()): string {
  const n0 = lastNight(now) + 1, v: Record<string, number> = { n0, at0: battleAt(n0), lock0: lockAt(n0), left };
  return `<style>${HC_CSS}</style>${HC_HTML.replace(/\{\{(\w+)\}\}/g, (_, k) => String(v[k]))}<script>${HC_JS}</script>`;
}
