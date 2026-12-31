// 보석 광산 — 한 판 진행: 입력 → 엔진(play) → 단계 목록을 차례로 애니메이션
import { N, newState, play, canSwap, adjacent, goalDone, bonusRound, bestMove, starsOf, isGem, isCart, cloneGrid, canUseTool, useTool, TOOLS } from './board.js';
import { drawCell, drawBoardBack, drawGemIcon, drawObjIcon, drawTool, drawCave, layerOf, roundRect, GEM_COLORS } from './render.js';
import { LAYERS } from './stages.js';
import { lookReady, Miner, drawAir, woodPanel } from './look.js';

export const W = 360, H = 640;
export const CELL = 42;
export const BX = (W - CELL * N) / 2, BY = 176;

const DUR = { swap: 150, back: 260, clear: 260, fall: 0, shuffle: 520, bonus: 220, cart: 340, tool: 230 };
// 도구 막대(판 아래)
export const TOOL_Y = 566, TOOL_R = 27;
export const TOOL_X = { pick: 150, dyn: 222, shake: 294 };
const TOOL_LABEL = { pick: '곡괭이', dyn: '다이너마이트', shake: '흔들기' };
const PRAISE = { 2: ['좋아!', '#bff0ff'], 3: ['멋져요!', '#ffe066'], 4: ['대단해요!', '#ffad2e'], 5: ['굉장해요!!', '#ff7a5a'] };
const INTRO = {
  ice: ['얼음 속 보석은 못 옮겨요', '옆에서 터뜨리면 녹아요'],
  cart: ['수레 옆에서 보석을 터뜨리면', '한 칸씩 굴러 내려가요'],
};
const DECO = new Set(['p', 'star', 'shard', 'fly', 'pop']), DECO_MAX = 220;   // 장식 입자만 상한(글자·광선은 안 지움)
const ease = (t) => 1 - Math.pow(1 - t, 3);
const easeIn = (t) => t * t;

export class Game {
  constructor(stage, seed, hooks) {
    this.stage = stage;
    this.hooks = hooks;              // {sfx, vibrate, onEnd(result), toolCount(k), requestTool(k)→Promise<bool>, toast(msg)}
    this.st = newState(stage, seed);
    this.grid = cloneGrid(this.st.grid);   // 지금 화면에 보이는 판(스냅샷, 엔진 칸과 분리)
    this.shown = { score: 0, moves: stage.moves, collected: [0, 0, 0, 0, 0, 0], rocks: 0, ice: 0, carts: 0 };
    this.queue = [];                 // 남은 단계
    this.cur = null;                 // {step, from, t, dur}
    this.state = 'idle';             // idle | anim | toolwait | bonus | end
    this.aim = null;                 // 조준 중인 도구(pick | dyn)
    this.sel = null;                 // 탭으로 고른 칸
    this.drag = null;
    this.idle = 0;                   // 손 안 댄 시간(ms)
    this.hint = null;
    this.fx = [];                    // 입자·광선·글자
    this.banner = stage.intro ? 4000 : 2200;   // 목표 안내 띠(ms), 새 장애물 첫 판은 길게
    this.cascade = 0;
    this.time = 0;
    this.result = null;
    this.shake = 0; this.shakeDur = 1; this.shakeAmp = 0;
    this.flash = 0;
    this.miner = new Miner();
    this.praised = 0;                // 이번 이동에서 띄운 칭찬 단계
  }
  get look() { return lookReady(); }              // 그림이 전부 준비되면 새 단장
  shakeIt(amp, ms) { if (amp >= this.shakeAmp * (this.shake / this.shakeDur)) { this.shakeAmp = amp; this.shake = ms; this.shakeDur = ms; } }
  toolAt(x, y) {
    for (const k of TOOLS) if (Math.hypot(x - TOOL_X[k], y - TOOL_Y) <= TOOL_R + 6) return k;
    return null;
  }

  // ---------- 입력 (논리 좌표) ----------
  cellAt(x, y) {
    const c = Math.floor((x - BX) / CELL), r = Math.floor((y - BY) / CELL);
    return r >= 0 && r < N && c >= 0 && c < N ? [r, c] : null;
  }
  down(x, y) {
    if (this.banner > 0) { this.banner = 0; }
    this.idle = 0; this.hint = null; this.hintTried = false;
    if (this.state === 'bonus') { this.skipBonus(); return; }
    if (this.state !== 'idle') return;
    const tk = this.toolAt(x, y);
    if (tk) { this.sel = null; this.pressTool(tk); return; }
    const p = this.cellAt(x, y);
    if (this.aim) {
      if (p) this.fireTool(this.aim, p[0], p[1]); else { this.aim = null; this.hooks.sfx('tap'); }
      return;
    }
    if (!p) { this.sel = null; return; }
    this.drag = { p, x, y, done: false };
  }

  // ---------- 광부 도구 ----------
  pressTool(k) {
    if (this.aim === k) { this.aim = null; this.hooks.sfx('tap'); return; }
    if (this.hooks.toolCount(k) < 1) { this.aim = null; this.hooks.sfx('nope'); this.hooks.toast('지도의 도구 가게에서 금화로 살 수 있어요'); return; }
    if (k === 'shake') { this.aim = null; this.fireTool('shake', -1, -1); return; }
    this.aim = k; this.hooks.sfx('tap');
  }
  fireTool(k, r, c) {
    if (!canUseTool(this.st, k, r, c)) {
      this.hooks.sfx('nope');
      if (k === 'pick' && r >= 0 && isCart(this.st.grid[r][c])) this.hooks.toast('수레는 깰 수 없어요');
      return;
    }
    // 저장(도구 한 개 쓰기)이 끝난 뒤에만 효과를 낸다 — 그동안 입력 잠금
    this.aim = null; this.sel = null; this.hint = null;
    this.state = 'toolwait';
    Promise.resolve(this.hooks.requestTool(k)).then((ok) => {
      if (this.state !== 'toolwait') return;
      if (!ok) { this.state = 'idle'; return; }
      const res = useTool(this.st, k, r, c);
      if (!res.ok) { this.state = 'idle'; return; }
      this.cascade = 0; this.praised = 0;
      this.queue.push(...res.steps);
      this.state = 'anim';
      this.next();
    }, () => { if (this.state === 'toolwait') this.state = 'idle'; });
  }
  move(x, y) {
    if (!this.drag || this.drag.done || this.state !== 'idle') return;
    const dx = x - this.drag.x, dy = y - this.drag.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < CELL * 0.35) return;
    const [r, c] = this.drag.p;
    const to = Math.abs(dx) > Math.abs(dy) ? [r, c + Math.sign(dx)] : [r + Math.sign(dy), c];
    this.drag.done = true;
    this.sel = null;
    this.trySwap(this.drag.p, to);
  }
  up(x, y) {
    const d = this.drag; this.drag = null;
    if (!d || d.done || this.state !== 'idle') return;
    const p = d.p;
    const movable = (q) => { const x = this.grid[q[0]][q[1]]; return isGem(x) || isCart(x); };
    if (!this.sel) { if (movable(p)) { this.sel = p; this.hooks.sfx('tap'); } return; }
    if (this.sel[0] === p[0] && this.sel[1] === p[1]) { this.sel = null; return; }
    if (adjacent(this.sel, p)) { const a = this.sel; this.sel = null; this.trySwap(a, p); return; }
    this.sel = movable(p) ? p : null;
  }

  trySwap(a, b) {
    if (b[0] < 0 || b[0] >= N || b[1] < 0 || b[1] >= N) return;
    if (!canSwap(this.st.grid, a, b)) {
      const x = this.grid[a[0]][a[1]], y = this.grid[b[0]][b[1]];
      if ((isGem(x) || isCart(x)) && (isGem(y) || isCart(y))) { this.startStep({ type: 'back', a, b }); this.hooks.sfx('nope'); this.hooks.vibrate(25); }
      return;
    }
    const res = play(this.st, a, b);
    if (!res.ok) return;
    this.cascade = 0; this.praised = 0;
    this.queue.push(...res.steps);
    this.state = 'anim';
    this.next();
  }

  // ---------- 단계 진행 ----------
  startStep(step) {
    const from = this.grid;
    let dur = DUR[step.type] ?? 200;
    if (step.type === 'fall') {
      let far = 1;
      for (const m of step.moves) far = Math.max(far, m.to[0] - m.from[0]);
      for (const s of step.spawns) far = Math.max(far, s.to[0] - s.fromRow);
      dur = 120 + far * 45;
    }
    this.cur = { step, from, t: 0, dur };
    if (step.type === 'back') this.state = this.state === 'idle' ? 'back' : this.state;
    this.onStepStart(step);
  }
  next() {
    if (this.queue.length) { this.startStep(this.queue.shift()); return; }
    this.cur = null;
    this.afterQueue();
  }
  afterQueue() {
    if (this.state === 'back') { this.state = 'idle'; return; }
    if (this.state === 'bonus') { this.finish(true); return; }
    // 표시값을 엔진 값과 맞춤(어긋남 방지)
    this.syncShown();
    if (goalDone(this.st)) {
      this.hooks.sfx('goal');
      const steps = bonusRound(this.st);   // 결과를 먼저 다 계산(탭은 연출만 건너뜀)
      if (steps.length) { this.state = 'bonus'; this.queue.push(...steps); this.addText(W / 2, BY + CELL * 4, '남은 이동 보너스!', '#ffe066', 22); this.next(); }
      else this.finish(true);
      return;
    }
    if (this.st.moves <= 0) { this.finish(false); return; }
    this.state = 'idle';
  }
  syncShown() {
    this.shown.score = this.st.score;
    this.shown.moves = this.st.moves;
    this.shown.collected = this.st.collected.slice();
    this.shown.rocks = this.st.rocksBroken;
    this.shown.ice = this.st.iceBroken;
    this.shown.carts = this.st.cartsDone;
  }
  skipBonus() {
    // 남은 연출을 건너뛰고 마지막 판으로
    const last = [this.cur && this.cur.step, ...this.queue].filter(Boolean).pop();
    if (last) this.grid = last.grid;
    this.queue = []; this.cur = null; this.fx = [];
    this.finish(true);
  }
  finish(win) {
    if (this.state === 'end') return;
    this.aim = null;
    this.syncShown();
    this.state = 'end';
    this.result = { win, score: this.st.score, stars: win ? starsOf(this.st) : 0, left: win ? [] : this.goalRows().filter(x => x.left > 0) };
    this.miner.play(win ? 'win' : 'sad');
    // 결과는 update()에서 시간이 지나면 알림(멈춘 동안엔 시간이 안 흘러 결과를 잃지 않음)
    this.endWait = win ? 500 : 700;
    this.reported = false;
  }

  onStepStart(s) {
    const cx = (c) => BX + c * CELL + CELL / 2, cy = (r) => BY + r * CELL + CELL / 2;
    if (s.type === 'swap') { this.shown.moves = Math.max(0, this.shown.moves - 1); this.hooks.sfx('swap'); }
    if (s.type === 'bonus') { this.shown.moves = Math.max(0, this.shown.moves - 1); this.hooks.sfx('bonus'); this.burst(cx(s.c), cy(s.r), '#ffe066', 10); }
    if (s.type === 'shuffle') { this.addText(W / 2, BY + CELL * 4, '섞는 중!', '#bff0ff', 22); this.hooks.sfx('shuffle'); this.shakeIt(3, 300); }
    if (s.type === 'tool') {
      if (s.kind === 'pick') { this.hooks.sfx('pick'); this.hooks.vibrate(30); this.shakeIt(3, 140); this.fx.push({ k: 'tool', kind: 'pick', x: cx(s.c), y: cy(s.r), life: 230, t: 0 }); }
      if (s.kind === 'dyn') { this.hooks.sfx('dyn'); this.hooks.vibrate([30, 40, 80]); this.fx.push({ k: 'tool', kind: 'dyn', x: cx(s.c), y: cy(s.r), life: 230, t: 0 }); }
      if (s.kind === 'shake') this.fx.push({ k: 'tool', kind: 'shake', x: TOOL_X.shake, y: TOOL_Y, life: 230, t: 0 });
    }
    if (s.type === 'cart') {
      this.shown.score += s.score;
      for (const gt of s.got) {
        this.shown.carts++;
        this.burst(cx(gt.c), cy(gt.r), '#ffe066', 16);
        this.sparkle(cx(gt.c), cy(gt.r), 8);
        this.addText(cx(gt.c), cy(gt.r) - 20, '+200', '#ffe066', 20);
      }
      this.hooks.sfx('cart'); this.hooks.vibrate(50); this.shakeIt(4, 220);
    }
    if (s.type === 'clear') {
      this.cascade++;
      this.shown.score += s.score;
      if (this.state !== 'bonus') this.miner.play(this.cascade >= 3 || s.fired.some(f => !['row', 'col', 'bomb'].includes(f.sp)) ? 'cheer' : 'dig');
      if (this.look) this.shatter(s.cleared);
      for (const x of s.cleared) {
        if (x.color >= 0) this.shown.collected[x.color]++;
        if (!this.look) this.burst(cx(x.c), cy(x.r), x.color >= 0 ? GEM_COLORS[x.color].light : '#ffffff', 5);
      }
      for (const rk of s.rocks) { if (rk.broke) { this.shown.rocks++; this.burst(cx(rk.c), cy(rk.r), '#c9bba6', 9); } else this.burst(cx(rk.c), cy(rk.r), '#a89a86', 4); }
      for (const ic of s.ice || []) { if (ic.broke) this.shown.ice++; this.burst(cx(ic.c), cy(ic.r), '#e6f8ff', 10); this.ring(cx(ic.c), cy(ic.r), '#bff0ff'); }
      if ((s.ice || []).length) this.hooks.sfx('ice');
      for (const f of s.fired) this.fireFx(f);
      for (const m of s.made) this.ring(cx(m.c), cy(m.r), '#ffffff');
      if (s.cleared.length) {
        const mid = s.cleared[Math.floor(s.cleared.length / 2)];
        this.addText(cx(mid.c), cy(mid.r), '+' + s.score, '#fff', 16 + Math.min(8, this.cascade * 2));
      }
      this.hooks.sfx(s.fired.length ? 'blast' : 'pop', this.cascade);
      // 손맛: 특수 종류마다 흔들림 세기·번쩍임·별 불꽃
      for (const f of s.fired) {
        const big = f.sp === 'rainbow' || f.sp === 'rainbow2';
        const combo = f.sp === 'cross' || f.sp === 'cross3' || f.sp === 'bomb2' || f.sp === 'dyn';
        this.shakeIt(big ? 9 : combo ? 7 : 4, big ? 380 : combo ? 300 : 180);
        if (big || combo) this.flash = 120;
        this.sparkle(cx(f.c), cy(f.r), big ? 14 : 7);
      }
      if (s.fired.length) this.hooks.vibrate(40);
      // 연쇄 칭찬: 2 좋아! → 3 멋져요! → 4 대단해요! → 5+ 굉장해요!!
      const lv = Math.min(5, this.cascade);
      if (lv >= 2 && lv > this.praised && this.state !== 'bonus') {
        this.praised = lv;
        const [txt, col] = PRAISE[lv];
        this.fx.push({ k: 'praise', text: txt, color: col, life: 900, t: 0, size: 26 + lv * 3 });
        this.hooks.sfx('praise', lv);
        if (lv >= 4) this.hooks.vibrate(30);
      }
    }
  }

  // ---------- 효과 ----------
  burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 60 + Math.random() * 140;
      this.fx.push({ k: 'p', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 500 + Math.random() * 300, t: 0, color, s: 2 + Math.random() * 3 });
    }
  }
  // 새 단장: 같은 색 보석 조각 + 목표로 날아가는 빛(숫자는 이미 올랐고, 보기만 하는 효과)
  shatter(cleared) {
    const gems = cleared.filter(x => x.color >= 0);
    const each = gems.length > 16 ? 4 : 7;
    for (const x of gems) {
      const px = BX + x.c * CELL + CELL / 2, py = BY + x.r * CELL + CELL / 2, gc = GEM_COLORS[x.color];
      this.fx.push({ k: 'pop', x: px, y: py, life: 240, t: 0, color: gc.light });
      for (let i = 0; i < each; i++) {
        const a = Math.random() * Math.PI * 2, v = 70 + Math.random() * 170;
        this.fx.push({ k: 'shard', x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 90, rot: a, vr: (Math.random() - 0.5) * 18, life: 520 + Math.random() * 320, t: 0, s: 3 + Math.random() * 4.5, color: [gc.base, gc.light, gc.dark][i % 3], edge: gc.light });
      }
    }
    const goals = this.stage.goal.type === 'collect' ? this.stage.goal.items.map(i => i.color) : null;
    gems.filter(x => !goals || goals.includes(x.color)).slice(0, Math.max(0, 6 - this.fx.filter(f => f.k === 'fly').length)).forEach((x, i) => {
      const [tx, ty] = goals ? [40 + goals.indexOf(x.color) * 100, 88] : [Math.min(268, 140 + 132 * Math.min(1, this.shown.score / (this.stage.star3 * 1.1))), 121];
      this.fx.push({ k: 'fly', x0: BX + x.c * CELL + CELL / 2, y0: BY + x.r * CELL + CELL / 2, x1: tx, y1: ty, life: 520 + i * 60, t: 0, color: GEM_COLORS[x.color].light });
    });
  }
  ring(x, y, color) { this.fx.push({ k: 'ring', x, y, life: 380, t: 0, color }); }
  sparkle(x, y, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 120;
      this.fx.push({ k: 'star', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 600 + Math.random() * 300, t: 0, s: 3 + Math.random() * 3 });
    }
  }
  addText(x, y, text, color, size) { this.fx.push({ k: 'txt', x, y, text, color, size, life: 900, t: 0 }); }
  fireFx(f) {
    const cx = BX + f.c * CELL + CELL / 2, cy = BY + f.r * CELL + CELL / 2;
    const col = f.color >= 0 ? GEM_COLORS[f.color].light : '#ffffff';
    if (f.sp === 'row' || f.sp === 'cross' || f.sp === 'cross3') this.fx.push({ k: 'beam', dir: 'h', x: cx, y: cy, w: f.sp === 'cross3' ? 3 : 1, life: 320, t: 0, color: col });
    if (f.sp === 'col' || f.sp === 'cross' || f.sp === 'cross3') this.fx.push({ k: 'beam', dir: 'v', x: cx, y: cy, w: f.sp === 'cross3' ? 3 : 1, life: 320, t: 0, color: col });
    if (f.sp === 'bomb' || f.sp === 'bomb2') this.fx.push({ k: 'boom', x: cx, y: cy, r: f.sp === 'bomb2' ? 2.5 : 1.5, life: 380, t: 0 });
    if (f.sp === 'rainbow' || f.sp === 'rainbow2') {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const x = this.grid[r][c];
        if (f.sp === 'rainbow2' || (x && x.t === 'gem' && x.color === f.color)) this.fx.push({ k: 'bolt', x0: cx, y0: cy, x1: BX + c * CELL + CELL / 2, y1: BY + r * CELL + CELL / 2, life: 360, t: 0 });
      }
    }
  }

  // ---------- 매 프레임 ----------
  update(dt) {
    this.time += dt / 1000;
    if (this.banner > 0) this.banner -= dt;
    if (this.state === 'end' && !this.reported) {
      this.endWait -= dt;
      if (this.endWait <= 0) { this.reported = true; this.hooks.onEnd(this.result); }
    }
    this.miner.update(dt);
    if (this.shake > 0) this.shake -= dt;
    if (this.flash > 0) this.flash -= dt;
    if (this.cur) {
      this.cur.t += dt;
      if (this.cur.t >= this.cur.dur) {
        const s = this.cur.step;
        if (s.grid) this.grid = s.grid;
        this.next();
      }
    } else if (this.state === 'idle') {
      this.idle += dt;
      if (!this.hint && !this.hintTried && this.idle > this.stage.hintDelay) { this.hintTried = true; this.hint = bestMove(this.st.grid); }
    }
    for (const f of this.fx) {
      f.t += dt;
      if (f.k === 'p' || f.k === 'star' || f.k === 'shard') { f.x += f.vx * dt / 1000; f.y += f.vy * dt / 1000; f.vy += 420 * dt / 1000; }
      if (f.k === 'txt') f.y -= 30 * dt / 1000;
    }
    this.fx = this.fx.filter(f => f.t < f.life);
    let over = !this.look ? 0 : this.fx.reduce((n, f) => n + DECO.has(f.k), 0) - DECO_MAX;
    if (over > 0) this.fx = this.fx.filter(f => !(DECO.has(f.k) && over-- > 0));   // 오래된 것부터
  }

  goalRows() {
    const gl = this.stage.goal;
    if (gl.type === 'score') return [{ kind: 'score', left: Math.max(0, gl.n - this.shown.score), total: gl.n }];
    if (gl.type === 'collect') return gl.items.map(it => ({ kind: 'color', color: it.color, left: Math.max(0, it.n - this.shown.collected[it.color]), total: it.n }));
    if (gl.type === 'ice') return [{ kind: 'ice', left: Math.max(0, this.st.iceTotal - this.shown.ice), total: this.st.iceTotal }];
    if (gl.type === 'carts') return [{ kind: 'cart', left: Math.max(0, this.st.cartsTotal - this.shown.carts), total: this.st.cartsTotal }];
    return [{ kind: 'rock', left: Math.max(0, this.st.rocksTotal - this.shown.rocks), total: this.st.rocksTotal }];
  }

  // 칸마다 그릴 위치 계산
  layout() {
    const out = [];
    const cur = this.cur;
    const pos = (r, c) => [BX + c * CELL + CELL / 2, BY + r * CELL + CELL / 2];
    if (!cur) {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const x = this.grid[r][c]; if (x) out.push({ x, p: pos(r, c), s: 1, a: 1 }); }
      return out;
    }
    const s = cur.step, k = Math.min(1, cur.t / cur.dur);
    const from = cur.from;
    if (s.type === 'back') {
      const q = k < 0.5 ? ease(k * 2) : ease((1 - k) * 2);
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const x = from[r][c]; if (!x) continue;
        let p = pos(r, c);
        if (r === s.a[0] && c === s.a[1]) { const t = pos(...s.b); p = [p[0] + (t[0] - p[0]) * q * 0.6, p[1] + (t[1] - p[1]) * q * 0.6]; }
        if (r === s.b[0] && c === s.b[1]) { const t = pos(...s.a); p = [p[0] + (t[0] - p[0]) * q * 0.6, p[1] + (t[1] - p[1]) * q * 0.6]; }
        out.push({ x, p, s: 1, a: 1 });
      }
      return out;
    }
    // from / to 에서 id로 짝 맞추기
    const fromPos = new Map(), toPos = new Map();
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (from[r][c]) fromPos.set(from[r][c].id, [r, c, from[r][c]]);
      if (s.grid[r][c]) toPos.set(s.grid[r][c].id, [r, c, s.grid[r][c]]);
    }
    const spawnFrom = new Map();
    if (s.type === 'fall') for (const sp of s.spawns) spawnFrom.set(sp.id, sp.fromRow);
    const e = s.type === 'fall' ? easeIn(k) : ease(k);
    for (const [id, [r1, c1, x1]] of toPos) {
      const f = fromPos.get(id);
      const p1 = pos(r1, c1);
      if (f) {
        const p0 = pos(f[0], f[1]);
        const cell = (s.type === 'clear' && x1.t === 'rock' && f[2].hp !== x1.hp) ? { ...x1 } : x1;
        let scl = 1;
        if (s.type === 'bonus' && r1 === s.r && c1 === s.c) scl = 1 + 0.3 * Math.sin(k * Math.PI);
        if (s.type === 'clear' && x1.t === 'rock' && f[2].hp !== x1.hp) p1[0] += Math.sin(k * 40) * 3 * (1 - k);
        out.push({ x: cell, p: [p0[0] + (p1[0] - p0[0]) * e, p0[1] + (p1[1] - p0[1]) * e], s: scl, a: 1 });
      } else if (spawnFrom.has(id)) {
        const p0 = pos(spawnFrom.get(id), c1);
        out.push({ x: x1, p: [p1[0], p0[1] + (p1[1] - p0[1]) * e], s: 1, a: 1, clip: true });
      } else {
        out.push({ x: x1, p: p1, s: 0.3 + 0.7 * ease(k) + 0.15 * Math.sin(k * Math.PI), a: 1 }); // 새 특수 등장
      }
    }
    if (s.type === 'clear') {
      for (const [id, [r0, c0, x0]] of fromPos) if (!toPos.has(id)) out.push({ x: x0, p: pos(r0, c0), s: 1 + 0.25 * k, a: 1 - k });
    }
    if (s.type === 'cart') {
      for (const [id, [r0, c0, x0]] of fromPos) if (!toPos.has(id)) { const p = pos(r0, c0); out.push({ x: x0, p: [p[0], p[1] + CELL * 0.6 * ease(k)], s: 1 - 0.3 * k, a: 1 - k }); }
    }
    return out;
  }

  // ---------- 그리기 ----------
  // box: 게임 화면이 창에서 놓인 자리(새 단장 등불 맞추기)
  draw(g, pxScale, box = { left: 0, top: 0, scale: 1 }) {
    const t = this.time, look = this.look;
    if (look) { g.clearRect(0, 0, W, H); drawAir(g, W, H, t, box, layerOf(this.stage.n)); }
    else drawCave(g, W, H, layerOf(this.stage.n), t);
    this.drawHud(g);
    g.save();
    if (this.shake > 0) { const a = this.shakeAmp * Math.max(0, this.shake / this.shakeDur); g.translate((Math.random() - 0.5) * 2 * a, (Math.random() - 0.5) * 2 * a); }
    drawBoardBack(g, BX, BY, CELL, N, look ? (x, y, w) => woodPanel(g, roundRect, x, y, w, w, 15, 'rgba(30,19,12,0.93)') : null);
    // 고른 칸 / 힌트
    const mark = (r, c, color, a) => { g.save(); g.globalAlpha = a; g.strokeStyle = color; g.lineWidth = 3; roundRect(g, BX + c * CELL + 2, BY + r * CELL + 2, CELL - 4, CELL - 4, 9); g.stroke(); g.restore(); };
    if (this.sel && this.state === 'idle') mark(this.sel[0], this.sel[1], '#ffffff', 0.9);
    if (this.hint && this.state === 'idle') { const a = 0.4 + 0.5 * (0.5 + 0.5 * Math.sin(t * 8)); for (const p of this.hint) mark(p[0], p[1], '#ffe066', a); }
    g.save();
    g.beginPath(); g.rect(BX - 4, BY - 2, CELL * N + 8, CELL * N + 6); g.clip();
    for (const it of this.layout()) {
      let sc = it.s;
      if (this.hint && this.state === 'idle' && this.hint.some(p => it.x === this.grid[p[0]][p[1]])) sc *= 1 + 0.06 * Math.sin(t * 8);
      drawCell(g, it.x, it.p[0], it.p[1], CELL * 0.98, CELL * 0.98 * pxScale, t, sc, it.a);
    }
    g.restore();
    if (look) this.drawGlints(g, t);
    if (this.flash > 0) { g.save(); g.globalAlpha = 0.45 * (this.flash / 120); g.fillStyle = '#fffbe6'; roundRect(g, BX - 8, BY - 8, CELL * N + 16, CELL * N + 16, 16); g.fill(); g.restore(); }
    this.drawFx(g);
    g.restore();
    this.drawTools(g, t);
    if (this.aim && this.state === 'idle') {
      g.save(); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '900 15px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif';
      g.lineWidth = 4; g.strokeStyle = 'rgba(40,20,5,0.9)';
      const msg = this.aim === 'pick' ? '곡괭이로 깰 칸을 눌러요' : '다이너마이트를 놓을 칸을 눌러요';
      g.strokeText(msg, W / 2, BY - 13); g.fillStyle = '#ffe066'; g.fillText(msg, W / 2, BY - 13);
      g.restore();
    }
    if (this.banner > 0) this.drawBanner(g);
  }

  // 가만히 있는 보석이 하나씩 돌아가며 반짝
  drawGlints(g, t) {
    if (this.cur) return;
    for (let i = 0; i < 2; i++) {
      const u = t / 1.3 + i * 0.5, k = u % 1, n = Math.floor(u) * 37 + i * 23;
      const r = n % N, c = (n * 5 + 3) % N;
      if (!isGem(this.grid[r][c]) || k > 0.55) continue;
      const q = Math.sin(k / 0.55 * Math.PI) * 8;
      g.save(); g.translate(BX + c * CELL + CELL * 0.33, BY + r * CELL + CELL * 0.3); g.rotate(k * 1.2); g.fillStyle = '#ffffff';
      g.beginPath(); for (let j = 0; j < 8; j++) { const a = j / 8 * Math.PI * 2, rr = j % 2 ? q * 0.18 : q; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); g.restore();
    }
  }

  drawTools(g, t) {
    g.save();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const k of TOOLS) {
      const x = TOOL_X[k], y = TOOL_Y;
      const n = this.hooks.toolCount ? this.hooks.toolCount(k) : 0;
      const on = this.aim === k;
      const lift = on ? -3 + Math.sin(t * 8) * 1.5 : 0;
      g.globalAlpha = n > 0 ? 1 : 0.45;
      g.beginPath(); g.arc(x, y + lift, TOOL_R, 0, Math.PI * 2);
      g.fillStyle = on ? 'rgba(255,207,74,0.35)' : this.look ? 'rgba(46,24,8,0.88)' : 'rgba(20,12,6,0.6)'; g.fill();
      g.lineWidth = on ? 3.5 : 2; g.strokeStyle = on ? '#ffe066' : 'rgba(255,207,74,0.55)'; g.stroke();
      drawTool(g, k, x, y + lift, TOOL_R * 1.25);
      // 남은 개수
      g.beginPath(); g.arc(x + TOOL_R * 0.72, y - TOOL_R * 0.72 + lift, 10, 0, Math.PI * 2);
      g.fillStyle = n > 0 ? '#ffcf4a' : '#6d6253'; g.fill();
      g.fillStyle = '#4a2408'; g.font = '900 12px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif';
      g.fillText(n > 0 ? String(Math.min(n, 99)) : '+', x + TOOL_R * 0.72, y - TOOL_R * 0.72 + lift + 1);
      g.globalAlpha = 1;
      g.fillStyle = on ? '#ffe066' : '#e8d6b8'; g.font = '700 11px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif';
      if (this.look) {                              // 밝은 동굴에서도 읽히게 이름 뒤에 어두운 판
        const w = g.measureText(TOOL_LABEL[k]).width + 12, f = g.fillStyle;
        g.fillStyle = 'rgba(30,15,4,0.78)'; roundRect(g, x - w / 2, y + TOOL_R + 3, w, 16, 8); g.fill(); g.fillStyle = f;
      }
      g.fillText(TOOL_LABEL[k], x, y + TOOL_R + 11);
    }
    g.restore();
  }

  drawHud(g) {
    const st = this.stage;
    // 위 판
    g.save();
    if (this.look) {
      woodPanel(g, roundRect, 8, 12, W - 16, 136, 16, 'rgba(43,26,14,0.9)');
      this.miner.draw(g, 188, 32, 88);
    } else {
    g.fillStyle = 'rgba(20,12,6,0.55)';
    roundRect(g, 10, 14, W - 20, 132, 18); g.fill();
    g.strokeStyle = 'rgba(255,207,74,0.35)'; g.lineWidth = 2; g.stroke();
    }
    // 판 번호
    g.fillStyle = '#ffcf4a'; g.font = '900 16px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif';
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(`${st.n}판`, 24, 34);
    g.font = '700 12px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif'; g.fillStyle = '#e8d6b8';
    g.fillText(LAYERS[Math.floor((st.n - 1) / 5)].name, 24 + g.measureText(`${st.n}판`).width * 1.35 + 8, 35);
    // 이동 횟수
    const mv = this.shown.moves;
    g.fillStyle = mv <= 3 ? '#ff6b5a' : '#fff4dc';
    g.beginPath(); g.arc(W - 52, 66, 34, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fill();
    g.lineWidth = 3; g.strokeStyle = mv <= 3 ? '#ff6b5a' : '#ffcf4a'; g.stroke();
    g.textAlign = 'center';
    g.fillStyle = mv <= 3 ? '#ff8a7a' : '#fff4dc'; g.font = '900 28px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif';
    g.fillText(String(mv), W - 52, 62);
    g.font = '700 11px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif'; g.fillStyle = '#e8d6b8';
    g.fillText('남은 이동', W - 52, 86);
    // 목표
    g.textAlign = 'left';
    g.font = '700 12px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif'; g.fillStyle = '#e8d6b8';
    g.fillText('목표', 24, 58);
    if (st.hard) { g.fillStyle = '#ffcf4a'; g.font = '900 12px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif'; g.fillText('어려움', 56, 58); }
    const rows = this.goalRows();
    let x = 24;
    for (const row of rows) {
      const done = row.left === 0;
      if (row.kind === 'score') {
        g.font = '900 22px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif';
        g.fillStyle = done ? '#7cf29c' : '#fff4dc';
        g.fillText(done ? '✓ 점수 달성' : `점수 ${row.total.toLocaleString()}`, x, 88);
      } else {
        if (row.kind === 'color') drawGemIcon(g, row.color, x + 16, 88, 30); else drawObjIcon(g, row.kind, x + 16, 88, 30);
        g.font = '900 22px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif';
        g.fillStyle = done ? '#7cf29c' : '#fff4dc';
        g.fillText(done ? '✓' : String(row.left), x + 36, 89);
        x += 100;
      }
    }
    // 점수 + 별 막대
    const sc = this.shown.score;
    g.font = '800 14px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif'; g.fillStyle = '#fff4dc';
    g.fillText(`점수 ${sc.toLocaleString()}`, 24, 122);
    const bx = 140, bw = 132, by = 116, bh = 10;
    const max = st.star3 * 1.1;
    g.fillStyle = 'rgba(0,0,0,0.4)'; roundRect(g, bx, by, bw, bh, 5); g.fill();
    g.fillStyle = '#ffcf4a'; roundRect(g, bx, by, Math.max(4, bw * Math.min(1, sc / max)), bh, 5); g.fill();
    const goalDoneNow = rows.every(r => r.left === 0);
    for (const [v, i] of [[0, 1], [st.star2, 2], [st.star3, 3]]) {
      const sx = i === 1 ? bx - 8 : bx + bw * (v / max);
      const lit = i === 1 ? goalDoneNow : sc >= v && goalDoneNow;
      star(g, sx, by + bh / 2, 8, lit ? '#ffe066' : 'rgba(255,255,255,0.3)');
    }
    g.restore();
  }

  drawBanner(g) {
    const a = Math.min(1, this.banner / 300);
    g.save(); g.globalAlpha = a;
    g.fillStyle = 'rgba(20,12,6,0.85)';
    roundRect(g, 30, BY + CELL * 2.5, W - 60, CELL * 3, 18); g.fill();
    g.strokeStyle = '#ffcf4a'; g.lineWidth = 2; g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffcf4a'; g.font = '900 20px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif';
    g.fillText(`${this.stage.n}판${this.stage.hard ? ' · 어려움' : ''}`, W / 2, BY + CELL * 3.2);
    g.fillStyle = '#fff4dc'; g.font = '800 17px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif';
    g.fillText(goalText(this.stage, this.st), W / 2, BY + CELL * 4.05);
    g.font = '600 13px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif'; g.fillStyle = '#e8d6b8';
    g.fillText(`이동 ${this.stage.moves}번 안에!`, W / 2, BY + CELL * 4.75);
    const intro = INTRO[this.stage.intro];
    if (intro) {
      g.fillStyle = 'rgba(20,12,6,0.9)'; roundRect(g, 30, BY + CELL * 5.75, W - 60, CELL * 1.55, 14); g.fill();
      g.strokeStyle = '#bff0ff'; g.lineWidth = 2; g.stroke();
      drawObjIcon(g, this.stage.intro, 58, BY + CELL * 6.52, 34);
      g.fillStyle = '#fff4dc'; g.font = '800 14px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif';
      g.fillText(intro[0], W / 2 + 16, BY + CELL * 6.27); g.fillText(intro[1], W / 2 + 16, BY + CELL * 6.8);
    }
    g.restore();
  }

  drawFx(g) {
    for (const f of this.fx) {
      const k = f.t / f.life;
      g.save();
      if (f.k === 'p') { g.globalAlpha = 1 - k; g.fillStyle = f.color; g.fillRect(f.x - f.s / 2, f.y - f.s / 2, f.s, f.s); }
      else if (f.k === 'shard') {
        g.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4; g.translate(f.x, f.y); g.rotate(f.rot + f.vr * f.t / 1000);
        g.beginPath(); g.moveTo(0, -f.s); g.lineTo(f.s * 0.75, f.s * 0.5); g.lineTo(-f.s * 0.6, f.s * 0.7); g.closePath();
        g.fillStyle = f.color; g.fill(); g.strokeStyle = f.edge; g.lineWidth = 0.8; g.stroke();
      } else if (f.k === 'pop') {
        g.globalAlpha = 0.75 * (1 - k); g.fillStyle = f.color; g.beginPath(); g.arc(f.x, f.y, CELL * (0.25 + 0.4 * k), 0, Math.PI * 2); g.fill();
        g.fillStyle = '#ffffff'; g.beginPath(); g.arc(f.x, f.y, CELL * 0.28 * (1 - k), 0, Math.PI * 2); g.fill();
      } else if (f.k === 'fly') {
        for (let j = 0; j < 4; j++) {                       // 꼬리 달린 빛, 살짝 휘어 날아감
          const q = Math.max(0, k - j * 0.05), e = q * q * (3 - 2 * q), bend = Math.sin(e * Math.PI) * 34;
          g.globalAlpha = (1 - j * 0.24) * (k > 0.92 ? (1 - k) / 0.08 : 1); g.fillStyle = j ? f.color : '#fffbe6';
          g.beginPath(); g.arc(f.x0 + (f.x1 - f.x0) * e + bend, f.y0 + (f.y1 - f.y0) * e, 4.6 - j * 0.9, 0, Math.PI * 2); g.fill();
        }
      }
      else if (f.k === 'star') {
        g.globalAlpha = 1 - k; g.fillStyle = '#fff6c9'; g.translate(f.x, f.y); g.rotate(f.t * 0.01);
        g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, rr = i % 2 ? f.s * 0.35 : f.s; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill();
      } else if (f.k === 'praise') {
        // 커졌다 줄어드는 큰 글자(판 가운데 조금 위)
        const sc = k < 0.25 ? 0.4 + 0.9 * (k / 0.25) : k < 0.4 ? 1.3 - 0.3 * ((k - 0.25) / 0.15) : 1;
        g.globalAlpha = k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25;
        g.translate(W / 2, BY + CELL * 2.6 - k * 14); g.scale(sc, sc); g.rotate(-0.05);
        g.font = `900 ${f.size}px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 7; g.strokeStyle = 'rgba(40,20,5,0.92)'; g.strokeText(f.text, 0, 0);
        g.fillStyle = f.color; g.fillText(f.text, 0, 0);
      } else if (f.k === 'tool') {
        g.globalAlpha = 1 - k;
        if (f.kind === 'pick') { g.translate(f.x + 14, f.y - 14); g.rotate(-0.9 + k * 1.4); drawTool(g, 'pick', -14, 14, CELL * 1.1); }
        else if (f.kind === 'dyn') { const rg = g.createRadialGradient(f.x, f.y, 4, f.x, f.y, CELL * 1.8 * (0.5 + k)); rg.addColorStop(0, '#fff6c9'); rg.addColorStop(0.5, 'rgba(255,150,50,0.85)'); rg.addColorStop(1, 'rgba(255,90,30,0)'); g.fillStyle = rg; g.beginPath(); g.arc(f.x, f.y, CELL * 1.8 * (0.5 + k), 0, Math.PI * 2); g.fill(); }
        else { g.strokeStyle = '#ffe066'; g.lineWidth = 3; g.beginPath(); g.arc(f.x, f.y, TOOL_R * (1 + k), 0, Math.PI * 2); g.stroke(); }
      }
      else if (f.k === 'ring') { g.globalAlpha = 1 - k; g.strokeStyle = f.color; g.lineWidth = 3; g.beginPath(); g.arc(f.x, f.y, CELL * (0.3 + k * 0.6), 0, Math.PI * 2); g.stroke(); }
      else if (f.k === 'txt') {
        g.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
        g.font = `900 ${f.size}px Pretendard, "Noto Sans KR", "Malgun Gothic", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = 4; g.strokeStyle = 'rgba(40,20,5,0.85)'; g.strokeText(f.text, f.x, f.y); g.fillStyle = f.color; g.fillText(f.text, f.x, f.y);
      } else if (f.k === 'beam') {
        g.globalAlpha = 1 - k;
        const th = CELL * (0.5 + 0.3 * (1 - k)) * f.w;
        const grd = f.dir === 'h' ? g.createLinearGradient(0, f.y - th / 2, 0, f.y + th / 2) : g.createLinearGradient(f.x - th / 2, 0, f.x + th / 2, 0);
        grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.5, '#ffffff'); grd.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grd;
        if (f.dir === 'h') g.fillRect(BX - 6, f.y - th / 2, CELL * N + 12, th); else g.fillRect(f.x - th / 2, BY - 6, th, CELL * N + 12);
      } else if (f.k === 'boom') {
        g.globalAlpha = 1 - k;
        const rg = g.createRadialGradient(f.x, f.y, 4, f.x, f.y, CELL * f.r * (0.6 + 0.6 * k));
        rg.addColorStop(0, '#fff6c9'); rg.addColorStop(0.5, 'rgba(255,170,60,0.8)'); rg.addColorStop(1, 'rgba(255,120,40,0)');
        g.fillStyle = rg; g.beginPath(); g.arc(f.x, f.y, CELL * f.r * (0.6 + 0.6 * k), 0, Math.PI * 2); g.fill();
      } else if (f.k === 'bolt') {
        g.globalAlpha = 1 - k; g.strokeStyle = '#ffffff'; g.lineWidth = 2.5;
        g.beginPath(); g.moveTo(f.x0, f.y0);
        const mx = (f.x0 + f.x1) / 2 + Math.sin(f.t * 0.05) * 8, my = (f.y0 + f.y1) / 2 + Math.cos(f.t * 0.05) * 8;
        g.quadraticCurveTo(mx, my, f.x1, f.y1); g.stroke();
      }
      g.restore();
    }
  }
}

export function goalText(stage, st) {
  const gl = stage.goal;
  const NAMES = ['루비', '호박', '황수정', '에메랄드', '사파이어', '자수정'];
  if (gl.type === 'score') return `점수 ${gl.n.toLocaleString()}점 모으기`;
  if (gl.type === 'collect') return gl.items.map(it => `${NAMES[it.color]} ${it.n}개`).join(' · ') + ' 모으기';
  if (gl.type === 'ice') return `얼음 ${st.iceTotal}개 모두 녹이기`;
  if (gl.type === 'carts') return `수레 ${st.cartsTotal}대를 맨 아래로`;
  return `바위 ${st.rocksTotal}개 모두 깨기`;
}

export function star(g, x, y, r, color) {
  g.save(); g.translate(x, y);
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI * 2; const rr = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath(); g.fillStyle = color; g.fill();
  g.lineWidth = 1.5; g.strokeStyle = 'rgba(60,30,0,0.6)'; g.stroke();
  g.restore();
}
