/* 一人称視点の描画（仮の絵）と効果音。
   画像を用意したときは Scenes.setImages({ '音楽室':'img/music.jpg', 'corridor':'img/corridor.jpg', ... }) で差し替え可能。 */
const Scenes = (function(){
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  let W = 0, H = 0;
  const P = { f: 600, cx: 0, cy: 0 };
  const fx = { flickerUntil: 0, blackUntil: 0, shadow: 0, shakeUntil: 0 };
  let hits = [];
  let getView = () => null;
  const imgs = {}; const imgReady = {};

  function resize(){
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);

  function setImages(map){
    Object.keys(map).forEach(k => {
      const im = new Image();
      im.onload = () => { imgReady[k] = true; };
      im.onerror = () => { imgReady[k] = false; };
      im.src = map[k]; imgs[k] = im;
    });
  }

  const rgb = (r, g, b, a) => 'rgba(' + (r|0) + ',' + (g|0) + ',' + (b|0) + ',' + (a == null ? 1 : a) + ')';
  const pr = (x, y, z) => { const zz = Math.max(z, 0.12); return [P.cx + x * P.f / zz, P.cy + y * P.f / zz]; };
  function poly(pts, fill, stroke, lw){
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
    ctx.closePath();
    if (fill){ ctx.fillStyle = fill; ctx.fill(); }
    if (stroke){ ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  const qX = (x, y0, y1, z0, z1) => [pr(x, y0, z0), pr(x, y0, z1), pr(x, y1, z1), pr(x, y1, z0)];
  const qY = (y, x0, x1, z0, z1) => [pr(x0, y, z0), pr(x1, y, z0), pr(x1, y, z1), pr(x0, y, z1)];
  const qZ = (z, x0, x1, y0, y1) => [pr(x0, y0, z), pr(x1, y0, z), pr(x1, y1, z), pr(x0, y1, z)];
  const bounds = pts => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  function inPoly(x, y, pts){
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++){
      const a = pts[i], b = pts[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  }

  /* 扉：state 0=なし 1=鍵がかかっている 2=開く */
  function door(key, pts, state, t, label){
    if (!state) return;
    const open = state === 2;
    const pulse = 0.7 + 0.3 * Math.sin(t * 3);
    poly(pts, open ? rgb(88, 62, 36) : rgb(46, 32, 22), null);
    if (open) poly(pts, rgb(255, 196, 108, 0.20 + 0.22 * pulse), rgb(255, 214, 140, 0.95), 3);
    else poly(pts, null, rgb(110, 80, 48), 2);
    const b = bounds(pts), cxm = (b[0] + b[2]) / 2, cym = (b[1] + b[3]) / 2, h = b[3] - b[1];
    if (!open){
      ctx.fillStyle = rgb(190, 150, 70, 0.9);
      const s = Math.max(6, h * 0.06);
      ctx.fillRect(cxm - s, cym, s * 2, s * 1.5);
      ctx.strokeStyle = rgb(190, 150, 70, 0.9); ctx.lineWidth = Math.max(2, s * 0.3);
      ctx.beginPath(); ctx.arc(cxm, cym, s * 0.8, Math.PI, 0); ctx.stroke();
    } else {
      ctx.fillStyle = rgb(255, 230, 170, 0.95);
      ctx.beginPath(); ctx.arc(b[0] + (b[2] - b[0]) * 0.8, cym, Math.max(3, h * 0.012), 0, 7); ctx.fill();
    }
    hits.push({ key, pts, state });
  }

  function vignette(strength){
    const g = ctx.createRadialGradient(W / 2, H * 0.48, Math.min(W, H) * 0.25, W / 2, H * 0.48, Math.max(W, H) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,' + strength + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  function box(x0, x1, y0, y1, z0, z1, col, l){
    poly(qY(y0, x0, x1, z0, z1), rgb(col[0] * 1.5 * l, col[1] * 1.5 * l, col[2] * 1.5 * l));
    if (x1 < 0) poly(qX(x1, y0, y1, z0, z1), rgb(col[0] * 0.8 * l, col[1] * 0.8 * l, col[2] * 0.8 * l));
    else if (x0 > 0) poly(qX(x0, y0, y1, z0, z1), rgb(col[0] * 0.8 * l, col[1] * 0.8 * l, col[2] * 0.8 * l));
    poly(qZ(z0, x0, x1, y0, y1), rgb(col[0] * l, col[1] * l, col[2] * l));
  }

  const TINT = {
    '教室': [1, 1, 1], '職員室': [1.1, 1, 0.9], '体育倉庫': [1, 0.9, 0.8], '美術室': [1.1, 0.95, 1.15],
    '音楽室': [1, 0.95, 1.25], '調理室': [1.15, 1.05, 0.9], '理科室': [0.9, 1.15, 1.1], '図書室': [1.15, 1, 0.85],
    '保健室': [1.15, 1.15, 1.2], '校長室': [1.2, 0.95, 0.85], '放送室': [0.95, 0.95, 1.25],
    'パソコン教室': [0.9, 1.05, 1.25], '視聴覚室': [1.05, 0.9, 1.15], '玄関': [0.95, 1.1, 1.0]
  };

  function plate(text, z, y){
    const p = pr(0, y, z), fs = Math.max(12, 0.13 * P.f / z);
    ctx.font = '500 ' + fs + 'px -apple-system,"Hiragino Sans","Yu Gothic",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + fs;
    ctx.fillStyle = 'rgba(20,28,24,0.9)'; ctx.fillRect(p[0] - w / 2, p[1] - fs * 0.8, w, fs * 1.6);
    ctx.strokeStyle = 'rgba(190,170,110,0.7)'; ctx.lineWidth = 2; ctx.strokeRect(p[0] - w / 2, p[1] - fs * 0.8, w, fs * 1.6);
    ctx.fillStyle = 'rgba(235,225,190,0.95)'; ctx.fillText(text, p[0], p[1]);
  }

  function drawRoom(v, t, l){
    { const k = pickRoom(v.name); if (k){ photoMode = true; return drawRoomImg(v, t, l, k); } }
    const hw = 1.6, yc = -0.8, yf = 0.8, zb = 4.6, tn = TINT[v.name] || [1, 1, 1];
    const T = (r, g, b) => rgb(r * tn[0] * l, g * tn[1] * l, b * tn[2] * l);
    poly(qY(yc, -hw, hw, 0.12, zb), T(18, 22, 32));
    for (let i = 0; i < 8; i++){
      const z0 = 0.12 + (zb - 0.12) * i / 8, z1 = 0.12 + (zb - 0.12) * (i + 1) / 8, k = 1 - 0.5 * (i / 8);
      poly(qY(yf, -hw, hw, z0, z1 + 0.01), T(32 * k, 36 * k, 48 * k));
    }
    poly(qX(-hw, yc, yf, 0.12, zb), T(36, 46, 70));
    poly(qX(hw, yc, yf, 0.12, zb), T(36, 46, 70));
    poly(qZ(zb, -hw, hw, yc, yf), T(24, 30, 46));
    ctx.strokeStyle = rgb(70 * l, 80 * l, 100 * l, 0.25); ctx.lineWidth = 1;
    for (let z = 0.8; z < zb; z += 0.6){ ctx.beginPath(); const a = pr(-hw, yf, z), b = pr(hw, yf, z); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    for (let x = -1.2; x <= 1.2; x += 0.8){ ctx.beginPath(); const a = pr(x, yf, 0.4), b = pr(x, yf, zb); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    const moon = 0.5 + 0.2 * Math.sin(t * 0.7);
    poly(qX(-hw, -0.5, 0.1, 0.7, 1.9), rgb(120, 150, 210, moon), rgb(60, 70, 100), 2);
    poly(qX(hw, -0.5, 0.1, 0.7, 1.9), rgb(120, 150, 210, moon * 0.8), rgb(60, 70, 100), 2);
    poly([pr(-hw, yf, 0.7), pr(-hw, yf, 1.9), pr(-0.3, yf, 2.9), pr(-0.3, yf, 1.7)], rgb(130, 160, 220, 0.09 * l));
    if (v.exitLocked) entrance(zb, yf, t, l);
    else {
      poly(qZ(zb, -1.45, -0.5, -0.5, 0.15), T(18, 44, 36), rgb(90, 70, 50), 3);
      ctx.strokeStyle = rgb(200, 210, 200, 0.35); ctx.lineWidth = 2;
      [[-1.3, -0.3, -1.0, -0.3], [-1.3, -0.15, -0.8, -0.15], [-1.3, 0.0, -0.9, 0.0]].forEach(s => { const a = pr(s[0], s[1], zb), b = pr(s[2], s[3], zb); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); });
    }
    hits = [];
    const dr = v.doors || {};
    if (dr.front) door('front', qZ(zb, -0.3, 0.3, -0.55, yf), dr.front, t); else { const c = pr(0, -0.1, zb), r = 0.25 * P.f / zb; ctx.strokeStyle = rgb(160, 150, 120, 0.6); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[0], c[1] - r * 0.8); ctx.moveTo(c[0], c[1]); ctx.lineTo(c[0] + r * 0.5, c[1]); ctx.stroke(); }
    if (dr.right) door('right', qX(hw, -0.55, yf, 2.4, 3.4), dr.right, t); else poly(qX(hw, -0.4, 0.1, 2.4, 3.4), rgb(58 * l, 52 * l, 40 * l), rgb(90, 80, 60), 2);
    if (dr.left) door('left', qX(-hw, -0.55, yf, 2.4, 3.4), dr.left, t); else poly(qX(-hw, -0.4, 0.1, 2.4, 3.4), rgb(58 * l, 52 * l, 40 * l), rgb(90, 80, 60), 2);
    const desks = v.exitLocked ? [] : [[-1.0, 1.7], [1.0, 1.9], [-0.95, 3.5], [0.95, 3.7]];
    desks.sort((a, b) => b[1] - a[1]).forEach(d => box(d[0] - 0.3, d[0] + 0.3, 0.3, 0.8, d[1], d[1] + 0.4, [40 * tn[0], 34 * tn[1], 30 * tn[2]], l));
    plate(v.name || '', zb, -0.68);
    const g = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, H * 0.7);
    g.addColorStop(0, rgb(255, 230, 170, 0.10 * l)); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  /* 玄関：奥の壁の左側に、錠前のかかったガラスの両開き扉（タップでは開かない） */
  function entrance(zb, yf, t, l){
    const x0 = -1.5, x1 = -0.42, y0 = -0.62, xm = (x0 + x1) / 2;
    poly(qZ(zb, x0 - 0.05, x1 + 0.05, y0 - 0.06, yf), rgb(70 * l, 72 * l, 80 * l));
    const night = 0.35 + 0.1 * Math.sin(t * 0.6);
    poly(qZ(zb, x0, xm - 0.01, y0, yf), rgb(40, 60, 100, night), rgb(150, 160, 180, 0.8), 2);
    poly(qZ(zb, xm + 0.01, x1, y0, yf), rgb(40, 60, 100, night), rgb(150, 160, 180, 0.8), 2);
    ctx.strokeStyle = rgb(190, 190, 200, 0.85); ctx.lineWidth = 3;
    [[xm - 0.06, xm - 0.06], [xm + 0.06, xm + 0.06]].forEach(h => { const a = pr(h[0], 0.0, zb), b = pr(h[1], 0.3, zb); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); });
    /* 鎖と錠前 */
    const c1 = pr(xm - 0.22, 0.08, zb), c2 = pr(xm + 0.22, 0.22, zb), c3 = pr(xm - 0.22, 0.22, zb), c4 = pr(xm + 0.22, 0.08, zb);
    ctx.strokeStyle = rgb(170, 160, 140, 0.95); ctx.lineWidth = Math.max(2, 0.025 * P.f / zb); ctx.setLineDash([5, 3]);
    ctx.beginPath(); ctx.moveTo(c1[0], c1[1]); ctx.lineTo(c2[0], c2[1]); ctx.moveTo(c3[0], c3[1]); ctx.lineTo(c4[0], c4[1]); ctx.stroke(); ctx.setLineDash([]);
    const lk = pr(xm, 0.2, zb), s = 0.07 * P.f / zb;
    ctx.strokeStyle = rgb(210, 175, 80); ctx.lineWidth = Math.max(2, s * 0.3);
    ctx.beginPath(); ctx.arc(lk[0], lk[1], s * 0.7, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = rgb(210, 175, 80); ctx.fillRect(lk[0] - s, lk[1], s * 2, s * 1.6);
    ctx.fillStyle = rgb(40, 30, 10); ctx.beginPath(); ctx.arc(lk[0], lk[1] + s * 0.7, s * 0.25, 0, 7); ctx.fill();
    /* 「出口」の非常灯 */
    const ex = pr(xm, y0 - 0.16, zb), fs = Math.max(10, 0.09 * P.f / zb);
    ctx.font = '700 ' + fs + 'px -apple-system,"Hiragino Sans",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const ew = fs * 3.2; ctx.fillStyle = rgb(30, 160, 90, 0.85 + 0.15 * Math.sin(t * 4)); ctx.fillRect(ex[0] - ew / 2, ex[1] - fs * 0.7, ew, fs * 1.4);
    ctx.fillStyle = '#fff'; ctx.fillText('出口', ex[0], ex[1]);
  }

  function drawCorridor(v, t, l){
    { const k = pickCorr(v.cell); if (k){ photoMode = true; return drawCorridorImg(v, t, l, k); } }
    const L = 14, hw = 1, yc = -0.78, yf = 0.78;
    const p = v.walk == null ? 1 : v.walk;
    const ease = 1 - Math.pow(1 - p, 1.7);
    const cam = (L - 3.2) - (1 - ease) * 9;
    const endRel = L - cam;
    P.cy += Math.sin(cam * 6.5) * H * 0.007 * (p < 1 ? 1 : 0);
    P.cx += Math.sin(cam * 3.2) * W * 0.003 * (p < 1 ? 1 : 0);
    const n = 26;
    for (let i = n - 1; i >= 0; i--){
      const z0 = 0.3 + (endRel - 0.3) * i / n, z1 = 0.3 + (endRel - 0.3) * (i + 1) / n;
      const k = Math.min(1, z0 / 9), q = l * (1 - 0.88 * k);
      poly(qX(-hw, yc, yf, z0, z1 + 0.01), rgb(34 * q, 44 * q, 66 * q));
      poly(qX(hw, yc, yf, z0, z1 + 0.01), rgb(34 * q, 44 * q, 66 * q));
      poly(qY(yc, -hw, hw, z0, z1 + 0.01), rgb(20 * q, 24 * q, 36 * q));
      poly(qY(yf, -hw, hw, z0, z1 + 0.01), rgb(28 * q, 32 * q, 44 * q));
    }
    const eq = l * (1 - 0.6 * Math.min(1, endRel / 9));
    poly(qZ(endRel, -hw, hw, yc, yf), rgb(20 * eq, 26 * eq, 38 * eq));
    const glow = ctx.createRadialGradient(...pr(0, 0, endRel), 0, ...pr(0, 0, endRel), P.f * 0.5 / endRel);
    glow.addColorStop(0, rgb(150, 170, 220, 0.18 * l)); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = rgb(80 * l, 90 * l, 110 * l, 0.3); ctx.lineWidth = 1;
    const off = cam % 0.7;
    for (let j = 0; j < 30; j++){
      const rel = j * 0.7 - off + 0.3; if (rel < 0.3 || rel > endRel) continue;
      const a = pr(-hw, yf, rel), b = pr(hw, yf, rel); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    const dr0 = v.doors || {};
    const doorZone = endRel - 2.1;
    for (let k = 6; k >= 0; k--){
      const zw = 2.5 + k * 3, rel = zw - cam;
      if (rel < 0.35 || rel > endRel - 0.8) continue;
      const q = l * (1 - 0.85 * Math.min(1, rel / 9));
      const lampOn = (fx.flickerUntil > performance.now() && Math.random() < 0.5) ? 0.15 : 1;
      if (!(dr0.left && rel + 1.9 > doorZone) && rel + 1.9 < endRel - 0.2){
        poly(qX(-hw, -0.35, 0.3, rel + 1.0, rel + 1.9), rgb(120 * q, 150 * q, 210 * q, 0.55), rgb(50, 60, 90), 1);
        poly(qY(yf, -hw, -0.15, rel + 1.0, rel + 1.9), rgb(120, 150, 210, 0.07 * q));
      }
      if (!(dr0.right && rel + 1.7 > doorZone) && rel + 1.7 < endRel - 0.2){
        for (let m = 0; m < 3; m++) poly(qX(hw, -0.45, 0.75, rel + 0.2 + m * 0.5, rel + 0.6 + m * 0.5), rgb(50 * q, 62 * q, 80 * q), rgb(20, 24, 34), 1);
      }
      poly(qY(yc + 0.002, -0.2, 0.2, rel, rel + 0.5), rgb(235 * lampOn, 225 * lampOn, 170 * lampOn, 0.95 * q + 0.05));
      const c = pr(0, yc, rel + 0.25), gr = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], P.f * 0.6 / rel);
      gr.addColorStop(0, rgb(255, 235, 170, 0.28 * q * lampOn)); gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    }
    hits = [];
    const dr = v.doors || {};
    const dState = p < 1 ? (x => x ? 1 : 0) : (x => x);
    if (dr.front) door('front', qZ(endRel, -0.28, 0.28, -0.5, yf), dState(dr.front), t); else if (p >= 0) { const a = pr(-0.2, -0.2, endRel), b = pr(0.2, 0.35, endRel); ctx.fillStyle = rgb(140 * eq, 30 * eq, 30 * eq, 0.8); ctx.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
    if (dr.right) door('right', qX(hw, -0.5, yf, endRel - 1.9, endRel - 0.9), dState(dr.right), t);
    if (dr.left) door('left', qX(-hw, -0.5, yf, endRel - 1.9, endRel - 0.9), dState(dr.left), t);
    if (fx.shadow > 0){
      const z = endRel - 1.2, a = fx.shadow;
      const hd = pr(0.1, -0.2, z), r = 0.09 * P.f / z;
      ctx.fillStyle = 'rgba(0,0,0,' + (0.95 * a) + ')';
      ctx.beginPath(); ctx.arc(hd[0], hd[1], r, 0, 7); ctx.fill();
      poly([pr(-0.05, -0.1, z), pr(0.25, -0.1, z), pr(0.3, yf, z), pr(-0.1, yf, z)], 'rgba(0,0,0,' + (0.95 * a) + ')');
      ctx.fillStyle = 'rgba(255,255,255,' + (0.5 * a) + ')';
      ctx.beginPath(); ctx.arc(hd[0] - r * 0.35, hd[1], r * 0.12, 0, 7); ctx.arc(hd[0] + r * 0.35, hd[1], r * 0.12, 0, 7); ctx.fill();
    }
    return { zoom: endRel };
  }

  function drawExit(t){
    if (photoOK('clear')){ drawCover('clear', 1.01 + 0.01 * Math.sin(t * 0.8)); return; }
    const g = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.max(W, H) * 0.7);
    g.addColorStop(0, '#fff4d0'); g.addColorStop(0.35, '#f0b865'); g.addColorStop(1, '#1c1424');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const w = Math.min(W, H) * 0.55, h = H * 0.7, x = W / 2 - w / 2, y = H * 0.12;
    ctx.fillStyle = 'rgba(18,14,24,0.9)';
    ctx.fillRect(x - 14, y - 14, 14, h + 14); ctx.fillRect(x + w, y - 14, 14, h + 14); ctx.fillRect(x - 14, y - 14, w + 28, 14);
    const sun = ctx.createLinearGradient(0, y, 0, y + h);
    sun.addColorStop(0, '#fff6d8'); sun.addColorStop(1, '#ffd48a');
    ctx.fillStyle = sun; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,' + (0.15 + 0.1 * Math.sin(t * 2)) + ')'; ctx.fillRect(x, y, w, h);
  }

  function drawTitle(t){
    if (photoOK('title')){ drawCover('title', 1.03 + 0.02 * Math.sin(t * 0.3)); ctx.fillStyle = 'rgba(0,0,0,' + (0.05 * (1 + Math.sin(t * 0.9))) + ')'; ctx.fillRect(0, 0, W, H); return; }
    ctx.fillStyle = '#05070d'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++){
      const x = (i * 97.3) % W, y = (i * 53.7) % (H * 0.6), tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.8 + i));
      ctx.fillStyle = 'rgba(255,255,255,' + (0.5 * tw) + ')'; ctx.fillRect(x, y, 2, 2);
    }
    ctx.fillStyle = '#e8d8a0'; ctx.beginPath(); ctx.arc(W * 0.82, H * 0.17, Math.min(W, H) * 0.06, 0, 7); ctx.fill();
    const bw = Math.min(W * 0.8, H * 1.4), bx = W / 2 - bw / 2, by = H * 0.55;
    ctx.fillStyle = '#0b0f19'; ctx.fillRect(bx, by, bw, H * 0.45);
    ctx.fillRect(bx + bw * 0.4, by - H * 0.1, bw * 0.2, H * 0.1);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 10; c++){
      const lit = ((r * 7 + c * 3 + Math.floor(t * 0.5)) % 11) === 0;
      ctx.fillStyle = lit ? 'rgba(255,215,120,0.9)' : 'rgba(40,52,80,0.55)';
      ctx.fillRect(bx + bw * 0.05 + c * bw * 0.092, by + H * 0.04 + r * H * 0.1, bw * 0.05, H * 0.05);
    }
  }

  /* ===== 画像（escape/img/*.jpg）で描く =====
     画像の座標は 1024×765 の画像ピクセル。奥の壁の四隅（fl=左端, fr=右端, ft=上端, fb=下端＝床との境目）と
     壁の高さ H(m) から、扉の位置を遠近法で計算する（ds は扉を大きく見せる倍率）。
     画像が読み込めない部屋・廊下は、従来のコード描画のまま。 */
  const IW = 1024, IH = 765;
  const GEO = {
    classroom: { fl: 290, fr: 736, ft: 212, fb: 500, H: 3 },
    science:   { fl: 268, fr: 770, ft: 163, fb: 497, H: 3 },
    music:     { fl: 205, fr: 825, ft: 138, fb: 488, H: 3.4, ds: 1.15 },
    library:   { fl: 283, fr: 745, ft: 215, fb: 458, H: 5.5, ds: 1.6 },
    art:       { fl: 268, fr: 770, ft: 190, fb: 505, H: 4.5, ds: 1.3 },
    staff:     { fl: 258, fr: 795, ft: 178, fb: 492, H: 3 },
    home:      { fl: 288, fr: 750, ft: 183, fb: 497, H: 3 },
    broadcast: { fl: 205, fr: 822, ft: 118, fb: 445, H: 2.6 },
    pc:        { fl: 200, fr: 852, ft: 148, fb: 453, H: 3, dl: [0.55, 0.95], dr: [0.55, 0.95] },
    gym:       { fl: 250, fr: 800, ft: 165, fb: 485, H: 2.6 },
    entrance:  { fl: 283, fr: 742, ft: 195, fb: 505, H: 3.4, ds: 1.1 },
    corrA:     { fl: 418, fr: 605, ft: 250, fb: 448, H: 3, zoom: 1.8 },
    corrC:     { fl: 450, fr: 575, ft: 315, fb: 425, H: 3, zoom: 2.3 }
  };
  const GEO_DEF = { fl: 270, fr: 760, ft: 185, fb: 520, H: 3 };
  /* 部屋名 → 使う絵（先に読み込めたもの）。専用の絵がない部屋は近い絵で代用。
     img/nurse.jpg・principal.jpg・av.jpg・corrB.jpg を置けば、自動でそちらが優先される。 */
  const ROOM_IMG = {
    '教室': ['classroom'], '理科室': ['science'], '音楽室': ['music'], '図書室': ['library'], '美術室': ['art'],
    '職員室': ['staff'], '調理室': ['home'], '放送室': ['broadcast'], 'パソコン教室': ['pc'], '体育倉庫': ['gym'],
    '玄関': ['entrance'],
    '保健室': ['nurse', 'home'], '校長室': ['principal', 'staff'], '視聴覚室': ['av', 'pc']
  };
  const CORR_IMG = ['corrA', 'corrB', 'corrC'];
  const photo = {};
  ['classroom', 'science', 'music', 'library', 'art', 'staff', 'home', 'broadcast', 'pc', 'gym', 'entrance',
   'corrA', 'corrB', 'corrC', 'nurse', 'principal', 'av', 'title', 'clear'].forEach(k => {
    const im = new Image(); photo[k] = { im, ok: false };
    im.onload = () => { photo[k].ok = true; };
    im.src = 'img/' + k + '.jpg';
  });
  let photoMode = false;
  const photoOK = k => !!(photo[k] && photo[k].ok);
  const geoOf = k => GEO[k] || GEO_DEF;
  function pickRoom(name){ const c = ROOM_IMG[name]; if (!c) return null; for (let i = 0; i < c.length; i++) if (photoOK(c[i])) return c[i]; return null; }
  function pickCorr(cell){ const ok = CORR_IMG.filter(photoOK); return ok.length ? ok[(cell | 0) % ok.length] : null; }
  /* 画像ピクセル → 画面。z＝拡大率（消失点を中心に拡大）、bx・by＝ゆれ */
  function mapper(g, z, bx, by){
    const sc = Math.max(W / IW, H / IH), ox = (W - IW * sc) / 2 + (bx || 0), oy = (H - IH * sc) / 2 + (by || 0);
    const vy = g.fb - 1.5 * (g.fb - g.ft) / g.H;
    return { sc, k: sc * z, X: x => ox + sc * (512 + (x - 512) * z), Y: y => oy + sc * (vy + (y - vy) * z) };
  }
  function paintPhoto(k, m){
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(photo[k].im, m.X(0), m.Y(0), IW * m.k, IH * m.k);
  }
  /* 扉の四角（画像ピクセル）。順番は [手前の下, 手前の上, 奥の上, 奥の下] */
  function doorQuads(g, corridor){
    const sf = (g.fb - g.ft) / g.H, vy = g.fb - 1.5 * sf, ds = g.ds || 1;
    const yb = s => vy + 1.5 * s, yt = s => vy - (2.0 * ds - 1.5) * s;
    const hw = 0.55 * ds * sf, q = {};
    q.front = [[512 - hw, g.fb], [512 - hw, yt(sf)], [512 + hw, yt(sf)], [512 + hw, g.fb]];
    const dl = g.dl || (corridor ? [0.70, 0.97] : [0.26, 0.68]), dr = g.dr || dl;
    const sL = x => sf * (512 - x) / (512 - g.fl), sR = x => sf * (x - 512) / (g.fr - 512);
    const xl1 = g.fl * dl[0], xl2 = g.fl * dl[1];
    q.left = [[xl1, yb(sL(xl1))], [xl1, yt(sL(xl1))], [xl2, yt(sL(xl2))], [xl2, yb(sL(xl2))]];
    const wr = IW - g.fr, xr1 = IW - wr * dr[0], xr2 = IW - wr * dr[1];
    q.right = [[xr1, yb(sR(xr1))], [xr1, yt(sR(xr1))], [xr2, yt(sR(xr2))], [xr2, yb(sR(xr2))]];
    return q;
  }
  /* 画像用の扉：板・枠・取っ手。state 1＝鍵がかかっている（錠前）、2＝開く（ほのかに光る） */
  function doorImg(key, pts, state, t){
    if (!state) return;
    const open = state === 2, pulse = 0.7 + 0.3 * Math.sin(t * 3);
    const B0 = pts[0], T0 = pts[1], T1 = pts[2], B1 = pts[3];
    const P = (u, v) => [(1 - u) * (1 - v) * B0[0] + u * (1 - v) * B1[0] + (1 - u) * v * T0[0] + u * v * T1[0],
                         (1 - u) * (1 - v) * B0[1] + u * (1 - v) * B1[1] + (1 - u) * v * T0[1] + u * v * T1[1]];
    const R = (u0, v0, u1, v1) => [P(u0, v0), P(u0, v1), P(u1, v1), P(u1, v0)];
    const body = open ? rgb(106, 74, 44) : rgb(56, 40, 30), panel = open ? rgb(126, 90, 54) : rgb(70, 50, 36);
    poly(pts, body, rgb(16, 11, 8), 4);
    poly(R(0.13, 0.57, 0.87, 0.94), panel, rgb(24, 16, 10), 2);
    poly(R(0.13, 0.08, 0.87, 0.47), panel, rgb(24, 16, 10), 2);
    const dh = Math.abs(B0[1] - T0[1]);
    const h = P(0.8, 0.5), s = Math.max(3, dh * 0.02);
    ctx.fillStyle = rgb(216, 182, 98); ctx.beginPath(); ctx.arc(h[0], h[1], s, 0, 7); ctx.fill();
    if (!open){
      const c = P(0.5, 0.52), ss = Math.max(5, dh * 0.05);
      ctx.strokeStyle = rgb(200, 160, 74, 0.95); ctx.lineWidth = Math.max(2, ss * 0.3);
      ctx.beginPath(); ctx.arc(c[0], c[1] - ss * 0.2, ss * 0.8, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = rgb(200, 160, 74, 0.95); ctx.fillRect(c[0] - ss, c[1] - ss * 0.2, ss * 2, ss * 1.6);
    } else {
      poly(pts, rgb(255, 196, 108, 0.12 + 0.18 * pulse), rgb(255, 214, 140, 0.95), 3);
    }
    hits.push({ key, pts, state });
  }
  function platePhoto(text, g, m){
    const sf = (g.fb - g.ft) / g.H, ds = g.ds || 1;
    const cx = m.X(512), cy = m.Y(g.fb - (2.0 * ds + 0.45) * sf), fs = Math.max(12, 0.26 * sf * m.k);
    ctx.font = '500 ' + fs + 'px -apple-system,"Hiragino Sans","Yu Gothic",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + fs;
    ctx.fillStyle = 'rgba(20,28,24,0.88)'; ctx.fillRect(cx - w / 2, cy - fs * 0.8, w, fs * 1.6);
    ctx.strokeStyle = 'rgba(190,170,110,0.7)'; ctx.lineWidth = 2; ctx.strokeRect(cx - w / 2, cy - fs * 0.8, w, fs * 1.6);
    ctx.fillStyle = 'rgba(235,225,190,0.95)'; ctx.fillText(text, cx, cy);
  }
  function darken(l){ if (l < 1){ ctx.fillStyle = 'rgba(0,0,0,' + ((1 - l) * 0.9) + ')'; ctx.fillRect(0, 0, W, H); } }
  function drawRoomImg(v, t, l, k){
    const g = geoOf(k), m = mapper(g, 1);
    paintPhoto(k, m); hits = [];
    const q = doorQuads(g, false), dr = v.doors || {};
    ['right', 'left', 'front'].forEach(n => { if (dr[n]) doorImg(n, q[n].map(p => [m.X(p[0]), m.Y(p[1])]), dr[n], t); });
    platePhoto(v.name || '', g, m);
    darken(l);
  }
  function drawCorridorImg(v, t, l, k){
    const g = geoOf(k), p = v.walk == null ? 1 : v.walk, ease = 1 - Math.pow(1 - p, 1.7);
    const z = 1 + ((g.zoom || 1.8) - 1) * ease, bob = p < 1 ? 1 : 0;
    const m = mapper(g, z, Math.sin(p * 58) * W * 0.003 * bob, Math.sin(p * 92) * H * 0.007 * bob);
    paintPhoto(k, m); hits = [];
    const q = doorQuads(g, true), dr = v.doors || {};
    const dState = p < 1 ? (x => x ? 1 : 0) : (x => x);
    ['right', 'left', 'front'].forEach(n => { if (dr[n]) doorImg(n, q[n].map(pt => [m.X(pt[0]), m.Y(pt[1])]), dState(dr[n]), t); });
    if (fx.shadow > 0){
      const a = fx.shadow, sf = (g.fb - g.ft) / g.H, hx = 512 + 0.08 * sf, hy = g.fb - 1.55 * sf, r = 0.11 * sf;
      const X = m.X, Y = m.Y, col = 'rgba(0,0,0,' + (0.95 * a) + ')';
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(hx), Y(hy), r * m.k, 0, 7); ctx.fill();
      poly([[X(hx - 0.2 * sf), Y(hy + 0.1 * sf)], [X(hx + 0.2 * sf), Y(hy + 0.1 * sf)], [X(hx + 0.26 * sf), Y(g.fb)], [X(hx - 0.26 * sf), Y(g.fb)]], col);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.5 * a) + ')';
      ctx.beginPath(); ctx.arc(X(hx) - r * m.k * 0.35, Y(hy), r * m.k * 0.12, 0, 7); ctx.arc(X(hx) + r * m.k * 0.35, Y(hy), r * m.k * 0.12, 0, 7); ctx.fill();
    }
    darken(l);
  }
  function drawCover(k, z){
    const sc = Math.max(W / IW, H / IH) * z, w = IW * sc, h = IH * sc;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    ctx.drawImage(photo[k].im, (W - w) / 2, (H - h) / 2, w, h);
  }

  function frame(){
    requestAnimationFrame(frame);
    if (!W) resize();
    const t = performance.now() / 1000, now = performance.now();
    const v = getView();
    ctx.save();
    if (fx.shakeUntil > now){ ctx.translate((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10); }
    P.f = Math.min(H * 0.92, W * 0.8); P.cx = W / 2; P.cy = H * 0.46;
    if (!v || v.kind === 'title') drawTitle(t);
    else {
      let l = 1; photoMode = false;
      if (fx.flickerUntil > now) l = Math.random() < 0.5 ? 0.25 : 0.9; else l = 0.92 + 0.08 * Math.sin(t * 9) * Math.random();
      if (v.kind === 'exit') drawExit(t);
      else if (v.kind === 'room') drawRoom(v, t, l);
      else drawCorridor(v, t, l);
      vignette(v.kind === 'exit' ? 0.2 : (photoMode ? 0.5 : 0.78));
      if (fx.blackUntil > now){ ctx.fillStyle = 'rgba(0,0,0,0.96)'; ctx.fillRect(0, 0, W, H); }
    }
    ctx.restore();
  }

  function hit(x, y){
    const r = cv.getBoundingClientRect();
    const px = x - r.left, py = y - r.top;
    for (let i = hits.length - 1; i >= 0; i--) if (hits[i].state === 2 && inPoly(px, py, hits[i].pts)) return hits[i].key;
    return null;
  }

  function start(fn){ getView = fn; resize(); requestAnimationFrame(frame); }
  return { start, fx, hit, setImages, resize };
})();

/* 効果音（WebAudioで合成） */
const Sound = (function(){
  let AC = null, master = null, muted = false, nb = null;
  function init(){
    if (AC) { if (AC.state === 'suspended') AC.resume(); return; }
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      master = AC.createGain(); master.gain.value = muted ? 0 : 0.6; master.connect(AC.destination);
      const len = AC.sampleRate; nb = AC.createBuffer(1, len, AC.sampleRate);
      const d = nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      [48, 51.2].forEach(f => {
        const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
        const fl = AC.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 110;
        const g = AC.createGain(); g.gain.value = 0.05;
        o.connect(fl); fl.connect(g); g.connect(master); o.start();
      });
    } catch (e) { AC = null; }
  }
  function noise(dur, type, freq, vol, delay){
    if (!AC) return;
    const s = AC.createBufferSource(); s.buffer = nb; s.loop = true;
    const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = AC.createGain(); const t0 = AC.currentTime + (delay || 0);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t0); s.stop(t0 + dur + 0.05);
  }
  function tone(type, f0, f1, dur, vol, delay){
    if (!AC) return;
    const o = AC.createOscillator(); o.type = type; const g = AC.createGain(); const t0 = AC.currentTime + (delay || 0);
    o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  return {
    init,
    toggle(){ muted = !muted; if (master) master.gain.value = muted ? 0 : 0.6; return muted; },
    isMuted(){ return muted; },
    step(){ noise(0.09, 'lowpass', 260, 0.5); },
    thump(){ tone('sine', 80, 30, 0.3, 0.9); },
    knock(){ [0, 0.22, 0.44].forEach(d => tone('sine', 110, 50, 0.12, 0.8, d)); },
    creak(){ tone('sawtooth', 180, 110, 0.9, 0.12); noise(0.9, 'bandpass', 900, 0.05); },
    zap(){ noise(0.18, 'highpass', 3000, 0.4); tone('square', 90, 60, 0.15, 0.15); },
    whisper(){ noise(1.4, 'bandpass', 1800, 0.12); },
    chime(){ tone('sine', 660, 660, 0.5, 0.25); tone('sine', 880, 880, 0.7, 0.25, 0.12); },
    buzz(){ tone('square', 120, 100, 0.28, 0.2); },
    unlock(){ tone('triangle', 400, 400, 0.08, 0.4); tone('triangle', 600, 600, 0.12, 0.4, 0.1); },
    stinger(){ tone('sawtooth', 70, 35, 0.8, 0.25); noise(0.5, 'lowpass', 500, 0.4); }
  };
})();
