// 보석 광산 — 판 30개
// 색 번호: 0 루비(빨강) 1 호박(주황) 2 황수정(노랑) 3 에메랄드(초록) 4 사파이어(파랑) 5 자수정(보라)
// layout: 8줄 문자열, r = 바위(1번 맞으면 깨짐), R = 단단한 바위(2번), i = 얼음 보석, c = 금광석 수레
// intro: 새 장애물을 처음 만나는 판(목표 띠에 설명, 힌트 일찍)
// moves·star2·star3는 tools/tune_stages.mjs가 봇으로 맞춰 TUNED에 적는다(손으로 고치지 않음)
export const GEM_NAMES = ['루비', '호박', '황수정', '에메랄드', '사파이어', '자수정'];
export const LAYERS = [
  { name: '흙 동굴', from: 1 },
  { name: '돌 동굴', from: 6 },
  { name: '수정 동굴', from: 11 },
  { name: '용암 동굴', from: 16 },
  { name: '얼음 동굴', from: 21 },
  { name: '보물 방', from: 26 },
];
const E = '........';
const DESIGN = [
  // 흙 동굴
  { colors: 4, goal: { type: 'score', n: 1500 } },
  { colors: 4, goal: { type: 'collect', items: [{ color: 0, n: 12 }] } },
  { colors: 4, goal: { type: 'collect', items: [{ color: 2, n: 12 }, { color: 3, n: 12 }] } },
  { colors: 5, goal: { type: 'score', n: 3000 } },
  { colors: 5, goal: { type: 'collect', items: [{ color: 2, n: 20 }] } },
  // 돌 동굴 (바위 등장)
  { colors: 5, goal: { type: 'rocks' }, layout: [E, E, E, '...rr...', '...rr...', E, E, E] },
  { colors: 5, goal: { type: 'rocks' }, layout: [E, E, E, E, E, E, 'r......r', 'rr....rr'] },
  { colors: 5, goal: { type: 'collect', items: [{ color: 1, n: 20 }, { color: 4, n: 20 }] }, layout: [E, E, E, 'rr....rr', E, E, E, E] },
  { colors: 5, goal: { type: 'score', n: 5000 }, layout: [E, E, '..r..r..', E, E, '..r..r..', E, E] },
  { colors: 5, goal: { type: 'rocks' }, layout: [E, E, E, E, 'rrrrrrrr', E, E, E] },
  // 수정 동굴
  { colors: 5, goal: { type: 'collect', items: [{ color: 4, n: 30 }] } },
  { colors: 5, goal: { type: 'rocks' }, layout: [E, E, E, '..RrrR..', '..rRRr..', E, E, E] },
  { colors: 5, goal: { type: 'score', n: 7000 } },
  { colors: 5, goal: { type: 'collect', items: [{ color: 0, n: 25 }, { color: 2, n: 25 }] }, layout: [E, E, E, E, E, E, 'r.r..r.r', '.r.rr.r.'] },
  { colors: 5, goal: { type: 'rocks' }, layout: [E, E, 'r......r', '.r....r.', '..r..r..', '...rr...', E, E] },
  // 용암 동굴 (6색)
  { colors: 6, goal: { type: 'score', n: 4500 } },
  { colors: 6, goal: { type: 'carts' }, layout: [E, E, E, '..c..c..', E, E, E, E], intro: 'cart' },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, E, E, E, E, 'rr.rr.rr', E, E] },
  { colors: 6, goal: { type: 'collect', items: [{ color: 3, n: 20 }, { color: 5, n: 20 }] }, layout: [E, E, E, '...RR...', '...RR...', E, E, E] },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, E, E, E, '..R..R..', '..rrrr..', E, E] },
  // 얼음 동굴
  { colors: 5, goal: { type: 'score', n: 10000 }, layout: [E, E, E, E, E, E, 'rrrrrrrr', 'rrrrrrrr'] },
  { colors: 6, goal: { type: 'ice' }, layout: [E, E, E, '..iiii..', '.iiiiii.', E, E, E], intro: 'ice' },
  { colors: 5, goal: { type: 'rocks' }, layout: [E, E, '.RRRRRR.', E, E, '.RRRRRR.', E, E] },
  { colors: 6, goal: { type: 'ice' }, layout: [E, E, 'i......i', 'ii....ii', 'ii....ii', 'i......i', E, E] },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, E, '.r....r.', '.R....R.', '.r....r.', '..r..r..', E, E] },
  // 보물 방
  { colors: 6, goal: { type: 'score', n: 5500 }, layout: [E, E, E, '..rrrr..', '..rrrr..', E, E, E] },
  { colors: 6, goal: { type: 'carts' }, layout: [E, E, '.c.....c', E, '....c...', E, E, E] },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, E, 'r.R..R.r', E, E, 'r.R..R.r', E, E] },
  { colors: 6, goal: { type: 'ice' }, layout: [E, E, E, '.riiiir.', '.riiiir.', E, E, E] },
  { colors: 6, goal: { type: 'rocks' }, layout: [E, E, 'R..R....', '....R..R', '.r....r.', '..r..r..', E, E] },
];

// ---- TUNED 시작 (tools/tune_stages.mjs가 고쳐 씀) ----
export const TUNED = [
  [12, 8300, 14200], [12, 7900, 14200], [12, 8800, 14800], [16, 5100, 7900], [16, 5400, 8100],
  [9, 3400, 5300], [23, 8400, 11200], [18, 7300, 9900], [22, 8600, 11000], [12, 4500, 7000],
  [21, 7300, 10300], [21, 6300, 9200], [27, 10200, 12500], [20, 7600, 10800], [14, 5200, 7200],
  [34, 6800, 8500], [20, 4900, 6400], [30, 6100, 7600], [29, 5800, 8000], [31, 6100, 7300],
  [29, 12500, 15500], [14, 3900, 5200], [20, 7000, 9000], [24, 5600, 7000], [23, 5400, 6400],
  [33, 6900, 9300], [39, 8500, 9900], [30, 6700, 8300], [13, 3800, 5000], [28, 5800, 7400],
];
// ---- TUNED 끝 ----

export const STAGES = DESIGN.map((d, i) => ({
  n: i + 1,
  ...d,
  moves: TUNED[i][0],
  star2: TUNED[i][1],
  star3: TUNED[i][2],
  hintDelay: i < 3 || d.intro ? 3000 : 5000,
}));
