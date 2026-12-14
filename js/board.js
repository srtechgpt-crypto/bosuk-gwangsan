// 보석 광산 — 순수 규칙 엔진 (DOM 없음, node 시험·봇이 그대로 씀)
// 칸: null
//   | {id, t:'gem', color:0~5(무지개 -1), sp:null|'row'|'col'|'bomb'|'rainbow', ice?:1}   ice = 얼음에 갇힌 보석
//   | {id, t:'rock', hp:1~2}
//   | {id, t:'cart'}                                                                     금광석 수레
export const N = 8;
export const MAX_CASCADE = 50;
export const TOOLS = ['pick', 'dyn', 'shake'];

// ---------- 난수 (시드 고정) ----------
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  const rng = () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.int = (n) => Math.floor(rng() * n);
  return rng;
}

// ---------- 기본 ----------
export function isGem(x) { return !!x && x.t === 'gem'; }
export function isRock(x) { return !!x && x.t === 'rock'; }
export function isIce(x) { return isGem(x) && x.ice > 0; }
export function isCart(x) { return !!x && x.t === 'cart'; }
// 옮기고 맞출 수 있는 보석(얼음 아님)
export function matchable(x) { return isGem(x) && !(x.ice > 0); }
const isObstacle = (x) => isRock(x) || isIce(x);
export function cloneGrid(g) { return g.map(row => row.map(x => (x ? { ...x } : null))); }
const inB = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
const key = (r, c) => r * N + c;
// 바위·얼음이 맞는 둘레: 대각선까지 8칸
function around(r, c) {
  const out = [];
  for (let i = r - 1; i <= r + 1; i++) for (let j = c - 1; j <= c + 1; j++) if ((i !== r || j !== c) && inB(i, j)) out.push([i, j]);
  return out;
}
function area3(r, c) {
  const out = [];
  for (let i = r - 1; i <= r + 1; i++) for (let j = c - 1; j <= c + 1; j++) if (inB(i, j)) out.push([i, j]);
  return out;
}

export function newState(stage, seed) {
  const rng = makeRng(seed);
  const st = {
    stage, rng, nextId: 1,
    colors: stage.colors,
    grid: null,
    moves: stage.moves, score: 0,
    collected: [0, 0, 0, 0, 0, 0],
    rocksBroken: 0, rocksTotal: 0,
    iceBroken: 0, iceTotal: 0,
    cartsDone: 0, cartsTotal: 0,
  };
  st.grid = makeStartGrid(st);
  // 시작 판을 만들며 풀어 준 장애물은 처음부터 없던 것으로 친다
  st.rocksBroken = 0; st.iceBroken = 0;
  for (const row of st.grid) for (const x of row) {
    if (isRock(x)) st.rocksTotal++;
    if (isIce(x)) st.iceTotal++;
    if (isCart(x)) st.cartsTotal++;
  }
  return st;
}

function gem(st, color, sp = null) { return { id: st.nextId++, t: 'gem', color, sp }; }
function randColor(st) { return st.rng.int(st.colors); }

// 판 기호: r 바위, R 단단한 바위, i 얼음 보석, c 수레, 그 밖 = 보통 보석 자리
export const LAYOUT_CHARS = '.rRic';
function layoutOf(stage) { return stage.layout || []; }
// 장애물 칸만 채운 판(보석 자리는 null, 얼음 자리는 'i' 표시)
export function parseLayout(st, layout) {
  const g = [];
  for (let r = 0; r < N; r++) {
    const row = [];
    const line = layout[r] || '';
    for (let c = 0; c < N; c++) {
      const ch = line[c];
      if (ch === 'r' || ch === 'R') row.push({ id: st.nextId++, t: 'rock', hp: ch === 'R' ? 2 : 1 });
      else if (ch === 'c') row.push({ id: st.nextId++, t: 'cart' });
      else if (ch === 'i') row.push('i');
      else row.push(null);
    }
    g.push(row);
  }
  return g;
}

// 시작 판: 장애물 배치 + 매치 없는 보석 + 가능한 이동 ≥1
export function makeStartGrid(st) {
  const layout = layoutOf(st.stage);
  for (let tries = 0; tries < 100; tries++) {
    const g = parseLayout(st, layout);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      const cell = g[r][c];
      if (cell === 'i') { g[r][c] = { ...gem(st, randColor(st)), ice: 1 }; continue; }
      if (cell) continue;
      let color, guard = 0;
      do { color = randColor(st); guard++; } while (guard < 30 && (
        (c >= 2 && sameColor(g[r][c - 1], color) && sameColor(g[r][c - 2], color)) ||
        (r >= 2 && sameColor(g[r - 1][c], color) && sameColor(g[r - 2][c], color))));
      g[r][c] = gem(st, color);
    }
    if (findGroups(g).length === 0 && hasMove(g)) return g;
  }
  // 장애물 자리는 설계 그대로 둔 채 최후 판
  const keep = parseLayout(st, layout);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (keep[r][c] === 'i') keep[r][c] = { ...gem(st, (2 * r + c) % st.colors), ice: 1 };
  return rescueGrid(st, keep);
}

// 최후의 판: 장애물(바위·얼음 보석·수레)은 keep 그대로, 나머지는 (2r+c)%색 무늬(매치 없음) 위에
// "교환 한 번이면 3개" 자리를 하나 심는다. 못 만들면 null.
// 심을 자리: (r,c),(r,c+1),(r,c+2),(r+1,c+2)가 모두 보통 보석 자리 → (r,c),(r,c+1),(r+1,c+2)를 같은 색 X로
export function plantedGrid(st, keep) {
  const k = st.colors;
  const kept = (x) => isRock(x) || isCart(x) || isIce(x);
  const make = () => {
    const g = [];
    for (let r = 0; r < N; r++) {
      const row = [];
      for (let c = 0; c < N; c++) {
        const x = keep && keep[r][c];
        row.push(kept(x) ? x : gem(st, (2 * r + c) % k));
      }
      g.push(row);
    }
    return g;
  };
  for (let r = 0; r < N - 1; r++) for (let c = 0; c < N - 2; c++) {
    for (let X = 0; X < k; X++) {
      const g = make();
      const cells = [[r, c], [r, c + 1], [r, c + 2], [r + 1, c + 2]];
      if (cells.some(([i, j]) => !matchable(g[i][j]))) break;
      if (g[r][c + 2].color === X) continue;
      g[r][c].color = X; g[r][c + 1].color = X; g[r + 1][c + 2].color = X;
      if (findGroups(g).length === 0 && hasMove(g)) return g;
    }
  }
  return null;
}
// plantedGrid가 실패하면 얼음 → 바위 순서로 풀어 주며 다시(풀어 준 것은 녹이고 깬 것으로 센다 — 목표가 막히지 않게)
export function rescueGrid(st, keep) {
  let g = plantedGrid(st, keep);
  if (g) return g;
  const k2 = keep.map(row => row.map(x => {
    if (isIce(x)) { st.iceBroken++; return null; }
    return x;
  }));
  g = plantedGrid(st, k2);
  if (g) return g;
  const k3 = k2.map(row => row.map(x => {
    if (isRock(x)) { st.rocksBroken++; return null; }
    return x;
  }));
  g = plantedGrid(st, k3);
  if (g) return g;
  // 수레만 남은 판도 안 되면(설계 시험에서 막음) 수레 빼고 아무 판
  const k4 = k3.map(row => row.map(x => { if (isCart(x)) { st.cartsDone++; return null; } return x; }));
  return plantedGrid(st, k4) || k4.map(row => row.map((x, c) => x || gem(st, c % st.colors)));
}
function sameColor(x, color) { return matchable(x) && x.sp !== 'rainbow' && x.color === color; }

// ---------- 매치 찾기 ----------
// 묶음: {cells:[[r,c]], color, kind:null|'row'|'col'|'bomb'|'rainbow', size}
export function findGroups(g) {
  const runs = [];
  for (let r = 0; r < N; r++) {
    let c = 0;
    while (c < N) {
      const x = g[r][c];
      if (!matchable(x) || x.color < 0) { c++; continue; }
      let e = c + 1;
      while (e < N && sameColor(g[r][e], x.color)) e++;
      if (e - c >= 3) runs.push({ dir: 'h', color: x.color, cells: Array.from({ length: e - c }, (_, i) => [r, c + i]) });
      c = e;
    }
  }
  for (let c = 0; c < N; c++) {
    let r = 0;
    while (r < N) {
      const x = g[r][c];
      if (!matchable(x) || x.color < 0) { r++; continue; }
      let e = r + 1;
      while (e < N && sameColor(g[e][c], x.color)) e++;
      if (e - r >= 3) runs.push({ dir: 'v', color: x.color, cells: Array.from({ length: e - r }, (_, i) => [r + i, c]) });
      r = e;
    }
  }
  // 칸을 공유하는 줄을 하나로 (union-find)
  const parent = runs.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const owner = new Map();
  runs.forEach((run, i) => {
    for (const [r, c] of run.cells) {
      const k = key(r, c);
      if (owner.has(k)) parent[find(i)] = find(owner.get(k));
      else owner.set(k, i);
    }
  });
  const byRoot = new Map();
  runs.forEach((run, i) => {
    const root = find(i);
    if (!byRoot.has(root)) byRoot.set(root, []);
    byRoot.get(root).push(run);
  });
  const groups = [];
  for (const rs of byRoot.values()) {
    const seen = new Set(), cells = [];
    for (const run of rs) for (const [r, c] of run.cells) { const k = key(r, c); if (!seen.has(k)) { seen.add(k); cells.push([r, c]); } }
    const maxLen = Math.max(...rs.map(x => x.cells.length));
    const hasH = rs.some(x => x.dir === 'h'), hasV = rs.some(x => x.dir === 'v');
    let kind = null;
    if (maxLen >= 5) kind = 'rainbow';
    else if (hasH && hasV) kind = 'bomb';
    else if (maxLen === 4) kind = rs[0].dir === 'h' ? 'row' : 'col';
    const cnt = new Map();
    for (const run of rs) for (const [r, c] of run.cells) { const k = key(r, c); cnt.set(k, (cnt.get(k) || 0) + 1); }
    const cross = [...cnt].filter(([, v]) => v > 1).map(([k]) => k).sort((p, q) => p - q);
    groups.push({ cells, color: rs[0].color, kind, size: cells.length, maxLen, lt: hasH && hasV, cross });
  }
  return groups;
}

// ---------- 이동 판정 ----------
export function adjacent(a, b) { return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1; }

function swapIn(g, a, b) { const t = g[a[0]][a[1]]; g[a[0]][a[1]] = g[b[0]][b[1]]; g[b[0]][b[1]] = t; }

// 교환이 인정되는가 (조합 교환 포함). 얼음 보석·바위는 못 옮김.
// 수레는 옆 보석(무지개 제외)과 바꿀 수 있다 — 옮겨 간 보석이 3개를 만들 때만
export function canSwap(g, a, b) {
  if (!inB(...a) || !inB(...b) || !adjacent(a, b)) return false;
  const x = g[a[0]][a[1]], y = g[b[0]][b[1]];
  if (isCart(x) || isCart(y)) {
    const other = isCart(x) ? y : x;
    if (!matchable(other) || other.sp === 'rainbow') return false;
    const dest = isCart(x) ? a : b;          // 옮겨 간 보석이 도착하는 칸(원래 수레 자리)
    swapIn(g, a, b);
    const ok = findGroups(g).some(gr => gr.cells.some(([r, c]) => r === dest[0] && c === dest[1]));
    swapIn(g, a, b);
    return ok;
  }
  if (!matchable(x) || !matchable(y)) return false;
  if (x.sp === 'rainbow' || y.sp === 'rainbow') return true;
  if (x.sp && y.sp) return true;
  swapIn(g, a, b);
  const ok = findGroups(g).length > 0;
  swapIn(g, a, b);
  return ok;
}

export function allMoves(g) {
  const out = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (c + 1 < N && canSwap(g, [r, c], [r, c + 1])) out.push([[r, c], [r, c + 1]]);
    if (r + 1 < N && canSwap(g, [r, c], [r + 1, c])) out.push([[r, c], [r + 1, c]]);
  }
  return out;
}
export function hasMove(g) {
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (c + 1 < N && canSwap(g, [r, c], [r, c + 1])) return true;
    if (r + 1 < N && canSwap(g, [r, c], [r + 1, c])) return true;
  }
  return false;
}

// 교환 하나의 대략 가치(힌트·봇용): 터지는 칸 수 + 특수 가산 + 장애물 가산
export function moveValue(g, a, b) {
  const x = g[a[0]][a[1]], y = g[b[0]][b[1]];
  // 수레를 아래로 미는 교환은 크게 쳐 줌
  const cartDown = (isCart(x) && b[0] > a[0]) || (isCart(y) && a[0] > b[0]) ? 12 : 0;
  if (isCart(x) || isCart(y)) { swapIn(g, a, b); const v = findGroups(g).reduce((t, gr) => t + gr.size, 0); swapIn(g, a, b); return v + cartDown; }
  if (x.sp === 'rainbow' && y.sp === 'rainbow') return 64;
  if (x.sp === 'rainbow' || y.sp === 'rainbow') return 30;
  if (x.sp && y.sp) return 25;
  swapIn(g, a, b);
  const gs = findGroups(g);
  let v = 0;
  const near = new Set();
  const cartRow = Array(N).fill(-1);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (isCart(g[r][c]) && cartRow[c] < 0) cartRow[c] = r;
  for (const gr of gs) {
    v += gr.size;
    if (gr.kind === 'rainbow') v += 12; else if (gr.kind === 'bomb') v += 8; else if (gr.kind) v += 5;
    for (const [r, c] of gr.cells) {
      if (g[r][c] && g[r][c].sp) v += 6;
      for (const [i, j] of around(r, c)) if (isObstacle(g[i][j])) near.add(key(i, j));
      if (cartRow[c] >= 0 && r > cartRow[c]) v += 4;
    }
  }
  v += near.size * 2;
  swapIn(g, a, b);
  return v;
}
export function bestMove(g) {
  let best = null, bv = -1;
  for (const m of allMoves(g)) { const v = moveValue(g, m[0], m[1]); if (v > bv) { bv = v; best = m; } }
  return best;
}

// ---------- 효과 범위 ----------
function areaOf(sp, r, c) {
  const out = [];
  if (sp === 'row') for (let j = 0; j < N; j++) out.push([r, j]);
  else if (sp === 'col') for (let i = 0; i < N; i++) out.push([i, c]);
  else if (sp === 'bomb') return area3(r, c);
  return out;
}
function mostColor(g, exclude) {
  const cnt = [0, 0, 0, 0, 0, 0];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const x = g[r][c];
    if (matchable(x) && x.color >= 0 && !exclude.has(key(r, c))) cnt[x.color]++;
  }
  let best = -1, bv = 0;
  cnt.forEach((v, i) => { if (v > bv) { bv = v; best = i; } });
  return best;
}

// 장애물 맞히기(두 폭발 경로 공통): 지워진 칸의 8칸 둘레 + 효과 범위 → 단계마다 칸당 1번
function hitObstacles(st, g, clearKeys, effectCells) {
  const hit = new Set();
  const carts = new Set();
  for (const k of clearKeys) {
    const r = Math.floor(k / N), c = k % N;
    for (const [i, j] of around(r, c)) { if (isObstacle(g[i][j])) hit.add(key(i, j)); if (isCart(g[i][j])) carts.add(key(i, j)); }
  }
  for (const k of effectCells) { const r = Math.floor(k / N), c = k % N; if (isObstacle(g[r][c])) hit.add(k); if (isCart(g[r][c])) carts.add(k); }
  const rocks = [], ice = [];
  let score = 0;
  for (const k of hit) {
    const r = Math.floor(k / N), c = k % N;
    const x = g[r][c];
    if (isRock(x)) {
      x.hp -= 1;
      rocks.push({ r, c, broke: x.hp <= 0 });
      if (x.hp <= 0) { g[r][c] = null; st.rocksBroken++; score += 50; }
    } else {
      x.ice -= 1;
      const broke = x.ice <= 0;
      if (broke) { delete x.ice; st.iceBroken++; score += 40; }
      ice.push({ r, c, broke, color: x.color });
    }
  }
  return { rocks, ice, score, carts };
}
// 둘레에서 터진 수레는 한 칸 굴러 내려감(아래 칸과 자리 바꿈). 지우기·새 특수 놓기가 끝난 뒤에 부른다.
// 아래가 빈칸이면 중력이 떨어뜨리므로 그대로, 바위·수레면 못 내려감
function pushCarts(g, carts) {
  const moved = [];
  const list = [...carts].sort((p, q) => q - p);    // 아래 줄부터
  for (const k of list) {
    const r = Math.floor(k / N), c = k % N;
    const x = g[r][c];
    if (!isCart(x) || r >= N - 1) continue;
    const y = g[r + 1][c];
    if (!y || isRock(y) || isCart(y) || isIce(y)) continue;   // 얼음은 못 움직이는 장애물
    g[r + 1][c] = x; g[r][c] = y;
    moved.push({ id: x.id, from: [r, c], to: [r + 1, c] });
  }
  return moved;
}

// 지우기 실행: seeds(지울 칸) + matchCells(매치로 지운 칸) → 특수 연쇄 발동
// spawns: [{r,c,gem}] 지우기 뒤 그 자리에 놓을 새 특수(지워지지 않음)
function blast(st, g, seeds, matchCells, spawns, cascade) {
  const protect = new Set(spawns.map(s => key(s.r, s.c)));
  const clear = new Set();
  const fired = [];            // [{r,c,sp,color}]
  const effectCells = new Set();
  const queue = [];
  const add = (r, c, byEffect) => {
    if (!inB(r, c)) return;
    const k = key(r, c);
    if (protect.has(k)) return;
    const x = g[r][c];
    if (byEffect) effectCells.add(k);
    if (!matchable(x) || clear.has(k)) return;     // 얼음·바위·수레는 지우지 않음(얼음·바위는 맞음)
    clear.add(k);
    if (x.sp) queue.push([r, c, x.sp, x.color]);
  };
  // 새 특수가 놓일 칸에 있던 옛 특수는 지워지지 않지만 발동은 한다
  for (const s of spawns) if (s.old) queue.push([s.r, s.c, s.old.sp, s.old.color]);
  for (const [r, c] of seeds) add(r, c, false);
  let guard = 0;
  while (queue.length && guard++ < 200) {
    const [r, c, sp, color] = queue.shift();
    if (sp === 'rainbow') {
      const col = mostColor(g, clear);
      fired.push({ r, c, sp: 'rainbow', color: col });
      if (col >= 0) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (sameColor(g[i][j], col)) add(i, j, true);
    } else {
      fired.push({ r, c, sp, color });
      for (const [i, j] of areaOf(sp, r, c)) add(i, j, true);
    }
  }
  const ob = hitObstacles(st, g, new Set([...matchCells, ...clear]), effectCells);
  let score = ob.score;
  const cleared = [];
  for (const k of clear) {
    const r = Math.floor(k / N), c = k % N;
    const x = g[r][c];
    cleared.push({ r, c, color: x.color, sp: x.sp, id: x.id });
    if (x.color >= 0) st.collected[x.color]++;
    g[r][c] = null;
    if (effectCells.has(k) && !matchCells.has(k)) score += 30;
  }
  for (const s of spawns) g[s.r][s.c] = s.gem;
  const rolled = pushCarts(g, ob.carts);
  return { cleared, fired, rocks: ob.rocks, ice: ob.ice, rolled, score, cascade };
}

const BASE = { 3: 60, 4: 120 };
function groupScore(gr) { if (gr.maxLen >= 5) return 200; if (gr.lt) return 150; return BASE[gr.maxLen] || 60; }

// 매치 한 단계 지우기. moved: 방금 옮긴 칸들(특수 자리 우선)
function clearStep(st, g, moved, cascade) {
  const groups = findGroups(g);
  if (!groups.length) return null;
  const movedKeys = moved.map(([r, c]) => key(r, c));
  const seeds = [], matchCells = new Set(), spawns = [];
  let score = 0;
  const taken = new Set();
  for (const gr of groups) {
    score += groupScore(gr);
    for (const [r, c] of gr.cells) { seeds.push([r, c]); matchCells.add(key(r, c)); }
    if (!gr.kind) continue;
    const ks = gr.cells.map(([r, c]) => key(r, c)).sort((p, q) => p - q);
    const free = (k) => !taken.has(k);
    // 1) 방금 옮긴 칸(끌어 놓은 칸 → 원래 칸) 2) L·T 교차 칸 3) (행,열) 정렬 가운데 4) 나머지 정렬 순
    const order = [];
    for (const k of movedKeys) if (ks.includes(k)) order.push(k);
    if (gr.lt) for (const k of gr.cross) order.push(k);
    order.push(ks[Math.floor(ks.length / 2)], ...ks);
    const pick = order.find(free);
    if (pick === undefined) continue;
    taken.add(pick);
    const r = Math.floor(pick / N), c = pick % N;
    const color = gr.kind === 'rainbow' ? -1 : gr.color;
    const was = g[r][c];
    spawns.push({ r, c, gem: gem(st, color, gr.kind), kind: gr.kind, old: was && was.sp ? { sp: was.sp, color: was.color } : null });
  }
  const mult = 1 + 0.5 * (cascade - 1);
  const res = blast(st, g, seeds, matchCells, spawns, cascade);
  res.score = Math.round((score + res.score) * mult);
  res.made = spawns.map(s => ({ r: s.r, c: s.c, sp: s.kind, color: s.gem.color, id: s.gem.id }));
  res.groups = groups.length;
  st.score += res.score;
  return res;
}

// 조합 교환(무지개·특수끼리) 지우기
function comboStep(st, g, a, b) {
  const x = g[a[0]][a[1]], y = g[b[0]][b[1]];
  const seeds = [];
  const extraFired = [];
  if (x.sp === 'rainbow' && y.sp === 'rainbow') {
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) seeds.push([r, c]);
    extraFired.push({ r: b[0], c: b[1], sp: 'rainbow2', color: -1 });
    // 무지개 둘은 "그냥 지움"(다시 발동하지 않게 특수 표시 지우기)
    x.sp = null; y.sp = null;
  } else if (x.sp === 'rainbow' || y.sp === 'rainbow') {
    const rb = x.sp === 'rainbow' ? x : y, other = rb === x ? y : x;
    const rp = rb === x ? a : b;
    const col = other.color;
    rb.sp = null;
    seeds.push(rp);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (sameColor(g[r][c], col)) seeds.push([r, c]);
    extraFired.push({ r: rp[0], c: rp[1], sp: 'rainbow', color: col });
  } else {
    const kinds = [x.sp, y.sp].sort().join('+');
    const [r, c] = b;
    x.sp = null; y.sp = null;
    seeds.push(a, b);
    const lines = (rows, cols) => {
      for (const i of rows) if (i >= 0 && i < N) for (let j = 0; j < N; j++) seeds.push([i, j]);
      for (const j of cols) if (j >= 0 && j < N) for (let i = 0; i < N; i++) seeds.push([i, j]);
    };
    if (kinds === 'bomb+bomb') {
      for (let i = r - 2; i <= r + 2; i++) for (let j = c - 2; j <= c + 2; j++) if (inB(i, j)) seeds.push([i, j]);
      extraFired.push({ r, c, sp: 'bomb2', color: -1 });
    } else if (kinds.includes('bomb')) {
      lines([r - 1, r, r + 1], [c - 1, c, c + 1]);
      extraFired.push({ r, c, sp: 'cross3', color: -1 });
    } else {
      lines([r], [c]);
      extraFired.push({ r, c, sp: 'cross', color: -1 });
    }
  }
  // 조합 범위는 효과로 친다(바위·얼음도 맞음)
  const res = blastWith(st, g, seeds);
  res.fired = extraFired.concat(res.fired);
  st.score += res.score;
  return res;
}
// 효과로 지우기(조합·보너스·도구): seeds 모두 효과 칸
function blastWith(st, g, seeds) {
  const clear = new Set(), effectCells = new Set(), fired = [], queue = [];
  const add = (r, c) => {
    if (!inB(r, c)) return;
    const k = key(r, c);
    effectCells.add(k);
    const x = g[r][c];
    if (!matchable(x) || clear.has(k)) return;
    clear.add(k);
    if (x.sp) queue.push([r, c]);
  };
  for (const [r, c] of seeds) add(r, c);
  let guard = 0;
  while (queue.length && guard++ < 200) {
    const [r, c] = queue.shift();
    const x = g[r][c];
    if (x.sp === 'rainbow') {
      const col = mostColor(g, clear);
      fired.push({ r, c, sp: 'rainbow', color: col });
      if (col >= 0) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (sameColor(g[i][j], col)) add(i, j);
    } else {
      fired.push({ r, c, sp: x.sp, color: x.color });
      for (const [i, j] of areaOf(x.sp, r, c)) add(i, j);
    }
  }
  const ob = hitObstacles(st, g, clear, effectCells);
  let score = ob.score;
  const cleared = [];
  for (const k of clear) {
    const r = Math.floor(k / N), c = k % N, x = g[r][c];
    cleared.push({ r, c, color: x.color, sp: x.sp, id: x.id });
    if (x.color >= 0) st.collected[x.color]++;
    g[r][c] = null;
    score += 30;
  }
  const rolled = pushCarts(g, ob.carts);
  return { cleared, fired, rocks: ob.rocks, ice: ob.ice, rolled, score, made: [], cascade: 1 };
}

// ---------- 중력·채우기 ----------
export function gravity(st, g) {
  const moves = [], spawns = [];
  for (let c = 0; c < N; c++) {
    let write = N - 1;
    for (let r = N - 1; r >= 0; r--) {
      const x = g[r][c];
      if (!x) continue;
      if (write !== r) { g[write][c] = x; g[r][c] = null; moves.push({ id: x.id, from: [r, c], to: [write, c] }); }
      write--;
    }
    let k = 0;
    for (let r = write; r >= 0; r--) {
      const x = gem(st, randColor(st));
      g[r][c] = x;
      k++;
      spawns.push({ id: x.id, to: [r, c], fromRow: -k });
    }
  }
  return { moves, spawns };
}
// 떨어뜨리기 + 맨 아래 수레 거두기를 더 없을 때까지 (모든 낙하는 이것을 씀)
export function settle(st, steps) {
  const g = st.grid;
  steps.push({ type: 'fall', ...gravity(st, g), grid: cloneGrid(g) });
  for (let guard = 0; guard < 20; guard++) {
    const got = [];
    for (let c = 0; c < N; c++) {
      const x = g[N - 1][c];
      if (isCart(x)) { got.push({ r: N - 1, c, id: x.id }); g[N - 1][c] = null; }
    }
    if (!got.length) break;
    st.cartsDone += got.length;
    const score = 200 * got.length;
    st.score += score;
    steps.push({ type: 'cart', got, score, grid: cloneGrid(g) });
    steps.push({ type: 'fall', ...gravity(st, g), grid: cloneGrid(g) });
  }
}

// ---------- 섞기 ----------
export function shuffle(st, g) {
  const spots = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const x = g[r][c]; if (matchable(x) && !x.sp) spots.push([r, c]); }
  const before = new Map();
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (g[r][c]) before.set(g[r][c].id, [r, c]);
  const gems = spots.map(([r, c]) => g[r][c]);
  for (let t = 0; t < 50; t++) {
    for (let i = gems.length - 1; i > 0; i--) { const j = st.rng.int(i + 1); [gems[i], gems[j]] = [gems[j], gems[i]]; }
    spots.forEach(([r, c], i) => { g[r][c] = gems[i]; });
    if (!findGroups(g).length && hasMove(g)) return moveList(g, before);
  }
  // 섞어도 안 되면 일반 보석 색을 새로 뽑음
  for (let t = 0; t < 200; t++) {
    for (const [r, c] of spots) g[r][c].color = randColor(st);
    if (!findGroups(g).length && hasMove(g)) return moveList(g, before);
  }
  // 최후: 특수 포함 보석 전부 새 판(장애물 유지, 안 되면 풀어 줌)
  const fresh = rescueGrid(st, g);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) g[r][c] = fresh[r][c];
  return moveList(g, before);
}
function moveList(g, before) {
  const moves = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const x = g[r][c];
    if (x && before.has(x.id)) moves.push({ id: x.id, from: before.get(x.id), to: [r, c] });
  }
  return { moves };
}

// ---------- 교환 한 번 전체 처리 ----------
// 돌려줌: {ok:false} 또는 {ok:true, steps:[{type, ..., grid}]}
export function play(st, a, b) {
  const g = st.grid;
  if (st.moves <= 0 || !canSwap(g, a, b)) return { ok: false };
  const steps = [];
  const x = g[a[0]][a[1]], y = g[b[0]][b[1]];
  const combo = !isCart(x) && !isCart(y) && (x.sp === 'rainbow' || y.sp === 'rainbow' || (x.sp && y.sp));
  swapIn(g, a, b);
  st.moves--;
  steps.push({ type: 'swap', a, b, grid: cloneGrid(g) });
  let cascade = 1;
  if (combo) {
    // 교환 뒤 자리: a에 y, b에 x
    const res = comboStep(st, g, a, b);
    steps.push({ type: 'clear', ...res, grid: cloneGrid(g) });
    settle(st, steps);
    cascade = 2;
  }
  resolve(st, steps, combo ? [] : [b, a], cascade, combo ? 1 : 0);
  return { ok: true, steps };
}

// 매치가 없을 때까지 지우기·떨어뜨리기, 끝에 이동 없으면 섞기
export function resolve(st, steps, moved, cascade = 1, used = 0) {
  const g = st.grid;
  let n = used;
  while (n++ < MAX_CASCADE) {
    const res = clearStep(st, g, moved, cascade);
    if (!res) break;
    steps.push({ type: 'clear', ...res, grid: cloneGrid(g) });
    settle(st, steps);
    moved = [];
    cascade++;
  }
  if (findGroups(g).length || !hasMove(g)) {
    const s = shuffle(st, g);
    steps.push({ type: 'shuffle', ...s, grid: cloneGrid(g) });
  }
  return steps;
}

// ---------- 광부 도구 (이동 수를 쓰지 않음) ----------
// pick: 한 칸(보석 지움·특수 발동 / 얼음 녹임 / 바위 깎음), dyn: 3×3, shake: 섞기
export function canUseTool(st, kind, r, c) {
  if (st.moves <= 0 || goalDone(st)) return false;
  const g = st.grid;
  if (kind === 'shake') return true;
  if (!inB(r, c)) return false;
  if (kind === 'pick') { const x = g[r][c]; return matchable(x) || isObstacle(x); }
  if (kind === 'dyn') return area3(r, c).some(([i, j]) => matchable(g[i][j]) || isObstacle(g[i][j]));
  return false;
}
export function useTool(st, kind, r, c) {
  if (!canUseTool(st, kind, r, c)) return { ok: false };
  const g = st.grid;
  const steps = [{ type: 'tool', kind, r, c, grid: cloneGrid(g) }];
  if (kind === 'shake') {
    const s = shuffle(st, g);
    steps.push({ type: 'shuffle', ...s, grid: cloneGrid(g) });
    return { ok: true, steps };
  }
  const res = blastWith(st, g, kind === 'pick' ? [[r, c]] : area3(r, c));
  res.fired = [{ r, c, sp: kind, color: -1 }].concat(res.fired);
  st.score += res.score;
  steps.push({ type: 'clear', ...res, grid: cloneGrid(g) });
  settle(st, steps);
  resolve(st, steps, [], 2, 1);
  return { ok: true, steps };
}

// ---------- 목표 ----------
// goal: {type:'score', n} | {type:'collect', items:[{color, n}]} | {type:'rocks'} | {type:'ice'} | {type:'carts'}
export function goalLeft(st) {
  const gl = st.stage.goal;
  if (gl.type === 'score') return [{ kind: 'score', left: Math.max(0, gl.n - st.score), total: gl.n }];
  if (gl.type === 'collect') return gl.items.map(it => ({ kind: 'color', color: it.color, left: Math.max(0, it.n - st.collected[it.color]), total: it.n }));
  if (gl.type === 'ice') return [{ kind: 'ice', left: Math.max(0, st.iceTotal - st.iceBroken), total: st.iceTotal }];
  if (gl.type === 'carts') return [{ kind: 'cart', left: Math.max(0, st.cartsTotal - st.cartsDone), total: st.cartsTotal }];
  return [{ kind: 'rock', left: Math.max(0, st.rocksTotal - st.rocksBroken), total: st.rocksTotal }];
}
export function goalDone(st) { return goalLeft(st).every(x => x.left === 0); }

// 남은 이동 보너스: 이동마다 무작위 일반 보석 → 줄 보석으로 바꿔 터뜨림 (최대 10번)
export function bonusRound(st) {
  const steps = [];
  const g = st.grid;
  let k = 0;
  while (st.moves > 0 && k < 10) {
    const spots = [];
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const x = g[r][c]; if (matchable(x) && !x.sp) spots.push([r, c]); }
    if (!spots.length) break;
    const [r, c] = spots[st.rng.int(spots.length)];
    g[r][c].sp = st.rng() < 0.5 ? 'row' : 'col';
    st.moves--; k++;
    steps.push({ type: 'bonus', r, c, grid: cloneGrid(g) });
    const res = blastWith(st, g, [[r, c]]);
    st.score += res.score;
    steps.push({ type: 'clear', ...res, grid: cloneGrid(g) });
    settle(st, steps);
    resolve(st, steps, [], 2);
  }
  // 이동을 다 못 쓴 경우(10번 상한) 남은 이동은 점수로
  if (st.moves > 0) { st.score += st.moves * 100; st.moves = 0; }
  return steps;
}

export function starsOf(st) {
  if (!goalDone(st)) return 0;
  const s = st.stage;
  return st.score >= s.star3 ? 3 : st.score >= s.star2 ? 2 : 1;
}
