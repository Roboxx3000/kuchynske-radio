/* =====================================================================
   📺 TELEVÍZOR – obrazovka „Telka“ (tlačidlo na obrazovke Energia, vedľa Internetu)
   Dáta: domáci server sa každú minútu cez ADB (ladenie po sieti) pozrie do TCL TV –
   či je zapnutá, čo beží, koľko má voľnej pamäte a koľko stiahla. Súbor tv.js (JSONP)
   servuje na porte 8088 len v domácej sieti. Prenos sa pripisuje appke v popredí (odhad).
   Používa pomocníkov z index.html: $, now, pad, esc, sk, q, goPage, page, right, backAt.
   Test: ?page=tv  (s ?tv=mock ukážkové dáta)
   ===================================================================== */
const TV_URL = (location.port === "8088" ? location.origin : "http://192.168.1.250:8088") + "/tv.js";
const TV_BACK_MIN = 3;
let tvD = null, tvErr = "", tvLoading = false, tvAt = 0;

const TV_COL = {ok:"#6f8a3e", mid:"#c98a1e", bad:"#b9432a", none:"#9b8466"};
const TV_APP_COL = {"Skylink":"#a2694a", "YouTube":"#b9432a", "YouTube Music":"#d0704f", "Kodi":"#4f7a8a", "Netflix":"#7a2a2a",
  "Anténa / HDMI":"#6f8a3e", "Domovská obrazovka":"#c9b48a", "Nastavenia":"#b8a27a", "Šetrič":"#d8c9a8", "Rádio":"#c98a1e"};
const tvCol = a => TV_APP_COL[a] || "#8c7a5c";

function loadTv(){
  if(q.get("tv") === "mock"){ tvD = tvMock(); tvErr = ""; tvAt = Date.now(); return renderTv(); }
  if(location.protocol === "https:"){ tvErr = "web"; return renderTv(); }
  if(tvLoading) return; tvLoading = true;
  const s = document.createElement("script"); let fin = false;
  const done = ok => {
    if(fin) return; fin = true; tvLoading = false; clearInterval(t); s.remove();
    if(!ok) tvErr = "off";
    if(page === 1 && right === "tv") renderTv();
  };
  window.tvData = j => { tvD = j; tvErr = ""; tvAt = Date.now(); done(true); };
  const t0 = Date.now(), t = setInterval(() => { if(Date.now() - t0 > 15000) done(false); }, 1000);
  s.onerror = () => done(false);
  s.onload = () => setTimeout(() => done(!!tvD && Date.now() - tvAt < 20000), 50);
  s.src = TV_URL + "?t=" + Date.now();
  document.body.appendChild(s);
}

/* ---------- pomocníci ---------- */
const tvH = m => { m = Math.round(m || 0); const h = Math.floor(m/60), r = m % 60; return h ? `${h} h${r ? " " + r + " min" : ""}` : `${r} min`; };
const tvHk = m => m >= 600 ? (Math.round(m/6)/10).toString().replace(".", ",") + " h" : tvH(m);
const tvGB = mb => mb == null ? "–" : mb >= 1024 ? (Math.round(mb/102.4)/10).toString().replace(".", ",") + " GB" : Math.round(mb) + " MB";
const tvHM = s => s ? s.slice(11,16).replace(/^0/, "") : "";
function tvStav(d){
  const t = d.teraz;
  if(!t) return {k:"none", t:"Bez údajov", x:"Server ešte nič nezaznamenal."};
  if(now() - new Date(d.gen.replace(" ", "T")) > 5*60000) return {k:"none", t:"Server mlčí", x:`Posledný záznam o ${tvHM(d.gen)}.`};
  const od = t.od ? `od ${tvHM(t.od)}` : "";
  if(t.stav === "zap") return {k:"ok", t:"Zapnutá", x:`${t.app || "?"} ${od}`, app:t.app};
  if(t.stav === "setric") return {k:"mid", t:"Šetrič obrazovky", x:`Nikto nepozerá, ${od}`};
  if(t.stav === "spi") return {k:"none", t:"Vypnutá", x:`v pohotovosti ${od}`};
  if(t.stav === "nedost") return {k:"bad", t:"Ladenie nedostupné", x:"TV je v sieti, ale neodpovedá cez ADB."};
  return {k:"none", t:"Vypnutá", x:`úplne (mimo siete) ${od}`};
}
const tvMemK = mb => mb == null ? "none" : mb < 300 ? "bad" : mb < 450 ? "mid" : "ok";

/* ---------- kreslenie ---------- */
function tvMem(d){
  const t = d.teraz || {}, r = d.ram || [];
  const k = tvMemK(t.ram), W = 330, H = 70;
  let sp = "";
  if(r.length > 1){
    const x = j => (j/(r.length - 1)*(W - 4) + 2).toFixed(1), y = v => (H - 4 - Math.min(v, 900)/900*(H - 8)).toFixed(1);
    sp = `<svg viewBox="0 0 ${W} ${H}" class="tSpark" preserveAspectRatio="none">
      <line x1="0" x2="${W}" y1="${y(300)}" y2="${y(300)}" stroke="${TV_COL.bad}" stroke-dasharray="4 4" opacity=".6"/>
      <polyline fill="none" stroke="var(--tan)" stroke-width="2" points="${r.map((p, j) => `${x(j)},${y(p[2])}`).join(" ")}"/>
      <polyline fill="none" stroke="var(--cognac)" stroke-width="2.6" points="${r.map((p, j) => `${x(j)},${y(p[1])}`).join(" ")}"/></svg>
      <div class="tSpL"><span><i style="background:var(--cognac)"></i>voľná RAM</span><span><i style="background:var(--tan)"></i>swap</span><span>24 h, keď beží</span></div>`;
  }
  return `<div class="tMem">
    <div class="tMH">Pamäť televízora</div>
    <div class="tMR"><div><b class="${k}">${t.ram != null ? Math.round(t.ram) : "–"}</b><span>MB voľnej RAM z 2 GB</span></div><div><b>${t.swap != null ? Math.round(t.swap) : "–"}</b><span>MB v swape (pomalé)</span></div></div>
    ${sp}</div>`;
}
function tvBars(apps, mb, max){
  if(!apps.length) return `<div class="tNone">Dnes zatiaľ nikto nepozeral.</div>`;
  return `<div class="tBars">${apps.slice(0, 6).map(([a, m]) => `<div class="tBar">
    <div class="tBN">${esc(a)}</div>
    <div class="tBT"><i style="width:${Math.max(2, m/max*100).toFixed(1)}%;background:${tvCol(a)}"></i></div>
    <div class="tBV">${tvHk(m)}<span>${mb && mb[a] ? tvGB(mb[a]) : ""}</span></div></div>`).join("")}</div>`;
}
function tvLine(iv, gen){
  const W = 560, H = 44, L = 4, R = 4, x = hm => L + (W - L - R) * ((+hm.slice(0,2)) * 60 + (+hm.slice(3,5))) / 1440;
  let s = `<svg viewBox="0 0 ${W} ${H}" class="tLine" preserveAspectRatio="none"><rect x="${L}" y="6" width="${W - L - R}" height="20" rx="4" fill="rgba(160,120,60,.14)"/>`;
  iv.forEach(([a, b]) => { const x0 = x(a), x1 = Math.max(x0 + 2, x(b || gen.slice(11,16))); s += `<rect x="${x0.toFixed(1)}" y="6" width="${(x1 - x0).toFixed(1)}" height="20" rx="2" fill="var(--cognac)"/>`; });
  const xn = x(gen.slice(11,16)); s += `<line x1="${xn.toFixed(1)}" x2="${xn.toFixed(1)}" y1="2" y2="30" stroke="var(--needle)" stroke-width="2"/>`;
  [0, 6, 12, 18, 24].forEach(h => s += `<text x="${(L + (W - L - R)*h/24).toFixed(1)}" y="${H - 2}" text-anchor="${h === 0 ? "start" : h === 24 ? "end" : "middle"}" class="nAx">${h}:00</text>`);
  return s + `</svg>`;
}
const TV_DNI = ["ne","po","ut","st","št","pi","so"];
function tvDays(d){
  const mx = Math.max(...d.dni.map(x => x[1]), 60);
  return `<div class="tDays">${d.dni.slice().reverse().map(([dt, m, mb], j) => {
    const dd = new Date(dt + "T12:00"), dnes = j === 6;
    return `<div class="tDay"><div class="tDV">${m ? tvH(m).replace(" min", "′").replace(" h", "h") : ""}</div>
      <div class="tDB"><i style="height:${(m/mx*100).toFixed(1)}%;${dnes ? "background:var(--cognac)" : ""}"></i></div>
      <div class="tDL">${dnes ? "dnes" : TV_DNI[dd.getDay()]}<span>${mb ? tvGB(mb) : ""}</span></div></div>`;
  }).join("")}</div>`;
}
function tvHeat(d){
  const dnes = new Date(d.gen.replace(" ", "T"));
  let s = `<div class="nGrid"><div></div>`;
  for(let h = 0; h < 24; h++) s += `<div class="nH">${h % 3 === 0 ? h : ""}</div>`;
  for(let r = 0; r < 7; r++){
    const dd = new Date(dnes.getFullYear(), dnes.getMonth(), dnes.getDate() - r);
    s += `<div class="nD">${r === 0 ? "dnes" : r === 1 ? "včera" : TV_DNI[dd.getDay()] + " " + dd.getDate() + "."}</div>`;
    for(let h = 0; h < 24; h++){
      const z = d.tyz[r][h], m = d.mer[r][h];
      const cls = !m ? "e" : z >= 45 ? "t3" : z >= 15 ? "t2" : z >= 1 ? "t1" : "t0";
      s += `<div class="nC ${cls}"></div>`;
    }
  }
  return s + `</div>`;
}
const TV_CLK = `<button id="tClk" class="rbtn" aria-label="Späť na hodiny"><div class="knob"><svg viewBox="0 0 56 56">
  <circle cx="28" cy="28" r="21" fill="#fbf3df" stroke="#a2694a" stroke-width="3"/>
  <g stroke="#6d4430" stroke-width="2.4" stroke-linecap="round"><line x1="28" y1="10" x2="28" y2="14"/><line x1="46" y1="28" x2="42" y2="28"/><line x1="28" y1="46" x2="28" y2="42"/><line x1="10" y1="28" x2="14" y2="28"/></g>
  <line x1="28" y1="28" x2="28" y2="16.5" stroke="#2a1b11" stroke-width="3" stroke-linecap="round"/><line x1="28" y1="28" x2="36.5" y2="32.5" stroke="#2a1b11" stroke-width="3" stroke-linecap="round"/><circle cx="28" cy="28" r="2.6" fill="#c4452c"/>
</svg></div></button>`;

function renderTv(){
  const box = $("p6"); if(!box) return;
  if(!tvD){
    const msg = tvErr === "web" ? ["Len doma na rádiu", "Údaje z televízora sú dostupné iba v domácej sieti."]
      : tvErr === "off" ? ["Domáci server neodpovedá", "Skúsim to znova o minútu."]
      : ["Načítavam…", "Pýtam sa domáceho servera."];
    box.innerHTML = `<div class="cabinet tv"><section class="dial" style="grid-column:1 / 4;grid-row:1 / 3">${TV_CLK}<div class="head"><span class="label">Telka</span></div><div class="nNone big"><b>${esc(msg[0])}</b>${esc(msg[1])}</div></section></div>`;
    return;
  }
  const d = tvD, st = tvStav(d), wk = d.dni.reduce((a, x) => a + x[1], 0);
  const dniDat = d.dni.filter(x => x[1] || x[2]).length;
  const odKedy = d.start ? `zaznamenávam od ${+d.start.slice(8,10)}. ${+d.start.slice(5,7)}.` : "";
  box.innerHTML = `<div class="cabinet tv">
    <section id="tNow" class="dial">
      <div class="head"><span class="label">Telka teraz</span><span class="sub">${tvHM(d.gen)}${tvErr === "off" ? " · server neodpovedá" : ""}</span></div>
      <div class="tScr ${st.k}"><div class="tScrIn">${st.app ? `<i style="background:${tvCol(st.app)}"></i>` : ""}<b>${esc(st.t)}</b><span>${esc(st.x)}</span></div></div>
      ${tvMem(d)}
    </section>
    <section id="tToday" class="dial">
      <div class="head"><span class="label">Dnes</span><span class="sub">${Object.values(d.dnes.mb).length ? tvGB(Object.values(d.dnes.mb).reduce((a, b) => a + b, 0)) + " stiahnutých dát" : ""}</span></div>
      <div class="tWk"><b>${d.dnes.min ? tvH(d.dnes.min) : "0 min"}</b><span>${d.dnes.min ? "na obrazovke, podľa aplikácie:" : "zatiaľ vypnutá"}</span></div>
      ${tvBars(d.dnes.apps, d.dnes.mb, Math.max(...d.dnes.apps.map(a => a[1]), 30))}
      <div class="tLH">Kedy bola zapnutá</div>
      ${tvLine(d.dnes.intervaly, d.gen)}
    </section>
    <section id="tWeek" class="dial">
      ${TV_CLK}
      <div class="head"><span class="label">7 dní</span></div>
      <div class="tWk"><b>${tvH(wk)}</b><span>spolu${dniDat > 1 ? `, priemer ${tvH(wk/dniDat)} na deň` : ""}</span></div>
      ${tvDays(d)}
      <div class="tLH">Najviac za týždeň</div>
      ${tvBars(d.tyz7.apps.slice(0, 4), d.tyz7.mb, Math.max(...d.tyz7.apps.map(a => a[1]), 30))}
    </section>
    <section id="tHeat" class="dial">
      <div class="head"><span class="label">Kedy beží · týždeň</span><span class="sub">${odKedy} · tmavšie = viac minút v danej hodine</span></div>
      ${tvHeat(d)}
    </section>
  </div>`;
}

/* ---------- ukážkové dáta (?tv=mock) ---------- */
function tvMock(){
  const n = now(), iso = x => `${x.getFullYear()}-${pad(x.getMonth()+1)}-${pad(x.getDate())} ${pad(x.getHours())}:${pad(x.getMinutes())}`;
  const dni = [...Array(7)].map((_, i) => { const x = new Date(n.getFullYear(), n.getMonth(), n.getDate() - i); return iso(x).slice(0,10); });
  const tyz = dni.map((_, r) => [...Array(24)].map((_, h) => r === 0 && h > n.getHours() ? 0 : h >= 18 && h <= 22 ? 30 + Math.floor(Math.random()*30) : h === 7 && r % 2 ? 10 : 0));
  const mer = dni.map((_, r) => [...Array(24)].map((_, h) => r === 0 && h > n.getHours() ? 0 : 60));
  const ram = [...Array(80)].map((_, j) => [pad(j % 24) + ":00", 380 + Math.random()*180, 320 + Math.random()*120]);
  return {gen: iso(n), start: dni[6] + " 08:00", teraz: {stav:"zap", app:"Skylink", od: iso(new Date(n - 47*60000)), ram: 418, swap: 362},
    dnes: {min: 167, apps: [["Skylink", 112], ["YouTube", 41], ["Kodi", 9], ["Domovská obrazovka", 5]], mb: {"Skylink": 3020, "YouTube": 880, "Kodi": 240}, intervaly: [["06:50","06:54"], ["17:41","20:41"], ["20:48", null]]},
    tyz7: {apps: [["Skylink", 1590], ["YouTube", 366], ["Kodi", 168], ["Domovská obrazovka", 54]], mb: {"Skylink": 43200, "YouTube": 9700, "Kodi": 5300}},
    dni: dni.map((d, i) => [d, [167, 260, 190, 320, 140, 210, 230][i], [4100, 7500, 5000, 18500, 15600, 10500, 6000][i]]), tyz, mer, ram};
}

/* ---------- štýly (mriežka nGrid/nH/nD/nC a nNone/nAx sú zo siet.js) ---------- */
document.head.insertAdjacentHTML("beforeend", `<style>
#p6{left:1280px;display:none;cursor:pointer}
.cabinet.tv{grid-template-columns:400px minmax(0,1fr) 330px;grid-template-rows:minmax(0,1fr) 262px}
.tv .dial{padding:16px 22px 14px;display:flex;flex-direction:column;min-width:0;min-height:0}
.tv .head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex:none}
.tv .head .label{white-space:nowrap;flex:none}
.tv .sub{font-size:13px;min-width:0;color:var(--ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tNow{grid-column:1;grid-row:1}
#tToday{grid-column:2;grid-row:1}
#tWeek{grid-column:3;grid-row:1 / 3}
#tHeat{grid-column:1 / 3;grid-row:2}
#tClk{right:16px;top:12px;width:70px}
#tClk .knob{width:56px;height:56px}
#tClk .knob svg{width:38px;height:38px}
#tWeek .head{padding-right:74px}
.tScr{margin:14px 0 4px;border-radius:14px;padding:12px;background:#2a1b11;box-shadow:inset 0 0 0 3px #6d4430,0 2px 0 rgba(0,0,0,.15)}
.tScrIn{border-radius:8px;min-height:118px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:10px;background:radial-gradient(ellipse at 50% 40%,#4a3a2a,#1e140d)}
.tScr.ok .tScrIn{background:radial-gradient(ellipse at 50% 40%,#5d7a3a,#22301a)}
.tScr.mid .tScrIn{background:radial-gradient(ellipse at 50% 40%,#8a6a2a,#33240f)}
.tScr.bad .tScrIn{background:radial-gradient(ellipse at 50% 40%,#8a3a2a,#33140f)}
.tScrIn b{font-family:Fraunces,serif;font-weight:600;font-size:38px;line-height:1;color:#fbf3df}
.tScrIn span{font-size:17px;color:#e8dcc0;margin-top:8px}
.tScrIn i{width:14px;height:14px;border-radius:50%;margin-bottom:8px;box-shadow:0 0 0 2px #fbf3df}
.tMem{margin-top:auto;padding-top:8px;border-top:1px solid rgba(160,120,60,.25)}
.tMH,.tLH{font:600 12px/1 Jost,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:var(--cognac);margin:4px 0 6px}
.tLH{margin-top:auto;padding-top:10px}
.tMR{display:flex}
.tMR div{flex:1}
.tMR b{display:block;font-family:Fraunces,serif;font-weight:600;font-size:30px;line-height:1.05;color:var(--ink);font-feature-settings:"tnum" 1}
.tMR b.ok{color:${TV_COL.ok}} .tMR b.mid{color:${TV_COL.mid}} .tMR b.bad{color:${TV_COL.bad}}
.tMR span{display:block;font-size:12px;color:var(--ink-soft)}
svg.tSpark{display:block;width:100%;height:62px;margin-top:6px}
.tSpL{display:flex;gap:12px;font-size:11.5px;color:var(--ink-soft)}
.tSpL span:last-child{margin-left:auto}
.tSpL i{display:inline-block;width:10px;height:3px;margin-right:4px;vertical-align:middle}
.tBars{display:flex;flex-direction:column;gap:12px;margin-top:16px}
#tToday .tBT{height:20px}
#tToday .tBN{font-size:16px}
.tBar{display:grid;grid-template-columns:130px minmax(0,1fr) 92px;align-items:center;gap:10px}
.tBN{font-size:15px;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tBT{height:16px;border-radius:4px;background:rgba(160,120,60,.14);overflow:hidden}
.tBT i{display:block;height:100%;border-radius:4px}
.tBV{font:600 15px/1.05 Jost,sans-serif;color:var(--ink);text-align:right;font-feature-settings:"tnum" 1}
.tBV span{display:block;font:500 11.5px Jost,sans-serif;color:var(--ink-soft)}
#tWeek .tBar{grid-template-columns:86px minmax(0,1fr) 74px;gap:8px}
#tWeek .tBN{font-size:13.5px}
#tWeek .tBars{gap:7px;margin-top:4px}
svg.tLine{display:block;width:100%;height:46px}
.tNone{margin:auto 0;font-size:17px;color:var(--ink-soft);text-align:center}
.tWk{margin-top:8px}
.tWk b{font-family:Fraunces,serif;font-weight:600;font-size:40px;line-height:1;color:var(--ink)}
.tWk span{display:block;font-size:13px;color:var(--ink-soft);margin-top:2px}
.tDays{display:flex;gap:6px;flex:1;min-height:150px;max-height:250px;margin-top:12px}
.tDay{flex:1;display:flex;flex-direction:column;align-items:center;min-width:0}
.tDV{font:600 11px Jost,sans-serif;color:var(--ink-soft);height:15px;white-space:nowrap}
.tDB{flex:1;width:100%;display:flex;align-items:flex-end;border-radius:4px;background:rgba(160,120,60,.1)}
.tDB i{display:block;width:100%;border-radius:4px;background:var(--tan)}
.tDL{font:500 13px/1.1 Jost,sans-serif;color:var(--ink);margin-top:4px;text-align:center}
.tDL span{display:block;font-size:10.5px;color:var(--ink-soft)}
.nC.t0{background:rgba(160,120,60,.12)}
.nC.t1{background:rgba(162,105,74,.35)}
.nC.t2{background:rgba(162,105,74,.7)}
.nC.t3{background:#6d4430}
/* tlačidlo Telka na obrazovke Energia – vedľa Internetu */
/* tri tlačidlá vedľa seba sa zmestia len menšie, inak by sa orezal nadpis „Elektrina · včera“ */
#eClk{right:16px;width:58px} #eClk .knob{width:50px;height:50px} #eClk .knob svg{width:34px;height:34px}
#netBtn{right:78px;width:58px} #netBtn .knob{width:50px;height:50px} #netBtn .knob svg{width:35px;height:35px}
#tvBtn{right:140px;top:12px;width:58px} #tvBtn .knob{width:50px;height:50px} #tvBtn .knob svg{width:36px;height:36px}
#eDay .head{padding-right:180px}
</style>`);

/* ---------- obrazovka + tlačidlo na Energii ---------- */
$("pages").insertAdjacentHTML("beforeend", `<div class="page" id="p6"></div>`);
$("eDay").insertAdjacentHTML("afterbegin", `<button id="tvBtn" class="rbtn" aria-label="Telka"><div class="knob"><svg viewBox="0 0 56 56">
  <g stroke="#a2694a" stroke-width="3" stroke-linecap="round"><line x1="20" y1="8" x2="28" y2="16"/><line x1="36" y1="8" x2="28" y2="16"/></g>
  <rect x="7" y="16" width="42" height="28" rx="5" fill="#fbf3df" stroke="#a2694a" stroke-width="3.4"/>
  <rect x="12" y="21" width="27" height="18" rx="2" fill="#f0b43a"/>
  <circle cx="43.5" cy="25" r="2" fill="#a2694a"/><circle cx="43.5" cy="32" r="2" fill="#a2694a"/>
  <g stroke="#a2694a" stroke-width="3" stroke-linecap="round"><line x1="15" y1="44" x2="13" y2="49"/><line x1="41" y1="44" x2="43" y2="49"/></g>
</svg></div></button>`);

const goPageTv0 = goPage;
goPage = function(i, which){
  goPageTv0(i, which);
  if(i === 1 && which){
    $("p6").style.display = which === "tv" ? "block" : "none";
    if(which === "tv"){ renderTv(); loadTv(); backAt = Date.now() + TV_BACK_MIN*60000; }
  }
};
$("tvBtn").addEventListener("click", e => { e.stopPropagation(); goPage(1, "tv"); });
$("p6").addEventListener("click", () => goPage(0));
setInterval(() => { if(page === 1 && right === "tv") loadTv(); }, 60000);
if(q.get("page") === "tv") goPage(1, "tv");
