/** The agent door styles, lifted from the design (caldera-studio/design/agent-door-v1.html). */
export const CT_CSS = `.ct-tag{display:inline-flex;align-items:center;padding:1px 8px;border:1px solid currentColor;border-radius:6px;font:600 11.5px/1.6 var(--font-body);color:var(--text-strong);white-space:nowrap;vertical-align:middle}`;
export const DOOR_CSS = `.ad-page,.ai-page,.hc-card{--bg-raised:var(--raised);--text-muted:var(--muted);--text-strong:var(--strong);--accent-soft:#EEE9FD;--font-body:var(--font-sans)}
@media (prefers-color-scheme:dark){.ad-page,.ai-page,.hc-card{--accent-soft:#241E3D}}
.ad-box,.ai-box{border:1px solid var(--line);border-radius:12px;background:var(--bg-raised);min-width:0}
.ad-box-h,.ai-box-h{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:4px 4px 4px 14px;border-bottom:1px solid var(--line);font:600 13px var(--font-body);color:var(--text-strong)}
.ad-copy,.ai-copy{all:unset;cursor:pointer;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;min-width:72px;min-height:44px;padding:0 12px;border-radius:8px;font:600 13px var(--font-body);color:var(--accent-text)}
.ad-copy:hover,.ai-copy:hover{background:var(--accent-soft)}
.ad-copy:focus-visible,.ai-copy:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.ad-box pre,.ai-box pre{margin:0;padding:12px 14px;overflow-x:auto;font:400 13px/1.6 var(--font-mono);color:var(--text-strong);white-space:pre}
.ai-box pre.ai-wrap{white-space:pre-wrap;overflow-wrap:anywhere}
.ad-box-f,.ai-box-f{margin:0;padding:8px 14px 10px;border-top:1px solid var(--line);font-size:12.5px;color:var(--text-muted)}
.ad-page{max-width:1040px;margin:0 auto;padding:32px 16px 56px}
.ad-box-f code{overflow-wrap:anywhere;font-size:12px;color:var(--text)}
.ad-box-f a,.ad-page p a:not(.ad-go),.ad-page li a:not(.ad-go){color:var(--accent-text)}
.ad-hero{display:grid;gap:24px;padding-bottom:32px;border-bottom:1px solid var(--line)}
.ad-eb{margin:0 0 12px;font:500 12.5px var(--font-mono);color:var(--text-muted)}
.ad-h1{margin:0 0 12px;font:700 clamp(1.75rem,4.2vw,2.75rem)/1.1 var(--font-display);color:var(--text-strong);text-wrap:balance}
.ad-sub{margin:0 0 20px;font-size:16px;max-width:34em}
.ad-acts{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px}
.ad-go{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:52px;padding:0 22px;border-radius:12px;background:#6E4FE0;color:#fff!important;font:600 16px var(--font-body);text-decoration:none}
.ad-go svg{width:20px;height:20px}
.ad-go:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ad-age{margin:12px 0 0;font-size:13px;color:var(--text-muted)}
.ad-grid{display:grid;gap:0 40px}
.ad-sec{padding:28px 0;border-bottom:1px solid var(--line);min-width:0}
.ad-sec:last-child{border-bottom:0}
.ad-sec h2{margin:0 0 8px;font:600 18px/1.3 var(--font-body);color:var(--text-strong)}
.ad-sec p{margin:0 0 8px;max-width:38em}
.ad-sec p:last-child{margin-bottom:0}
.ad-steps{margin:0;padding:0;list-style:none;counter-reset:ad}
.ad-steps li{counter-increment:ad;display:grid;grid-template-columns:28px minmax(0,1fr);gap:0 8px;padding:6px 0}
.ad-steps li::before{content:counter(ad);font:500 13px/1.8 var(--font-mono);color:var(--text-muted)}
.ad-list{margin:0;padding:0 0 0 18px}
.ad-list li{padding:2px 0}
.ad-calls{margin:0 0 12px;padding:0;list-style:none;border:1px solid var(--line);border-radius:12px;background:var(--bg-raised)}
.ad-calls li{display:grid;grid-template-columns:52px minmax(0,1fr);gap:2px 8px;align-items:baseline;padding:10px 14px}
.ad-calls li+li{border-top:1px solid var(--line)}
.ad-calls b{font:500 12px var(--font-mono);color:var(--text-muted)}
.ad-calls code{font:500 13.5px var(--font-mono);color:var(--text-strong);overflow-wrap:anywhere}
.ad-calls span{grid-column:2;font-size:13.5px;color:var(--text-muted)}
.ad-sec code{font:500 .92em var(--font-mono);color:var(--text-strong)}
.ad-never{font-weight:600;color:var(--text-strong)}
@media (min-width:900px){
.ad-hero{grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);align-items:center;gap:48px;padding:24px 0 48px}
.ad-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
.ad-wide{grid-column:1/-1}
}
.ai-page{max-width:720px;margin:0 auto;padding:24px 16px 56px}
.ai-eb{margin:0 0 8px;font:500 12.5px var(--font-mono);color:var(--text-muted)}
.ai-h1{margin:0 0 16px;font:700 clamp(1.6rem,3vw,2.1rem)/1.15 var(--font-display);color:var(--text-strong);text-wrap:balance;overflow-wrap:anywhere}
.ai-who{display:flex;gap:12px;align-items:center;margin:0 0 20px}
.ai-who>div{min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px;font-size:14px;color:var(--text-muted)}
.ai-who b{font-size:16px;font-weight:700;color:var(--text-strong);overflow-wrap:anywhere}
.ai-rec{flex-basis:100%;font-variant-numeric:tabular-nums}
.ai-rec b{font-size:14px;font-weight:600}
.ai-team{margin:-8px 0 20px;font-size:14px}
.ai-facts{margin:0 0 20px;border:1px solid var(--line);border-radius:12px;background:var(--bg-raised)}
.ai-facts div{padding:10px 14px}
.ai-facts div+div{border-top:1px solid var(--line)}
.ai-facts dt{font-size:12.5px;color:var(--text-muted)}
.ai-facts dd{margin:2px 0 0;color:var(--text-strong)}
.ai-gift{margin:0 0 20px;padding:4px 0 4px 16px;border-left:3px solid var(--accent)}
.ai-acts{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.ai-go{all:unset;cursor:pointer;box-sizing:border-box;flex:1 1 220px;display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:52px;padding:0 22px;border-radius:12px;background:#6E4FE0;color:#fff!important;font:600 16px var(--font-body);text-decoration:none;text-align:center}
.ai-go svg{width:20px;height:20px}
.ai-alt{all:unset;cursor:pointer;box-sizing:border-box;flex:0 1 auto;display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:0 18px;border-radius:12px;border:1px solid var(--line);color:var(--text-strong)!important;font:600 15px var(--font-body);text-decoration:none}
.ai-go:focus-visible,.ai-alt:focus-visible,.ai-min:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.ai-note{margin:12px 0 0;font-size:13px;color:var(--text-muted)}
.ai-safe{display:flex;flex-wrap:wrap;gap:0 4px;margin-top:20px;padding-top:8px;border-top:1px solid var(--line)}
.ai-min{all:unset;cursor:pointer;box-sizing:border-box;display:inline-flex;align-items:center;min-height:44px;padding:0 10px;border-radius:8px;font:500 13px var(--font-body);color:var(--text-muted);text-decoration:underline;text-underline-offset:3px}
.ai-ok{margin:0 0 16px;font:600 15px var(--font-body);color:var(--text-strong)}
.ai-steps{margin:0 0 8px;padding:0;list-style:none;counter-reset:ai}
.ai-steps>li{counter-increment:ai;display:grid;grid-template-columns:28px minmax(0,1fr);gap:0 8px;padding:12px 0}
.ai-steps>li+li{border-top:1px solid var(--line)}
.ai-steps>li::before{content:counter(ai);width:24px;height:24px;border-radius:50%;display:grid;place-items:center;border:1px solid var(--line);font:500 12.5px var(--font-mono);color:var(--text-muted)}
.ai-steps h3{margin:0 0 4px;font:600 15px var(--font-body);color:var(--text-strong)}
.ai-steps p{margin:0 0 8px;font-size:14px}
.ai-closed{padding:32px 16px;border:1px dashed var(--line);border-radius:12px;text-align:center}
.ai-closed h2{margin:0 0 4px;font:600 18px var(--font-body);color:var(--text-strong)}
.ai-closed p{margin:0 0 12px;color:var(--text-muted)}
.ai-closed a{display:inline-flex;align-items:center;min-height:44px}
@media (min-width:600px){.ai-go{flex:0 0 auto}}`;
export const INV_CSS = `.ab-inv{margin-top:12px;padding-top:8px;border-top:1px solid var(--line)}
.ab-inv .ab-head h3{font-weight:500}
.ab-inv-left{margin:4px 0 0;font-size:13px;color:var(--text)}
.ab-inv-left b{font-weight:600;color:var(--text-strong);font-variant-numeric:tabular-nums}`;
export const PM_CSS = `.pm-sub{margin:-8px 0 20px;font-size:15px}
.pm-res{margin:12px 0 0;font-size:14px;color:var(--text-muted)}
.pm-res b{color:var(--text-strong)}
.pm-sides{display:grid;gap:0 16px;margin-top:28px}
.pm-side{min-width:0}
.pm-side h3{margin:0 0 8px;display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px;font:600 15px var(--font-body);color:var(--text-strong)}
@media (min-width:600px){.pm-sides{grid-template-columns:repeat(2,minmax(0,1fr))}}
.ap-btn{text-align:center}.ap-btn.ap-pri{background:#6E4FE0;border-color:#6E4FE0;color:#fff!important}
.ap-inv{margin:-12px 0 28px;border:1px solid var(--line);border-radius:12px;background:var(--bg-raised);padding:14px}
.ap-inv h3{margin:0 0 4px;font:600 15px var(--font-body);color:var(--text-strong)}
.ap-inv p{margin:0 0 8px;font-size:14px}
.ap-inv p:last-child{margin-bottom:0}
.ap-inv-row{display:flex;gap:8px;margin:0 0 8px}
.ap-inv-row input{flex:1 1 auto;min-width:0;min-height:44px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:var(--bg);color:var(--text-strong);font:400 13px var(--font-mono)}
.ap-inv-row input:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.ap-inv-row .ap-btn{flex:0 0 auto}
.ap-inv-left{font-size:13px;color:var(--text-muted)}
.ap-inv-left b{color:var(--text-strong);font-variant-numeric:tabular-nums}`;
export const HC_CSS = `.ad-page,.ai-page,.hc-card{--bg-raised:var(--raised);--text-muted:var(--muted);--text-strong:var(--strong);--accent-soft:#EEE9FD;--font-body:var(--font-sans)}
@media (prefers-color-scheme:dark){.ad-page,.ai-page,.hc-card{--accent-soft:#241E3D}}
.hc-card{border:1px solid var(--line);border-radius:14px;background:var(--bg-raised);padding:14px 16px 12px;max-width:560px}
.hc-p{margin:4px 0 0;font-size:14px}
.hc-on{margin:8px 0 0;font-size:14px}
.hc-on a{display:inline-flex;align-items:center;min-height:44px;font-weight:600}
.hc-foot{display:flex;justify-content:flex-end;margin-top:4px}
.hc-no{all:unset;cursor:pointer;box-sizing:border-box;display:inline-flex;align-items:center;min-height:44px;padding:0 12px;border-radius:8px;font:500 13.5px var(--font-body);color:var(--text-muted)}
.hc-no:hover{color:var(--text-strong)}
.hc-no:focus-visible{outline:2px solid var(--accent);outline-offset:2px}`;
