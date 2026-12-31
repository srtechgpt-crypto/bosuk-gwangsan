// 보석 광산 — 저장 읽기·고치기, 판 열림, 기록, 금화·도구·보물상자 (DOM 없음)
import { STAGES } from './stages.js';
export const SAVE_KEY = 'srgem.v1';     // 키 이름은 그대로, 안의 v가 저장 버전
export const SAVE_VER = 3;              // 3 = 어려움(hard)·왕관(crowns)
export const SLOTS = 6;
export const STAGE_COUNT = STAGES.length;
export const NAME_MAX = 6;
export const CAVES = Math.floor(STAGE_COUNT / 5);   // 5판씩 동굴 1개 = 보물상자 1개
export const TOOL_KINDS = ['pick', 'dyn', 'shake'];
export const TOOL_NAMES = { pick: '곡괭이', dyn: '다이너마이트', shake: '흔들기' };
export const PRICE = { pick: 30, dyn: 50, shake: 20 };
export const STAR_COINS = 10;           // 별 1개당 금화
export const CHEST_COINS = 50;          // 상자 1개당 금화(+ 도구 종류마다 1개)
export const CROWN_COINS = 20;          // 어려움으로 깬 판마다 한 번
export const START_TOOLS = 1;           // 처음 도구 종류마다 1개
const COUNT_MAX = 9999;

const zeroTools = () => ({ pick: 0, dyn: 0, shake: 0 });
export function newPlayer(name) { return { name, stages: {}, chests: [], bought: zeroTools(), used: zeroTools(), hard: false, crowns: [] }; }
export function defaultSave() {
  return { v: SAVE_VER, sound: true, vib: true, last: -1, players: Array(SLOTS).fill(null) };
}

// raw(문자열 또는 null) → {save, readonly, backup, status}
// status: 'new' | 'ok' | 'fixed' | 'migrated'(v1·v2→v3) | 'broken' | 'newer'
export function loadSave(raw) {
  if (raw == null) return { save: defaultSave(), readonly: false, backup: false, status: 'new' };
  let obj;
  try { obj = JSON.parse(raw); } catch { return { save: defaultSave(), readonly: false, backup: true, status: 'broken' }; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { save: defaultSave(), readonly: false, backup: true, status: 'broken' };
  // 버전 먼저: 더 새 버전이면 손대지 않음
  if (typeof obj.v === 'number' && obj.v > SAVE_VER) return { save: sanitize(obj, SAVE_VER).save, readonly: true, backup: false, status: 'newer' };
  if (obj.v === 1 || obj.v === 2) { const r = sanitize(obj, obj.v); return { save: r.save, readonly: false, backup: true, status: 'migrated' }; }
  if (obj.v !== SAVE_VER) return { save: defaultSave(), readonly: false, backup: true, status: 'broken' };
  const r = sanitize(obj, SAVE_VER);
  return { save: r.save, readonly: false, backup: r.fixed, status: r.fixed ? 'fixed' : 'ok' };
}

const isCount = (n) => Number.isInteger(n) && n >= 0 && n <= COUNT_MAX;
function cleanTools(v, onBad) {
  const out = zeroTools();
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).some(k => !TOOL_KINDS.includes(k))) onBad();
  for (const k of TOOL_KINDS) {
    const n = v && typeof v === 'object' ? v[k] : undefined;
    if (isCount(n)) out[k] = n; else onBad();
  }
  return out;
}

function sanitize(obj, ver) {
  const s = defaultSave();
  let fixed = false;
  const bad = () => { fixed = true; };
  if (typeof obj.sound === 'boolean') s.sound = obj.sound; else bad();
  if (typeof obj.vib === 'boolean') s.vib = obj.vib; else bad();
  const known = new Set(['v', 'sound', 'vib', 'last', 'players']);
  if (Object.keys(obj).some(k => !known.has(k))) bad();     // 모르는 칸은 버리므로 백업
  const ps = Array.isArray(obj.players) ? obj.players : (bad(), []);
  if (ps.length > SLOTS) bad();
  const pkeys = ver === 1 ? ['name', 'stages'] : ver === 2 ? ['name', 'stages', 'chests', 'bought', 'used'] : ['name', 'stages', 'chests', 'bought', 'used', 'hard', 'crowns'];
  for (let i = 0; i < SLOTS; i++) {
    const p = ps[i];
    if (p == null) continue;
    if (typeof p !== 'object' || Object.keys(p).some(k => !pkeys.includes(k))) bad();
    const raw = typeof p.name === 'string' ? p.name : '';
    const name = [...raw.trim()].slice(0, NAME_MAX).join('');    // 글자 단위로 자름(이모지 안 깨짐)
    if (name !== raw) bad();
    if (!name) continue;
    const pl = newPlayer(name);
    if (p.stages && typeof p.stages === 'object' && !Array.isArray(p.stages)) {
      for (const [k, v] of Object.entries(p.stages)) {
        const n = Number(k);
        const ok = Number.isInteger(n) && n >= 1 && n <= COUNT_MAX && v && typeof v === 'object'
          && Number.isInteger(v.stars) && v.stars >= 1 && v.stars <= 3 && Number.isInteger(v.best) && v.best >= 0 && v.best < 1e9
          && Object.keys(v).every(x => x === 'stars' || x === 'best');
        if (!ok) { bad(); continue; }       // 성공을 증명 못 하는 기록은 만들지 않음
        pl.stages[n] = { stars: v.stars, best: v.best };
      }
    } else bad();
    if (ver >= 2) {
      // 상자: 0 이상 정수(지금 판 수보다 큰 것도 지킴), 중복 없이(중복으로 금화가 늘지 않게)
      if (Array.isArray(p.chests)) {
        const set = new Set();
        for (const c of p.chests) { if (Number.isInteger(c) && c >= 0 && c < COUNT_MAX / 5 && !set.has(c)) set.add(c); else bad(); }
        pl.chests = [...set].sort((a, b) => a - b);
      } else bad();
      pl.bought = cleanTools(p.bought, bad);
      pl.used = cleanTools(p.used, bad);
    }
    if (ver >= 3) {
      if (typeof p.hard === 'boolean') pl.hard = p.hard; else bad();
      // 왕관: 그 판을 깬 기록이 있을 때만, 중복 없이(중복으로 금화가 늘지 않게)
      if (Array.isArray(p.crowns)) {
        const set = new Set();
        for (const c of p.crowns) { if (Number.isInteger(c) && pl.stages[c] && !set.has(c)) set.add(c); else bad(); }
        pl.crowns = [...set].sort((a, b) => a - b);
      } else bad();
    }
    s.players[i] = pl;
  }
  if (Number.isInteger(obj.last) && obj.last >= -1 && obj.last < SLOTS && (obj.last === -1 || s.players[obj.last])) s.last = obj.last;
  else bad();
  return { save: s, fixed };
}

// 저장 변경 한 번(다른 창과 겹쳐도 잃지 않게): 저장소의 지금 원문(nowRaw) 위에 작업(op)을 적용한다.
// mem·lastRaw: 이 창이 마지막으로 읽거나 쓴 기록과 그 원문. op(save)가 false를 돌려주면 거절(쓰지 않음).
// 돌려줌: {status:'ok', next, txt, backupRaw} | {status:'refused', base, fresh} | {status:'newer'}
//   backupRaw가 있으면 쓰기 전에 그 원문을 먼저 백업해야 한다(실패하면 쓰지 않음).
export function applyOp(nowRaw, lastRaw, mem, op) {
  let base = mem, backupRaw = null, fresh = false;
  if (nowRaw != null && nowRaw !== lastRaw) {
    const r = loadSave(nowRaw);
    if (r.status === 'newer') return { status: 'newer' };
    if (r.backup) backupRaw = nowRaw;
    if (r.status !== 'broken') { base = r.save; fresh = true; }   // 깨진 원문이면 내 기록을 바탕으로(원문은 백업)
  }
  const next = JSON.parse(JSON.stringify(base));
  if (op(next) === false) return { status: 'refused', base, fresh: fresh && !backupRaw };
  return { status: 'ok', next, txt: JSON.stringify(next), backupRaw };
}

// 이름 검사: 문제가 있으면 안내 문구, 없으면 null
export function checkName(save, name, exceptIdx = -1) {
  const t = (name || '').trim();
  if (!t) return '이름을 적어 주세요';
  if ([...t].length > NAME_MAX) return `이름은 ${NAME_MAX}글자까지예요`;
  if (save.players.some((p, i) => p && i !== exceptIdx && p.name === t)) return '같은 이름이 있어요';
  return null;
}

export function isUnlocked(player, n) {
  if (n === 1) return true;
  return !!(player && player.stages[n - 1]);
}
// 다음에 할 판: 열린 판 중 아직 안 깬 첫 판, 다 깼으면 마지막 판
export function nextStage(player) {
  for (let n = 1; n <= STAGE_COUNT; n++) if (!player || !player.stages[n]) return n;
  return STAGE_COUNT;
}
export function totalStars(player) {
  if (!player) return 0;
  return Object.values(player.stages).reduce((a, s) => a + s.stars, 0);
}
export function clearedCount(player) { return player ? Object.keys(player.stages).length : 0; }

// 판 성공 기록: 별·최고점은 각각 더 큰 값
// hard: 어려움으로 깼으면 왕관도(판마다 한 번)
export function recordResult(save, p, n, stars, score, hard = false) {
  const pl = save.players[p];
  if (!pl || stars < 1) return { improved: false };
  const old = pl.stages[n];
  const now = { stars: Math.max(old ? old.stars : 0, stars), best: Math.max(old ? old.best : 0, score) };
  const improved = !old || now.stars !== old.stars || now.best !== old.best;
  pl.stages[n] = now;
  const crown = hard && !pl.crowns.includes(n);
  if (crown) { pl.crowns.push(n); pl.crowns.sort((a, b) => a - b); }
  return { improved, first: !old, crown, stars: now.stars - (old ? old.stars : 0) };      // stars: 새로 얻은 별 수(금화 표시)
}

// ---------- 금화·도구·보물상자 (금화와 개수는 저장하지 않고 계산) ----------
export function coinsOf(p) {
  if (!p) return 0;
  const spent = TOOL_KINDS.reduce((a, k) => a + p.bought[k] * PRICE[k], 0);
  return STAR_COINS * totalStars(p) + CHEST_COINS * p.chests.length + CROWN_COINS * p.crowns.length - spent;   // 음수일 수 있음(화면은 0)
}
export function toolCount(p, k) {
  if (!p) return 0;
  return Math.max(0, START_TOOLS + p.chests.length + p.bought[k] - p.used[k]);
}
export function caveOf(n) { return Math.floor((n - 1) / 5); }
export function caveDone(p, i) {
  if (!p) return false;
  for (let n = i * 5 + 1; n <= i * 5 + 5; n++) if (!p.stages[n]) return false;
  return true;
}
export function chestReady(p, i) { return caveDone(p, i) && !p.chests.includes(i); }
export function readyChests(p) { const out = []; for (let i = 0; i < CAVES; i++) if (chestReady(p, i)) out.push(i); return out; }
export function openChest(p, i) {
  if (!chestReady(p, i)) return false;
  p.chests.push(i); p.chests.sort((a, b) => a - b);
  return true;
}
export function buyTool(p, k) {
  if (!p || !TOOL_KINDS.includes(k) || coinsOf(p) < PRICE[k] || p.bought[k] >= COUNT_MAX) return false;
  p.bought[k]++;
  return true;
}
export function spendTool(p, k) {
  if (!p || !TOOL_KINDS.includes(k) || toolCount(p, k) < 1 || p.used[k] >= COUNT_MAX) return false;
  p.used[k]++;
  return true;
}
