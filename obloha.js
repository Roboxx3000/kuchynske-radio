/* =====================================================================
   ✈ OBLOHA – lietadlá v okolí Babkova (~110 km) + prelety ISS.
   Dáta: domáci server každú minútu (2 vzorky) uloží obloha.js (JSONP window.oblohaData, ~/strazca/obloha_zber.py):
     lietadlá z otvorenej siete ADS-B (adsb.lol), typ/trasa z hexdb.io; ISS počítaná lokálne (SGP4) z TLE.
   Hlavná obrazovka: tlačidlo s lietadielkom v rade tlačidiel (pred kvapkou Vlhkosti).
   Obrazovka „Obloha“ (#p10): vľavo radar (polohy sa medzi vzorkami dopočítavajú podľa rýchlosti a kurzu),
     vpravo najbližšie lietadlá a karta ISS (najbližší viditeľný prelet + kresba dráhy po oblohe).
   Pilulka „ISS“ (namiesto odpočtu do Vianoc): 20 min pred viditeľným preletom a počas neho; priorita Vetraj > ISS > odpad.
   Používa pomocníkov z index.html: $, esc, q, sk, goPage, page, right, backAt, renderXmas.
   Test: ?page=obl  (s ?obl=mock ukážkové dáta z obloha_ukazka.js, ?obl=mock2 navyše ISS o 8 minút)
   ===================================================================== */
const OBL_SRV = (location.port === "8088" ? location.origin : "http://192.168.1.250:8088") + "/";
const OBL_BACK_MIN = 5;
const OBL_PILL_MIN = 20;                    // pilulka ISS toľko minút pred viditeľným preletom
const OBL_DOM = [CONFIG.lat, CONFIG.lon];   // na verejnom webe zaokrúhlené (zverejni.py)
const OBL_KX = 111.32 * Math.cos(OBL_DOM[0] * Math.PI / 180), OBL_KY = 110.57;
let oblD = null, oblErr = "", oblLoading = false, oblAt = 0, oblTick = 0;

/* mestá na radare (lat, lon) */
const OBL_MESTA = [["Žilina",49.2232,18.7394],["Martin",49.0636,18.9214],["Pov. Bystrica",49.1214,18.4214],["Čadca",49.4381,18.7894],
  ["Ružomberok",49.0748,19.3002],["Dolný Kubín",49.2099,19.2958],["Trenčín",48.8945,18.0444],["Prievidza",48.7745,18.6245],
  ["B. Bystrica",48.7363,19.1462],["Ostrava",49.8209,18.2625],["Bielsko-Biała",49.8224,19.0444],["Vsetín",49.3387,17.9962]];

function loadObl(){
  const m = q.get("obl");
  if(location.protocol === "https:" && !m){ oblErr = "web"; return oblUpd(); }
  if(oblLoading) return; oblLoading = true;
  const s = document.createElement("script"); let fin = false;
  const done = ok => { if(fin) return; fin = true; oblLoading = false; clearInterval(t); s.remove(); if(!ok) oblErr = "off"; oblUpd(); };
  window.oblohaData = j => {
    if(m && m.indexOf("mock") === 0) oblMock(j, m === "mock2");
    oblD = j; oblErr = ""; oblAt = Date.now(); done(true);
  };
  const t0 = Date.now(), t = setInterval(() => { if(Date.now() - t0 > 15000) done(false); }, 1000);
  s.onerror = () => done(false);
  s.onload = () => setTimeout(() => done(!!oblD && Date.now() - oblAt < 20000), 50);
  s.src = (m && m.indexOf("mock") === 0 ? "obloha_ukazka.js" : OBL_SRV + "obloha.js") + "?t=" + Date.now();
  document.body.appendChild(s);
}
/* ukážka: posunie časy lietadiel na „teraz“ (ISS prelety ostávajú skutočné; mock2 = umelý prelet o 8 min) */
function oblMock(j, iss){
  const sh = Math.round(Date.now()/1000) - j.gen;
  j.gen += sh; if(j.lietadla_t) j.lietadla_t += sh;
  if(iss && j.iss && j.iss.prelety && j.iss.prelety.length){
    const p = j.iss.prelety[0], d = Math.round(Date.now()/1000) + 480 - p.od;
    ["od","do","vrchol"].forEach(k => p[k] += d);
  }
}
function oblUpd(){
  if(typeof renderXmas === "function") renderXmas();
  if(page === 1 && right === "obl") renderObl();
}

/* ---------- pomocníci ---------- */
const oblXY = (lat, lon) => [(lon - OBL_DOM[1]) * OBL_KX, -(lat - OBL_DOM[0]) * OBL_KY];   // km, y dole = juh
const OBL_SMERY = ["S","SV","V","JV","J","JZ","Z","SZ"];
const oblStrana = az => OBL_SMERY[Math.round(((az % 360) + 360) % 360 / 45) % 8];
const OBL_STRANA_TXT = {S:"severu",SV:"severovýchodu",V:"východu",JV:"juhovýchodu",J:"juhu",JZ:"juhozápadu",Z:"západu",SZ:"severozápadu"};
const OBL_NA_TXT = {S:"sever",SV:"severovýchod",V:"východ",JV:"juhovýchod",J:"juh",JZ:"juhozápad",Z:"západ",SZ:"severozápad"};
const OBL_LOK = {S:"na severe",SV:"na severovýchode",V:"na východe",JV:"na juhovýchode",J:"na juhu",JZ:"na juhozápade",Z:"na západe",SZ:"na severozápade"};
const oblCis = (x, d = 0) => x == null ? "–" : x.toFixed(d).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const oblHM = t => { const d = new Date(t*1000); return d.getHours() + ":" + String(d.getMinutes()).padStart(2, "0"); };
function oblDen(t){
  const d = new Date(t*1000), n = new Date(), a = new Date(n.getFullYear(), n.getMonth(), n.getDate());
  const k = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - a) / 864e5);
  if(k === 0) return d.getHours() < 12 && n.getHours() >= 12 ? "dnes ráno" : "dnes";
  if(k === 1) return "zajtra";
  if(k === 2) return "pozajtra";
  return ["v nedeľu","v pondelok","v utorok","v stredu","vo štvrtok","v piatok","v sobotu"][d.getDay()];
}
function oblZa(sek){                         // „o 2 h 15 min“
  if(sek < 60) return "o chvíľu";
  const m = Math.round(sek/60);
  if(m < 60) return `o ${m} min`;
  const h = Math.floor(m/60), r = m % 60;
  if(h < 24) return `o ${h} h${r ? " " + r + " min" : ""}`;
  const dn = Math.round(h/24);
  return `o ${dn} ${sk(dn, "deň", "dni", "dní")}`;
}
/* aktuálna (dopočítaná) poloha lietadla v km od domu */
function oblPoz(l, teraz){
  const [x, y] = oblXY(l.lat, l.lon);
  if(l.kmh == null || l.kurz == null || !oblD) return [x, y];
  const t0 = (oblD.lietadla_t || oblD.gen) - (l.vek || 0), dt = Math.max(0, Math.min(120, teraz - t0));
  const s = l.kmh / 3600 * dt, a = l.kurz * Math.PI / 180;
  return [x + s*Math.sin(a), y - s*Math.cos(a)];
}
/* najbližšie priblíženie k domu: {min, km} ak príde do 15 min a 20 km */
function oblCpa(l, teraz){
  if(!l.kmh || l.kurz == null) return null;
  const [x, y] = oblPoz(l, teraz), a = l.kurz * Math.PI / 180, v = l.kmh / 3600, vx = v*Math.sin(a), vy = -v*Math.cos(a);
  const t = -(x*vx + y*vy) / (v*v);
  if(t < 20 || t > 900) return null;
  const km = Math.hypot(x + vx*t, y + vy*t);
  return km < 20 ? {min: Math.max(1, Math.round(t/60)), km} : null;
}
function oblLietadla(){ return oblD && oblD.lietadla ? oblD.lietadla : []; }
function oblIss(){ return oblD && oblD.iss && oblD.iss.prelety ? oblD.iss : null; }
/* ISS: aktuálny bod zo stopy (interpolácia) */
function oblIssTeraz(teraz){
  const i = oblIss(); if(!i || !i.stopa) return null;
  const s = i.stopa;
  for(let k = 0; k < s.length - 1; k++){
    if(s[k][0] <= teraz && teraz < s[k+1][0]){
      const f = (teraz - s[k][0]) / (s[k+1][0] - s[k][0]), L = (a, b) => a + (b - a)*f;
      let az0 = s[k][5], az1 = s[k+1][5]; if(az0 != null && Math.abs(az1 - az0) > 180) az1 += az1 < az0 ? 360 : -360;
      return {km: L(s[k][3], s[k+1][3]), el: L(s[k][4], s[k+1][4]), az: az0 == null ? null : (L(az0, az1) + 360) % 360};
    }
  }
  return null;
}
function oblDalsi(teraz){                    // najbližší viditeľný prelet (ešte neskončený)
  const i = oblIss(); if(!i) return null;
  return i.prelety.find(p => p.do > teraz) || null;
}

/* pilulka na hlavnej obrazovke – volá ju renderXmas() v index.html; prázdny reťazec = nič */
function oblNotice(){
  const teraz = Date.now()/1000, p = oblDalsi(teraz);
  if(!p || p.od - teraz > OBL_PILL_MIN*60) return "";
  if(teraz >= p.od){
    const b = oblIssTeraz(teraz);
    return `${OBL_SVG_ISS}<span><b>ISS letí</b> · pozri na ${b && b.az != null ? OBL_NA_TXT[oblStrana(b.az)] : OBL_NA_TXT[p.cez]}</span>`;
  }
  return `${OBL_SVG_ISS}<span><b>ISS</b> ${oblZa(p.od - teraz)} · od ${OBL_STRANA_TXT[p.z]}</span>`;
}

/* ---------- ikony ---------- */
const OBL_SVG_BTN = `<svg viewBox="0 0 56 56"><g transform="rotate(45 28 28)">
  <path d="M28 5c2.300 0 3.600 2.600 3.600 6v10.500l17 9.800v4.400l-17-5.200v9.300l5 3.700v3.700L28 45.400l-8.600 2.800v-3.700l5-3.700v-9.300l-17 5.200v-4.400l17-9.800V11c0-3.400 1.300-6 3.600-6z" fill="#e8eef2" stroke="#4d6a80" stroke-width="2" stroke-linejoin="round"/>
  <path d="M28 8.500c1 0 1.700 1.200 1.700 2.600v3H26.300v-3c0-1.400.7-2.600 1.700-2.600z" fill="#4d6a80"/></g></svg>`;
const OBL_SVG_ISS = `<svg viewBox="0 0 32 32"><g fill="currentColor"><rect x="1" y="9" width="7" height="14" rx="1"/><rect x="24" y="9" width="7" height="14" rx="1"/>
  <rect x="8" y="15" width="16" height="2"/><rect x="12" y="11" width="8" height="10" rx="2"/></g></svg>`;
const OBL_LIET = "M0-6.200c.600 0 1 .700 1 1.600v2.800l4.800 2.800v1.200L1 .800v2.600l1.400 1v1L0 4.600l-2.400.8v-1l1.400-1V.8l-4.800 1.400V1l4.800-2.800v-2.800c0-.900.400-1.600 1-1.600z";

/* ---------- tlačidlo + stránka ---------- */
document.head.insertAdjacentHTML("beforeend", `<style>
#oblBtn .knob svg{width:36px;height:36px}
#xmas.p-iss{background:linear-gradient(180deg,#24405a,#16293b);color:#eef4fa;cursor:pointer;
  box-shadow:inset 0 0 0 1.5px #9ec3df,0 2px 10px rgba(22,41,59,.45)}
#xmas.p-iss b{font-family:Jost,sans-serif;font-weight:700;font-size:19px;letter-spacing:.06em}
#xmas.p-iss svg{width:26px;height:26px;color:#ffd27a}

#p10{left:1280px;display:none;cursor:pointer}
.cabinet.obl{grid-template-columns:600px minmax(0,1fr);grid-template-rows:50px minmax(0,1fr) 262px}
.obl .dial{padding:12px 18px 10px;display:flex;flex-direction:column;min-width:0;min-height:0}
.oBar{grid-column:1 / 3;display:flex;align-items:center;gap:22px;padding:0 4px 0 10px;min-width:0}
.oBar .label{white-space:nowrap;color:var(--tan)} .oBar .oSp{flex:1}
.oBar .sub{font-size:15px;color:#cdb48a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;font-feature-settings:"tnum" 1}
.oBar .sub b{color:var(--cream);font-weight:600}
#oClk{position:static;flex:none;width:auto} #oClk .knob{width:48px;height:48px} #oClk .knob svg{width:33px;height:33px}
.obl .dial.oRad{grid-row:2 / 4;padding:8px;
  background:radial-gradient(closest-side at 50% 50%, #0b2a14 0%, #06180b 72%, #020803 100%);
  box-shadow:0 0 0 2px var(--brass),0 0 0 4px var(--brass-lo),0 0 0 5px rgba(234,209,160,.4),
    inset 0 0 0 3px #010502,inset 0 0 60px rgba(0,0,0,.85),0 12px 24px rgba(0,0,0,.45)}
.obl .dial.oRad::before{content:"";position:absolute;inset:0;pointer-events:none;z-index:3;
  background:repeating-linear-gradient(0deg, rgba(0,0,0,.22) 0 1px, rgba(0,0,0,0) 1px 3px)}
.obl .dial.oRad::after{z-index:4;background:
  radial-gradient(closest-side at 50% 50%, rgba(0,0,0,0) 70%, rgba(0,0,0,.45) 100%),
  linear-gradient(115deg, rgba(190,255,200,.10) 0%, rgba(255,255,255,0) 30%, rgba(255,255,255,0) 72%, rgba(190,255,200,.05) 100%)}
.oRad svg{width:100%;height:100%;display:block}
.oRad svg.oLuc{position:absolute;left:8px;top:8px;width:calc(100% - 16px);height:calc(100% - 16px);z-index:2;pointer-events:none;
  will-change:transform;animation:oLuc 4s linear infinite}
@keyframes oLuc{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
@keyframes oBlik{0%{opacity:1}12%{opacity:.95}100%{opacity:.28}}
.oRad .blip{animation:oBlik 4s linear infinite}
.oRad text{font-family:Jost,sans-serif;font-feature-settings:"tnum" 1}
.oList{padding:10px 18px 8px}
.oList .head{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:4px}
.oRow{display:grid;grid-template-columns:34px minmax(0,1fr) auto;gap:4px 12px;align-items:center;padding:7px 0;border-top:1px solid rgba(160,120,60,.22)}
.oRow:first-of-type{border-top:0}
.oRow .ic svg{width:32px;height:32px;display:block}
.oRow .t1{font:600 19px/1.15 Jost,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.oRow .t1 small{font-weight:500;font-size:14px;color:var(--ink-soft);margin-left:6px;letter-spacing:.03em}
.oRow .t2{font-size:15px;color:var(--ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
.oRow .r{text-align:right;font-feature-settings:"tnum" 1;white-space:nowrap}
.oRow .r b{font:500 19px/1.15 Jost,sans-serif} .oRow .r div{font-size:14px;color:var(--ink-soft);margin-top:2px}
.oRow .cpa{color:var(--go);font-weight:600}
.oNone{margin:auto;text-align:center;font-size:19px;line-height:1.35;color:var(--ink-soft)}
.oNone b{display:block;font-family:Fraunces,serif;font-weight:600;font-size:23px;color:var(--cognac);margin-bottom:4px}
.oIss{display:grid !important;grid-template-columns:236px minmax(0,1fr);gap:16px;padding:10px 18px 10px 10px !important}
.oIss svg.dome{width:236px;height:236px;display:block;align-self:center}
.oIss .lab{font:600 13px/1 Jost,sans-serif;letter-spacing:.24em;text-transform:uppercase;color:var(--ink-soft);display:flex;gap:8px;align-items:center}
.oIss .lab svg{width:20px;height:20px;color:#3d6687}
.oIss .kedy{font-family:Fraunces,serif;font-weight:600;font-size:34px;line-height:1.05;color:var(--ink);margin-top:10px}
.oIss .kedy.live{color:var(--go)}
.oIss .za{font:500 18px/1.2 Jost,sans-serif;color:var(--cognac);margin-top:3px;font-feature-settings:"tnum" 1}
.oIss .kde{font-size:17px;line-height:1.35;margin-top:8px}
.oIss .kde b{font-weight:600}
.oIss .dalsie{margin-top:auto;font-size:14px;color:var(--ink-soft);line-height:1.45;font-feature-settings:"tnum" 1}
.oIss .dalsie b{color:var(--ink);font-weight:600}
.oIss .vpravo{display:flex;flex-direction:column;min-width:0}
</style>`);

const OBL_SVG_CLK = `<svg viewBox="0 0 56 56">
  <circle cx="28" cy="28" r="21" fill="#fbf3df" stroke="#a2694a" stroke-width="3"/>
  <g stroke="#6d4430" stroke-width="2.4" stroke-linecap="round"><line x1="28" y1="10" x2="28" y2="14"/><line x1="46" y1="28" x2="42" y2="28"/><line x1="28" y1="46" x2="28" y2="42"/><line x1="10" y1="28" x2="14" y2="28"/></g>
  <line x1="28" y1="28" x2="28" y2="16.5" stroke="#2a1b11" stroke-width="3" stroke-linecap="round"/><line x1="28" y1="28" x2="36.5" y2="32.5" stroke="#2a1b11" stroke-width="3" stroke-linecap="round"/><circle cx="28" cy="28" r="2.6" fill="#c4452c"/>
</svg>`;

/* lietadielko ide pred kvapku Vlhkosti (dióda Dopravy ostáva posledná) */
{
  const pred = $("vlhBtn") || $("dopBtn");
  (pred || $("sw")).insertAdjacentHTML(pred ? "beforebegin" : "beforeend", `<button id="oblBtn" class="rbtn" aria-label="Obloha – lietadlá a ISS"><div class="knob">${OBL_SVG_BTN}</div></button>`);
}
$("pages").insertAdjacentHTML("beforeend", `<div class="page" id="p10"></div>`);

/* farba lietadla podľa výšky: nízko teplá, vysoko studená */
function oblFarba(alt){
  if(alt == null) return "#8a7560";
  return alt < 3000 ? "#c4452c" : alt < 7000 ? "#c98626" : alt < 10000 ? "#5f7134" : "#3d6687";
}

function renderObl(){
  const box = $("p10");
  const clk = `<button id="oClk" class="rbtn" aria-label="Späť na hodiny"><div class="knob">${OBL_SVG_CLK}</div></button>`;
  if(!oblD){
    const txt = oblErr === "web" ? "<b>Len doma</b>Lietadlá a ISS ukazuje domáci server." :
      oblErr === "off" ? "<b>Bez spojenia</b>Domáci server neodpovedá." : "<b>Načítavam…</b>";
    box.innerHTML = `<div class="cabinet obl"><div class="oBar"><span class="label">Obloha nad Babkovom</span><span class="oSp"></span>${clk}</div>
      <section class="dial oRad"><div class="oNone">${txt}</div></section><section class="dial oList"></section><section class="dial oIss"></section></div>`;
    return;
  }
  const st = oblD.stat || {};
  let sub = "";
  if(st.pocet){
    const nb = st.najblizsie, nv = st.najvacsie;
    sub = `Dnes do 40 km: <b>${st.pocet}</b> ${sk(st.pocet, "lietadlo", "lietadlá", "lietadiel")}`;
    if(nv && nv.nazov) sub += ` · najväčšie <b>${esc(nv.nazov)}</b>`;
    if(nb) sub += ` · najbližšie <b>${oblCis(nb.km, 1)} km</b>`;
  }
  const vek = Math.round((Date.now()/1000 - (oblD.lietadla_t || oblD.gen)) / 60);
  if(vek >= 3) sub = `<span style="color:#f08a6a">dáta spred ${vek} min</span>` + (sub ? " · " + sub : "");
  box.innerHTML = `<div class="cabinet obl">
    <div class="oBar"><span class="label">Obloha nad Babkovom</span><span class="sub">${sub}</span><span class="oSp"></span>${clk}</div>
    <section class="dial oRad"><svg id="oRadar" viewBox="-128 -128 256 256"></svg>${OBL_LUC}</section>
    <section class="dial oList" id="oList"></section>
    <section class="dial oIss" id="oIss"></section>
  </div>`;
  oblKresli();
}

/* všetko, čo sa mení každú sekundu */
function oblKresli(){
  if(!(page === 1 && right === "obl") || !oblD || !$("oRadar")) return;
  const teraz = Date.now()/1000;
  oblRadar(teraz); oblZoznam(teraz); oblIssKarta(teraz);
}

/* retro zelený radar – lúč je samostatná vrstva (točí ju CSS), takže sekundové prekresľovanie ho nezastaví */
const OBL_PER = 4000;  // jedna otáčka lúča (ms)
const OBL_G = "#5dff8a", OBL_G2 = "#2fbf5a", OBL_G3 = "#1d7a3a";
const OBL_LUC = (() => {
  const R = 111, N = 36, SP = 70;  // 36 klinov po ~2° = dosvit 70°
  let w = "";
  for(let i = 0; i < N; i++){
    const a1 = -(i + 1) * SP / N, a2 = -i * SP / N;
    const p = a => [(R * Math.sin(a * Math.PI/180)).toFixed(2), (-R * Math.cos(a * Math.PI/180)).toFixed(2)];
    const [x1, y1] = p(a1), [x2, y2] = p(a2);
    w += `<path d="M0 0L${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}z" fill="${OBL_G}" fill-opacity="${(0.30 * Math.pow(1 - i/N, 1.8)).toFixed(3)}"/>`;
  }
  return `<svg class="oLuc" viewBox="-128 -128 256 256">${w}
    <line x1="0" y1="0" x2="0" y2="-${R}" stroke="${OBL_G}" stroke-width="2.4" stroke-opacity=".25"/>
    <line x1="0" y1="0" x2="0" y2="-${R}" stroke="#c8ffd6" stroke-width=".8"/></svg>`;
})();

function oblRadar(teraz){
  const R = 111, sv = $("oRadar"), ms = Date.now();
  // lúč zosynchronizovaný s hodinami (rovnaká fáza aj po prekreslení stránky)
  const luc = document.querySelector(".oRad .oLuc");
  if(luc && !luc.dataset.s){ luc.style.animationDelay = -(ms % OBL_PER) + "ms"; luc.dataset.s = 1; }
  let h = `<circle r="${R + 12}" fill="none" stroke="${OBL_G3}" stroke-width="1.4"/>`;
  // stupnica po obvode každých 10°
  for(let d = 0; d < 360; d += 10){
    const a = d * Math.PI/180, r1 = R + (d % 30 ? 8.5 : 6.5), r2 = R + 12;
    h += `<line x1="${(r1*Math.sin(a)).toFixed(1)}" y1="${(-r1*Math.cos(a)).toFixed(1)}" x2="${(r2*Math.sin(a)).toFixed(1)}" y2="${(-r2*Math.cos(a)).toFixed(1)}" stroke="${OBL_G3}" stroke-width=".6"/>`;
  }
  [25, 50, 75, 100].forEach(r => {
    h += `<circle r="${r}" fill="none" stroke="${OBL_G2}" stroke-opacity="${r % 50 ? .28 : .5}" stroke-width="${r % 50 ? .45 : .6}" ${r % 50 ? 'stroke-dasharray="1.5 2"' : ""}/>`;
    h += `<text x="${(r*.707 + 1.5).toFixed(1)}" y="${(-r*.707 - 1.5).toFixed(1)}" font-size="5" fill="${OBL_G2}">${r} km</text>`;
  });
  h += `<g stroke="${OBL_G2}" stroke-opacity=".3" stroke-width=".4"><line x1="0" y1="-${R}" x2="0" y2="${R}"/><line x1="-${R}" y1="0" x2="${R}" y2="0"/>
    <line x1="-${(R*.707).toFixed(1)}" y1="-${(R*.707).toFixed(1)}" x2="${(R*.707).toFixed(1)}" y2="${(R*.707).toFixed(1)}" stroke-opacity=".14"/>
    <line x1="-${(R*.707).toFixed(1)}" y1="${(R*.707).toFixed(1)}" x2="${(R*.707).toFixed(1)}" y2="-${(R*.707).toFixed(1)}" stroke-opacity=".14"/></g>`;
  [["S",0,-R-1.5],["J",0,R+5.5],["V",R+3.5,2.5],["Z",-R-3.5,2.5]].forEach(([t, x, y]) =>
    h += `<text x="${x}" y="${y}" font-size="7.5" font-weight="700" fill="${OBL_G}" text-anchor="middle" stroke="#06180b" stroke-width="2" paint-order="stroke">${t}</text>`);
  OBL_MESTA.forEach(([n, la, lo]) => {
    const [x, y] = oblXY(la, lo); if(Math.hypot(x, y) > R) return;
    h += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r=".9" fill="${OBL_G3}"/><text x="${(x + 2.2).toFixed(1)}" y="${(y + 1.8).toFixed(1)}" font-size="4.6" fill="${OBL_G3}">${n}</text>`;
  });
  // dom
  h += `<path d="M0-4.500 4.500-.5V4H-4.500V-.5z" fill="none" stroke="${OBL_G}" stroke-width=".8"/><text x="0" y="10" font-size="5" font-weight="600" fill="${OBL_G2}" text-anchor="middle">Babkov</text>`;
  const L = oblLietadla().map(l => ({l, p: oblPoz(l, teraz)})).filter(o => Math.hypot(o.p[0], o.p[1]) <= R + 6);
  L.sort((a, b) => Math.hypot(a.p[0], a.p[1]) - Math.hypot(b.p[0], b.p[1]));
  // stopy
  L.forEach(({l, p}) => {
    if(!l.stopa || !l.stopa.length) return;
    const pts = l.stopa.map(s => oblXY(s[0], s[1])).concat([p]).map(q => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" ");
    h += `<polyline points="${pts}" fill="none" stroke="${OBL_G2}" stroke-opacity=".4" stroke-width=".7" stroke-dasharray="1 1.6"/>`;
  });
  // ozveny: rozsvietia sa, keď cez ne prejde lúč, potom dohasínajú
  const blik = p => {
    const az = (Math.atan2(p[0], -p[1]) * 180/Math.PI + 360) % 360;
    return `style="animation-delay:-${((ms - az/360*OBL_PER) % OBL_PER + OBL_PER) % OBL_PER | 0}ms"`;
  };
  L.slice().reverse().forEach(({l, p}) => {
    const k = 0.55 + (l.vel || 2) * 0.12;
    h += `<g class="blip" ${blik(p)} transform="translate(${p[0].toFixed(1)} ${p[1].toFixed(1)})">
      <circle r="${(4.2*k).toFixed(1)}" fill="${OBL_G}" fill-opacity=".16"/>
      <path d="${OBL_LIET}" transform="rotate(${l.kurz || 0}) scale(${k.toFixed(2)})" fill="${OBL_G}" stroke="#d9ffe3" stroke-width=".3"/></g>`;
  });
  L.slice(0, 9).forEach(({l, p}) => {
    const t = (l.cs || l.reg || "?") + (l.alt_m != null ? " · " + oblCis(l.alt_m/1000, 1) + " km" : "");
    h += `<text class="blip" ${blik(p)} x="${(p[0] + 6).toFixed(1)}" y="${(p[1] - 3).toFixed(1)}" font-size="5" font-weight="600" fill="#b6ffc8" stroke="#04140a" stroke-width="1.8" paint-order="stroke">${esc(t)}</text>`;
  });
  sv.innerHTML = h;
}

function oblZoznam(teraz){
  const el = $("oList");
  const L = oblLietadla().map(l => ({l, p: oblPoz(l, teraz)})).map(o => ({...o, km: Math.hypot(o.p[0], o.p[1])})).sort((a, b) => a.km - b.km).slice(0, 5);
  if(!L.length){ el.innerHTML = `<div class="oNone"><b>Obloha je prázdna</b>V okolí 110 km teraz nič nehlási polohu.</div>`; return; }
  el.innerHTML = `<div class="head"><span class="label">Najbližšie lietadlá</span></div>` + L.map(({l, p, km}) => {
    const az = (Math.atan2(p[0], -p[1]) * 180 / Math.PI + 360) % 360;
    const meno = l.spol || l.reg || "Neznáme lietadlo";
    const trasa = l.odkial && l.kam ? `${esc(l.odkial)} → ${esc(l.kam)}` : "";
    const t2 = [l.nazov ? esc(l.nazov) : (l.typ || ""), trasa].filter(Boolean).join(" · ");
    const cpa = oblCpa(l, teraz);
    const pohyb = l.stup != null && Math.abs(l.stup) > 2.5 ? (l.stup > 0 ? " ↗" : " ↘") : "";
    return `<div class="oRow"><div class="ic"><svg viewBox="-8 -8 16 16"><path d="${OBL_LIET}" transform="rotate(${l.kurz || 0}) scale(1.15)" fill="${oblFarba(l.alt_m)}"/></svg></div>
      <div style="min-width:0"><div class="t1">${esc(meno)}<small>${esc(l.cs || "")}</small></div><div class="t2">${t2 || "&nbsp;"}</div></div>
      <div class="r"><b>${l.alt_m != null ? oblCis(l.alt_m) + " m" : "–"}${pohyb}</b><div>${cpa ? `<span class="cpa">o ${cpa.min} min ${oblCis(cpa.km, 0)} km od nás</span>` : `${oblCis(km, km < 10 ? 1 : 0)} km na ${oblStrana(az)} · ${l.kmh != null ? oblCis(l.kmh) + " km/h" : ""}`}</div></div></div>`;
  }).join("");
}

/* obloha zhora: stred = nad hlavou, okraj = obzor; S hore, V vpravo (ako radar) */
function oblDome(p, bod){
  const R = 100, xy = (az, el) => { const r = (90 - Math.max(0, el)) / 90 * R, a = az * Math.PI / 180; return [r*Math.sin(a), -r*Math.cos(a)]; };
  let h = `<circle r="${R + 6}" fill="#1d3247"/><circle r="${R}" fill="#24405a" stroke="#9ec3df" stroke-opacity=".5" stroke-width="1"/>
    <circle r="${R*2/3}" fill="none" stroke="#9ec3df" stroke-opacity=".25" stroke-width=".8"/><circle r="${R/3}" fill="none" stroke="#9ec3df" stroke-opacity=".25" stroke-width=".8"/>
    <text x="${(R/3*.71 + 2).toFixed(0)}" y="${(-R/3*.71).toFixed(0)}" font-size="9" fill="#9ec3df" fill-opacity=".7">60°</text>
    <text x="${(R*2/3*.71 + 2).toFixed(0)}" y="${(-R*2/3*.71).toFixed(0)}" font-size="9" fill="#9ec3df" fill-opacity=".7">30°</text>`;
  [["S",0,-R+13],["J",0,R-5],["V",R-10,4],["Z",-R+10,4]].forEach(([t, x, y]) => h += `<text x="${x}" y="${y}" font-size="13" font-weight="700" fill="#cfe2f0" text-anchor="middle">${t}</text>`);
  [[-60,-40],[50,-62],[70,30],[-30,55],[-75,10],[20,70],[85,-20]].forEach(([x, y]) => h += `<circle cx="${x}" cy="${y}" r="1" fill="#fff" fill-opacity=".5"/>`);
  if(p && p.cesta && p.cesta.length > 1){
    const pts = p.cesta.map(c => xy(c[0], c[1]));
    h += `<polyline points="${pts.map(q => q[0].toFixed(1) + "," + q[1].toFixed(1)).join(" ")}" fill="none" stroke="#ffd27a" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
    const a = pts[pts.length - 2], b = pts[pts.length - 1], u = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
    h += `<path d="M0 0-9-5.500-9 5.500z" fill="#ffd27a" transform="translate(${b[0].toFixed(1)} ${b[1].toFixed(1)}) rotate(${u.toFixed(0)})"/>`;
    h += `<circle cx="${pts[0][0].toFixed(1)}" cy="${pts[0][1].toFixed(1)}" r="4" fill="#ffd27a"/>`;
  }
  if(bod && bod.el > 0 && bod.az != null){
    const [x, y] = xy(bod.az, bod.el);
    h += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8" fill="#fff" fill-opacity=".25"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="#fff"/>`;
  }
  return `<svg class="dome" viewBox="-108 -108 216 216">${h}</svg>`;
}

function oblIssKarta(teraz){
  const el = $("oIss"), i = oblIss();
  if(!i){ el.innerHTML = `<div class="oNone" style="grid-column:1/3"><b>ISS</b>Dráhu sa nepodarilo vypočítať.</div>`; return; }
  const p = oblDalsi(teraz), bod = oblIssTeraz(teraz), lab = `<div class="lab">${OBL_SVG_ISS}Vesmírna stanica ISS</div>`;
  if(!p){ el.innerHTML = oblDome(null, bod) + `<div class="vpravo">${lab}<div class="kedy">Najbližších 10 dní ju neuvidíme</div>
    <div class="kde">Lieta nad nami len vo dne alebo v tieni Zeme.</div></div>`; return; }
  const live = teraz >= p.od, trv = Math.max(1, Math.round((p.do - p.od) / 60));
  let kedy, za, kde;
  if(live){
    kedy = `<div class="kedy live">Práve letí nad nami!</div>`;
    { const z = Math.max(0, Math.round(p.do - teraz)); za = `<div class="za">ešte ${Math.floor(z/60)}:${String(z % 60).padStart(2, "0")} min</div>`; }
    kde = bod && bod.az != null ? `Pozri na <b>${OBL_NA_TXT[oblStrana(bod.az)]}</b>, ${bod.el > 60 ? "skoro nad hlavu" : bod.el > 30 ? "vysoko nad obzor" : "nízko nad obzor"} (${Math.round(bod.el)}°). Letí na <b>${OBL_NA_TXT[p.na]}</b>.` : "";
  } else {
    kedy = `<div class="kedy">${oblDen(p.od)} o ${oblHM(p.od)}</div>`;
    za = `<div class="za">${oblZa(p.od - teraz)}</div>`;
    kde = `Vyjde od <b>${OBL_STRANA_TXT[p.z]}</b>, najvyššie ${p.max_el > 70 ? "skoro nad hlavou" : `<b>${p.max_el}°</b> ${OBL_LOK[p.cez]}`}, zmizne <b>${OBL_LOK[p.na]}</b>` +
      ` · ${trv} min · ${p.jas || ""}${p.zmizne_v_tieni ? " (zhasne v tieni Zeme)" : ""}`;
  }
  const dalsie = i.prelety.filter(x => x !== p && x.od > teraz).slice(0, 3)
    .map(x => `<b>${oblDen(x.od)} ${oblHM(x.od)}</b> ${x.z}→${x.na} ${x.max_el}°`).join(" · ");
  const tn = bod ? `Teraz ${oblCis(bod.km)} km od nás` : "";
  el.innerHTML = oblDome(p, live ? bod : null) + `<div class="vpravo">${lab}${kedy}${za}<div class="kde">${kde}</div>
    <div class="dalsie">${dalsie ? "Ďalej: " + dalsie + "<br>" : ""}${tn}</div></div>`;
}

/* ---------- prepojenie ---------- */
const goPageObl0 = goPage;
goPage = function(i, which){
  goPageObl0(i, which);
  if(i === 1 && which){
    $("p10").style.display = which === "obl" ? "block" : "none";
    if(which === "obl"){ renderObl(); loadObl(); backAt = Date.now() + OBL_BACK_MIN*60000; }
  }
};
$("oblBtn").addEventListener("click", e => { e.stopPropagation(); goPage(1, "obl"); });
$("xmas").addEventListener("click", e => { if($("xmas").classList.contains("p-iss")){ e.stopPropagation(); goPage(1, "obl"); } });
$("p10").addEventListener("click", () => goPage(0));
loadObl();
setInterval(() => { if(page === 1 && right === "obl") loadObl(); }, 30000);    // na obrazovke Obloha každých 30 s
setInterval(() => { if(!(page === 1 && right === "obl")) loadObl(); }, 5*60000); // inak kvôli pilulke ISS
setInterval(() => {
  oblKresli();
  if(++oblTick % 15 === 0 && typeof renderXmas === "function") renderXmas();       // pilulka ISS (odpočet)
}, 1000);
if(q.get("page") === "obl") goPage(1, "obl");
