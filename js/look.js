// 보석 광산 — 새 단장(그림 파일). 동굴 6곳(0~5) 배경·공기·꼬마 광부
// 그림이 전부 준비됐을 때만 켜진다(하나라도 실패하면 옛 모습). 그림 만들기: tools/build_look1.py·build_look2.py
const SRC = { ...Object.fromEntries([0, 1, 2, 3, 4, 5].map(i => ['cave' + i, `assets/cave${i + 1}.png`])), objs: 'assets/objs.png', gems: 'assets/gems1.png', miner: 'assets/miner1.png', lamp: 'assets/lamp1.png' };
let imgs = null;

export function loadLook() {
  const one = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  return Promise.all(Object.values(SRC).map(one)).then((a) => {
    imgs = Object.fromEntries(Object.keys(SRC).map((k, i) => [k, a[i]]));
    return true;
  }, () => false);
}
export const lookReady = () => !!imgs;
export const lookImg = (k) => imgs && imgs[k];

// ---------- 꼬마 광부 ----------
// 그림판: 128칸 9×4줄. 줄 0 숨쉬기 1 곡괭이질 2 만세 3 아쉬움
const ANIM = {
  idle: { row: 0, n: 7, fps: 6, loop: true, rank: 0 },
  dig: { row: 1, n: 9, fps: 18, loop: false, rank: 1 },
  cheer: { row: 2, n: 9, fps: 13, loop: false, rank: 2 },
  win: { row: 2, n: 9, fps: 11, loop: 3, rank: 3 },       // loop 숫자 = 되풀이할 때 돌아갈 칸
  sad: { row: 3, n: 7, fps: 8, loop: false, rank: 3, hold: true },
};
export class Miner {
  constructor() { this.name = 'idle'; this.t = 0; }
  // 더 급한 동작만 끼어든다. 같은 급이면 하던 동작을 끝까지(win·sad는 끝까지 유지)
  play(name) {
    if (ANIM[name].rank <= ANIM[this.name].rank) return false;
    this.name = name; this.t = 0; return true;
  }
  update(dt) {
    this.t += dt;
    const a = ANIM[this.name];
    if (!a.loop && !a.hold && this.t >= a.n / a.fps * 1000) { this.name = 'idle'; this.t = 0; }
  }
  frame() {
    const a = ANIM[this.name], i = Math.floor(this.t / 1000 * a.fps);
    if (!a.loop || i < a.n) return [Math.min(a.n - 1, i), a.row];
    const s = a.loop === true ? 0 : a.loop;
    return [s + (i - a.n) % (a.n - s), a.row];
  }
  draw(g, x, y, size) {
    const [c, r] = this.frame();
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(x + size * 0.5, y + size * 0.905, size * 0.24, size * 0.035, 0, 0, Math.PI * 2); g.fill();
    g.drawImage(imgs.miner, c * 128, r * 128, 128, 128, x, y, size, size);
  }
}

// ---------- 뒤 배경(창 전체) ----------
// 동굴마다: 불빛 자리(그림 좌표)·불빛 색·떠다니는 것
const AIR = [
  { lamps: [[75, 108], [314, 108]], glow: '255,190,90', kind: 'dust', color: '255,214,140' },
  { lamps: [[75, 108], [314, 108]], glow: '255,190,90', kind: 'dust', color: '220,220,235' },
  { lamps: [[60, 70], [325, 90]], glow: '70,220,230', kind: 'twinkle', color: '170,250,255' },
  { lamps: [[85, 190], [322, 250]], glow: '255,110,40', kind: 'ember', color: '255,150,60' },
  { lamps: [[75, 108], [314, 108]], glow: '255,200,120', kind: 'snow', color: '240,250,255' },
  { lamps: [[70, 175], [312, 175]], glow: '255,180,70', kind: 'twinkle', color: '255,225,120' },
];
// 그림을 창에 꽉 차게(cover) 놓는 자리
export function coverBox(w, h) {
  const s = Math.max(w / 384, h / 688);
  return { s, x: (w - 384 * s) / 2, y: (h - 688 * s) / 2 };
}
let bgKey = '';
// 매 프레임 불러도 됨: 보임·창 크기가 바뀐 때만 다시 그림
export function syncBackdrop(el, cave, hue = 0) {     // cave -1 = 숨김, hue = 구역 색 돌리기
  const on = cave >= 0;
  const w = window.innerWidth, h = window.innerHeight, d = Math.min(window.devicePixelRatio || 1, 2);
  const key = on ? `${cave}/${hue}:${w}x${h}@${d}` : '';
  if (key === bgKey) return;
  bgKey = key;
  el.hidden = !on;
  if (!on) return;
  el.width = Math.round(w * d); el.height = Math.round(h * d);
  const g = el.getContext('2d'), b = coverBox(w, h);
  g.scale(d, d); g.imageSmoothingQuality = 'high';
  if (hue) g.filter = `hue-rotate(${hue}deg)`;
  g.drawImage(imgs['cave' + cave], b.x, b.y, 384 * b.s, 688 * b.s);
}
// 게임 캔버스 위 공기: 등불 깜빡임 + 떠다니는 먼지. box = 게임 화면의 창 안 자리 {left, top, scale}
export function drawAir(g, W, H, t, box, cave = 0, lamp = true) {
  const air = AIR[cave];
  const b = coverBox(window.innerWidth, window.innerHeight);
  g.save(); g.globalCompositeOperation = 'lighter';
  const spots = air.lamps.map(([lx, ly]) => [(b.x + lx * b.s - box.left) / box.scale, (b.y + ly * b.s - box.top) / box.scale]);
  if (lamp) spots.push([94, 566]);                      // 바닥 등불
  for (const [i, [x, y]] of spots.entries()) {
    const a = 0.16 + 0.05 * Math.sin(t * 6 + i * 2) + 0.03 * Math.sin(t * 17 + i);
    const rg = g.createRadialGradient(x, y, 4, x, y, 120);
    rg.addColorStop(0, i < 2 ? `rgba(${air.glow},${a})` : `rgba(255,190,90,${a})`); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(x - 120, y - 120, 240, 240);
  }
  for (let i = 0; i < 16; i++) {
    const sx = i * 73, sy = i * 131, v = i % 4;
    let x, y, a = 0.12 + 0.12 * Math.sin(t * 1.7 + i * 2), r = 1 + i % 3 * 0.5;
    if (air.kind === 'snow') { x = (sx + Math.sin(t * 0.8 + i) * 14 + W) % W; y = (sy + t * (16 + v * 7)) % H; a = 0.55; r = 1.2 + i % 3 * 0.6; }
    else if (air.kind === 'ember') { x = (sx + Math.sin(t * 1.6 + i) * 10 + W) % W; y = H - ((sy + t * (26 + v * 12)) % H); a = 0.35 + 0.3 * Math.sin(t * 7 + i); }
    else if (air.kind === 'twinkle') { x = sx % W; y = sy % H; a = Math.max(0, Math.sin(t * 1.5 + i * 1.9)) * 0.7; r = 1.6; }
    else { x = (sx + t * (4 + i % 3 * 3)) % W; y = H - ((sy + t * (7 + v * 3)) % H); }
    g.fillStyle = `rgba(${air.color},${a})`;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    if (air.kind === 'twinkle') { g.fillRect(x - 4, y - 0.4, 8, 0.8); g.fillRect(x - 0.4, y - 4, 0.8, 8); }
  }
  g.restore();
  if (!lamp) return;
  g.fillStyle = 'rgba(0,0,0,0.4)'; g.beginPath(); g.ellipse(94, 590, 20, 4, 0, 0, Math.PI * 2); g.fill();
  g.drawImage(imgs.lamp, 70, 532, 48, 60);
}

// 나무 판(정보판·보석판 틀)
export function woodPanel(g, rr, x, y, w, h, r, inner) {
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.45)'; rr(g, x, y + 4, w, h, r); g.fill();
  const wd = g.createLinearGradient(0, y, 0, y + h);
  wd.addColorStop(0, '#a2652f'); wd.addColorStop(0.5, '#7d4a20'); wd.addColorStop(1, '#5a3114');
  g.fillStyle = wd; rr(g, x, y, w, h, r); g.fill();
  g.lineWidth = 2; g.strokeStyle = '#2e1808'; g.stroke();
  g.strokeStyle = 'rgba(255,214,150,0.45)'; g.lineWidth = 1; rr(g, x + 1.8, y + 1.8, w - 3.6, h - 3.6, r - 1.5); g.stroke();
  g.fillStyle = inner; rr(g, x + 6, y + 6, w - 12, h - 12, r - 5); g.fill();
  g.strokeStyle = '#2e1808'; g.lineWidth = 1.5; g.stroke();
  for (const [bx, by] of [[x + 6, y + 6], [x + w - 6, y + 6], [x + 6, y + h - 6], [x + w - 6, y + h - 6]]) {   // 놋쇠 못
    g.beginPath(); g.arc(bx, by, 3.6, 0, Math.PI * 2); g.fillStyle = '#d9a441'; g.fill(); g.strokeStyle = '#4a2a0c'; g.lineWidth = 1; g.stroke();
    g.beginPath(); g.arc(bx - 1, by - 1, 1.1, 0, Math.PI * 2); g.fillStyle = '#fff0b8'; g.fill();
  }
  g.restore();
}
