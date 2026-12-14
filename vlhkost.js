/* =====================================================================
   💧 VLHKOSŤ – Bluetooth teplomery/vlhkomery v miestnostiach (Xiaomi LYWSD03MMC).
   Dáta: domáci server ich každých 5 min prečíta a uloží teplomer.js (JSONP, ~/strazca/teplomer_zber.py).
   Hlavná obrazovka: tlačidlo s kvapkou (bez čísla; pri prekročení prahu červená), pred diódou Dopravy.
   Obrazovka „Vlhkosť“ (#p9): riadok = miestnosť – karta + vlastný graf, vlhkosť modrá (ľavá os), teplota oranžová (pravá os); 1 až 7 dní podľa dát.
   Pilulka „Vetraj · miestnosť“ (namiesto odpočtu do Vianoc): vlhkosť nad prahom (75 %), zhasne pod prah − 3.
   Používa pomocníkov z index.html: $, esc, q, goPage, page, right, backAt, renderXmas.
   Test: ?page=vlh  (s ?vlh=mock ukážkové dáta, ?vlh=mock2 s prekročeným prahom)
   ===================================================================== */
const VLH_SRV = (location.port === "8088" ? location.origin : "http://192.168.1.250:8088") + "/";
const VLH_NOW = VLH_SRV.replace(":8088", ":8089");   // meranie na požiadanie (teplomer_teraz.py) – pri otvorení obrazovky
const VLH_BACK_MIN = 3;
const VLH_STARE_MIN = 35;                  // staršie meranie = „bez spojenia“ (zber je každých 5 min)
const VLH_HYST = 3;                        // „Vetraj“ zhasne až pod prah − 3 %
const VLH_CV = "#3a82a8", VLH_CT = "#cf7d1f";   // farba vlhkosti a teploty – v grafe aj na kartách
let vlhD = null, vlhErr = "", vlhLoading = false, vlhAt = 0, vlhMeria = false;
const vlhOn = {};                          // kľúč senzora → práve svieti „Vetraj“

function loadVlh(fresh){                   // fresh = server najprv teplomery prečíta (10–20 s), inak posledný uložený záznam
  const m = q.get("vlh");
  if(m && m.indexOf("mock") === 0){ vlhD = vlhMock(m === "mock2"); vlhErr = ""; vlhAt = Date.now(); return vlhUpd(); }
  if(location.protocol === "https:"){ vlhErr = "web"; return vlhUpd(); }
  if(vlhLoading) return; vlhLoading = true; vlhMeria = !!fresh;
  const s = document.createElement("script"); let fin = false;
  const done = ok => {
    if(fin) return; fin = true; vlhLoading = false; vlhMeria = false; clearInterval(t); s.remove();
    if(!ok && fresh) return loadVlh();     // služba na požiadanie neodpovedá → aspoň posledný uložený záznam
    if(!ok) vlhErr = "off";
    vlhUpd();
  };
  window.teplomerData = j => { vlhD = j; vlhErr = ""; vlhAt = Date.now(); done(true); };
  const t0 = Date.now(), t = setInterval(() => { if(Date.now() - t0 > (fresh ? 60000 : 15000)) done(false); }, 1000);
  s.onerror = () => done(false);
  s.onload = () => setTimeout(() => done(!!vlhD && Date.now() - vlhAt < 20000), 50);
  s.src = (fresh ? VLH_NOW : VLH_SRV) + "teplomer.js?t=" + Date.now();
  if(fresh && page === 1 && right === "vlh") renderVlh();
  document.body.appendChild(s);
}
function vlhUpd(){
  vlhBtn();
  if(typeof renderXmas === "function") renderXmas();
  if(page === 1 && right === "vlh") renderVlh();
}

/* ---------- vyhodnotenie ---------- */
const vlhCas = s => new Date(+s.slice(0,4), s.slice(5,7) - 1, +s.slice(8,10), +s.slice(11,13), +s.slice(14,16));
const vlhHM = s => s ? s.slice(11,16).replace(/^0/, "") : "";
const vlhT = x => x == null ? "–" : x.toFixed(1).replace(".", ",");
function vlhZivy(s){ return !!(s && s.teraz && Date.now() - vlhCas(s.teraz.cas) < VLH_STARE_MIN*60000); }
function vlhSenzory(){ return vlhD && vlhD.senzory ? vlhD.senzory : []; }
function vlhStav(s){                       // off | sucho | ok | mid | bad
  if(!vlhZivy(s)) { vlhOn[s.kluc] = false; return "off"; }
  const v = s.teraz.v, prah = (vlhD && vlhD.prah) || 75;
  vlhOn[s.kluc] = v > prah || (vlhOn[s.kluc] && v > prah - VLH_HYST);
  return vlhOn[s.kluc] ? "bad" : v > 60 ? "mid" : v < 30 ? "sucho" : "ok";
}
const VLH_TXT = {off:"bez spojenia", sucho:"suchý vzduch", ok:"v poriadku", mid:"zvýšená", bad:"vetraj"};
const VLH_DROP = `<svg viewBox="0 0 24 24"><path d="M12 2.5C12 2.5 5 10.6 5 15a7 7 0 0 0 14 0c0-4.400-7-12.500-7-12.500z" fill="currentColor"/><path d="M8.300 15.200a3.800 3.800 0 0 0 2.700 3.500" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="1.5" stroke-linecap="round"/></svg>`;

/* pilulka na hlavnej obrazovke – volá ju renderXmas() v index.html; prázdny reťazec = nič */
function vlhNotice(){
  const zle = vlhSenzory().filter(s => vlhStav(s) === "bad");
  if(!zle.length) return "";
  const kde = zle.length === 1 ? `${esc(zle[0].nazov)} ${zle[0].teraz.v} %` : esc(zle.map(s => s.kratko || s.nazov).join(", "));
  return `${VLH_DROP}<span><b>Vetraj</b> · ${kde}</span>`;
}

/* ---------- tlačidlo na hlavnej obrazovke ---------- */
document.head.insertAdjacentHTML("beforeend", `<style>
#vlhBtn{gap:7px}
#vlhNum:empty{display:none}
#vlhBtn .knob svg{width:36px;height:36px}
#sw #vlhBtn span{font:600 21px/1 Jost,sans-serif;letter-spacing:0;text-transform:none;color:var(--ink);font-feature-settings:"tnum" 1;white-space:nowrap}
#sw #vlhBtn span small{font-size:14px;font-weight:500;color:var(--ink-soft);margin-left:2px}
#vlhBtn.bad span{color:var(--go)}
#xmas.p-vent{background:linear-gradient(180deg,#c9442f,#a32d1e);color:#fff3df;cursor:pointer;
  box-shadow:inset 0 0 0 1.5px #f3c9a0,0 2px 10px rgba(163,45,30,.45);animation:vlhPulz 2.6s ease-in-out infinite}
#xmas.p-vent b{font-family:Jost,sans-serif;font-weight:700;font-size:19px;letter-spacing:.06em;text-transform:uppercase}
#xmas.p-vent svg{width:26px;height:26px}
@keyframes vlhPulz{50%{box-shadow:inset 0 0 0 1.5px #f3c9a0,0 2px 4px rgba(163,45,30,.2)}}

#p9{left:1280px;display:none;cursor:pointer}
.cabinet.vlh{grid-template-columns:330px minmax(0,1fr);grid-template-rows:50px repeat(3,minmax(0,1fr))}
.vlh .dial{padding:12px 18px 10px;display:flex;flex-direction:column;min-width:0;min-height:0}
.vlh .head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex:none}
.vlh .head .label{white-space:nowrap;flex:none}
.vBar{grid-column:1 / 3;display:flex;align-items:center;gap:22px;padding:0 4px 0 10px;min-width:0}
.vBar .label{white-space:nowrap} .vBar .vSp{flex:1}
.vBar .sub{font-size:14px;color:var(--ink-soft);white-space:nowrap;font-feature-settings:"tnum" 1}
.vLeg{display:flex;gap:18px;font-size:14px;color:var(--ink-soft);white-space:nowrap}
.vLeg i{display:inline-block;width:18px;height:4px;border-radius:2px;margin-right:6px;vertical-align:middle}
.vLeg i.vPr{height:0;border-top:2px dashed var(--go);border-radius:0}
#vClk{position:static;flex:none;width:auto} #vClk .knob{width:48px;height:48px} #vClk .knob svg{width:33px;height:33px}
.vK{grid-column:1} .vG{grid-column:2}
.vBig{display:flex;align-items:baseline;gap:7px;margin-top:auto}
.vBig b{font-family:Jost,sans-serif;font-weight:500;font-size:70px;line-height:.9;color:#3a82a8;font-feature-settings:"tnum" 1}
.vBig small{font:400 24px Jost,sans-serif;color:var(--ink-soft)}
.vBig .vTe{margin-left:auto;font:500 32px/1 Jost,sans-serif;color:#cf7d1f;font-feature-settings:"tnum" 1;white-space:nowrap}
.vBig .vTe small{font-size:18px}
.vBdg{font:600 13px/1 Jost,sans-serif;padding:5px 10px;border-radius:11px;white-space:nowrap}
.vBdg.ok{color:var(--calm);background:rgba(95,113,52,.13)} .vBdg.mid{color:#a0620e;background:rgba(240,160,48,.16)}
.vBdg.bad{color:#fff;background:var(--go)} .vBdg.off,.vBdg.sucho{color:var(--ink-soft);background:rgba(160,120,60,.14)}
.vK.bad .vBig b{color:var(--go)} .vK.off .vBig b,.vK.off .vBig .vTe{color:var(--ink-soft)}
.vX{font-size:13px;color:var(--ink-soft);margin-top:7px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-feature-settings:"tnum" 1}
.vX b{color:var(--ink);font-weight:600}
.vlh .dial.vG{padding:8px 8px 6px 10px}
.vPl{flex:1;min-height:0;position:relative}
.vPl svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.vPl text{font:500 12px Jost,sans-serif;fill:var(--ink-soft);font-feature-settings:"tnum" 1}
.vNone{margin:auto;text-align:center;font-size:20px;line-height:1.35;color:var(--ink-soft)}
.vNone b{display:block;font-family:Fraunces,serif;font-weight:600;font-size:24px;color:var(--cognac);margin-bottom:4px}
</style>`);

const VLH_SVG_CLK = `<svg viewBox="0 0 56 56">
  <circle cx="28" cy="28" r="21" fill="#fbf3df" stroke="#a2694a" stroke-width="3"/>
  <g stroke="#6d4430" stroke-width="2.4" stroke-linecap="round"><line x1="28" y1="10" x2="28" y2="14"/><line x1="46" y1="28" x2="42" y2="28"/><line x1="28" y1="46" x2="28" y2="42"/><line x1="10" y1="28" x2="14" y2="28"/></g>
  <line x1="28" y1="28" x2="28" y2="16.5" stroke="#2a1b11" stroke-width="3" stroke-linecap="round"/><line x1="28" y1="28" x2="36.5" y2="32.5" stroke="#2a1b11" stroke-width="3" stroke-linecap="round"/><circle cx="28" cy="28" r="2.6" fill="#c4452c"/>
</svg>`;
const vlhKvapka = bad => `<svg viewBox="0 0 56 56">
  <path d="M28 5C28 5 11 24.500 11 35.500a17 17 0 0 0 34 0C45 24.500 28 5 28 5z" fill="${bad ? "#d2503a" : "#5b9bc0"}" stroke="${bad ? "#8a1c0c" : "#2f5f7c"}" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M19 36.500a9.500 9.500 0 0 0 6.500 8.500" fill="none" stroke="rgba(255,255,255,.75)" stroke-width="3" stroke-linecap="round"/></svg>`;
/* kvapka ide pred zelenú diódu Dopravy – dióda má byť posledná (prvá sprava) */
($("dopBtn") || $("sw")).insertAdjacentHTML($("dopBtn") ? "beforebegin" : "beforeend", `<button id="vlhBtn" class="rbtn" aria-label="Vlhkosť v miestnostiach"><div class="knob" id="vlhKnob">${vlhKvapka(false)}</div><span id="vlhNum"></span></button>`);
$("pages").insertAdjacentHTML("beforeend", `<div class="page" id="p9"></div>`);

function vlhBtn(){
  const zive = vlhSenzory().filter(s => vlhStav(s) !== "off");
  const bad = zive.some(s => vlhOn[s.kluc]);
  const mx = zive.length ? Math.max(...zive.map(s => s.teraz.v)) : null;
  const h = "";                           // číslo pri kvapke Robo nechcel (27. 11.) – ostáva len ikonka
  const n = $("vlhNum"), b = $("vlhBtn");
  if(n.dataset.h !== h){ n.innerHTML = h; n.dataset.h = h; }
  if(b.dataset.bad !== String(bad)){ b.dataset.bad = String(bad); b.classList.toggle("bad", bad); $("vlhKnob").innerHTML = vlhKvapka(bad); }
}

/* ---------- obrazovka: riadok = miestnosť (karta + vlastný graf vlhkosti a teploty) ---------- */
function vlhKarta(s){
  const st = vlhStav(s), t = s.teraz;
  if(!t) return `<section class="dial vK"><div class="head"><span class="label">${esc(s.nazov)}</span></div><div class="vNone" style="font-size:16px">zatiaľ bez merania</div></section>`;
  const rozp = s.minv24 != null ? `24 h: <b>${s.minv24}–${s.maxv24} %</b>` : "";
  const tep = s.min24 != null ? ` · <b>${vlhT(s.min24)}–${vlhT(s.max24)} °C</b>` : "";
  const dop = st === "off" ? `posledné meranie ${t.cas.slice(8,10).replace(/^0/, "")}. ${+t.cas.slice(5,7)}. o ${vlhHM(t.cas)}`
            : rozp + tep + (t.bat <= 15 ? ` · <b style="color:var(--go)">slabá batéria</b>` : "");
  return `<section class="dial vK ${st}">
    <div class="head"><span class="label">${esc(s.nazov)}</span><span class="vBdg ${st}">${VLH_TXT[st]}</span></div>
    <div class="vBig"><b>${t.v}</b><small>%</small><span class="vTe">${vlhT(t.t)}<small> °C</small></span></div>
    <div class="vX">${dop}</div></section>`;
}

/* spoločné mierky pre všetky miestnosti (grafy sa dajú porovnať okom); teplotná os má rovnaký počet dielikov ako vlhkostná */
function vlhMierky(d){
  const h = d.hist, sen = d.senzory, n = h.n, naDen = Math.round(24*60/h.krok);
  let prvy = n;
  sen.forEach(s => { const i = s.hist.v.findIndex(x => x != null); if(i >= 0 && i < prvy) prvy = i; });
  const usekov = Math.min(n, Math.max(naDen, Math.ceil((n - prvy)/naDen)*naDen)), i0 = n - usekov;
  const vsetky = co => sen.reduce((a, s) => a.concat(s.hist[co].slice(i0).filter(x => x != null)), []);
  const hv = vsetky("v"), ht = vsetky("t");
  const vlo = Math.min(40, Math.floor((Math.min(...hv, 100) - 3)/10)*10), vhi = Math.max(80, Math.ceil((Math.max(...hv, 0) + 3)/10)*10);
  const dielov = (vhi - vlo)/10, tmin = Math.min(...ht, 21), tmax = Math.max(...ht, 21);
  let tk = 5, tlo = 0;
  for(const k of [.5, 1, 2, 5]){
    let lo = Math.floor(((tmin + tmax)/2 - dielov*k/2)/k)*k;
    if(lo > tmin - .3*k) lo = Math.floor((tmin - .3*k)/k)*k;
    if(lo + dielov*k >= tmax + .3*k){ tk = k; tlo = lo; break; }      // čiara sa nedotýka okraja grafu
  }
  return {i0, usekov, dni:usekov/naDen, vlo, vhi, dielov, tlo, tk};
}
/* graf jednej miestnosti: kreslí sa až po rozložení stránky, v skutočných pixeloch panelu (text sa nedeformuje) */
function vlhGraf(el, s, d, m){
  const W = el.clientWidth, H = el.clientHeight; if(W < 50 || H < 50) return;
  const h = d.hist, n = h.n, {i0, usekov, dni} = m;
  const L = 34, R = 40, T = 8, B = 20, pw = W - L - R, ph = H - T - B;
  const X = i => L + (i - i0 + .5)/usekov*pw;
  const Yv = v => T + (m.vhi - v)/(m.vhi - m.vlo)*ph, Yt = t => T + (m.tlo + m.dielov*m.tk - t)/(m.dielov*m.tk)*ph;
  const od = vlhCas(h.od).getTime(), cas = i => new Date(od + i*h.krok*60000);
  let g = "";
  for(let k = 0; k <= m.dielov; k++){
    const y = (T + ph - k/m.dielov*ph).toFixed(1), tv = m.tlo + k*m.tk;
    g += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="rgba(120,90,50,.16)" stroke-width="1"/>
      <text x="${L - 6}" y="${+y + 4}" text-anchor="end" style="fill:${VLH_CV}">${m.vlo + k*10}</text>
      <text x="${W - R + 6}" y="${+y + 4}" style="fill:${VLH_CT}">${m.tk < 1 ? vlhT(tv) : tv}°</text>`;
  }
  const DNI = ["Ne", "Po", "Ut", "St", "Št", "Pi", "So"];
  for(let i = i0; i < n; i++){
    const c = cas(i), hh = c.getHours(), mm = c.getMinutes(); if(mm) continue;
    const x = (L + (i - i0)/usekov*pw).toFixed(1);
    if(hh === 0 && i > i0) g += `<line x1="${x}" x2="${x}" y1="${T}" y2="${T + ph}" stroke="rgba(120,90,50,.38)" stroke-width="1"/>`;
    if(dni <= 2){
      if(hh % (dni === 1 ? 3 : 6) === 0 && i > i0) g += `<text x="${x}" y="${H - 4}" text-anchor="middle"${hh === 0 ? ` style="font-weight:700;fill:var(--ink)"` : ""}>${hh === 0 ? DNI[c.getDay()] : hh + ":00"}</text>`;
    } else if(hh === 12) g += `<text x="${x}" y="${H - 4}" text-anchor="middle">${DNI[c.getDay()]} ${c.getDate()}.</text>`;
  }
  if(d.prah && d.prah < m.vhi){
    const y = Yv(d.prah);
    g += `<rect x="${L}" y="${T}" width="${pw}" height="${Math.max(0, y - T).toFixed(1)}" fill="rgba(196,69,44,.09)"/>
      <line x1="${L}" x2="${W - R}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--go)" stroke-width="1.4" stroke-dasharray="6 5"/>`;
  }
  const ciara = (a, Y, col, sw) => {
    let p = "", beh = 0, posl = -1;
    for(let i = i0; i < n; i++){
      if(a[i] == null){ if(beh === 1) p += "l.01 0"; beh = 0; continue; }
      p += `${beh ? "L" : "M"}${X(i).toFixed(1)} ${Y(a[i]).toFixed(1)}`; beh++; posl = i;
    }
    if(beh === 1) p += "l.01 0";
    if(posl < 0) return;
    g += `<path d="${p}" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${X(posl).toFixed(1)}" cy="${Y(a[posl]).toFixed(1)}" r="4.2" fill="${col}" stroke="#fbf3df" stroke-width="2"/>`;
  };
  ciara(s.hist.t, Yt, VLH_CT, 2.2);
  ciara(s.hist.v, Yv, VLH_CV, 2.8);
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${g}</svg>`;
}

function renderVlh(){
  const box = $("p9"); if(!box) return;
  const d = vlhD, clk = `<button id="vClk" class="rbtn" aria-label="Späť na hodiny"><div class="knob">${VLH_SVG_CLK}</div></button>`;
  if(!d || !d.senzory || !d.senzory.length){
    const msg = vlhErr === "web" ? ["Len doma na rádiu", "Teplomery idú cez domáci server."] : vlhErr === "off" ? ["Server neodpovedá", "Domáci server je nedostupný."] : ["Bez údajov", "Server zatiaľ nemá žiadne meranie."];
    box.innerHTML = `<div class="cabinet vlh" style="grid-template-rows:50px minmax(0,1fr)"><div class="vBar"><span class="label">Vlhkosť a teplota</span><span class="vSp"></span>${clk}</div>
      <section class="dial" style="grid-column:1 / 3"><div class="vNone"><b>${esc(msg[0])}</b>${esc(msg[1])}</div></section></div>`;
    return;
  }
  const sen = d.senzory.slice(0, 3), m = vlhMierky(d);
  const rozsah = m.dni === 1 ? "posledných 24 hodín" : m.dni < 5 ? `posledné ${m.dni} dni` : `posledných ${m.dni} dní`;
  const stav = vlhMeria ? "meriam teplomery…" : `merané o ${vlhHM(d.gen)}${vlhErr === "off" ? " · server neodpovedá" : ""}`;
  box.innerHTML = `<div class="cabinet vlh">
    <div class="vBar"><span class="label">Vlhkosť a teplota</span>
      <span class="vLeg"><span><i style="background:${VLH_CV}"></i>vlhkosť %</span><span><i style="background:${VLH_CT}"></i>teplota °C</span><span><i class="vPr"></i>vetraj nad ${d.prah || 75} %</span></span>
      <span class="vSp"></span><span class="sub">${rozsah} · <span id="vMer">${stav}</span></span>${clk}</div>
    ${sen.map((s, i) => vlhKarta(s) + `<section class="dial vG"><div class="vPl" id="vP${i}"></div></section>`).join("")}
  </div>`;
  requestAnimationFrame(() => sen.forEach((s, i) => { if($("vP" + i)) vlhGraf($("vP" + i), s, d, m); }));
}

/* ---------- ukážkové údaje (?vlh=mock, ?vlh=mock2 = prekročený prah) ---------- */
function vlhMock(zle){
  const p2 = x => String(x).padStart(2, "0"), f = c => `${c.getFullYear()}-${p2(c.getMonth() + 1)}-${p2(c.getDate())} ${p2(c.getHours())}:${p2(c.getMinutes())}`;
  const teraz = new Date(Date.now() - 3*60000), krok = 30, n = 336;
  const kon = new Date(teraz); kon.setMinutes(Math.floor(kon.getMinutes()/krok)*krok + krok, 0, 0);
  const od = new Date(kon.getTime() - n*krok*60000);
  const mk = (kluc, nazov, kratko, zv, zt, sprcha) => {
    const v = [], t = [];
    for(let i = 0; i < n; i++){
      const c = new Date(od.getTime() + i*krok*60000), hh = c.getHours() + c.getMinutes()/60;
      let x = zv + 4*Math.sin((hh - 3)/24*2*Math.PI) + 2*Math.sin(i/37);
      if(sprcha && ((hh >= 6.5 && hh < 7.5) || (hh >= 20 && hh < 21.5))) x += 22 - Math.abs(hh % 1 - .5)*10;
      v.push(Math.round(x)); t.push(Math.round((zt + 1.2*Math.sin((hh - 9)/24*2*Math.PI) + .3*Math.sin(i/11))*10)/10);
    }
    if(zle && sprcha) v[n - 1] = 81;
    const vv = v.slice(-48), tt = t.slice(-48);
    return {kluc, nazov, kratko, teraz:{cas:f(teraz), t:t[n - 1], v:v[n - 1], bat:kluc === "t3" ? 12 : 100, mv:3100},
      minv24:Math.min(...vv), maxv24:Math.max(...vv), min24:Math.min(...tt), max24:Math.max(...tt), hist:{t, v}, dni:[]};
  };
  return {gen:f(teraz), prah:75, hist:{od:f(od), krok, n},
    senzory:[mk("t1", "Kúpeľňa", "kúpeľňa", 58, 22.5, true), mk("t2", "Detská izba", "detská izba", 52, 20.5, false), mk("t3", "Kuchyňa / obývačka", "kuchyňa", 49, 21.8, false)]};
}

/* ---------- prepojenie ---------- */
const goPageVlh0 = goPage;
goPage = function(i, which){
  goPageVlh0(i, which);
  if(i === 1 && which){
    $("p9").style.display = which === "vlh" ? "block" : "none";
    if(which === "vlh"){ renderVlh(); loadVlh(true); backAt = Date.now() + VLH_BACK_MIN*60000; }
  }
};
$("vlhBtn").addEventListener("click", e => { e.stopPropagation(); goPage(1, "vlh"); });
$("xmas").addEventListener("click", e => { if($("xmas").classList.contains("p-vent")){ e.stopPropagation(); goPage(1, "vlh"); } });
$("p9").addEventListener("click", () => goPage(0));
loadVlh();
setInterval(loadVlh, 5*60000);
if(q.get("page") === "vlh") goPage(1, "vlh");
