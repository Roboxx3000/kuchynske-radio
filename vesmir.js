/* =====================================================================
   🌍 VESMÍR – Zem a jej okolie v reálnom čase (obrazovka #p11, tlačidlo s glóbusom na hlavnej).
   Pohľad z vesmíru nad Babkovom: kamera stojí nad naším poludníkom, 25° nad rovinou ekliptiky,
     takže Babkov je vždy na viditeľnej strane; deň/noc, Mesiac a smer k planétam sú skutočné (teraz).
   Všetko sa počíta lokálne (bez internetu):
     Slnko – nízkopresný vzorec (Astronomical Almanac, ~0,01°), Mesiac – hlavné členy (~0,3°),
     planéty – Keplerove elementy JPL (Standish, platné 1800–2050, ~0,1°), rotácia Zeme – GMST.
   Kp index polárnej žiary – NOAA SWPC (CORS povolený, ide aj na verejnom webe). ISS – dáta z obloha.js.
   Mierka: vzdialenosti sú zmenšené (Mesiac 2,45 polomeru Zeme namiesto 60); prepínač „Skutočná mierka“.
   Prekresľuje sa raz za minútu (Zem sa za minútu otočí o 0,25°) – tablet to zvládne.
   Test: ?page=ves  (&t=2026-12-24T20:00 = iný čas)
   ===================================================================== */
const VES_BACK_MIN = 5;
const VR = Math.PI / 180;
const VES_ELEV = 25;                         // kamera nad rovinou ekliptiky (°)
const VES_MM_PX = 0.170;                     // Oscal Pad 60: 10,1" 1280×800 ≈ 0,17 mm na bod
let vesSkut = false, vesKp = null, vesKpAt = 0, vesHviezdy = null, vesT0 = null, vesMin = -1;
{ const t = q.get("t"); if(t && !isNaN(Date.parse(t))) vesT0 = Date.parse(t) / 1000 - Date.now() / 1000; }
const vesTeraz = () => Date.now() / 1000 + (vesT0 || 0);

/* ---------- astronómia ---------- */
const n360 = x => ((x % 360) + 360) % 360;
const vesJD = t => t / 86400 + 2440587.5;
const vesTc = t => (vesJD(t) - 2451545) / 36525;
const vesEps = t => 23.439291 - 0.0130042 * vesTc(t);
const vesGmst = t => n360(280.46061837 + 360.98564736629 * (vesJD(t) - 2451545));
function vesSlnko(t){                        // zdanlivá ekliptikálna dĺžka (° dátumu) + vzdialenosť (AU)
  const T = vesTc(t), L0 = 280.46646 + 36000.76983*T, M = (357.52911 + 35999.05029*T) * VR;
  const C = (1.914602 - 0.004817*T)*Math.sin(M) + (0.019993 - 0.000101*T)*Math.sin(2*M) + 0.000289*Math.sin(3*M);
  const e = 0.016708634 - 0.000042037*T, nu = M + C*VR;
  return {lam: n360(L0 + C - 0.00569), bet: 0, au: 1.000001018*(1 - e*e) / (1 + e*Math.cos(nu))};
}
function vesMesiac(t){
  const T = vesTc(t), s = (a, b) => Math.sin((a + b*T) * VR), c = (a, b) => Math.cos((a + b*T) * VR);
  const lam = 218.32 + 481267.881*T + 6.29*s(135.0, 477198.87) - 1.27*s(259.3, -413335.36) + 0.66*s(235.7, 890534.22)
            + 0.21*s(269.9, 954397.74) - 0.19*s(357.5, 35999.05) - 0.11*s(186.5, 966404.03);
  const bet = 5.13*s(93.3, 483202.02) + 0.28*s(228.2, 960400.89) - 0.28*s(318.3, 6003.15) - 0.17*s(217.6, -407332.21);
  const par = 0.9508 + 0.0518*c(135.0, 477198.87) + 0.0095*c(259.3, -413335.36) + 0.0078*c(235.7, 890534.22) + 0.0028*c(269.9, 954397.74);
  return {lam: n360(lam), bet, km: 6378.14 / Math.sin(par * VR), par};
}
/* JPL: a, e, I, L, ϖ, Ω (J2000) a ich zmeny za storočie */
const VES_EL = {
  Zem:     [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0,  0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
  Merkúr:  [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593,  0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
  Venuša:  [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255,  0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418],
  Mars:    [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891,  0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
  Jupiter: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909,  -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
  Saturn:  [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448,  -0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  Urán:    [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503,  -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
  Neptún:  [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574,  0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]
};
const VES_PL = [  // názov, farba, polomer bodky, voľným okom
  ["Merkúr", "#c9c0b0", 3, true], ["Venuša", "#fbf0cc", 5, true], ["Mars", "#e8794a", 4, true],
  ["Jupiter", "#ecd3a8", 6, true], ["Saturn", "#e9d796", 5, true], ["Urán", "#a5dde4", 3, false], ["Neptún", "#7f9cf2", 3, false]];
function vesHelio(el, T){
  const a = el[0] + el[6]*T, e = el[1] + el[7]*T, I = (el[2] + el[8]*T) * VR, L = el[3] + el[9]*T, w = el[4] + el[10]*T, O = el[5] + el[11]*T;
  const om = (w - O) * VR, Mr = (n360(L - w + 180) - 180) * VR;
  let E = Mr + e*Math.sin(Mr);
  for(let k = 0; k < 6; k++) E -= (E - e*Math.sin(E) - Mr) / (1 - e*Math.cos(E));
  const xp = a*(Math.cos(E) - e), yp = a*Math.sqrt(1 - e*e)*Math.sin(E);
  const cO = Math.cos(O*VR), sO = Math.sin(O*VR), co = Math.cos(om), so = Math.sin(om), cI = Math.cos(I), sI = Math.sin(I);
  return [(co*cO - so*sO*cI)*xp + (-so*cO - co*sO*cI)*yp, (co*sO + so*cO*cI)*xp + (-so*sO + co*cO*cI)*yp, so*sI*xp + co*sI*yp];
}
function vesPlaneta(n, t){                   // geocentricky, ekliptika dátumu
  const T = vesTc(t), p = vesHelio(VES_EL[n], T), z = vesHelio(VES_EL.Zem, T);
  const x = p[0] - z[0], y = p[1] - z[1], w = p[2] - z[2], au = Math.hypot(x, y, w);
  return {lam: n360(Math.atan2(y, x) / VR + 1.3969713*T), bet: Math.asin(w / au) / VR, au};
}
function vesAltAz(lam, bet, t){              // nad Babkovom → [výška, azimut od severu]
  const l = lam*VR, b = bet*VR, e = vesEps(t)*VR;
  const ra = Math.atan2(Math.sin(l)*Math.cos(e) - Math.tan(b)*Math.sin(e), Math.cos(l));
  const d = Math.asin(Math.sin(b)*Math.cos(e) + Math.cos(b)*Math.sin(e)*Math.sin(l));
  const H = (vesGmst(t) + OBL_DOM[1]) * VR - ra, f = OBL_DOM[0] * VR;
  const alt = Math.asin(Math.sin(f)*Math.sin(d) + Math.cos(f)*Math.cos(d)*Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H)*Math.sin(f) - Math.tan(d)*Math.cos(f)) / VR + 180;
  return [alt / VR, n360(az)];
}
const vesSlAlt = t => { const s = vesSlnko(t); return vesAltAz(s.lam, 0, t)[0]; };
const vesMeAlt = t => { const m = vesMesiac(t); return vesAltAz(m.lam, m.bet, t)[0]; };   // geocentricky; východ pri +0,125° (paralaxa − refrakcia)
/* východ a západ v rámci dňa [t0, t0+24 h): krok 10 min + lineárne dopočítanie */
function vesVychZap(f, t0, h0){
  let v = null, z = null, a = f(t0) - h0;
  for(let t = t0 + 600; t <= t0 + 86400; t += 600){
    const b = f(t) - h0;
    if(a < 0 && b >= 0 && v == null) v = t - 600 + 600 * (-a) / (b - a);
    if(a >= 0 && b < 0 && z == null) z = t - 600 + 600 * a / (a - b);
    a = b;
  }
  return [v, z];
}
/* najbližší čas, keď g(t) prejde cez cieľ (uhly, ° mod 360) – krok + bisekcia */
function vesPrechod(g, ciel, t, krok, max){
  const d = t => n360(g(t) - ciel + 180) - 180;   // −180..180, rastie cez 0
  let a = d(t);
  for(let u = t + krok; u <= t + max; u += krok){
    const b = d(u);
    if(a < 0 && b >= 0 && b - a < 180){
      let lo = u - krok, hi = u;
      for(let k = 0; k < 30; k++){ const m = (lo + hi) / 2; if(d(m) < 0) lo = m; else hi = m; }
      return (lo + hi) / 2;
    }
    a = b;
  }
  return null;
}
const vesElong = t => { const m = vesMesiac(t), s = vesSlnko(t); return n360(m.lam - s.lam); };
function vesFaza(D){
  return D < 8 || D >= 352 ? "Nov" : D < 82 ? "Pribúdajúci kosák" : D < 98 ? "Prvá štvrť" : D < 172 ? "Pribúdajúci Mesiac" :
         D < 188 ? "Spln" : D < 262 ? "Ubúdajúci Mesiac" : D < 278 ? "Posledná štvrť" : "Ubúdajúci kosák";
}
const vesDat = t => { const d = new Date(t*1000); return d.getDate() + ". " + (d.getMonth() + 1) + "."; };
const vesDni = t => { const n = new Date(vesTeraz()*1000), d = new Date(t*1000);
  return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / 864e5); };
const vesOKolko = t => { const k = vesDni(t); return k === 0 ? "dnes" : k === 1 ? "zajtra" : `o ${k} ${sk(k, "deň", "dni", "dní")}`; };
const vesPolnoc = t => { const d = new Date(t*1000); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 1000; };
const vesMil = km => oblCis(km / 1e6, km < 1e9 ? 1 : 0).replace(/,0$/, "") + " mil. km";

/* meteorické roje – typické maximum (±1 deň podľa roka), ZHR = počet za hodinu pri ideálnej oblohe */
const VES_ROJE = [["Kvadrantidy",1,3,110],["Lyridy",4,22,18],["Eta Akvaridy",5,6,50],["Perzeidy",8,12,100],
  ["Orionidy",10,21,20],["Leonidy",11,17,15],["Geminidy",12,14,150],["Ursidy",12,22,10]];

/* mestá – nočné svetlá [lat, lon, mil. obyvateľov] */
const VES_MESTA = [[35.7,139.7,37],[28.6,77.2,32],[31.2,121.5,28],[23.8,90.4,23],[-23.5,-46.6,22],[19.4,-99.1,22],[30,31.2,21],[39.9,116.4,21],
  [19.1,72.9,21],[34.7,135.5,19],[29.6,106.5,17],[24.9,67,17],[41,29,16],[-4.3,15.3,16],[6.5,3.4,15],[-34.6,-58.4,15],[22.6,88.4,15],
  [14.6,121,14],[39.1,117.2,14],[23.1,113.3,14],[-22.9,-43.2,13],[31.5,74.3,13],[13,77.6,13],[22.5,114.1,13],[55.8,37.6,13],[13.1,80.3,11],
  [4.7,-74.1,11],[48.9,2.35,11],[-6.2,106.8,11],[-12,-77,11],[13.75,100.5,11],[17.4,78.5,10],[37.6,127,10],[35.2,136.9,9.5],[51.5,-0.1,9.5],
  [30.7,104.1,9.5],[35.7,51.4,9.4],[32.1,118.8,9],[10.8,106.7,9],[-8.8,13.2,9],[30.6,114.3,8.6],[34.3,108.9,8.5],[23,72.6,8.5],[3.1,101.7,8.4],
  [40.7,-74,19],[34.05,-118.25,12.5],[41.9,-87.6,8.9],[22.3,114.2,7.6],[30.3,120.2,7.6],[24.7,46.7,7.5],[33.3,44.4,7.5],[-33.45,-70.65,6.8],
  [21.2,72.8,7.5],[40.4,-3.7,6.7],[18.5,73.9,6.8],[29.8,-95.4,6.4],[32.8,-96.8,6.5],[43.65,-79.4,6.3],[-6.8,39.3,7],[25.8,-80.2,6.2],
  [-19.9,-43.9,6.1],[1.35,103.8,6],[40,-75.2,5.7],[33.75,-84.4,5.9],[33.6,130.4,5.5],[15.6,32.5,6],[41.4,2.2,5.6],[-26.2,28,6],[59.9,30.3,5.5],
  [38.9,-77,5.4],[5.35,-4,5.5],[31.2,29.9,5.4],[16.8,96.2,5.6],[20.7,-103.35,5.3],[39.9,32.9,5.3],[-33.9,151.2,5],[-37.8,145,5],[25.7,-100.3,5],
  [52.5,13.4,4.6],[-1.3,36.8,5],[41.9,12.5,4.3],[45.5,9.2,4.3],[37.98,23.7,3.6],[50.45,30.5,3],[52.2,21,3.1],[47.5,19.05,2.5],[48.2,16.4,2.4],
  [50.1,14.4,2.2],[44.4,26.1,2.2],[48.15,11.6,2.9],[53.55,10,2.7],[51.45,7,5],[50.85,4.35,2.6],[52.37,4.9,2.5],[53.5,-2.25,2.8],[38.7,-9.1,2.9],
  [59.3,18.1,2.4],[55.7,12.6,2.1],[59.9,10.75,1.6],[60.2,24.9,1.5],[48.15,17.1,0.7],[48.7,21.25,0.3],[50.06,19.94,1.5],[50.26,19.02,2.7],
  [44.8,20.5,1.7],[45.8,16,1.1],[53.9,27.55,2],[42.7,23.3,1.5],[45.76,4.84,2.3],[43.3,5.4,1.9],[40.85,14.27,3],[33.6,-7.6,4],[36.75,3.06,3],
  [36.8,10.2,2.5],[5.6,-0.2,2.6],[9,38.75,5],[-33.9,18.4,4.8],[32.1,34.8,4.2],[25.2,55.3,3.5],[41.3,69.25,2.9],[43.25,76.9,2],[55,82.9,1.6],
  [56.8,60.6,1.5],[55.8,49.1,1.3],[53.2,50.15,1.2],[48.7,44.5,1],[43.1,131.9,0.6],[52.3,104.3,0.6],[25,121.5,7],[35.1,129,3.4],[39,125.75,3],
  [21,105.85,8],[34.5,69.2,4.5],[-15.8,-47.9,4.7],[-12.97,-38.5,3.9],[-3.7,-38.5,4],[-8.05,-34.9,4],[-30,-51.2,4.3],[-25.4,-49.3,3.7],
  [10.5,-66.9,3],[-0.2,-78.5,2],[23.1,-82.4,2.1],[45.5,-73.6,4.3],[49.3,-123.1,2.6],[37.77,-122.4,6.5],[47.6,-122.3,4],[33.45,-112.1,4.9],
  [39.74,-105,3],[44.98,-93.27,3.6],[42.33,-83.05,4.3],[42.36,-71.06,4.9],[38.6,-90.2,2.8],[36.17,-115.14,2.3],[-31.95,115.86,2.1],
  [-27.47,153.03,2.6],[-36.85,174.76,1.7],[-34.93,138.6,1.4],[12,8.5,4],[14.7,-17.45,3.3],[-15.4,28.3,3],[-17.8,31.05,2.2],[21.5,39.2,4.7],
  [36.3,59.6,3.4],[32.65,51.67,2.2]];
const VES_SUCHE = new Set("DZ LY EG SD TD NE ML MR EH SA YE OM AE QA KW BH IQ JO SY IR AF TM UZ KZ MN NA BW IL PS DJ ER SO AU".split(" "));
const VES_LES = new Set("RU CA FI SE NO".split(" "));
const VES_PRALES = new Set("BR CD CG GA CM CF CO PE VE ID PG MY GY SR BO EC".split(" "));

/* ---------- geometria scény (jednotka = polomer Zeme, ekliptika dátumu) ---------- */
const vesVek = (lam, bet) => { const l = lam*VR, b = bet*VR; return [Math.cos(b)*Math.cos(l), Math.cos(b)*Math.sin(l), Math.sin(b)]; };
const vesDot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
function vesZemMat(t){                       // zemepisné súradnice → ekliptika (otočenie Zeme)
  const g = vesGmst(t) * VR, e = vesEps(t) * VR, cg = Math.cos(g), sg = Math.sin(g), ce = Math.cos(e), se = Math.sin(e);
  return (la, lo, r = 1) => {
    const p = la*VR, l = lo*VR, x0 = Math.cos(p)*Math.cos(l), y0 = Math.cos(p)*Math.sin(l), z = Math.sin(p);
    const x = cg*x0 - sg*y0, y = sg*x0 + cg*y0;
    return [x*r, (y*ce + z*se)*r, (-y*se + z*ce)*r];
  };
}
function vesKamera(t){
  const M = vesZemMat(t), b = M(OBL_DOM[0], OBL_DOM[1]), fi = Math.atan2(b[1], b[0]), e = VES_ELEV*VR;
  const C = [Math.cos(e)*Math.cos(fi), Math.cos(e)*Math.sin(fi), Math.sin(e)];
  let U = [-C[2]*C[0], -C[2]*C[1], 1 - C[2]*C[2]]; const n = Math.hypot(...U); U = U.map(x => x / n);
  const R = [U[1]*C[2] - U[2]*C[1], U[2]*C[0] - U[0]*C[2], U[0]*C[1] - U[1]*C[0]];   // U × C
  return {M, C, U, R};
}

/* ---------- kreslenie ---------- */
function vesHviezdyKresli(W, H, dpr){
  const c = document.createElement("canvas"); c.width = W*dpr; c.height = H*dpr;
  const x = c.getContext("2d"); x.scale(dpr, dpr);
  const g = x.createRadialGradient(W*0.5, H*0.5, 50, W*0.5, H*0.5, W*0.7);
  g.addColorStop(0, "#0b1424"); g.addColorStop(1, "#02040a"); x.fillStyle = g; x.fillRect(0, 0, W, H);
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for(let i = 0; i < 420; i++){
    const a = r(), v = r() * r();
    x.fillStyle = `rgba(${220 + (a*35|0)},${225 + (v*30|0)},255,${0.25 + v*0.7})`;
    x.beginPath(); x.arc(r()*W, r()*H, 0.4 + v*1.3, 0, 7); x.fill();
  }
  return c;
}
/* Zem: pevnina z obloha_svet.js, osvit po bodoch, svetlá miest v noci */
function vesZem(k, S, Rp, dpr, t){
  const D = Math.ceil(Rp*2 + 8), c = document.createElement("canvas"); c.width = D*dpr; c.height = D*dpr;
  const x = c.getContext("2d"); x.scale(dpr, dpr);
  const o = D / 2, pr = v => { let a = vesDot(v, k.R), b = vesDot(v, k.U); const h = vesDot(v, k.C);
    if(h < 0){ const n = Math.hypot(a, b) || 1; a /= n; b /= n; } return [o + a*Rp, o - b*Rp, h >= 0]; };
  x.save(); x.beginPath(); x.arc(o, o, Rp, 0, 7); x.clip();
  x.fillStyle = "#1e4c78"; x.fillRect(0, 0, D, D);
  const farby = {"#6c8a4b": new Path2D(), "#c8ac78": new Path2D(), "#55703f": new Path2D(), "#3f6d3a": new Path2D(), "#edf2f5": new Path2D()};
  oblSvetDec().forEach(p => {
    const q = p.r.map(([lo, la]) => pr(k.M(la, lo)));
    if(!q.some(z => z[2])) return;
    const f = p.k === "AQ" || p.k === "GL" ? "#edf2f5" : VES_SUCHE.has(p.k) ? "#c8ac78" : VES_LES.has(p.k) ? "#55703f" : VES_PRALES.has(p.k) ? "#3f6d3a" : "#6c8a4b";
    const P = farby[f]; q.forEach((z, i) => i ? P.lineTo(z[0], z[1]) : P.moveTo(z[0], z[1])); P.closePath();
  });
  x.lineJoin = "round";
  for(const f in farby){ x.fillStyle = f; x.fill(farby[f]); }
  x.strokeStyle = "rgba(25,35,20,.35)"; x.lineWidth = 0.6; for(const f in farby) x.stroke(farby[f]);
  // poludníky a rovnobežky – jemne
  x.strokeStyle = "rgba(220,235,255,.10)"; x.lineWidth = 0.7; x.beginPath();
  const ciara = body => { let pero = false; body.forEach(z => { if(!z[2]){ pero = false; return; } pero ? x.lineTo(z[0], z[1]) : x.moveTo(z[0], z[1]); pero = true; }); };
  for(let la = -60; la <= 60; la += 30){ const b = []; for(let lo = -180; lo <= 180; lo += 5) b.push(pr(k.M(la, lo))); ciara(b); }
  for(let lo = -180; lo < 180; lo += 30){ const b = []; for(let la = -90; la <= 90; la += 5) b.push(pr(k.M(la, lo))); ciara(b); }
  x.stroke();
  x.restore();
  // osvit: deň / súmrak / noc po bodoch (normála = a·R + b·U + c·C)
  // Tieň sa kreslí ako samostatná vrstva (bez spätného čítania plátna – getImageData vo WebView tabletu nefungoval)
  const sa = vesDot(S, k.R), sb = vesDot(S, k.U), sc = vesDot(S, k.C), N = Math.ceil(D*dpr), rp = Rp*dpr;
  const tc = document.createElement("canvas"); tc.width = tc.height = N;
  const tx = tc.getContext("2d"), img = tx.createImageData(N, N), px = img.data;
  for(let j = 0; j < N; j++){
    const yy = (N/2 - j - 0.5) / rp;
    for(let i = 0; i < N; i++){
      const xx = (i + 0.5 - N/2) / rp, r2 = xx*xx + yy*yy, p = (j*N + i) * 4;
      if(r2 > 1) continue;
      const zz = Math.sqrt(1 - r2), d = sa*xx + sb*yy + sc*zz;
      const den = d <= -0.1 ? 0 : d >= 0.06 ? 1 : (d + 0.1) / 0.16, sv = 0.09 + 0.91 * den * (0.45 + 0.55*Math.max(0, d)) * (0.78 + 0.22*zz);
      const sum = d > -0.1 && d < 0.05 ? (1 - Math.abs(d + 0.025) / 0.075) : 0;   // načervenalý súmrak
      const a = 1 - sv, w = Math.min(1, sum * 0.5);
      px[p] = 4 + 150*w; px[p+1] = 7 + 50*w; px[p+2] = 22 + 10*w;
      px[p+3] = 255 * Math.min(1, Math.max(a, w*0.45)) * Math.min(1, (1 - r2) * rp);
    }
  }
  tx.putImageData(img, 0, 0);
  x.drawImage(tc, 0, 0, D, D);
  // svetlá miest
  x.save(); x.globalCompositeOperation = "lighter";
  VES_MESTA.forEach(([la, lo, n]) => {
    const v = k.M(la, lo), h = vesDot(v, k.C), d = vesDot(v, S);
    if(h < 0.08 || d > -0.04) return;
    const z = pr(v), a = Math.min(1, (-d - 0.04) * 7) * (0.35 + 0.65*h), r = 1.2 + Math.sqrt(n) * 1.15;
    const g = x.createRadialGradient(z[0], z[1], 0, z[0], z[1], r);
    g.addColorStop(0, `rgba(255,214,140,${0.95*a})`); g.addColorStop(0.4, `rgba(255,170,80,${0.45*a})`); g.addColorStop(1, "rgba(255,150,60,0)");
    x.fillStyle = g; x.beginPath(); x.arc(z[0], z[1], r, 0, 7); x.fill();
  });
  x.restore();
  // atmosféra – na slnečnej strane jasnejšia
  const g = x.createRadialGradient(o + sa*Rp*0.25, o - sb*Rp*0.25, Rp*0.9, o, o, Rp + 4);
  g.addColorStop(0, "rgba(130,180,255,0)"); g.addColorStop(0.75, "rgba(130,180,255,.18)"); g.addColorStop(1, "rgba(130,180,255,0)");
  x.fillStyle = g; x.beginPath(); x.arc(o, o, Rp + 4, 0, 7); x.fill();
  return {c, D};
}
/* Mesiac: privrátená strana (moria) hľadí k Zemi, osvit od Slnka */
const VES_MORIA = [[33,-16,17],[28,17,10],[8,31,11],[17,59,7],[-8,51,9],[-21,-17,10],[15,-55,22],[56,0,7],[-15,34,5],[-24,-39,6],[13,4,4],[2,-6,5]];
function vesMesiacKresli(x, cx, cy, rm, S, k, mv){
  if(rm < 4){ x.fillStyle = "#e6e1d6"; x.beginPath(); x.arc(cx, cy, Math.max(1.6, rm), 0, 7); x.fill(); return; }
  const F = mv.map(z => -z), n0 = Math.hypot(...F); for(let i = 0; i < 3; i++) F[i] /= n0;
  let Nn = [0, 0, 1]; const fz = vesDot(Nn, F); Nn = Nn.map((z, i) => z - fz*F[i]); const nn = Math.hypot(...Nn); Nn = Nn.map(z => z / nn);
  const E = [Nn[1]*F[2] - Nn[2]*F[1], Nn[2]*F[0] - Nn[0]*F[2], Nn[0]*F[1] - Nn[1]*F[0]];
  const ax = [vesDot(k.R, Nn), vesDot(k.U, Nn), vesDot(k.C, Nn)], ae = [vesDot(k.R, E), vesDot(k.U, E), vesDot(k.C, E)], af = [vesDot(k.R, F), vesDot(k.U, F), vesDot(k.C, F)];
  const sa = vesDot(S, k.R), sb = vesDot(S, k.U), sc = vesDot(S, k.C), mo = VES_MORIA.map(([la, lo, r]) => [vesVek(lo, la), Math.cos(r*VR)]);
  const dpr = x.getTransform().a, N = Math.ceil(rm*2*dpr) + 2, c = document.createElement("canvas"); c.width = c.height = N;
  const cc = c.getContext("2d"), img = cc.createImageData(N, N), px = img.data, rp = rm*dpr;
  for(let j = 0; j < N; j++){
    const yy = (N/2 - j - 0.5) / rp;
    for(let i = 0; i < N; i++){
      const xx = (i + 0.5 - N/2) / rp, r2 = xx*xx + yy*yy; if(r2 > 1) continue;
      const zz = Math.sqrt(1 - r2), d = sa*xx + sb*yy + sc*zz;
      const v = [af[0]*xx + af[1]*yy + af[2]*zz, ae[0]*xx + ae[1]*yy + ae[2]*zz, ax[0]*xx + ax[1]*yy + ax[2]*zz];   // (k Zemi, východ, sever)
      let alb = 0.82;
      for(const [m, cr] of mo){ const q = v[0]*m[0] + v[1]*m[1] + v[2]*m[2]; if(q > cr){ alb -= 0.32 * Math.min(1, (q - cr) / (1 - cr) * 3); } }
      alb = Math.max(0.42, alb);
      const sv = Math.max(0, Math.min(1, (d + 0.03) / 0.08)) * (0.35 + 0.65*Math.max(0, d)) * alb + 0.045, p = (j*N + i) * 4;
      px[p] = 238*sv; px[p+1] = 232*sv; px[p+2] = 220*sv; px[p+3] = 255 * Math.min(1, (1 - r2) * rp);
    }
  }
  cc.putImageData(img, 0, 0);
  x.drawImage(c, cx - N/2/dpr, cy - N/2/dpr, N/dpr, N/dpr);
}

function vesKresli(){
  const cv = $("vCan"); if(!cv) return;
  const W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  if(!W || !H) return;
  if(cv.width !== Math.round(W*dpr)){ cv.width = Math.round(W*dpr); cv.height = Math.round(H*dpr); vesHviezdy = null; }
  const x = cv.getContext("2d"); x.setTransform(dpr, 0, 0, dpr, 0, 0);
  vesHviezdy = vesHviezdy || vesHviezdyKresli(W, H, dpr);
  x.drawImage(vesHviezdy, 0, 0, W, H);
  const t = vesTeraz(), k = vesKamera(t), sl = vesSlnko(t), S = vesVek(sl.lam, 0), me = vesMesiac(t);
  const Rp = vesSkut ? 9 : 142, ORB = vesSkut ? 1 / 6371 : 2.6 / 384400, RING = vesSkut ? 62 : 3.6, cx = W / 2, cy = H / 2 + (vesSkut ? 0 : 6);
  const pr = v => [cx + vesDot(v, k.R)*Rp, cy - vesDot(v, k.U)*Rp, vesDot(v, k.C)];
  x.font = "500 14px Jost,sans-serif"; x.textBaseline = "middle";
  const text = (s, X, Y, farba, zarov = "left", f = "500 14px Jost,sans-serif") => {
    x.font = f; x.textAlign = zarov; x.lineWidth = 3.5; x.strokeStyle = "rgba(2,5,12,.85)"; x.strokeText(s, X, Y); x.fillStyle = farba; x.fillText(s, X, Y);
  };
  // zverokruh (smer k Slnku a planétam)
  x.beginPath();
  for(let l = 0; l <= 360; l += 3){ const z = pr(vesVek(l, 0).map(c => c*RING)); l ? x.lineTo(z[0], z[1]) : x.moveTo(z[0], z[1]); }
  x.strokeStyle = "rgba(201,164,106,.28)"; x.lineWidth = 1; x.setLineDash([2, 5]); x.stroke(); x.setLineDash([]);
  // Slnko
  const sz = pr(S.map(c => c*RING));
  { const g = x.createRadialGradient(sz[0], sz[1], 0, sz[0], sz[1], 46);
    g.addColorStop(0, "rgba(255,246,214,1)"); g.addColorStop(0.18, "rgba(255,221,140,.95)"); g.addColorStop(0.45, "rgba(255,180,80,.25)"); g.addColorStop(1, "rgba(255,160,60,0)");
    x.fillStyle = g; x.beginPath(); x.arc(sz[0], sz[1], 46, 0, 7); x.fill();
    x.fillStyle = "#fff6d6"; x.beginPath(); x.arc(sz[0], sz[1], 10, 0, 7); x.fill();
    text("Slnko", sz[0], sz[1] + 26, "#ffe3a0", "center", "600 15px Jost,sans-serif");
    text(vesMil(sl.au * 149597870.7), sz[0], sz[1] + 43, "#cdb48a", "center", "500 13px Jost,sans-serif"); }
  // planéty
  VES_PL.forEach(([n, f, r, oko]) => {
    const p = vesPlaneta(n, t), z = pr(vesVek(p.lam, p.bet).map(c => c*RING));
    const blizkoSlnka = Math.hypot(z[0] - sz[0], z[1] - sz[1]) < 62;
    x.globalAlpha = oko ? 1 : 0.7;
    if(oko){ const g = x.createRadialGradient(z[0], z[1], 0, z[0], z[1], r*2.6); g.addColorStop(0, f); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.beginPath(); x.arc(z[0], z[1], r*2.6, 0, 7); x.fill(); }
    x.fillStyle = f; x.beginPath(); x.arc(z[0], z[1], r, 0, 7); x.fill();
    if(n === "Saturn"){ x.strokeStyle = f; x.lineWidth = 1.3; x.beginPath(); x.ellipse(z[0], z[1], r*2.1, r*0.75, -0.35, 0, 7); x.stroke(); }
    if(!blizkoSlnka){
      text(n, z[0] + r + 6, z[1] - 1, oko ? "#efe2c6" : "#a9b6c6", "left", oko ? "600 14px Jost,sans-serif" : "500 12px Jost,sans-serif");
      if(oko) text(vesMil(p.au * 149597870.7), z[0] + r + 6, z[1] + 14, "#9d8a6a", "left", "500 11px Jost,sans-serif");
    }
    x.globalAlpha = 1;
  });
  // dráha Mesiaca (skutočné polohy na najbližší mesiac)
  const mPos = tt => { const m = vesMesiac(tt); return vesVek(m.lam, m.bet).map(c => c * m.km * ORB); };
  const dr = []; for(let i = 0; i <= 72; i++) dr.push(pr(mPos(t + i * 27.32 * 86400 / 72)));
  const kresliDrahu = predna => {
    x.beginPath(); let pero = false;
    dr.forEach(z => { if((z[2] >= 0) !== predna){ pero = false; return; } pero ? x.lineTo(z[0], z[1]) : x.moveTo(z[0], z[1]); pero = true; });
    x.strokeStyle = predna ? "rgba(215,225,240,.5)" : "rgba(215,225,240,.25)"; x.lineWidth = 1.2; x.setLineDash([5, 6]); x.stroke(); x.setLineDash([]);
  };
  kresliDrahu(false);
  const mv = mPos(t), mz = pr(mv), rm = Math.max(vesSkut ? 2.5 : 0, 0.2727 * Rp);
  const mesiac = () => {
    vesMesiacKresli(x, mz[0], mz[1], rm, S, k, mv);
  };
  if(mz[2] < 0) mesiac();
  // Zem
  const zem = vesZem(k, S, Rp, dpr, t);
  x.drawImage(zem.c, cx - zem.D/2, cy - zem.D/2, zem.D, zem.D);
  // os Zeme
  if(!vesSkut){
    const P = k.M(90, 0);
    [[1, "S"], [-1, ""]].forEach(([s, lab]) => {
      const v = P.map(c => c*s), a = pr(v), b = pr(v.map(c => c*1.22)), dx = b[0] - cx, dy = b[1] - cy, L = Math.hypot(dx, dy);
      let z0 = null;
      if(a[2] >= 0) z0 = a; else if(L > Rp) z0 = [cx + dx/L*Rp, cy + dy/L*Rp];
      if(!z0) return;
      x.strokeStyle = "rgba(220,230,245,.55)"; x.lineWidth = 1.5; x.beginPath(); x.moveTo(z0[0], z0[1]); x.lineTo(b[0], b[1]); x.stroke();
      if(lab) text("sever", b[0], b[1] - 10, "#aebccc", "center", "500 12px Jost,sans-serif");
    });
  }
  // ISS – dráha na ďalších 92 min a poloha
  const i = typeof oblIss === "function" ? oblIss() : null, tt = Date.now() / 1000;
  if(i && i.stopa && !vesT0){
    const hr = 1 + ((i.teraz && i.teraz.h_km) || 420) / 6371;
    const body = i.stopa.filter(s => s[0] > tt - 60 && s[0] < tt + 92*60).map(s => pr(vesZemMat(s[0] + (t - tt))(s[1], s[2], hr)));
    const vid = z => z[2] >= 0 || Math.hypot(z[0] - cx, z[1] - cy) > Rp;
    x.beginPath(); let pero = false;
    body.forEach(z => { if(!vid(z)){ pero = false; return; } pero ? x.lineTo(z[0], z[1]) : x.moveTo(z[0], z[1]); pero = true; });
    x.strokeStyle = "rgba(255,210,122,.75)"; x.lineWidth = 1.4; x.setLineDash([3, 4]); x.stroke(); x.setLineDash([]);
    const c = oblIssTeraz(tt);
    if(c && c.la != null){
      const z = pr(k.M(c.la, c.lo, hr));
      if(vid(z)){
        x.fillStyle = "#ffd27a"; x.beginPath(); x.arc(z[0], z[1], 4, 0, 7); x.fill();
        x.strokeStyle = "#1b2a3a"; x.lineWidth = 1; x.stroke();
        text("ISS", z[0] + 8, z[1] - 8, "#ffd27a", "left", "700 13px Jost,sans-serif");
      }
    }
  }
  // Babkov
  { const z = pr(k.M(OBL_DOM[0], OBL_DOM[1]));
    if(z[2] > 0){
      x.fillStyle = "#c4452c"; x.strokeStyle = "#fff"; x.lineWidth = vesSkut ? 1 : 2;
      x.beginPath(); x.arc(z[0], z[1], vesSkut ? 2.5 : 5.5, 0, 7); x.fill(); x.stroke();
      if(!vesSkut) text("Babkov", z[0] + 10, z[1] - 1, "#ffffff", "left", "700 15px Jost,sans-serif");
    } }
  if(mz[2] >= 0) mesiac();
  { const dole = mz[1] > cy, y0 = dole ? mz[1] + rm + 15 : mz[1] - rm - 30;   // popis Mesiaca na stranu od Zeme
    text("Mesiac", mz[0], y0, "#efe2c6", "center", "600 15px Jost,sans-serif");
    text(oblCis(me.km, 0) + " km", mz[0], y0 + 16, "#cdb48a", "center", "500 13px Jost,sans-serif"); }
  // skutočná mierka – vysvetlivka
  if(vesSkut){
    const sm = 23455 * Rp * VES_MM_PX / 1000;
    text(`Skutočná mierka: Mesiac je od nás ${oblCis(me.km / 12742, 0)} Zemí za sebou.`, cx, H - 52, "#efe2c6", "center", "600 17px Jost,sans-serif");
    text(`Slnko by v tejto mierke bolo asi ${oblCis(sm, 0)} m od tabletu a veľké ako dvere (${oblCis(109 * 2 * Rp * VES_MM_PX / 10, 0)} cm).`, cx, H - 28, "#cdb48a", "center", "500 15px Jost,sans-serif");
  }
}

/* ---------- kartičky ---------- */
function vesKarty(){
  const t = vesTeraz(), d0 = vesPolnoc(t), me = vesMesiac(t), sl = vesSlnko(t);
  // Mesiac
  const D = n360(me.lam - sl.lam), cs = Math.cos(me.bet*VR) * Math.cos(D*VR), osv = Math.round((1 - cs) / 2 * 100);
  const spln = vesPrechod(vesElong, 180, t, 3*3600, 32*86400), nov = vesPrechod(vesElong, 0, t, 3*3600, 32*86400);
  const [mv, mz] = vesVychZap(vesMeAlt, d0, 0.125);
  const vzd = me.km < 370000 ? " · blízko Zeme" : me.km > 400000 ? " · ďaleko od Zeme" : "";
  const fazy = [[spln, "Spln"], [nov, "Nov"]].filter(z => z[0]).sort((a, b) => a[0] - b[0])
    .map(([tt, n]) => `${n} <b>${vesOKolko(tt)}</b> (${vesDat(tt)})`).join(" · ");
  $("vMes").innerHTML = `<div class="lab">Mesiac</div><div class="big">${vesFaza(D)}</div>
    <div>Osvetlený <b>${osv} %</b>${vzd}</div>
    <div>${mv ? `Vychádza <b>${oblHM(mv)}</b>` : "Dnes nevychádza"} · ${mz ? `zapadá <b>${oblHM(mz)}</b>` : "nezapadá"}</div>
    <div class="dim">${fazy}</div>`;
  // Slnko a ročné obdobia
  const [sv, sz] = vesVychZap(vesSlAlt, d0, -0.833), [sv1, sz1] = vesVychZap(vesSlAlt, d0 - 86400, -0.833);
  const dl = sv && sz ? (sz - sv) / 60 : null, dl1 = sv1 && sz1 ? (sz1 - sv1) / 60 : null, roz = dl != null && dl1 != null ? Math.round(dl - dl1) : null;
  const OBD = [[0, "Jarná rovnodennosť"], [90, "Letný slnovrat"], [180, "Jesenná rovnodennosť"], [270, "Zimný slnovrat"]];
  const ciel = OBD[(Math.floor(sl.lam / 90) + 1) % 4], tob = vesPrechod(tt => vesSlnko(tt).lam, ciel[0], t, 86400, 100*86400);
  $("vSln").innerHTML = `<div class="lab">Slnko nad Babkovom</div>
    <div class="big">${sv ? oblHM(sv) : "–"} <span class="sip">→</span> ${sz ? oblHM(sz) : "–"}</div>
    <div>Deň trvá <b>${dl != null ? Math.floor(dl/60) + " h " + Math.round(dl % 60) + " min" : "–"}</b>${roz ? ` <span class="dim">(${roz > 0 ? "+" : "−"}${Math.abs(roz)} min oproti včerajšku)</span>` : ""}</div>
    ${tob ? `<div>${ciel[1]} <b>${vesOKolko(tob)}</b> · ${vesDat(tob)} ${oblHM(tob)}</div>` : ""}
    <div class="dim">Zem je teraz ${vesMil(sl.au * 149597870.7)} od Slnka</div>`;
  // planéty v noci
  const [svD, szD] = [sv, sz], noc = t > (szD || 0) || (t < (svD || 0) && (svD || 0) - t > 5400);   // menej ako 1,5 h pred svitaním → už nasledujúca noc
  let od = noc ? t : szD || d0 + 61200, d1 = vesPolnoc(od + 43200);
  let doR = vesVychZap(vesSlAlt, t < (svD || 0) && noc ? d0 : d1, -0.833)[0] || od + 12*3600;
  const riadky = [];
  VES_PL.filter(p => p[3]).forEach(([n, f]) => {
    let a = null, b = null, top = null;
    for(let u = od; u <= doR; u += 600){
      if(vesSlAlt(u) > (n === "Merkúr" ? -4 : -7)) continue;
      const p = vesPlaneta(n, u), [h, az] = vesAltAz(p.lam, p.bet, u);
      if(h > (n === "Merkúr" ? 3 : 8)){ if(a == null) a = u; b = u; if(!top || h > top[0]) top = [h, az, u]; }
    }
    if(a == null) return;
    const celu = a - od < 3600 && doR - b < 3600;
    const kedy = celu ? "celú noc" : a - od < 3600 ? `večer do ${oblHM(b)}` : doR - b < 3600 ? `ráno od ${oblHM(a)}` : `${oblHM(a)} – ${oblHM(b)}`;
    riadky.push(`<div class="pl"><i style="background:${f}"></i><b>${n}</b><span>${kedy} · najvyššie ${oblHM(top[2])} ${OBL_LOK[oblStrana(top[1])]}</span></div>`);
  });
  $("vPla").innerHTML = `<div class="lab">${noc ? "Teraz a do rána uvidíš" : "Dnes v noci uvidíš"}</div>` +
    (riadky.length ? riadky.join("") : `<div class="dim">Žiadnu jasnú planétu – sú príliš blízko Slnka.</div>`);
  // ISS, roje, polárna žiara
  const r = [], dnes = new Date(t*1000);
  let roj = null;
  for(let y = dnes.getFullYear(); y <= dnes.getFullYear() + 1 && !roj; y++)
    for(const [n, m, d, z] of VES_ROJE){ const tt = new Date(y, m - 1, d, 22).getTime() / 1000; if(tt > t - 86400*1.2){ roj = [n, tt, z]; break; } }
  if(roj){
    const [n, tt, z] = roj, mm = vesMesiac(tt + 4*3600), ss = vesSlnko(tt + 4*3600), k = (1 - Math.cos(mm.bet*VR) * Math.cos((mm.lam - ss.lam)*VR)) / 2;
    const dd = vesDni(tt), kedy = dd <= 0 ? "dnes v noci" : dd === 1 ? "zajtra v noci" : `noc ${vesDat(tt)}/${new Date(tt*1000 + 86400000).getDate()}.`;
    r.push(`<div><span class="ic">☄</span><b>${n}</b> · ${kedy} · ${z >= 50 ? `až ${z} meteorov za hodinu` : `slabý roj (~${z}/h)`}${k > 0.5 ? " · ruší Mesiac" : ""}</div>`);
  }
  if(vesKp){
    const k = vesKp.max, slovo = k >= 8 ? "dobrá šanca, pozri na sever" : k >= 7 ? "šanca nízko nad severom" : k >= 5 ? "len na fotkách nízko nad severom" : "u nás nie";
    r.push(`<div><span class="ic">✦</span><b>Polárna žiara</b> · ${slovo} <span class="dim">(Kp do ${oblCis(k, 0)})</span></div>`);
  }
  const p = typeof oblDalsi === "function" && oblD ? oblDalsi(Date.now()/1000) : null;
  if(p) r.push(`<div><span class="ic">${OBL_SVG_ISS}</span><b>ISS</b> · ${oblDen(p.od)} ${oblHM(p.od)} od ${OBL_STRANA_TXT[p.z]} · ${p.max_el}°</div>`);
  else if(oblErr === "web") r.push(`<div class="dim"><span class="ic">${OBL_SVG_ISS}</span>ISS ukazuje len domáci server.</div>`);
  $("vIne").innerHTML = `<div class="lab">Na oblohe</div>` + r.join("");
  const dn = new Date(t*1000);
  $("vSub").innerHTML = `${["nedeľa","pondelok","utorok","streda","štvrtok","piatok","sobota"][dn.getDay()]} ${dn.getDate()}. ${dn.getMonth() + 1}. <b>${oblHM(t)}</b> · pohľad z vesmíru nad Babkovom`;
}
/* Kp index (NOAA): najvyššia hodnota od teraz do +24 h */
function vesLoadKp(){
  if(Date.now() - vesKpAt < 30*60000) return;
  vesKpAt = Date.now();
  fetch("https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json", {cache: "no-store"}).then(r => r.json()).then(a => {
    const t = Date.now(), v = a.filter(x => x && x.time_tag && x.kp != null).map(x => [Date.parse(x.time_tag + "Z"), +x.kp])
      .filter(([u]) => u > t - 3*3600000 && u < t + 24*3600000);
    if(v.length){ vesKp = {max: Math.max(...v.map(z => z[1]))}; if(page === 1 && right === "ves") vesKarty(); }
  }).catch(() => { vesKpAt = Date.now() - 25*60000; });
}

/* ---------- tlačidlo + stránka ---------- */
const VES_SVG_BTN = `<svg viewBox="0 0 56 56">
  <ellipse cx="28" cy="28" rx="25" ry="9" fill="none" stroke="#c9a46a" stroke-width="1.6" stroke-dasharray="3 3" transform="rotate(-18 28 28)"/>
  <circle cx="28" cy="28" r="16" fill="#2f6390" stroke="#1b3a55" stroke-width="2"/>
  <path d="M19 19c4-2 7 1 6 4s-5 2-6 6c-1 3 2 5 0 7-3-2-5-6-5-10 0-3 2-5 5-7zM31 14c4 1 8 4 9 8-2 1-4-1-6 1-2 1 0 4-3 4s-3-3-2-5c1-3-1-4 0-6 0-1 1-2 2-2zM33 33c3-1 5 1 4 3-1 3-4 5-6 5-1-2 0-6 2-8z" fill="#8fae68"/>
  <path d="M28 12a16 16 0 0 1 0 32a10 16 0 0 0 0-32z" fill="#0b1626" fill-opacity=".45"/>
  <circle cx="49" cy="20" r="4" fill="#efe6d2" stroke="#7d5f33" stroke-width="1.2"/></svg>`;
document.head.insertAdjacentHTML("beforeend", `<style>
#vesBtn .knob svg{width:40px;height:40px}
#p11{left:1280px;display:none;cursor:pointer}
.cabinet.ves{grid-template-columns:minmax(0,1fr);grid-template-rows:50px minmax(0,1fr)}
.vBar{display:flex;align-items:center;gap:18px;padding:0 4px 0 10px;min-width:0}
.vBar .label{white-space:nowrap;color:var(--tan)} .vBar .vSp{flex:1}
.vBar .sub{font-size:15px;color:#cdb48a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;font-feature-settings:"tnum" 1}
.vBar .sub b{color:var(--cream);font-weight:600}
.vBar .rbtn{position:static;flex:none;width:auto} .vBar .rbtn .knob{width:48px;height:48px} .vBar .rbtn .knob svg{width:33px;height:33px}
#vMier{flex:none;font:600 14px/1 Jost,sans-serif;letter-spacing:.08em;color:var(--cream);padding:12px 18px;border-radius:24px;border:0;
  background:linear-gradient(180deg,#3a2a1c,#24180f);box-shadow:inset 0 0 0 1.5px var(--brass-lo),0 2px 8px rgba(0,0,0,.4)}
#vMier.on{background:linear-gradient(180deg,#c9a46a,#8a6a38);color:#24160c}
.vSpace{position:relative;border-radius:16px;overflow:hidden;background:#02040a;
  box-shadow:0 0 0 2px var(--brass),0 0 0 4px var(--brass-lo),0 0 0 5px rgba(234,209,160,.4),0 12px 24px rgba(0,0,0,.45)}
#vCan{position:absolute;inset:0;width:100%;height:100%;display:block}
.vK{position:absolute;width:290px;padding:11px 15px 12px;border-radius:12px;background:rgba(6,11,20,.74);color:#e9dcc0;
  box-shadow:inset 0 0 0 1px rgba(201,164,106,.42);font-size:14.5px;line-height:1.4;font-feature-settings:"tnum" 1}
.vK b{color:#fff3da;font-weight:600}
.vK .lab{font:600 12px/1 Jost,sans-serif;letter-spacing:.22em;text-transform:uppercase;color:#c9a46a;margin-bottom:6px}
.vK .big{font-family:Fraunces,serif;font-weight:600;font-size:25px;line-height:1.1;color:#fff3da;margin-bottom:3px}
.vK .big .sip{font-family:Jost,sans-serif;font-weight:400;color:#c9a46a;font-size:20px}
.vK .dim{color:#a8977a}
.vK .pl{display:grid;grid-template-columns:12px auto;column-gap:8px;align-items:baseline;margin-top:3px}
.vK .pl i{width:9px;height:9px;border-radius:50%;display:block;transform:translateY(-1px)}
.vK .pl span{grid-column:2;color:#cbbb9c;font-size:13.5px;line-height:1.3}
.vK .ic{display:inline-block;width:18px;color:#ffd27a;text-align:center}
.vK .ic svg{width:15px;height:15px;vertical-align:-2px}
#vMes{left:14px;top:14px} #vSln{right:14px;top:14px} #vPla{left:14px;bottom:14px} #vIne{right:14px;bottom:14px;width:300px}
</style>`);
{
  const pred = $("vlhBtn") || $("dopBtn");
  (pred || $("sw")).insertAdjacentHTML(pred ? "beforebegin" : "beforeend", `<button id="vesBtn" class="rbtn" aria-label="Vesmír – Zem, Mesiac a planéty"><div class="knob">${VES_SVG_BTN}</div></button>`);
}
$("pages").insertAdjacentHTML("beforeend", `<div class="page" id="p11"><div class="cabinet ves">
  <div class="vBar"><span class="label">Vesmír</span><span class="sub" id="vSub"></span><span class="vSp"></span>
    <button id="vMier">Skutočná mierka</button>
    <button id="vObl" class="rbtn" aria-label="Lietadlá a ISS"><div class="knob">${OBL_SVG_BTN}</div></button>
    <button id="vClk" class="rbtn" aria-label="Späť na hodiny"><div class="knob">${OBL_SVG_CLK}</div></button></div>
  <section class="vSpace"><canvas id="vCan"></canvas>
    <div class="vK" id="vMes"></div><div class="vK" id="vSln"></div><div class="vK" id="vPla"></div><div class="vK" id="vIne"></div></section>
</div></div>`);

function renderVes(){
  vesMin = Math.floor(Date.now() / 60000);
  try{ vesKarty(); }catch(e){ console.error("vesmír karty", e); }
  try{ vesKresli(); }catch(e){ console.error("vesmír kresba", e); }
}
const goPageVes0 = goPage;
goPage = function(i, which){
  goPageVes0(i, which);
  if(i === 1 && which){
    $("p11").style.display = which === "ves" ? "block" : "none";
    if(which === "ves"){
      requestAnimationFrame(renderVes); vesLoadKp();
      if(typeof loadObl === "function") loadObl();
      backAt = Date.now() + VES_BACK_MIN*60000;
    }
  }
};
$("vesBtn").addEventListener("click", e => { e.stopPropagation(); goPage(1, "ves"); });
$("vMier").addEventListener("click", e => { e.stopPropagation(); vesSkut = !vesSkut; $("vMier").classList.toggle("on", vesSkut); vesKresli(); backAt = Date.now() + VES_BACK_MIN*60000; });
$("vObl").addEventListener("click", e => { e.stopPropagation(); goPage(1, "obl"); });
$("p11").addEventListener("click", () => goPage(0));
setInterval(() => { if(page === 1 && right === "ves" && Math.floor(Date.now() / 60000) !== vesMin){ renderVes(); vesLoadKp(); } }, 5000);
if(q.get("page") === "ves") goPage(1, "ves");
