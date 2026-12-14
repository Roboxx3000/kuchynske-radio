/* =====================================================================
   📶 INTERNET – obrazovka „Strážca internetu“ (tlačidlo na obrazovke Energia, vedľa Hodín)
   Dáta: domáci server (192.168.1.250) meria každú minútu odozvu k routeru a do internetu,
   raz v noci rýchlosť; súbor siet.js (JSONP) servuje na porte 8088 len v domácej sieti.
   Používa pomocníkov z index.html: $, now, pad, esc, sk, q, goPage, page, right, backAt, CONFIG.
   Test: ?page=net  (s ?net=mock ukážkové dáta)
   ===================================================================== */
const NET_URL = (location.port === "8088" ? location.origin : "http://192.168.1.250:8088") + "/siet.js"; /* zo servera (aj cez Tailscale) = rovnaká adresa, na tablete domáca IP */
const NET_BACK_MIN = 3;                  // po koľkých minútach sa sama vráti na hlavnú obrazovku
let netData = null, netErr = "", netLoading = false, netAt = 0;

/* ---------- prahy (ms / %) ---------- */
const netZla = (ms, s) => (s ?? 100) >= 10 || (ms ?? 0) >= 100;
function netStav(t){
  if(!t) return {k:"none", t:"Bez údajov", x:"Server ešte nič nenameral."};
  const stary = (now() - new Date(t.cas)) > 5*60000;
  if(stary) return {k:"none", t:"Server mlčí", x:`Posledné meranie o ${t.cas.slice(11,16)}. Server alebo jeho Wi-Fi asi nebeží.`};
  if((t.rs ?? 100) >= 50) return {k:"bad", t:"Wi-Fi vypadla", x:"Server sa nedostal ani k routeru – problém je doma, nie na linke."};
  if((t.is ?? 100) >= 50) return {k:"bad", t:"Výpadok internetu", x:"Router funguje, ale von sa nedá dostať – problém je na linke."};
  if(netZla(t.i, t.is)) return {k:"bad", t:"Zamŕza", x:"Odozva je vysoká alebo sa strácajú pakety."};
  if(t.i >= 40) return {k:"mid", t:"Trochu pomalšie", x:"Linka je vyťažená – niekto asi sťahuje alebo posiela veľké súbory."};
  return {k:"ok", t:"Ide hladko", x:"Odozva aj Wi-Fi sú v poriadku."};
}

/* ---------- načítanie (JSONP cez <script>) ---------- */
function loadNet(){
  if(q.get("net") === "mock"){ netData = netMock(); netErr = ""; netAt = Date.now(); return renderNet(); }
  if(location.protocol === "https:"){ netErr = "web"; return renderNet(); }
  if(netLoading) return; netLoading = true;
  const s = document.createElement("script"); let fin = false;
  const done = ok => {
    if(fin) return; fin = true; netLoading = false; clearInterval(t); s.remove();
    if(!ok) netErr = "off";
    if(page === 1 && right === "net") renderNet();
  };
  window.sietData = j => { netData = j; netErr = ""; netAt = Date.now(); done(true); };
  const t0 = Date.now(), t = setInterval(() => { if(Date.now() - t0 > 15000) done(false); }, 1000);
  s.onerror = () => done(false);
  s.onload = () => setTimeout(() => done(!!netData && Date.now() - netAt < 20000), 50);
  s.src = NET_URL + "?t=" + Date.now();
  document.body.appendChild(s);
}

/* ---------- kreslenie ---------- */
const NET_COL = {ok:"#6f8a3e", mid:"#c98a1e", bad:"#b9432a", none:"#9b8466"};
const netPos = ms => Math.max(0, Math.min(1, Math.log(Math.max(ms, 3)/3) / Math.log(600/3)));   // 3 ms … 600 ms, logaritmicky
function netGauge(t, st){
  const W = 360, H = 196, cx = 180, cy = 172, R = 146;
  const pt = (p, r) => { const a = Math.PI * (1 - p); return [cx + r*Math.cos(a), cy - r*Math.sin(a)]; };
  const arc = (p0, p1, r) => { const [x0,y0] = pt(p0, r), [x1,y1] = pt(p1, r); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
  let s = `<svg viewBox="0 0 ${W} ${H}" class="nGauge">`;
  s += `<path d="${arc(0, netPos(40), R)}" stroke="${NET_COL.ok}" stroke-width="12" fill="none" opacity=".75"/>`;
  s += `<path d="${arc(netPos(40), netPos(100), R)}" stroke="${NET_COL.mid}" stroke-width="12" fill="none" opacity=".8"/>`;
  s += `<path d="${arc(netPos(100), 1, R)}" stroke="${NET_COL.bad}" stroke-width="12" fill="none" opacity=".8"/>`;
  [5, 10, 20, 50, 100, 200, 500].forEach(v => {
    const p = netPos(v), [x0,y0] = pt(p, R - 10), [x1,y1] = pt(p, R - 22), [xl,yl] = pt(p, R - 40);
    s += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="var(--ink-soft)" stroke-width="2"/>`;
    s += `<text x="${xl.toFixed(1)}" y="${(yl + 5).toFixed(1)}" text-anchor="middle" class="nTick">${v}</text>`;
  });
  s += `<text x="${cx}" y="${cy - 52}" text-anchor="middle" class="nUnit">ms</text>`;
  if(t && st.k !== "none" && t.i != null){
    const [nx, ny] = pt(netPos(t.i), R - 8);
    s += `<line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="var(--needle)" stroke-width="4" stroke-linecap="round"/>`;
  }
  s += `<circle cx="${cx}" cy="${cy}" r="11" fill="var(--brass)" stroke="var(--brass-lo)" stroke-width="2"/></svg>`;
  return s;
}
function netDayChart(d){
  const W = 520, H = 236, L = 34, Rr = 8, T = 10, B = 26, n = 288, bw = (W - L - Rr) / n;   // 5-minútové stĺpiky
  const yv = v => T + (H - T - B) * (1 - Math.sqrt(Math.min(v, 300) / 300));
  let s = `<svg viewBox="0 0 ${W} ${H}" class="nChart" preserveAspectRatio="none">`;
  [10, 50, 100, 300].forEach(v => s += `<line x1="${L}" x2="${W - Rr}" y1="${yv(v).toFixed(1)}" y2="${yv(v).toFixed(1)}" stroke="var(--tan)" stroke-width="1" opacity="${v === 100 ? .7 : .35}" ${v === 100 ? 'stroke-dasharray="4 4"' : ""}/><text x="${L - 6}" y="${(yv(v) + 4).toFixed(1)}" text-anchor="end" class="nAx">${v}</text>`);
  const st = new Date(d.start);
  for(let b = 0; b < n; b++){
    let mx = null, ls = null;
    for(let k = b*5; k < b*5 + 5; k++){
      const v = d.ser.i[k], l = d.ser.s[k];
      if(v != null && (mx == null || v > mx)) mx = v;
      if(l != null && (ls == null || l > ls)) ls = l;
    }
    if(mx == null && ls == null) continue;
    const x = L + b*bw, bad = netZla(mx, ls), out = (ls ?? 0) >= 50;
    const y = out ? T : yv(mx ?? 300);
    const c = out || bad ? NET_COL.bad : (mx >= 40 ? NET_COL.mid : NET_COL.ok);
    s += `<rect x="${x.toFixed(2)}" y="${y.toFixed(1)}" width="${Math.max(bw - .3, .8).toFixed(2)}" height="${(H - B - y).toFixed(1)}" fill="${c}" opacity="${bad ? 1 : .8}"/>`;
  }
  // hodiny na osi x (každé 3 h)
  for(let k = 0; k < 1440; k++){
    const t = new Date(st.getTime() + k*60000);
    if(t.getMinutes() === 0 && t.getHours() % 3 === 0){
      const x = L + (k/5)*bw;
      s += `<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${H - B}" y2="${H - B + 5}" stroke="var(--ink-soft)"/><text x="${x.toFixed(1)}" y="${H - 6}" text-anchor="middle" class="nAx">${t.getHours()}:00</text>`;
    }
  }
  s += `<line x1="${L}" x2="${W - Rr}" y1="${H - B}" y2="${H - B}" stroke="var(--ink-soft)" stroke-width="1.2"/></svg>`;
  return s;
}
const DNI_KR = ["ne","po","ut","st","št","pi","so"];
function netWeek(d){
  const dnes = new Date(d.gen);
  let s = `<div class="nGrid"><div></div>`;
  for(let h = 0; h < 24; h++) s += `<div class="nH">${h % 3 === 0 ? h : ""}</div>`;
  for(let r = 0; r < 7; r++){
    const dd = new Date(dnes.getFullYear(), dnes.getMonth(), dnes.getDate() - r);
    s += `<div class="nD">${r === 0 ? "dnes" : r === 1 ? "včera" : DNI_KR[dd.getDay()] + " " + dd.getDate() + "."}</div>`;
    for(let h = 0; h < 24; h++){
      const z = d.tyz[r][h], m = d.mer[r][h];
      const cls = !m ? "e" : z >= 10 ? "c3" : z >= 3 ? "c2" : z >= 1 ? "c1" : "c0";
      s += `<div class="nC ${cls}">${z >= 3 ? z : ""}</div>`;
    }
  }
  return s + `</div>`;
}
const netF = v => v == null ? "–" : v >= 100 ? Math.round(v) : (Math.round(v*10)/10).toString().replace(".", ",");
function netSpeed(d){
  const r = d.rych || [], p = r[r.length - 1];
  if(!p) return `<div class="nNone"><b>Prvé meranie v noci o 3:00</b>Rýchlosť sa meria raz denne, keď nikto nepozerá – test na pár sekúnd vyťaží linku naplno.</div>`;
  const zl = Math.max(p.pd ?? 0, p.ph ?? 0);
  const koment = zl >= 300 ? "Pri plnom vyťažení linka citeľne zamŕza – preto sa pri sťahovaní spomalí všetko naraz."
    : zl >= 100 ? "Pri plnom vyťažení sa odozva zhorší, bežne to ešte nevadí." : "Aj pri plnom vyťažení drží linka nízku odozvu.";
  const mx = Math.max(...r.map(x => Math.max(x.dole ?? 0, x.hore ?? 0)), 1);
  const sp = r.length > 1 ? `<svg viewBox="0 0 280 60" class="nSpark" preserveAspectRatio="none">${["dole","hore"].map((k, i) => `<polyline fill="none" stroke="${i ? "var(--tan)" : "var(--cognac)"}" stroke-width="2.4" points="${r.map((x, j) => `${(j/(r.length - 1)*276 + 2).toFixed(1)},${(56 - (x[k] ?? 0)/mx*50).toFixed(1)}`).join(" ")}"/>`).join("")}</svg><div class="nSpL">posledných ${r.length} nocí</div>` : "";
  return `<div class="nBig"><div><b>${netF(p.dole)}</b><span>↓ Mbit/s sťahovanie</span></div><div><b>${netF(p.hore)}</b><span>↑ Mbit/s odosielanie</span></div></div>
    ${sp}
    <div class="nLoad"><div class="nLH">Odozva pri plnom vyťažení</div>
      <div class="nLR"><span>v kľude</span><b>${netF(p.klud)} ms</b></div>
      <div class="nLR"><span>pri sťahovaní</span><b class="${(p.pd ?? 0) >= 100 ? "w" : ""}">${netF(p.pd)} ms</b></div>
      <div class="nLR"><span>pri odosielaní</span><b class="${(p.ph ?? 0) >= 100 ? "w" : ""}">${netF(p.ph)} ms</b></div>
      <div class="nLK">${koment}</div></div>`;
}
const NET_CLK = `<button id="nClk" class="rbtn" aria-label="Späť na hodiny"><div class="knob"><svg viewBox="0 0 56 56">
  <circle cx="28" cy="28" r="21" fill="#fbf3df" stroke="#a2694a" stroke-width="3"/>
  <g stroke="#6d4430" stroke-width="2.4" stroke-linecap="round"><line x1="28" y1="10" x2="28" y2="14"/><line x1="46" y1="28" x2="42" y2="28"/><line x1="28" y1="46" x2="28" y2="42"/><line x1="10" y1="28" x2="14" y2="28"/></g>
  <line x1="28" y1="28" x2="28" y2="16.5" stroke="#2a1b11" stroke-width="3" stroke-linecap="round"/><line x1="28" y1="28" x2="36.5" y2="32.5" stroke="#2a1b11" stroke-width="3" stroke-linecap="round"/><circle cx="28" cy="28" r="2.6" fill="#c4452c"/>
</svg></div></button>`;
function renderNet(){
  const box = $("p5"); if(!box) return;
  if(!netData){
    const msg = netErr === "web" ? ["Len doma na rádiu", "Údaje z domáceho servera sú dostupné iba v domácej sieti."]
      : netErr === "off" ? ["Domáci server neodpovedá", "Skúsim to znova o minútu. Ak to trvá dlho, server je asi vypnutý alebo mimo Wi-Fi."]
      : ["Načítavam…", "Pýtam sa domáceho servera."];
    box.innerHTML = `<div class="cabinet net"><section id="nNow" class="dial" style="grid-column:1 / 4;grid-row:1 / 3">${NET_CLK}<div class="head"><span class="label">Internet</span></div><div class="nNone big"><b>${esc(msg[0])}</b>${esc(msg[1])}</div></section></div>`;
    return;
  }
  const d = netData, t = d.teraz, st = netStav(t);
  const zDnes = d.dnes.zle, zTyz = d.tyz.flat().reduce((a, b) => a + b, 0);
  box.innerHTML = `<div class="cabinet net">
    <section id="nNow" class="dial">
      <div class="head"><span class="label">Internet teraz</span><span class="sub">${t ? "o " + t.cas.slice(11,16) : ""}${netErr === "off" ? " · server neodpovedá" : ""}</span></div>
      ${netGauge(t, st)}
      <div class="nStat ${st.k}">${esc(st.t)}</div>
      <div class="nTxt">${esc(st.x)}</div>
      <div class="nRow"><div><b>${netF(t?.i)}</b><span>ms do internetu</span></div><div><b>${netF(t?.r)}</b><span>ms Wi-Fi servera</span></div><div><b>${netF(t?.is)}</b><span>% stratených</span></div></div>
    </section>
    <section id="nDay" class="dial">
      <div class="head"><span class="label">Posledných 24 hodín</span><span class="sub">${zDnes ? `dnes zamŕzalo ${zDnes} ${sk(zDnes, "minútu", "minúty", "minút")}` : "dnes bez zamŕzania"}</span></div>
      ${netDayChart(d)}
      <div class="nLeg"><i style="background:${NET_COL.ok}"></i>hladko <i style="background:${NET_COL.mid}"></i>pomalšie <i style="background:${NET_COL.bad}"></i>zamŕza · najhoršia odozva za 5 minút (ms)</div>
    </section>
    <section id="nSpd" class="dial">
      ${NET_CLK}
      <div class="head"><span class="label">Rýchlosť</span><span class="sub">${d.rych?.length ? d.rych[d.rych.length - 1].cas.slice(8,10).replace(/^0/, "") + ". " + d.rych[d.rych.length - 1].cas.slice(5,7).replace(/^0/, "") + ". " + d.rych[d.rych.length - 1].cas.slice(11,16).replace(/^0/, "") : ""}</span></div>
      ${netSpeed(d)}
    </section>
    <section id="nWeek" class="dial">
      <div class="head"><span class="label">Kedy zamŕzalo · týždeň</span><span class="sub">${zTyz ? `${zTyz} ${sk(zTyz, "zlá minúta", "zlé minúty", "zlých minút")} za 7 dní · číslo = minúty v danej hodine` : "za 7 dní ani jedna zlá minúta"}</span></div>
      ${netWeek(d)}
    </section>
  </div>`;
}

/* ---------- ukážkové dáta (?net=mock) ---------- */
function netMock(){
  const n = now(), start = new Date(n.getTime() - 1439*60000), ser = {r:[], i:[], s:[]};
  for(let k = 0; k < 1440; k++){
    const h = new Date(start.getTime() + k*60000).getHours(), vecer = h >= 19 && h <= 22;
    const spike = vecer && Math.random() < .08 ? 150 + Math.random()*900 : 0;
    ser.r.push(+(2 + Math.random()*4).toFixed(1));
    ser.i.push(+(8 + Math.random()*5 + (vecer ? Math.random()*30 : 0) + spike).toFixed(1));
    ser.s.push(spike > 600 ? 20 : 0);
  }
  ser.i[1300] = null; ser.s[1300] = 100;
  const tyz = [...Array(7)].map((_, r) => [...Array(24)].map((_, h) => r === 0 && h > n.getHours() ? 0 : h >= 19 && h <= 22 ? Math.floor(Math.random()*(r % 3 ? 6 : 16)) : Math.random() < .03 ? 1 : 0));
  const mer = [...Array(7)].map((_, r) => [...Array(24)].map((_, h) => r === 0 && h > n.getHours() ? 0 : 60));
  const rych = [...Array(9)].map((_, j) => ({cas: `2026-11-${pad(9 + j)} 03:00`, dole: 52 + Math.random()*12, hore: 48 + Math.random()*8, klud: 9 + Math.random()*3, pd: 90 + Math.random()*80, ph: 600 + Math.random()*500}));
  const iso = x => `${x.getFullYear()}-${pad(x.getMonth()+1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
  return {gen: iso(n) + ":00", start: iso(start), teraz: {cas: iso(n), r: 3.1, rs: 0, i: 23.4, imax: 41, is: 0}, ser, tyz, mer, rych, dnes: {min: n.getHours()*60, zle: 17}};
}

/* ---------- štýly ---------- */
document.head.insertAdjacentHTML("beforeend", `<style>
#p5{left:1280px;display:none;cursor:pointer}
.cabinet.net{grid-template-columns:400px minmax(0,1fr) 330px;grid-template-rows:minmax(0,1fr) 278px}
.net .dial{padding:16px 22px 14px;display:flex;flex-direction:column;min-width:0;min-height:0}
.net .head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex:none}
.net .head .label{white-space:nowrap;flex:none}
.net .sub{font-size:13px;min-width:0;color:var(--ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#nNow{grid-column:1;grid-row:1}
#nDay{grid-column:2;grid-row:1}
#nSpd{grid-column:3;grid-row:1 / 3}
#nWeek{grid-column:1 / 3;grid-row:2}
#nClk{right:16px;top:12px;width:70px}
#nClk .knob{width:56px;height:56px}
#nClk .knob svg{width:38px;height:38px}
#nSpd .head{padding-right:74px}
svg.nGauge{display:block;width:100%;max-width:330px;margin:4px auto 0}
.nTick{font:500 13px Jost,sans-serif;fill:var(--ink-soft)}
.nUnit{font:600 12px Jost,sans-serif;letter-spacing:.2em;fill:var(--ink-soft)}
.nStat{font-family:Fraunces,serif;font-weight:600;font-size:36px;line-height:1;text-align:center;margin-top:2px}
.nStat.ok{color:${NET_COL.ok}} .nStat.mid{color:${NET_COL.mid}} .nStat.bad{color:${NET_COL.bad}} .nStat.none{color:var(--ink-soft)}
.nTxt{font-size:15px;line-height:1.3;color:var(--ink-soft);text-align:center;margin-top:6px;min-height:40px}
.nRow{display:flex;margin-top:auto;padding-top:8px;border-top:1px solid rgba(160,120,60,.25)}
.nRow div{flex:1;text-align:center}
.nRow b{display:block;font-family:Fraunces,serif;font-weight:600;font-size:26px;line-height:1.1;color:var(--ink);font-feature-settings:"tnum" 1}
.nRow span{display:block;font-size:12px;color:var(--ink-soft);margin-top:2px}
svg.nChart{display:block;width:100%;flex:1;min-height:0;margin-top:10px}
.nAx{font:500 12px Jost,sans-serif;fill:var(--ink-soft)}
.nLeg{display:flex;align-items:center;gap:6px;font-size:12.5px;color:var(--ink-soft);margin-top:6px;white-space:nowrap}
.nLeg i{display:inline-block;width:11px;height:11px;border-radius:2px;margin-left:6px}
.nLeg i:first-child{margin-left:0}
.nGrid{display:grid;grid-template-columns:62px repeat(24,minmax(0,1fr));gap:3px;margin-top:10px;flex:1;grid-auto-rows:minmax(0,1fr);grid-template-rows:16px}
.nH{font:500 11.5px Jost,sans-serif;color:var(--ink-soft);text-align:left}
.nD{font:500 13.5px Jost,sans-serif;color:var(--ink);align-self:center;white-space:nowrap}
.nC{border-radius:4px;font:600 12px/1 Jost,sans-serif;color:#fff7e6;display:flex;align-items:center;justify-content:center}
.nC.e{box-shadow:inset 0 0 0 1px rgba(160,120,60,.25)}
.nC.c0{background:rgba(111,138,62,.28)}
.nC.c1{background:rgba(201,138,30,.55)}
.nC.c2{background:#c98a1e}
.nC.c3{background:#b9432a}
.nBig{display:flex;flex-direction:column;gap:10px;margin-top:12px}
.nBig b{font-family:Fraunces,serif;font-weight:600;font-size:52px;line-height:1;color:var(--ink);font-feature-settings:"tnum" 1}
.nBig span{display:block;font-size:14px;color:var(--ink-soft);margin-top:2px}
svg.nSpark{display:block;width:100%;height:56px;margin-top:14px}
.nSpL{font-size:12px;color:var(--ink-soft);text-align:right}
.nLoad{margin-top:auto;padding-top:10px;border-top:1px solid rgba(160,120,60,.25)}
.nLH{font:600 12px/1 Jost,sans-serif;letter-spacing:.18em;text-transform:uppercase;color:var(--cognac);margin-bottom:6px}
.nLR{display:flex;justify-content:space-between;font-size:15px;color:var(--ink-soft);padding:3px 0}
.nLR b{font-family:Fraunces,serif;font-weight:600;font-size:18px;color:var(--ink)}
.nLR b.w{color:${NET_COL.bad}}
.nLK{font-size:14px;line-height:1.3;color:var(--ink);margin-top:6px}
.nNone{margin:auto 0;font-size:16px;line-height:1.35;color:var(--ink-soft)}
.nNone b{display:block;font-family:Fraunces,serif;font-weight:600;font-size:22px;color:var(--cognac);margin-bottom:4px}
.nNone.big{text-align:center;font-size:20px}
.nNone.big b{font-size:40px}
/* tlačidlo Internet na obrazovke Energia – vedľa tlačidla Hodiny */
#netBtn{right:94px;top:12px;width:70px}
#netBtn .knob{width:58px;height:58px}
#netBtn .knob svg{width:40px;height:40px}
#eDay .head{padding-right:146px}
#eDay .head .label{white-space:nowrap;flex:none}
</style>`);

/* ---------- obrazovka + tlačidlo na Energii ---------- */
$("pages").insertAdjacentHTML("beforeend", `<div class="page" id="p5"></div>`);
$("eDay").insertAdjacentHTML("afterbegin", `<button id="netBtn" class="rbtn" aria-label="Internet"><div class="knob"><svg viewBox="0 0 56 56">
  <g fill="none" stroke="#a2694a" stroke-width="4.2" stroke-linecap="round">
    <path d="M9 24a27 27 0 0 1 38 0"/><path d="M15.5 31a18 18 0 0 1 25 0"/><path d="M22 38a9 9 0 0 1 12 0"/></g>
  <circle cx="28" cy="44.5" r="4.6" fill="#f0b43a" stroke="#a2694a" stroke-width="2"/>
</svg></div></button>`);

/* prepínanie: obal okolo goPage z index.html (pridáva obrazovku "net") */
const goPageNet0 = goPage;
goPage = function(i, which){
  goPageNet0(i, which);
  if(i === 1 && which){
    $("p5").style.display = which === "net" ? "block" : "none";
    if(which === "net"){ renderNet(); loadNet(); backAt = Date.now() + NET_BACK_MIN*60000; }
  }
};
$("netBtn").addEventListener("click", e => { e.stopPropagation(); goPage(1, "net"); });
$("p5").addEventListener("click", () => goPage(0));   // ťuk kdekoľvek (aj tlačidlo Hodiny) = späť
setInterval(() => { if(page === 1 && right === "net") loadNet(); }, 60000);
if(q.get("page") === "net") goPage(1, "net");
