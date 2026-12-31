// 보석 광산 — 판 목록: 앞 30판은 여기, 31판부터는 more.js(tools/make_stages.mjs가 만듦)
import { MORE } from './more.js';
// 색 번호: 0 루비(빨강) 1 호박(주황) 2 황수정(노랑) 3 에메랄드(초록) 4 사파이어(파랑) 5 자수정(보라)
// layout: 8줄 문자열, r = 바위(1번 맞으면 깨짐), R = 단단한 바위(2번), i = 얼음 보석, c = 금광석 수레
// intro: 새 장애물을 처음 만나는 판(목표 띠에 설명, 힌트 일찍)
// 이동·별 2개·별 3개·목표 수(점수·모으기 판)는 tools/tune_stages.mjs가 맞춰 TUNED에 적는다(손으로 고치지 않음)
// 2026-12-26 1.4.0 난이도 크게 올림: 목표를 보고 하는 사람 흉내(tests/bot.mjs person) 기준
export const GEM_NAMES = ['루비', '호박', '황수정', '에메랄드', '사파이어', '자수정'];
const E = '........';
const DESIGN = [
  // 흙 동굴
  { colors: 5, goal: { type: 'score' } },
  { colors: 5, goal: { type: 'collect', items: [{ color: 0 }] } },
  { colors: 5, goal: { type: 'collect', items: [{ color: 2 }, { color: 3 }] } },
  { colors: 6, goal: { type: 'score' } },
  { colors: 6, goal: { type: 'collect', items: [{ color: 2 }] } },
  // 돌 동굴 (바위 등장)
  { colors: 5, goal: { type: 'rocks' }, layout: [E, E, '..rrrr..', '.rRRRRr.', '.rRRRRr.', '..rrrr..', E, E] },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, E, E, E, E, 'r......r', 'rR....Rr', 'RR....RR'] },
  { colors: 6, goal: { type: 'collect', items: [{ color: 1 }, { color: 4 }] }, layout: [E, E, E, 'rr....rr', 'rr....rr', E, E, E] },
  { colors: 6, goal: { type: 'score' }, layout: [E, E, '..R..R..', E, E, '..R..R..', E, E] },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, E, E, 'r.r..r.r', 'RRRRRRRR', E, E, E] },
  // 수정 동굴
  { colors: 6, goal: { type: 'collect', items: [{ color: 4 }] } },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, E, '.rrrrrr.', '.RRRRRR.', '.RRRRRR.', '.rrrrrr.', E, E] },
  { colors: 6, goal: { type: 'score' } },
  { colors: 6, goal: { type: 'collect', items: [{ color: 0 }, { color: 2 }] }, layout: [E, E, E, E, E, E, 'R.r..r.R', '.R.RR.R.'] },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, 'R......R', 'RR....RR', '.RR..RR.', '..RRRR..', '...RR...', E, E] },
  // 용암 동굴
  { colors: 6, goal: { type: 'score' }, layout: [E, E, E, '...RR...', '...RR...', E, E, E] },
  { colors: 6, goal: { type: 'carts' }, layout: [E, '.c....c.', E, '...cc...', E, E, E, E], intro: 'cart' },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, E, E, E, E, 'RR.RR.RR', 'rr.rr.rr', E] },
  { colors: 6, goal: { type: 'collect', items: [{ color: 3 }, { color: 5 }] }, layout: [E, E, E, '..RRRR..', '..RRRR..', E, E, E] },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, E, 'RR....RR', 'R......R', '.RRRRRR.', '.RRRRRR.', E, E] },
  // 얼음 동굴
  { colors: 6, goal: { type: 'score' }, layout: [E, E, E, E, E, E, 'rrrrrrrr', 'RRRRRRRR'] },
  { colors: 6, goal: { type: 'ice' }, layout: [E, E, 'iiiiiiii', 'iiiiiiii', 'iiiiiiii', '..iiii..', E, E], intro: 'ice' },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, E, '.RRRRRR.', E, E, 'RRRRRRRR', E, E] },
  { colors: 6, goal: { type: 'ice' }, layout: [E, 'iii..iii', 'iii..iii', 'iiiiiiii', 'iiiiiiii', 'iii..iii', 'iii..iii', E] },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, 'R......R', '.R....R.', 'RRR..RRR', '.R....R.', '.RRRRRR.', E, E] },
  // 보물 방
  { colors: 6, goal: { type: 'score' }, layout: [E, E, E, '..RRRR..', '..RRRR..', E, E, E] },
  { colors: 6, goal: { type: 'carts' }, layout: [E, '.c....c.', 'c......c', '...rr...', E, E, E, E] },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, E, 'R.R..R.R', '...RR...', E, 'R.R..R.R', E, E] },
  { colors: 6, goal: { type: 'ice' }, layout: [E, '..RRRR..', 'RiiiiiiR', 'RiiiiiiR', 'RiiiiiiR', '.iiiiii.', E, E] },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, E, 'R..R..R.', '.R..R..R', 'R..R..R.', '.R..R..R', E, E] },
];

// ---- TUNED 시작 (tools/tune_stages.mjs가 고쳐 씀) ----
export const TUNED = [
  [14, 7200, 9800, 4200], [14, 6700, 9100, 24], [14, 6800, 9200, 22], [18, 5500, 7200, 3700], [18, 5100, 6700, 20],
  [14, 6600, 9000], [33, 8500, 10500], [22, 6200, 8300, 22], [22, 6700, 8400, 4800], [16, 4800, 6200],
  [22, 6400, 8200, 28], [21, 6100, 7600], [22, 7100, 9100, 5600], [22, 6300, 8300, 24], [19, 5200, 6900],
  [25, 7900, 9500, 5900], [15, 4700, 5800], [18, 5500, 7300], [25, 7200, 8800, 25], [21, 6000, 7500],
  [25, 8900, 10900, 7100], [12, 4100, 5300], [17, 4900, 6400], [16, 5800, 7600], [17, 5200, 6500],
  [25, 8100, 9800, 6400], [17, 5500, 7000], [16, 4800, 6000], [16, 4800, 6100], [14, 4300, 5500],
];
// ---- TUNED 끝 ----

// 목표 수를 넣은 목표
export function goalOf(goal, n) {
  if (goal.type === 'score') return { ...goal, n };
  if (goal.type === 'collect') return { ...goal, items: goal.items.map((it) => ({ ...it, n })) };
  return goal;
}
const FIRST = DESIGN.map((d, i) => ({
  n: i + 1,
  ...d,
  goal: goalOf(d.goal, TUNED[i][3]),
  moves: TUNED[i][0],
  star2: TUNED[i][1],
  star3: TUNED[i][2],
  hintDelay: i < 3 || d.intro ? 3000 : 5000,
}));
// more.js 한 줄 → 판
export function stageOf([colors, type, items, lay, moves, star2, star3, k], n) {
  const goal = goalOf(type === 'collect' ? { type, items: items.map((color) => ({ color })) } : { type }, k);
  return { n, colors, goal, ...(lay ? { layout: lay.match(/.{8}/g) } : {}), moves, star2, star3, hintDelay: 5000 };
}
export const STAGES = [...FIRST, ...MORE.map((m, i) => stageOf(m, FIRST.length + 1 + i))];

// ---- 어려움(사람마다 고름): 같은 판을 더 적은 이동으로. 목표·배치·별 기준은 같음 ----
export const hardMoves = (n, moves) => Math.min(moves - 1, Math.round(moves * (n <= 30 ? 0.8 : 0.9)));
export function stageFor(n, hard = false) {
  const s = STAGES[n - 1];
  return hard ? { ...s, moves: hardMoves(n, s.moves), hard: true } : s;
}

// ---- 동굴(5판씩)과 구역(30판 = 동굴 6곳) ----
export const REGION = 30;
export const CAVE_NAMES = ['흙 동굴', '돌 동굴', '수정 동굴', '용암 동굴', '얼음 동굴', '보물 방'];
const REGION_NAMES = ['', '깊은', '달빛', '숲속', '노을', '바닷속', '별빛', '안개', '꽃잎', '구름', '무지개', '꿈속', '바람', '은빛', '햇살', '요정', '거인', '비밀', '새벽', '단풍', '눈꽃', '이슬', '메아리', '번개', '하늘'];
const HUES = [0, 200, 60, 290, 130, 330, 235, 90, 170, 30, 265];      // 구역마다 배경 색 돌리기(도)
export const LAYERS = Array.from({ length: Math.ceil(STAGES.length / 5) }, (_, i) => {
  const g = Math.floor(i / 6), k = REGION_NAMES.length, name = REGION_NAMES[g % k];
  return { name: (name ? name + ' ' : '') + CAVE_NAMES[i % 6] + (g >= k ? ' ' + (Math.floor(g / k) + 1) : ''), from: i * 5 + 1, look: i % 6, hue: HUES[g % HUES.length] };
});
