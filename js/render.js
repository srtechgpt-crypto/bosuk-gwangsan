// 보석 광산 — 코드로 그리는 그림 (보석 6종·특수·바위·배경)
// 보석은 색마다 모양도 달라서 색을 헷갈려도 구분된다
export const GEM_COLORS = [
  { base: '#e8384f', light: '#ff8a9a', dark: '#8f1027' }, // 루비 — 팔각
  { base: '#ff9a1f', light: '#ffd27a', dark: '#a9520a' }, // 호박 — 동그라미
  { base: '#ffd83a', light: '#fff4a8', dark: '#b08a07' }, // 황수정 — 마름모
  { base: '#2fc46a', light: '#9cf2b9', dark: '#11703a' }, // 에메랄드 — 네모 컷
  { base: '#2f7cf0', light: '#9cc6ff', dark: '#123f8f' }, // 사파이어 — 물방울
  { base: '#a24fe0', light: '#dcaaff', dark: '#5a1d8c' }, // 자수정 — 육각
];

// 새 단장 그림 묶음 { gems(96칸 6개), objs(96칸 8개) }. 없으면 코드 그림
let skin = null;
const OBJ = { rock: 0, hard: 1, cart: 2, chest: 3, chestOpen: 4, dyn: 5, pick: 6, shake: 7 };
export function setSkin(s) { skin = s; cache.clear(); }
function obj(g, name, size) { g.imageSmoothingQuality = 'high'; g.drawImage(skin.objs, OBJ[name] * 96, 0, 96, 96, -size / 2, -size / 2, size, size); }
function gemPic(g, color, size) { g.imageSmoothingQuality = 'high'; g.drawImage(skin.gems, color * 96, 0, 96, 96, -size / 2, -size / 2, size, size); }

function poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }
function ngon(n, r, rot = 0) { return Array.from({ length: n }, (_, i) => { const a = rot + (i / n) * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r]; }); }

// 보석 모양(가운데 0,0, 반지름 r)
function shapePath(g, color, r) {
  switch (color) {
    case 0: poly(g, ngon(8, r, Math.PI / 8)); break;
    case 1: g.beginPath(); g.arc(0, 0, r * 0.95, 0, Math.PI * 2); break;
    case 2: poly(g, [[0, -r], [r * 0.9, 0], [0, r], [-r * 0.9, 0]]); break;
    case 3: { const a = r * 0.82, b = r * 0.95, k = r * 0.3; poly(g, [[-a + k, -b], [a - k, -b], [a, -b + k], [a, b - k], [a - k, b], [-a + k, b], [-a, b - k], [-a, -b + k]]); break; }
    case 4: g.beginPath(); g.moveTo(0, -r); g.bezierCurveTo(r * 0.9, -r * 0.2, r * 0.95, r * 0.95, 0, r * 0.95); g.bezierCurveTo(-r * 0.95, r * 0.95, -r * 0.9, -r * 0.2, 0, -r); break;
    case 5: poly(g, ngon(6, r, Math.PI / 6)); break;
  }
}

function drawGemBody(g, color, r) {
  if (skin) { gemPic(g, color, r * 2.5); return; }
  const c = GEM_COLORS[color];
  g.save();
  // 그림자
  g.save(); g.translate(0, r * 0.12); shapePath(g, color, r); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fill(); g.restore();
  shapePath(g, color, r);
  const grd = g.createLinearGradient(-r, -r, r, r);
  grd.addColorStop(0, c.light); grd.addColorStop(0.45, c.base); grd.addColorStop(1, c.dark);
  g.fillStyle = grd; g.fill();
  g.lineWidth = r * 0.09; g.strokeStyle = c.dark; g.stroke();
  // 안쪽 면(작은 같은 모양)
  g.save(); g.scale(0.55, 0.55); shapePath(g, color, r);
  const grd2 = g.createLinearGradient(-r, -r, r, r);
  grd2.addColorStop(0, 'rgba(255,255,255,0.55)'); grd2.addColorStop(0.6, 'rgba(255,255,255,0.08)'); grd2.addColorStop(1, 'rgba(0,0,0,0.12)');
  g.fillStyle = grd2; g.fill(); g.restore();
  // 반짝임
  g.beginPath(); g.ellipse(-r * 0.35, -r * 0.42, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill();
  g.beginPath(); g.arc(r * 0.38, r * 0.3, r * 0.06, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fill();
  g.restore();
}

function drawRainbow(g, r, t = 0) {
  g.save();
  g.save(); g.translate(0, r * 0.12); g.beginPath(); g.arc(0, 0, r * 0.9, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fill(); g.restore();
  for (let i = 0; i < 6; i++) {
    g.beginPath(); g.moveTo(0, 0);
    g.arc(0, 0, r * 0.9, t + (i / 6) * Math.PI * 2, t + ((i + 1) / 6) * Math.PI * 2);
    g.closePath(); g.fillStyle = GEM_COLORS[i].base; g.fill();
  }
  g.beginPath(); g.arc(0, 0, r * 0.9, 0, Math.PI * 2); g.lineWidth = r * 0.1; g.strokeStyle = '#fff'; g.stroke();
  const grd = g.createRadialGradient(-r * 0.2, -r * 0.25, r * 0.05, 0, 0, r * 0.6);
  grd.addColorStop(0, '#ffffff'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.beginPath(); g.arc(0, 0, r * 0.6, 0, Math.PI * 2); g.fillStyle = grd; g.fill();
  // 별 모양
  g.fillStyle = '#fff';
  poly(g, Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2; const rr = i % 2 ? r * 0.16 : r * 0.38; return [Math.cos(a) * rr, Math.sin(a) * rr]; }));
  g.fill();
  g.restore();
}

function drawSpecialMark(g, sp, color, r, t) {
  g.save();
  if (sp === 'row' || sp === 'col') {
    if (sp === 'col') g.rotate(Math.PI / 2);
    // 가로 띠 + 양쪽 화살표
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.fillRect(-r * 0.62, -r * 0.09, r * 1.24, r * 0.18);
    for (const s of [-1, 1]) { poly(g, [[s * r * 0.95, 0], [s * r * 0.6, -r * 0.26], [s * r * 0.6, r * 0.26]]); g.fill(); }
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = r * 0.04; g.strokeRect(-r * 0.62, -r * 0.09, r * 1.24, r * 0.18);
  } else if (sp === 'bomb') {
    const pulse = 0.85 + 0.15 * Math.sin(t * 6);
    g.beginPath(); g.arc(0, 0, r * 1.02 * pulse, 0, Math.PI * 2);
    g.lineWidth = r * 0.12; g.strokeStyle = 'rgba(255,240,170,0.95)'; g.stroke();
    g.beginPath(); g.arc(0, 0, r * 0.3, 0, Math.PI * 2); g.fillStyle = '#fff6c9'; g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = r * 0.05; g.stroke();
  }
  g.restore();
}

function drawRock(g, hp, r, crack) {
  g.save();
  if (skin) { obj(g, hp >= 2 ? 'hard' : 'rock', r * 2.45); if (crack) drawCrack(g, r); g.restore(); return; }
  const dark = hp >= 2;
  g.save(); g.translate(0, r * 0.12);
  poly(g, [[-r * 0.9, -r * 0.3], [-r * 0.5, -r * 0.9], [r * 0.4, -r * 0.92], [r * 0.95, -r * 0.2], [r * 0.8, r * 0.75], [-r * 0.2, r * 0.95], [-r * 0.92, r * 0.5]]);
  g.fillStyle = 'rgba(0,0,0,0.4)'; g.fill(); g.restore();
  poly(g, [[-r * 0.9, -r * 0.3], [-r * 0.5, -r * 0.9], [r * 0.4, -r * 0.92], [r * 0.95, -r * 0.2], [r * 0.8, r * 0.75], [-r * 0.2, r * 0.95], [-r * 0.92, r * 0.5]]);
  const grd = g.createLinearGradient(-r, -r, r, r);
  grd.addColorStop(0, dark ? '#8a8f98' : '#c9bba6'); grd.addColorStop(1, dark ? '#3f444c' : '#7d6c58');
  g.fillStyle = grd; g.fill();
  g.lineWidth = r * 0.08; g.strokeStyle = dark ? '#2a2e34' : '#5a4a38'; g.stroke();
  // 돌 무늬
  g.fillStyle = dark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.28)';
  g.beginPath(); g.ellipse(-r * 0.3, -r * 0.4, r * 0.25, r * 0.12, -0.5, 0, Math.PI * 2); g.fill();
  if (dark) { // 단단한 바위: 쇠 띠
    g.strokeStyle = '#d9c27a'; g.lineWidth = r * 0.12;
    g.beginPath(); g.moveTo(-r * 0.85, r * 0.15); g.lineTo(r * 0.85, -r * 0.05); g.stroke();
  }
  if (crack) drawCrack(g, r);
  g.restore();
}
function drawCrack(g, r) {
  g.strokeStyle = 'rgba(30,20,10,0.8)'; g.lineWidth = r * (skin ? 0.11 : 0.07);
  g.beginPath(); g.moveTo(-r * 0.1, -r * 0.85); g.lineTo(r * 0.05, -r * 0.3); g.lineTo(-r * 0.25, r * 0.1); g.lineTo(r * 0.1, r * 0.7); g.stroke();
}

// 칸 그림 캐시: 같은 크기에선 미리 그린 걸 씀
const cache = new Map();
function cached(keyStr, size, fn) {
  const k = keyStr + '@' + size;
  let c = cache.get(k);
  if (!c) {
    c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size });
    const g = c.getContext('2d');
    g.translate(size / 2, size / 2);
    fn(g, size * 0.4);
    cache.set(k, c);
  }
  return c;
}
export function clearCache() { cache.clear(); }

// 한 칸 그리기: cx,cy 가운데, cell 칸 크기(논리), px = 실제 픽셀 크기
export function drawCell(g, x, cx, cy, cell, px, t, scale = 1, alpha = 1) {
  if (!x) return;
  g.save();
  g.globalAlpha = alpha;
  g.translate(cx, cy);
  if (scale !== 1) g.scale(scale, scale);
  const sz = Math.max(8, Math.round(px));
  if (x.t === 'rock') {
    const img = cached(`rock${x.hp}${x.crack ? 'c' : ''}`, sz, (gg, r) => drawRock(gg, x.hp, r, x.crack));
    g.drawImage(img, -cell / 2, -cell / 2, cell, cell);
  } else if (x.t === 'cart') {
    const img = cached('cart', sz, (gg, r) => drawCart(gg, r));
    g.drawImage(img, -cell / 2, -cell / 2, cell, cell);
  } else if (x.sp === 'rainbow') {
    g.rotate(t * 1.5);
    const img = cached('rainbow', sz, (gg, r) => drawRainbow(gg, r));
    g.drawImage(img, -cell / 2, -cell / 2, cell, cell);
  } else {
    const img = skin ? skinGem(x.color, sz) : cached('gem' + x.color, sz, (gg, r) => drawGemBody(gg, x.color, r));
    g.drawImage(img, -cell / 2, -cell / 2, cell, cell);
    if (x.sp) { g.scale(cell / 2.5 / 10, cell / 2.5 / 10); drawSpecialMark(g, x.sp, x.color, 10, t); }
    if (x.ice > 0) { const ice = cached('ice', sz, (gg, r) => drawIce(gg, r)); g.drawImage(ice, -cell / 2, -cell / 2, cell, cell); }
  }
  g.restore();
}

function skinGem(color, sz) {
  return cached('skin' + color, sz, (gg) => {
    gg.imageSmoothingQuality = 'high';
    gg.shadowColor = 'rgba(0,0,0,0.5)'; gg.shadowBlur = sz * 0.05; gg.shadowOffsetY = sz * 0.035;
    gemPic(gg, color, sz);
  });
}

// 얼음: 보석 위에 덮는 반투명 얼음 덩어리
function drawIce(g, r) {
  g.save();
  const s = r * 1.15;
  roundRect(g, -s, -s, s * 2, s * 2, r * 0.35);
  const grd = g.createLinearGradient(-s, -s, s, s);
  grd.addColorStop(0, 'rgba(235,250,255,0.72)'); grd.addColorStop(0.5, 'rgba(160,215,245,0.45)'); grd.addColorStop(1, 'rgba(110,170,220,0.62)');
  g.fillStyle = grd; g.fill();
  g.lineWidth = r * 0.1; g.strokeStyle = 'rgba(240,252,255,0.95)'; g.stroke();
  // 얼음 금·빛줄기
  g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = r * 0.09; g.lineCap = 'round';
  g.beginPath(); g.moveTo(-s * 0.7, -s * 0.25); g.lineTo(-s * 0.25, -s * 0.7); g.stroke();
  g.beginPath(); g.moveTo(-s * 0.55, s * 0.05); g.lineTo(s * 0.05, -s * 0.55); g.stroke();
  g.strokeStyle = 'rgba(80,140,190,0.55)'; g.lineWidth = r * 0.06;
  g.beginPath(); g.moveTo(s * 0.3, s * 0.85); g.lineTo(s * 0.45, s * 0.4); g.lineTo(s * 0.8, s * 0.3); g.stroke();
  g.restore();
}

// 금광석 수레: 쇠 수레 + 바퀴 + 금덩이
function drawCart(g, r) {
  if (skin) { obj(g, 'cart', r * 2.4); return; }
  g.save();
  // 그림자
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(0, r * 0.92, r * 0.85, r * 0.15, 0, 0, Math.PI * 2); g.fill();
  // 금덩이
  const lumps = [[-0.45, -0.25, 0.32], [0.05, -0.42, 0.36], [0.5, -0.22, 0.3], [-0.12, -0.12, 0.3], [0.3, -0.05, 0.26]];
  for (const [x, y, s] of lumps) {
    g.save(); g.translate(x * r, y * r); poly(g, ngon(6, r * s, x * 3));
    const gg2 = g.createLinearGradient(-r * s, -r * s, r * s, r * s);
    gg2.addColorStop(0, '#fff3a0'); gg2.addColorStop(0.5, '#ffcc2e'); gg2.addColorStop(1, '#a8700a');
    g.fillStyle = gg2; g.fill(); g.lineWidth = r * 0.05; g.strokeStyle = '#7a4f06'; g.stroke();
    g.restore();
  }
  // 수레 몸통(사다리꼴)
  poly(g, [[-r * 0.95, -r * 0.05], [r * 0.95, -r * 0.05], [r * 0.72, r * 0.6], [-r * 0.72, r * 0.6]]);
  const body = g.createLinearGradient(0, -r * 0.05, 0, r * 0.6);
  body.addColorStop(0, '#9aa3ad'); body.addColorStop(1, '#4a5058');
  g.fillStyle = body; g.fill(); g.lineWidth = r * 0.08; g.strokeStyle = '#2a2e34'; g.stroke();
  // 쇠 띠·못
  g.strokeStyle = '#c9a24a'; g.lineWidth = r * 0.09;
  g.beginPath(); g.moveTo(-r * 0.86, r * 0.2); g.lineTo(r * 0.86, r * 0.2); g.stroke();
  g.fillStyle = '#e8d6b8';
  for (const x of [-0.55, 0, 0.55]) { g.beginPath(); g.arc(x * r, r * 0.42, r * 0.05, 0, Math.PI * 2); g.fill(); }
  // 바퀴
  for (const x of [-0.5, 0.5]) {
    g.beginPath(); g.arc(x * r, r * 0.72, r * 0.2, 0, Math.PI * 2); g.fillStyle = '#2a2e34'; g.fill();
    g.beginPath(); g.arc(x * r, r * 0.72, r * 0.08, 0, Math.PI * 2); g.fillStyle = '#c9a24a'; g.fill();
  }
  g.restore();
}

// 광부 도구 그림(도구 막대·가게)
export function drawTool(g, kind, cx, cy, size) {
  const r = size / 2;
  g.save(); g.translate(cx, cy);
  if (skin) { obj(g, kind, size * 1.05); g.restore(); return; }
  if (kind === 'pick') {
    g.rotate(-Math.PI / 4);
    g.fillStyle = '#8a5a2b'; g.strokeStyle = '#4a2a0c'; g.lineWidth = r * 0.08;
    roundRect(g, -r * 0.09, -r * 0.55, r * 0.18, r * 1.4, r * 0.08); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(-r * 0.85, -r * 0.35); g.quadraticCurveTo(0, -r * 0.95, r * 0.85, -r * 0.35);
    g.quadraticCurveTo(0, -r * 0.62, -r * 0.85, -r * 0.35); g.closePath();
    const hg = g.createLinearGradient(0, -r * 0.9, 0, -r * 0.4);
    hg.addColorStop(0, '#e9eef2'); hg.addColorStop(1, '#7d8792');
    g.fillStyle = hg; g.fill(); g.strokeStyle = '#3a4048'; g.stroke();
  } else if (kind === 'dyn') {
    g.rotate(0.35);
    for (const dx of [-0.32, 0, 0.32]) {
      roundRect(g, dx * r - r * 0.15, -r * 0.45, r * 0.3, r * 1.1, r * 0.1);
      const sg = g.createLinearGradient(dx * r - r * 0.15, 0, dx * r + r * 0.15, 0);
      sg.addColorStop(0, '#ff6a52'); sg.addColorStop(1, '#a8231a');
      g.fillStyle = sg; g.fill(); g.lineWidth = r * 0.06; g.strokeStyle = '#5a0f08'; g.stroke();
    }
    g.fillStyle = '#e8d6b8'; g.fillRect(-r * 0.5, r * 0.05, r * 1.0, r * 0.14);
    g.strokeStyle = '#4a2a0c'; g.lineWidth = r * 0.07;
    g.beginPath(); g.moveTo(0, -r * 0.45); g.quadraticCurveTo(r * 0.25, -r * 0.75, r * 0.1, -r * 0.88); g.stroke();
    g.fillStyle = '#ffe066'; poly(g, ngon(5, r * 0.16, -Math.PI / 2).map(([x, y], i) => [x + r * 0.1, y - r * 0.92])); g.fill();
  } else {
    // 흔들기: 동그랗게 도는 두 화살표
    g.lineWidth = r * 0.2; g.strokeStyle = '#ffcf4a'; g.lineCap = 'round';
    for (const a0 of [0, Math.PI]) {
      g.beginPath(); g.arc(0, 0, r * 0.6, a0 + 0.35, a0 + 2.5); g.stroke();
      const ax = Math.cos(a0 + 2.5) * r * 0.6, ay = Math.sin(a0 + 2.5) * r * 0.6;
      g.save(); g.translate(ax, ay); g.rotate(a0 + 2.5 + Math.PI / 2);
      g.fillStyle = '#ffcf4a'; poly(g, [[r * 0.3, 0], [-r * 0.12, -r * 0.26], [-r * 0.12, r * 0.26]]); g.fill();
      g.restore();
    }
    for (const [x, y, c] of [[-0.22, -0.05, 0], [0.18, 0.12, 4]]) { g.save(); g.translate(x * r, y * r); drawGemBody(g, c, r * 0.2); g.restore(); }
  }
  g.restore();
}

// 보물상자(open이면 뚜껑 열리고 빛)
export function drawChest(g, cx, cy, size, open = false, t = 0) {
  const r = size / 2;
  g.save(); g.translate(cx, cy);
  if (open) {
    const rg = g.createRadialGradient(0, -r * 0.2, r * 0.05, 0, -r * 0.2, r * 1.3);
    rg.addColorStop(0, 'rgba(255,240,170,0.95)'); rg.addColorStop(1, 'rgba(255,200,60,0)');
    g.fillStyle = rg; g.beginPath(); g.arc(0, -r * 0.2, r * 1.3, 0, Math.PI * 2); g.fill();
    if (!skin) [[-0.35, -0.2, 0], [0, -0.32, 4], [0.35, -0.2, 3]].forEach(([x, y, c], i) => { g.save(); g.translate(x * r, (y - 0.05 * Math.sin(t * 3 + i)) * r); drawGemBody(g, c, r * 0.2); g.restore(); });
  }
  if (skin) { obj(g, open ? 'chestOpen' : 'chest', size * 1.15); g.restore(); return; }
  // 몸통
  roundRect(g, -r * 0.9, -r * 0.05, r * 1.8, r * 0.95, r * 0.12);
  const bg = g.createLinearGradient(0, -r * 0.05, 0, r * 0.9);
  bg.addColorStop(0, '#a0612a'); bg.addColorStop(1, '#5a3010');
  g.fillStyle = bg; g.fill(); g.lineWidth = r * 0.07; g.strokeStyle = '#3a1d06'; g.stroke();
  g.fillStyle = '#ffcf4a';
  for (const x of [-0.62, 0.48]) g.fillRect(x * r, -r * 0.05, r * 0.14, r * 0.95);
  // 뚜껑
  g.save();
  if (open) { g.translate(0, -r * 0.05); g.rotate(-0.5); g.translate(r * 0.4, -r * 0.35); } else g.translate(0, -r * 0.05);
  g.beginPath(); g.moveTo(-r * 0.9, 0); g.lineTo(-r * 0.9, -r * 0.35); g.quadraticCurveTo(0, -r * 0.85, r * 0.9, -r * 0.35); g.lineTo(r * 0.9, 0); g.closePath();
  const lg = g.createLinearGradient(0, -r * 0.7, 0, 0);
  lg.addColorStop(0, '#b8763a'); lg.addColorStop(1, '#6a3a14');
  g.fillStyle = lg; g.fill(); g.lineWidth = r * 0.07; g.strokeStyle = '#3a1d06'; g.stroke();
  g.restore();
  // 자물쇠
  if (!open) { roundRect(g, -r * 0.14, -r * 0.18, r * 0.28, r * 0.32, r * 0.06); g.fillStyle = '#ffe28a'; g.fill(); g.strokeStyle = '#7a4f06'; g.lineWidth = r * 0.05; g.stroke(); }
  g.restore();
}

// 목표 아이콘: 'rock' | 'ice' | 'cart'
export function drawObjIcon(g, kind, cx, cy, size) {
  g.save(); g.translate(cx, cy);
  const r = size * 0.45;
  if (kind === 'rock') drawRock(g, 1, r, false);
  else if (kind === 'cart') drawCart(g, r);
  else { drawGemBody(g, 4, r * 0.85); drawIce(g, r * 0.85); }
  g.restore();
}

// 작은 보석 아이콘(목표 표시용)
export function drawGemIcon(g, color, cx, cy, size) {
  g.save(); g.translate(cx, cy);
  if (color < 0) drawRock(g, 1, size * 0.45, false); else drawGemBody(g, color, size * 0.45);
  g.restore();
}

// 판 바탕: 동굴 돌판 + 칸 무늬
export function drawBoardBack(g, x0, y0, cell, n, frame = null) {
  const w = cell * n;
  g.save();
  if (frame) frame(x0 - 11, y0 - 11, w + 22);
  else {
  g.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(g, x0 - 8, y0 - 8 + 4, w + 16, w + 16, 16); g.fill();
  const grd = g.createLinearGradient(0, y0, 0, y0 + w);
  grd.addColorStop(0, '#4a3826'); grd.addColorStop(1, '#2e2218');
  g.fillStyle = grd;
  roundRect(g, x0 - 8, y0 - 8, w + 16, w + 16, 16); g.fill();
  g.lineWidth = 3; g.strokeStyle = '#7a5a36'; g.stroke();
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    g.fillStyle = (r + c) % 2 ? 'rgba(255,230,190,0.06)' : 'rgba(0,0,0,0.12)';
    g.fillRect(x0 + c * cell, y0 + r * cell, cell, cell);
  }
  g.restore();
}

export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// 동굴 배경: 지층 색 + 횃불 빛 + 작은 수정
const LAYER_BG = [
  ['#3b2a1c', '#1d140d', '#ffb347'], // 흙
  ['#3a3a40', '#18181d', '#ffcf6b'], // 돌
  ['#2b3150', '#12142a', '#8fd8ff'], // 수정
  ['#4a2016', '#1c0905', '#ff7a3a'], // 용암
  ['#24485a', '#0e1e28', '#bff0ff'], // 얼음
  ['#4a3a12', '#1c1405', '#ffe066'], // 보물
];
export function layerOf(n) { return Math.floor((n - 1) / 5) % 6; }      // 동굴 모습 0~5(구역마다 되풀이)
export function drawCave(g, W, H, layer, t) {
  const [a, b, glow] = LAYER_BG[layer];
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, a); grd.addColorStop(1, b);
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  // 횃불 빛 두 개
  for (const [x, y] of [[20, 120], [W - 20, 120]]) {
    const f = 0.85 + 0.15 * Math.sin(t * 7 + x);
    const rg = g.createRadialGradient(x, y, 4, x, y, 140 * f);
    rg.addColorStop(0, hexA(glow, 0.35)); rg.addColorStop(1, hexA(glow, 0));
    g.fillStyle = rg; g.fillRect(0, 0, W, H);
  }
  // 벽 수정 반짝임
  for (let i = 0; i < 14; i++) {
    const x = (i * 97) % W, y = 60 + ((i * 173) % (H - 80));
    const s = 0.5 + 0.5 * Math.sin(t * 2 + i);
    g.fillStyle = hexA(glow, 0.15 + 0.35 * s);
    poly(g, [[x, y - 4], [x + 2, y], [x, y + 4], [x - 2, y]]); g.fill();
  }
}
function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
export { hexA };
