/* =====================================================================
   🚦 DOPRAVA – Babkov ↔ Žilina. Dióda na hlavnej obrazovke (4. tlačidlo) + obrazovka „Doprava“.
   Dáta: domáci server každých 5 min (5–22 h) zistí v TomTome čas cesty, zdržania a nehody
   a uloží doprava.js (JSONP) + dlaždice mapy. Tablet chodí LEN na server, nie na internet.
   Dióda: zelená = plynulo, oranžová = zdržanie od 3 min, červená = od 10 min alebo uzavretá cesta / nehoda na trase.
   Mapa sa načíta až pri otvorení obrazovky.
   Používa pomocníkov z index.html: $, now, esc, q, goPage, page, right, backAt.
   Test: ?page=dop  (s ?dop=mock ukážkové dáta)
   ===================================================================== */
const DOP_SRV = (location.port === "8088" ? location.origin : "http://192.168.1.250:8088") + "/";
const DOP_BACK_MIN = 3;
const DOP_PRAH = {mid: 3, bad: 10};        // minúty zdržania
let dopD = null, dopErr = "", dopLoading = false, dopAt = 0;

function loadDop(){
  if(q.get("dop") === "mock"){ dopD = dopMock(); dopErr = ""; dopAt = Date.now(); return dopUpd(); }
  if(location.protocol === "https:"){ dopErr = "web"; return dopUpd(); }
  if(dopLoading) return; dopLoading = true;
  const s = document.createElement("script"); let fin = false;
  const done = ok => {
    if(fin) return; fin = true; dopLoading = false; clearInterval(t); s.remove();
    if(!ok) dopErr = "off";
    dopUpd();
  };
  window.dopravaData = j => { dopD = j; dopErr = ""; dopAt = Date.now(); done(true); };
  const t0 = Date.now(), t = setInterval(() => { if(Date.now() - t0 > 15000) done(false); }, 1000);
  s.onerror = () => done(false);
  s.onload = () => setTimeout(() => done(!!dopD && Date.now() - dopAt < 20000), 50);
  s.src = DOP_SRV + "doprava.js?t=" + Date.now();
  document.body.appendChild(s);
}
function dopUpd(){ dopLed(); if(page === 1 && right === "dop") renderDop(); }

/* ---------- vyhodnotenie ---------- */
const dopMin = s => Math.round((s || 0)/60);
const dopHM = s => s ? s.slice(11,16).replace(/^0/, "") : "";
function dopSmer(r){        // r = [najrýchlejšia, alternatíva]
  if(!r || !r[0]) return {k:"off"};
  const z = r[0].zdrz/60, uz = (r[0].useky || []).some(u => u.kat === "ROAD_CLOSURE");
  return {k: uz || z >= DOP_PRAH.bad ? "bad" : z >= DOP_PRAH.mid ? "mid" : "ok", z};
}
function dopStav(d){
  if(!d || d.chyba === "kluc") return {k:"off", t:"Čaká na nastavenie", x:"Na serveri ešte nie je kľúč TomTom."};
  if(!d.za) return {k:"off", t:"Bez údajov", x:"Server zatiaľ nemá žiadne údaje o doprave."};
  const st = now() - new Date(d.gen.replace(" ", "T"));
  if(d.noc) return {k:"off", t:"Noc", x:`Server sa pýta od 5:00. Posledné údaje z ${dopHM(d.gen)}.`, stale:true};
  if(st > 20*60000) return {k:"off", t:"Starý údaj", x:`Posledné údaje z ${dopHM(d.gen)}.`, stale:true};
  const a = dopSmer(d.za), b = dopSmer(d.dom);
  const nehoda = (d.obm || []).some(o => o.naTrase && (o.k === "N" || o.k === "U"));
  const r = {ok:0, mid:1, bad:2, off:-1};
  let k = r[a.k] >= r[b.k] ? a.k : b.k;
  if(nehoda && k !== "bad") k = "bad";
  return {k, t:{ok:"Plynulo", mid:"Zdržanie", bad:"Veľké zdržanie"}[k], x:""};
}

/* ---------- dióda na hlavnej obrazovke ---------- */
document.head.insertAdjacentHTML("beforeend", `<style>
#dopBtn .knob{position:relative}
.led{width:30px;height:30px;border-radius:50%;position:relative;transition:background .6s,box-shadow .6s;
  background:radial-gradient(circle at 38% 32%, #8a8170 0 14%, #4a443a 45%, #2b2620 100%);
  box-shadow:inset 0 -2px 4px rgba(0,0,0,.5), inset 0 2px 3px rgba(255,255,255,.15), 0 0 0 3px #6e5634, 0 0 0 4.5px #3a2a18}
.led::after{content:"";position:absolute;left:22%;top:14%;width:34%;height:24%;border-radius:50%;background:rgba(255,255,255,.35);filter:blur(1px)}
.led.ok{background:radial-gradient(circle at 38% 32%, #d6f0a0 0 10%, #79a53a 42%, #3d5e1c 100%);
  box-shadow:inset 0 -2px 4px rgba(0,0,0,.35), 0 0 8px 1px rgba(120,170,60,.35), 0 0 0 3px #6e5634, 0 0 0 4.5px #3a2a18}
.led.mid{background:radial-gradient(circle at 38% 32%, #ffe7a8 0 10%, #f0a030 42%, #9a5a10 100%);
  box-shadow:inset 0 -2px 4px rgba(0,0,0,.3), 0 0 12px 3px rgba(240,160,48,.55), 0 0 0 3px #6e5634, 0 0 0 4.5px #3a2a18}
.led.bad{background:radial-gradient(circle at 38% 32%, #ffc2a8 0 10%, #e8452a 42%, #8a1c0c 100%);
  box-shadow:inset 0 -2px 4px rgba(0,0,0,.3), 0 0 14px 4px rgba(232,69,42,.6), 0 0 0 3px #6e5634, 0 0 0 4.5px #3a2a18;
  animation:ledPulz 2.4s ease-in-out infinite}
@keyframes ledPulz{50%{box-shadow:inset 0 -2px 4px rgba(0,0,0,.3), 0 0 6px 1px rgba(232,69,42,.35), 0 0 0 3px #6e5634, 0 0 0 4.5px #3a2a18}}
body.lamp #dopBtn .knob{filter:none}
body.lamp .led.ok{filter:brightness(.75)}

#p7{left:1280px;display:none;cursor:pointer}
.cabinet.dop{grid-template-columns:400px minmax(0,1fr);grid-template-rows:minmax(0,1fr) minmax(0,1fr) 214px}
.dop .dial{padding:16px 22px 14px;display:flex;flex-direction:column;min-width:0;min-height:0}
.dop .head{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex:none}
.dop .head .label{white-space:nowrap;flex:none}
.dop .sub{font-size:13px;color:var(--ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#dMap{grid-column:2;grid-row:1 / 4;padding:0}
#dMap .head{position:absolute;left:0;right:0;top:0;z-index:3;padding:14px 20px 26px;background:linear-gradient(rgba(247,239,220,.95) 55%, rgba(247,239,220,0))}
#dClk{right:16px;top:auto;bottom:16px;width:58px;z-index:4} #dClk .knob{width:50px;height:50px} #dClk .knob svg{width:34px;height:34px}
.dMv{position:absolute;inset:0;overflow:hidden;background:#e9e0cb}
.dMv .tl{position:absolute;inset:0;transform-origin:0 0}
.dMv .tl img{position:absolute;width:256px;height:256px;filter:sepia(.35) saturate(.75) contrast(.95)}
body.lamp .dMv .tl img{filter:sepia(.6) brightness(.45) contrast(1.1)}
.dMv svg{position:absolute;inset:0;width:100%;height:100%}
.dR{fill:none;stroke-linecap:round;stroke-linejoin:round}
.dMk{font:700 13px Jost,sans-serif;text-anchor:middle;dominant-baseline:central;fill:#fff}
.dSm{flex:1;display:flex;flex-direction:column}
.dBig{display:flex;align-items:baseline;gap:10px;margin-top:6px}
.dBig b{font-family:Fraunces,serif;font-weight:600;font-size:64px;line-height:1;color:var(--ink);font-feature-settings:"tnum" 1}
.dBig small{font:400 20px Jost,sans-serif;color:var(--ink-soft)}
.dBdg{margin-left:auto;font:600 14px/1 Jost,sans-serif;padding:6px 11px;border-radius:12px;white-space:nowrap;align-self:center}
.dBdg.ok{color:var(--calm);background:rgba(95,113,52,.13)} .dBdg.mid{color:#a0620e;background:rgba(240,160,48,.16)}
.dBdg.bad{color:var(--go);background:rgba(181,57,42,.12)} .dBdg.off{color:var(--ink-soft);background:rgba(160,120,60,.12)}
.dX{font-size:14px;color:var(--ink-soft);margin-top:6px;line-height:1.35}
.dX b{color:var(--ink);font-weight:600}
svg.dSp{display:block;width:100%;flex:1;min-height:40px;max-height:90px;margin-top:auto}
.dSpL{display:flex;gap:14px;font-size:11.5px;color:var(--ink-soft);margin-top:2px}
.dSpL i{display:inline-block;width:12px;height:3px;margin-right:4px;vertical-align:middle}
.dObm{display:flex;flex-direction:column;gap:6px;margin-top:8px;overflow:hidden}
.dO{display:flex;gap:10px;align-items:flex-start;font-size:13.5px;line-height:1.25;color:var(--ink)}
.dO i{flex:none;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font:700 12px Jost,sans-serif;font-style:normal;color:#fff}
.dO span{display:block;font-size:12px;color:var(--ink-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dO div{min-width:0}
.dNone{margin:auto 0;font-size:16px;color:var(--ink-soft)}
</style>`);

const DOP_SVG_CLK = `<svg viewBox="0 0 56 56">
  <circle cx="28" cy="28" r="21" fill="#fbf3df" stroke="#a2694a" stroke-width="3"/>
  <g stroke="#6d4430" stroke-width="2.4" stroke-linecap="round"><line x1="28" y1="10" x2="28" y2="14"/><line x1="46" y1="28" x2="42" y2="28"/><line x1="28" y1="46" x2="28" y2="42"/><line x1="10" y1="28" x2="14" y2="28"/></g>
  <line x1="28" y1="28" x2="28" y2="16.5" stroke="#2a1b11" stroke-width="3" stroke-linecap="round"/><line x1="28" y1="28" x2="36.5" y2="32.5" stroke="#2a1b11" stroke-width="3" stroke-linecap="round"/><circle cx="28" cy="28" r="2.6" fill="#c4452c"/>
</svg>`;
$("sw").insertAdjacentHTML("beforeend", `<button id="dopBtn" class="rbtn" aria-label="Doprava do Žiliny"><div class="knob"><div class="led" id="dopLed"></div></div></button>`);
$("pages").insertAdjacentHTML("beforeend", `<div class="page" id="p7"></div>`);

function dopLed(){
  const st = dopStav(dopErr === "off" && !dopD ? null : dopD);
  const k = dopErr === "off" && Date.now() - dopAt > 20*60000 ? "off" : st.k;
  $("dopLed").className = "led " + (k === "off" ? "" : k);
}

/* ---------- obrazovka ---------- */
const DOP_COL = {ok:"#6f8a3e", mid:"#d98a1e", bad:"#c43a24", off:"#9b8466"};
const DOP_OBM_COL = {N:"#c43a24", U:"#7a2a2a", Z:"#d98a1e", P:"#8a5632", "!":"#6b5442"};

function dopKarta(id, nazov, r, d){
  if(!r || !r[0]) return `<section id="${id}" class="dial"><div class="head"><span class="label">${nazov}</span></div><div class="dNone">bez údajov</div></section>`;
  const a = r[0], sm = dopSmer(r), alt = r[1];
  const smer = id === "dZa" ? "za" : "dom";
  const slot = now().getHours()*4 + Math.floor(now().getMinutes()/15);
  const ob = ((d.obv || {})[smer] || []).find(x => x[0] === slot);
  const zd = Math.round(a.zdrz/60);
  const bdg = sm.k === "ok" ? "plynulo" : `+${zd} min zdržanie`;
  return `<section id="${id}" class="dial">
    <div class="head"><span class="label">${nazov}</span><span class="sub">${a.km} km · príchod ${a.prichod}</span></div>
    <div class="dSm">
      <div class="dBig"><b>${dopMin(a.s)}</b><small>min</small><span class="dBdg ${sm.k}">${bdg}</span></div>
      <div class="dX">${a.volno ? `bez premávky ${dopMin(a.volno)} min` : ""}${ob ? ` · obvykle o tomto čase <b>${Math.round(ob[1])} min</b>` : ""}${alt ? `<br>iná trasa ${dopMin(alt.s)} min (${alt.km} km)` : ""}</div>
      ${dopSpark(smer, d)}
    </div></section>`;
}
function dopSpark(smer, d){
  const dn = ((d.dnes || {})[smer] || []), ob = ((d.obv || {})[smer] || []);
  if(dn.length < 2 && ob.length < 2) return "";
  const W = 356, H = 70, x0 = 5*4, x1 = 22*4;
  const all = dn.concat(ob).map(p => p[1]), mx = Math.max(...all, 5)*1.15, mn = Math.max(0, Math.min(...all)*.8);
  const X = s => ((s - x0)/(x1 - x0)*(W - 4) + 2).toFixed(1), Y = v => (H - 3 - (v - mn)/(mx - mn)*(H - 8)).toFixed(1);
  const ln = p => p.filter(x => x[0] >= x0 && x[0] <= x1).map((x, i) => `${i ? "L" : "M"}${X(x[0])} ${Y(x[1])}`).join(" ");
  let ax = ""; for(let h = 6; h <= 21; h += 3) ax += `<text x="${X(h*4)}" y="${H}" font-size="10" fill="var(--ink-soft)" text-anchor="middle">${h}</text>`;
  const nowX = X(now().getHours()*4 + now().getMinutes()/15);
  return `<svg class="dSp" viewBox="0 0 ${W} ${H + 2}" preserveAspectRatio="none">
    <line x1="${nowX}" x2="${nowX}" y1="0" y2="${H - 10}" stroke="var(--needle)" stroke-width="1" opacity=".5"/>
    ${ob.length > 1 ? `<path d="${ln(ob)}" fill="none" stroke="var(--ink)" stroke-width="1.6" stroke-dasharray="4 4" opacity=".55"/>` : ""}
    ${dn.length > 1 ? `<path d="${ln(dn)}" fill="none" stroke="var(--cognac)" stroke-width="2.6" stroke-linejoin="round"/>` : ""}${ax}</svg>
    <div class="dSpL"><span><i style="background:var(--cognac)"></i>dnes</span><span><i style="border-top:2px dashed var(--ink);height:0;opacity:.6"></i>obvykle (rovnaký deň)</span></div>`;
}
function dopMapa(d){
  const W = 816, H = 740;      // približná veľkosť panelu (prepočíta sa po vykreslení)
  const sm = dopSmer(d.za).z >= dopSmer(d.dom).z ? "za" : "dom", r = d[sm] || [];
  const z = d.mapa ? d.mapa.z : 13, n = 256*Math.pow(2, z);
  const P0 = (la, lo) => { const s = Math.sin(la*Math.PI/180); return [(lo + 180)/360*n, (.5 - Math.log((1 + s)/(1 - s))/(4*Math.PI))*n]; };
  // počiatok = ľavý horný roh trasy (inak sú súradnice v miliónoch px a prehliadač ich zaokrúhli)
  const p0 = [].concat(...r.slice(0, 1).map(x => x.body), [d.domov, d.ciel]).map(b => P0(b[0], b[1]));
  const ox = Math.floor(Math.min(...p0.map(p => p[0]))), oy = Math.floor(Math.min(...p0.map(p => p[1])));
  const P = (la, lo) => { const p = P0(la, lo); return [p[0] - ox, p[1] - oy]; };
  const pts = p0.map(p => [p[0] - ox, p[1] - oy]);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
  return {sm, z, P, ox, oy, bx0, bx1, by0, by1, r, W, H};
}
function dopMapaHtml(d){
  const m = dopMapa(d), {P, r, z, ox, oy} = m;
  let tiles = "";
  if(d.mapa) for(let x = d.mapa.x[0]; x <= d.mapa.x[1]; x++) for(let y = d.mapa.y[0]; y <= d.mapa.y[1]; y++)
    tiles += `<img src="${DOP_SRV}mapa/${z}_${x}_${y}.png" style="left:${x*256 - ox}px;top:${y*256 - oy}px" onerror="this.remove()">`;
  const cesta = (body, cls, w, col, dash) => `<path class="dR" d="${body.map((b, i) => { const p = P(b[0], b[1]); return `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`; }).join(" ")}" stroke="${col}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`;
  let svg = "";
  if(r[1]) svg += cesta(r[1].body, "", 5, "rgba(90,70,50,.55)", "2 9");
  if(r[0]){
    svg += cesta(r[0].body, "", 11, "rgba(255,255,255,.85)") + cesta(r[0].body, "", 6.5, DOP_COL.ok);
    // m: 1 malé, 2 stredné, 3 veľké zdržanie, 4 = neurčené (TomTom tak značí práce na ceste bez zdržania)
    (r[0].useky || []).forEach(u => { if(u.do <= u.od) return;
      const uz = u.kat === "ROAD_CLOSURE", prace = !uz && (u.m === 4 || u.kat === "ROAD_WORK") && !u.s;
      svg += prace ? cesta(r[0].body.slice(u.od, u.do + 1), "", 7, "#8a5632", "3 5")
                   : cesta(r[0].body.slice(u.od, u.do + 1), "", 7, uz || u.m >= 3 ? DOP_COL.bad : u.m >= 2 ? DOP_COL.mid : "#c9a43a"); });
  }
  const pin = (b, t, col) => { const p = P(b[0], b[1]); return `<circle cx="${p[0]}" cy="${p[1]}" r="15" fill="${col}" stroke="#fff" stroke-width="3"/><text class="dMk" x="${p[0]}" y="${p[1]}">${t}</text>`; };
  (d.obm || []).forEach((o, i) => { const p = P(o.lat, o.lon);
    svg += `<circle cx="${p[0]}" cy="${p[1]}" r="${o.naTrase ? 13 : 10}" fill="${DOP_OBM_COL[o.k] || "#6b5442"}" stroke="#fff" stroke-width="2.5" opacity="${o.naTrase ? 1 : .75}"/><text class="dMk" x="${p[0]}" y="${p[1]}" style="font-size:${o.naTrase ? 13 : 11}px">${i + 1}</text>`; });
  svg += pin(d.domov, "⌂", "#6d4430") + pin(d.ciel, "Ž", "#6d4430");
  return {m, html: `<div class="dMv"><div class="tl" id="dTl">${tiles}<svg id="dSvg" style="overflow:visible;width:1px;height:1px">${svg}</svg></div></div>`};
}
function dopUmiestni(m){      // mapu posunúť a zväčšiť tak, aby trasa sedela v paneli
  const box = $("dMap"), tl = $("dTl"); if(!box || !tl) return;
  const W = box.clientWidth, H = box.clientHeight, top = 60, pad = 50;
  const bw = m.bx1 - m.bx0, bh = m.by1 - m.by0;
  const s = Math.min(1.25, (W - 2*pad)/bw, (H - top - 2*pad)/bh);
  const tx = W/2 - (m.bx0 + bw/2)*s, ty = top + (H - top)/2 - (m.by0 + bh/2)*s;
  tl.style.transform = `translate(${tx.toFixed(1)}px,${ty.toFixed(1)}px) scale(${s.toFixed(4)})`;
  tl.querySelectorAll("circle,text").forEach(c => { if(c.tagName === "circle" && !c.dataset.r){ c.dataset.r = c.getAttribute("r"); } });
  // značky a čiary nech majú stálu veľkosť bez ohľadu na zväčšenie
  tl.querySelectorAll("circle").forEach(c => { c.setAttribute("r", c.dataset.r/s); c.setAttribute("stroke-width", (+c.getAttribute("stroke-width") || 2.5)); });
  tl.querySelectorAll("circle,path,text").forEach(c => { c.style.vectorEffect = "non-scaling-stroke"; });
  tl.querySelectorAll("text").forEach(t => { const fs = parseFloat(t.style.fontSize) || 13; if(!t.dataset.fs) t.dataset.fs = fs; t.style.fontSize = (t.dataset.fs/s) + "px"; });
}
function dopObmHtml(d){
  const o = (d.obm || []);
  if(!o.length) return `<div class="dNone">Na trase ani v okolí nič nehlásia.</div>`;
  return `<div class="dObm">${o.slice(0, 4).map((x, i) => `<div class="dO"><i style="background:${DOP_OBM_COL[x.k] || "#6b5442"}">${i + 1}</i><div><b>${esc(x.t)}</b>${x.naTrase ? " · na trase" : ""}${x.s ? ` · +${dopMin(x.s)} min` : ""}<span>${esc([x.cesta, x.od && x.do ? `${x.od} → ${x.do}` : x.od || x.popis].filter(Boolean).join(" · "))}</span></div></div>`).join("")}${o.length > 4 ? `<div class="dX">a ďalšie ${o.length - 4} v okolí</div>` : ""}</div>`;
}
function renderDop(){
  const box = $("p7"); if(!box) return;
  const d = dopD, st = dopStav(d);
  if(!d || !d.za){
    const msg = dopErr === "web" ? ["Len doma na rádiu", "Doprava ide cez domáci server."] : dopErr === "off" && !d ? ["Server neodpovedá", "Domáci server je nedostupný."] : [st.t, st.x];
    box.innerHTML = `<div class="cabinet dop"><section class="dial" style="grid-column:1 / 3;grid-row:1 / 4"><button id="dClk" class="rbtn" aria-label="Späť na hodiny"><div class="knob">${DOP_SVG_CLK}</div></button><div class="head"><span class="label">Doprava</span></div><div class="nNone big"><b>${esc(msg[0])}</b>${esc(msg[1])}</div></section></div>`;
    return;
  }
  const mp = dopMapaHtml(d);
  const stx = d.noc || st.stale ? ` · ${st.t.toLowerCase()}` : d.chyba === "spojenie" ? ` · server bez spojenia od ${d.chybaKedy}` : "";
  box.innerHTML = `<div class="cabinet dop">
    ${dopKarta("dZa", "Do Žiliny", d.za, d)}
    ${dopKarta("dDom", "Domov do Babkova", d.dom, d)}
    <section id="dOb" class="dial"><div class="head"><span class="label">Prekážky</span><span class="sub">TomTom · ${dopHM(d.gen)}${stx}</span></div>${dopObmHtml(d)}</section>
    <section id="dMap" class="dial"><div class="head"><span class="label">Mapa · ${mp.m.sm === "za" ? "do Žiliny" : "domov"}</span><span class="sub"><b style="color:${DOP_COL[st.k]}">● ${esc(st.t)}</b> · farba trasy = premávka</span></div>
      ${mp.html}<button id="dClk" class="rbtn" aria-label="Späť na hodiny"><div class="knob">${DOP_SVG_CLK}</div></button></section>
  </div>`;
  requestAnimationFrame(() => dopUmiestni(mp.m));
}

/* ---------- ukážkové údaje (?dop=mock) ---------- */
function dopMock(){
  const dom = [CONFIG.lat, CONFIG.lon], ciel = [49.195838, 18.737431];
  const body = []; for(let i = 0; i <= 40; i++){ const t = i/40; body.push([dom[0] + (ciel[0] - dom[0])*t + Math.sin(t*Math.PI)*.012, dom[1] + (ciel[1] - dom[1])*Math.pow(t, .9)]); }
  const alt = body.map((b, i) => [b[0] - Math.sin(i/40*Math.PI)*.02, b[1]]);
  const g = new Date(now().getTime() - 2*60000), gs = `${g.getFullYear()}-${String(g.getMonth()+1).padStart(2,"0")}-${String(g.getDate()).padStart(2,"0")} ${String(g.getHours()).padStart(2,"0")}:${String(g.getMinutes()).padStart(2,"0")}`;
  const ser = (b, a) => { const o = []; for(let s = 20; s <= now().getHours()*4 + 2; s++) o.push([s, b + a*Math.max(0, Math.sin((s - 24)/12*Math.PI)) + (s % 3)*.4]); return o; };
  const obv = (b, a) => { const o = []; for(let s = 20; s <= 88; s++) o.push([s, b + a*Math.max(0, Math.sin((s - 24)/12*Math.PI))]); return o; };
  return {gen: gs, domov: dom, ciel, mapa: null,
    za: [{s: 19*60, zdrz: 6*60, volno: 12*60, km: 10.8, prichod: "7:52", body, useky: [{od: 22, do: 30, m: 2, kat: "JAM", s: 300}]},
         {s: 21*60, zdrz: 60, volno: 15*60, km: 12.4, prichod: "7:54", body: alt, useky: []}],
    dom: [{s: 14*60, zdrz: 60, volno: 12*60, km: 10.9, prichod: "7:47", body: body.slice().reverse(), useky: []}],
    obm: [{k: "N", t: "Nehoda", lat: 49.184, lon: 18.712, naTrase: true, m: 3, s: 360, cesta: "I/64", od: "Lietavská Lúčka", do: "Žilina"},
          {k: "P", t: "Práce na ceste", lat: 49.172, lon: 18.68, naTrase: false, m: 1, s: 0, cesta: "III/2085", od: "Babkov", do: ""}],
    dnes: {za: ser(13, 8), dom: ser(12, 3)}, obv: {za: obv(13, 6), dom: obv(12, 4)}};
}

/* ---------- prepojenie ---------- */
const goPageDop0 = goPage;
goPage = function(i, which){
  goPageDop0(i, which);
  if(i === 1 && which){
    $("p7").style.display = which === "dop" ? "block" : "none";
    if(which === "dop"){ renderDop(); loadDop(); backAt = Date.now() + DOP_BACK_MIN*60000; }
  }
};
$("dopBtn").addEventListener("click", e => { e.stopPropagation(); goPage(1, "dop"); });
$("p7").addEventListener("click", () => goPage(0));
loadDop();
setInterval(loadDop, 5*60000);
if(q.get("page") === "dop") goPage(1, "dop");
