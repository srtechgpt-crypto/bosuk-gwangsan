// 보석 광산 — 화면 전환·입력·저장·루프
import {
  SAVE_KEY, SLOTS, STAGE_COUNT, CAVES, TOOL_KINDS, TOOL_NAMES, PRICE, CHEST_COINS, STAR_COINS, CROWN_COINS,
  loadSave, applyOp, newPlayer, checkName, isUnlocked, nextStage, totalStars, clearedCount, recordResult,
  coinsOf, toolCount, readyChests, chestReady, openChest, buyTool, spendTool, caveOf,
} from './core.js';
import { stageFor, LAYERS, REGION } from './stages.js';
import { Game, W, H, star } from './game.js';
import { drawCave, drawCell, drawChest, drawTool, layerOf, clearCache, setSkin } from './render.js';
import { initAudio, sfx, vibrate, setSound, setVibrate, startFileMusic, musicState, stopMusic, suspendAudio, resumeAudio } from './audio.js';

export const VERSION = '1.55.1';

const $ = (id) => document.getElementById(id);
const stageEl = $('stage');
import { loadLook, lookReady, lookImg, syncBackdrop, drawAir, Miner } from './look.js';
const cv = $('cv');
const ctx = cv.getContext('2d');

// ---------- 저장 ----------
// 모든 저장 변경은 mutate(작업) 하나로: 잠금 안에서 저장소의 최신 원문을 다시 읽고 그 위에 적용해서 쓴다(다른 창과 겹쳐도 안 잃음)
let save, readonly = false, saveFailed = false, lastRaw = null;
let backedRaw = null;     // 읽을 때 백업까지 마친 원문(이 원문이 그대로면 다시 백업하지 않고 고친 내 기록 위에 적용)
let pendingOps = [];
function backupRaw(raw) {
  try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(SAVE_KEY + '.bak.') && localStorage.getItem(k) === raw) return true; } } catch { return false; }   // 같은 원문은 한 번만
  const key = `${SAVE_KEY}.bak.${Date.now()}.${Math.floor(Math.random() * 1e6)}`;
  try { localStorage.setItem(key, raw); return localStorage.getItem(key) === raw; } catch { return false; }
}
function readSave() {
  let raw = null;
  try { raw = localStorage.getItem(SAVE_KEY); } catch {
    save = loadSave(null).save; readonly = true;
    later(() => toast('기록을 읽지 못해 이번에는 저장하지 않아요'));
    return;
  }
  const r = loadSave(raw);
  save = r.save; readonly = r.readonly; lastRaw = raw;
  if (r.backup && raw != null) {
    // 고치기 전 원문을 보관하고, 다시 읽어 같을 때만 저장 허용(실패하면 원본에 손대지 않음)
    if (!backupRaw(raw)) { readonly = true; later(() => toast('예전 기록을 보관하지 못해 이번에는 저장하지 않아요')); }
    else {
      backedRaw = raw;
      if (r.status === 'broken') later(() => toast('예전 기록이 깨져서 새로 시작해요(예전 것은 보관했어요)'));
    }
  }
  if (r.status === 'newer') later(() => toast('새 버전 기록이라 이 앱에서는 저장하지 않아요'));
}
function later(fn) { setTimeout(fn, 600); }
const isOk = (st) => st === 'ok' || st === 'local';
function failBar(msg) { saveFailed = true; showSaveBar(msg, pendingOps.length > 0); return 'fail'; }
function writeOnce(op) {
  for (let tries = 0; tries < 3; tries++) {
    let now;
    try { now = localStorage.getItem(SAVE_KEY); } catch { return failBar('기록을 저장하지 못했어요'); }
    // 읽을 때 이미 백업한 원문이 그대로면 다시 백업하지 않고 내 기록(고친 것) 위에 적용
    const r = applyOp(now, backedRaw != null && now === backedRaw ? now : lastRaw, save, op);
    if (r.status === 'newer') { readonly = true; showSaveBar('새 버전 기록이 있어 저장하지 않아요', false); return 'readonly'; }
    if (r.status === 'refused') { if (r.fresh) { save = r.base; lastRaw = now; } return 'refused'; }
    if (r.backupRaw != null) {
      if (!backupRaw(r.backupRaw)) return failBar('예전 기록을 보관하지 못해 저장하지 않았어요');
      // 백업하는 사이 원문이 바뀌었으면 처음부터 다시(바뀐 원문도 백업)
      let again;
      try { again = localStorage.getItem(SAVE_KEY); } catch { return failBar('기록을 저장하지 못했어요'); }
      if (again !== now) continue;
    }
    try { localStorage.setItem(SAVE_KEY, r.txt); } catch { return failBar('기록을 저장하지 못했어요'); }
    save = r.next; lastRaw = r.txt; backedRaw = null;
    if (!pendingOps.length) { saveFailed = false; $('saveFail').hidden = true; }   // 못 한 저장이 남았으면 막대 유지
    return 'ok';
  }
  return failBar('기록을 저장하지 못했어요');
}
// 돌려줌: Promise<'ok' | 'local'(읽기 전용: 이 창 안에서만) | 'refused' | 'fail' | 'readonly'>
// retry: 실패하면 [다시] 버튼으로 다시 할 작업(판 기록·설정). 도구·사기·상자·이름은 실패를 바로 알리고 다시 누르게 함(두 번 반영 방지)
function mutate(op, retry = false) {
  if (readonly) {
    const next = JSON.parse(JSON.stringify(save));
    if (op(next) === false) return Promise.resolve('refused');
    save = next; showSaveBar('읽기 전용이라 기록을 저장하지 않아요', false);
    return Promise.resolve('local');
  }
  const keep = () => { if (retry) { pendingOps.push(op); showSaveBar($('saveMsg').textContent, true); } };
  const run = () => {
    const st = writeOnce(op);
    if (st === 'fail') keep();
    return st;
  };
  // 여러 창이 함께 쓰는 잠금(크롬·삼성 인터넷 지원). 잠금이 없는 옛 브라우저만 바로 씀(읽기~쓰기가 한 번에 끝나는 짧은 틈만 남음)
  if (navigator.locks && navigator.locks.request) return navigator.locks.request('srgem-save', run).catch(() => { failBar('기록을 저장하지 못했어요'); keep(); return 'fail'; });
  return Promise.resolve(run());
}
function showSaveBar(msg, retry) {
  $('saveMsg').textContent = msg;
  $('btnSaveRetry').hidden = !retry;
  $('saveFail').hidden = false;
}
let retrying = false;      // 밀린 저장을 다시 하는 중(끝날 때까지 새로고침 안 함)
$('btnSaveRetry').onclick = async () => {
  if (retrying) return;
  const ops = pendingOps; pendingOps = []; retrying = true;
  let ok = true;
  for (let i = 0; i < ops.length; i++) {
    const st = await mutate(ops[i]);
    if (st === 'readonly' || st === 'local') { pendingOps = ops.slice(i).concat(pendingOps); ok = false; showSaveBar($('saveMsg').textContent, true); break; }       // 새 버전 기록이 있어 못 씀: 「저장했어요」라고 하지 않음
    if (st === 'fail') { pendingOps = ops.slice(i).concat(pendingOps); ok = false; showSaveBar('기록을 저장하지 못했어요', true); break; }
  }
  retrying = false;
  if (ok) { saveFailed = false; $('saveFail').hidden = true; toast('저장했어요'); refreshScreen(); }
};
// 다른 창에서 저장하면 내 화면 기록도 새로 고침(쓰지는 않음)
window.addEventListener('storage', (e) => {
  if (e.key !== SAVE_KEY || readonly || e.newValue == null) return;
  const r = loadSave(e.newValue);
  if (r.status === 'newer' || r.status === 'broken') return;
  save = r.save;
  if (!r.backup) lastRaw = e.newValue;      // 고쳐야 하는 원문이면 다음 저장 때 다시 읽어 백업부터
  refreshScreen();
});
function refreshScreen() {
  if (mode === 'title') goTitle(); else if (mode === 'who') goWho(); else if (mode === 'map') goMap(true); else if (mode === 'shop') renderShop();
}

// ---------- 화면 크기 ----------
let scale = 1, dpr = 1;
const box = { left: 0, top: 0, scale: 1 };
function fit() {
  const vw = window.innerWidth, vh = window.innerHeight;
  scale = Math.min(vw / W, vh / H);
  const w = Math.floor(W * scale), h = Math.floor(H * scale);
  Object.assign(stageEl.style, { width: w + 'px', height: h + 'px', left: Math.floor((vw - w) / 2) + 'px', top: Math.floor((vh - h) / 2) + 'px', fontSize: (16 * scale) + 'px' });
  box.left = Math.floor((vw - w) / 2); box.top = Math.floor((vh - h) / 2); box.scale = scale;
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
  ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  clearCache();
  if (mode === 'map') goMap(true);
}
window.addEventListener('resize', fit);

// ---------- 화면 전환 ----------
const SCREENS = ['scrTitle', 'scrWho', 'scrName', 'scrMap', 'scrPause', 'scrClear', 'scrFail', 'scrChest', 'scrShop'];
function show(id) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  const playing = id === null;
  $('btnPause').hidden = !playing;
}
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.tm);
  toast.tm = setTimeout(() => { t.hidden = true; }, 2400);
}

// ---------- 상태 ----------
let mode = 'title';    // title | who | name | map | play | pause | result | chest | shop
let game = null;
let cur = -1;          // 고른 가족 칸
let curStage = 1;
let nameFor = -1;      // 이름을 적는 칸

function player() { return cur >= 0 ? save.players[cur] : null; }

// ---------- 첫 화면 ----------
let waitingWorker = null, wantReload = false;
const settled = () => !pick && !retrying && !saveFailed && !pendingOps.length;      // 저장 중이거나 못 한 저장이 있으면 새 버전으로 바꾸기를 미룸
function tryUpdate() {
  if (mode !== 'title' || !settled()) return;
  if (waitingWorker) { waitingWorker.postMessage('skip'); waitingWorker = null; }   // → controllerchange → 새로고침
  if (wantReload) { wantReload = false; location.reload(); }
}
function goTitle() {
  mode = 'title'; game = null;
  tryUpdate();
  stopMusic();
  const last = save.last >= 0 ? save.players[save.last] : null;
  cur = last ? save.last : -1;          // 난이도 단추와 이어하기는 늘 같은 사람
  $('titleLevel').hidden = !last;
  $('btnContinue').hidden = !last;
  $('btnOther').hidden = !last;
  $('btnStart').hidden = !!last;
  if (last) {
    $('contName').textContent = last.name;
    const n = nextStage(last);
    $('contSub').textContent = readyChests(last).length ? '보물상자가 기다려요!' : last.stages[STAGE_COUNT] ? '보물 방까지 다 깼어요! 다시 해 볼까요' : `다음 ${n}판${isHard() ? ' · 어려움' : ''}`;
    syncLevel();
  }
  syncToggles();
  show('scrTitle');
}
$('btnStart').onclick = () => { initAudio(); sfx('tap'); goWho(); };
$('btnOther').onclick = () => { initAudio(); sfx('tap'); goWho(); };
$('btnContinue').onclick = () => {
  initAudio(); sfx('tap');
  cur = save.last;
  const p = player();
  const rc = readyChests(p);
  if (rc.length) { openChestScreen(rc[0], 'map'); return; }   // 열 수 있는 상자가 있으면 먼저
  startStage(p.stages[STAGE_COUNT] ? 1 : nextStage(p));
};

// 소리·진동
function syncToggles() {
  for (const id of ['tSound', 'tSound2']) { $(id).textContent = save.sound ? '소리 켜짐' : '소리 꺼짐'; $(id).classList.toggle('off', !save.sound); }
  for (const id of ['tVib', 'tVib2']) { $(id).textContent = save.vib ? '진동 켜짐' : '진동 꺼짐'; $(id).classList.toggle('off', !save.vib); }
  setSound(save.sound); setVibrate(save.vib);
}
for (const id of ['tSound', 'tSound2']) $(id).onclick = () => { initAudio(); const v = !save.sound; mutate((s) => { s.sound = v; }, true).then(() => { syncToggles(); sfx('tap'); }); };
for (const id of ['tVib', 'tVib2']) $(id).onclick = () => { const v = !save.vib; mutate((s) => { s.vib = v; }, true).then(() => { syncToggles(); vibrate(30); }); };

// ---------- 누가 할까요 ----------
function goWho() {
  mode = 'who';
  const box = $('slots');
  box.innerHTML = '';
  for (let i = 0; i < SLOTS; i++) {
    const p = save.players[i];
    const b = document.createElement('button');
    if (p) {
      b.className = 'slot' + (i === save.last ? ' last' : '');
      b.innerHTML = `<b></b><span></span>`;
      b.querySelector('b').textContent = p.name;
      b.querySelector('span').textContent = `★ ${totalStars(p)} · ${clearedCount(p)}판 깸`;
      b.onclick = () => { sfx('tap'); choose(i); };
      const ed = document.createElement('button');
      ed.className = 'edit'; ed.textContent = '✎'; ed.setAttribute('aria-label', p.name + ' 이름 바꾸기');
      ed.onclick = (e) => { e.stopPropagation(); openName(i); };
      b.appendChild(ed);
    } else {
      b.className = 'slot empty';
      b.textContent = '+ 새 이름';
      b.onclick = () => openName(i);
    }
    box.appendChild(b);
  }
  show('scrWho');
}
$('btnWhoBack').onclick = () => goTitle();

function choose(i) {
  cur = i;
  mutate((s) => { if (!s.players[i]) return false; s.last = i; }).then(() => goMap());
}

function openName(i) {
  nameFor = i;
  mode = 'name';
  $('nameTitle').textContent = save.players[i] ? '이름 바꾸기' : '이름 만들기';
  $('nameInput').value = save.players[i] ? save.players[i].name : '';
  $('nameErr').hidden = true;
  show('scrName');
  setTimeout(() => $('nameInput').focus(), 50);
}
function confirmName() {
  const v = $('nameInput').value;
  const err = checkName(save, v, nameFor);
  if (err) { $('nameErr').textContent = err; $('nameErr').hidden = false; sfx('nope'); return; }
  const name = v.trim();
  const isNew = !save.players[nameFor];
  const slot = nameFor;
  // 최신 기록에서 다시 검사(다른 창이 그 칸·이름을 먼저 썼을 수 있음)
  mutate((s) => {
    if (checkName(s, name, slot)) return false;
    if (isNew) { if (s.players[slot]) return false; s.players[slot] = newPlayer(name); s.last = slot; }
    else { if (!s.players[slot]) return false; s.players[slot].name = name; }
  }).then((st) => {
    if (st === 'refused') { $('nameErr').textContent = '그사이 바뀌었어요. 다시 골라 주세요'; $('nameErr').hidden = false; sfx('nope'); return; }
    if (!isOk(st)) return;
    $('nameInput').blur();
    if (isNew) { cur = slot; startStage(1); }   // 새 이름이면 바로 1판
    else goWho();
  });
}
$('btnNameOk').onclick = confirmName;
$('nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') confirmName(); });
$('btnNameCancel').onclick = () => { $('nameInput').blur(); goWho(); };

// ---------- 동굴 지도 ----------
const NODE_GAP = 6.4;   // em
const TOP_HOP = 8;      // 앞 구역 단추가 있을 때 첫 판 자리
const ZIG = [50, 74, 62, 36, 24, 44];
let mapRegion = 0;      // 지도에 그린 구역(30판씩)
function goMap(quiet = false, region = -1) {
  mode = 'map'; game = null;
  const p = player();
  $('mapName').textContent = p.name;
  $('mapStars').textContent = `★ ${totalStars(p)}`;
  $('mapCoins').textContent = String(Math.max(0, coinsOf(p)));
  const inner = $('mapInner');
  inner.innerHTML = '';
  
  const nx = nextStage(p), moved = region >= 0;
  mapRegion = moved ? region : Math.floor((nx - 1) / REGION);
  const n0 = mapRegion * REGION, n1 = Math.min(STAGE_COUNT, n0 + REGION), hasPrev = n0 > 0, hasNext = n1 < STAGE_COUNT;
  const top = hasPrev ? TOP_HOP : 3;          // em
  const total = top + (n1 - n0) * NODE_GAP + (hasNext ? 4 : 3);
  inner.style.height = total + 'em';
  // 지층 바탕
  const BG = ['#5a3d24,#3b2a1c', '#4b4b52,#2a2a30', '#38406a,#1e2240', '#6a2a1a,#2e0f08', '#2f5d72,#16303c', '#6a5216,#2e2208'];
  const caves = LAYERS.slice(n0 / 5, Math.ceil(n1 / 5));
  caves.forEach((L, i) => {
    const d = document.createElement('div');
    d.className = 'layer';
    const y0 = i === 0 ? 0 : top + (L.from - 1 - n0) * NODE_GAP - NODE_GAP / 2;
    const y1 = i === caves.length - 1 ? total : top + (caves[i + 1].from - 1 - n0) * NODE_GAP - NODE_GAP / 2;
    d.style.top = y0 + 'em'; d.style.height = (y1 - y0) + 'em';
    d.style.background = lookReady() ? `linear-gradient(rgba(12,7,3,0.18), rgba(12,7,3,0.18)), url(assets/cave${i + 1}.png) center 70% / cover` : `linear-gradient(180deg,${BG[i]})`;
    if (L.hue) { const f = document.createElement('div'); f.className = 'layerbg'; f.style.background = d.style.background; f.style.filter = `hue-rotate(${L.hue}deg)`; d.style.background = 'none'; d.appendChild(f); }
    d.insertAdjacentHTML('beforeend', '<h3></h3>'); d.querySelector('h3').textContent = L.name;
    inner.appendChild(d);
  });
  // 길
  const svgNS = 'http://www.w3.org/2000/svg';
  const em = parseFloat(getComputedStyle(stageEl).fontSize);
  const wpx = stageEl.clientWidth, hpx = total * em;
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('class', 'mappath');
  svg.setAttribute('viewBox', `0 0 ${wpx} ${hpx}`);
  const pts = [];
  for (let n = n0 + 1; n <= n1; n++) pts.push([ZIG[(n - 1) % ZIG.length], top + (n - 1 - n0) * NODE_GAP]);
  const px = pts.map(([x, y]) => [x / 100 * wpx, y * em]);
  // 부드러운 곡선 길
  let d = `M${px[0][0]} ${px[0][1]}`;
  for (let i = 1; i < px.length; i++) { const [x0, y0] = px[i - 1], [x1, y1] = px[i]; const my = (y0 + y1) / 2; d += ` C${x0} ${my} ${x1} ${my} ${x1} ${y1}`; }
  const TRACK = lookReady()      // 레일: 그림자 → 침목 → 쇠 두 줄(굵은 쇠 위에 바닥색을 덮음)
    ? [['rgba(0,0,0,0.45)', 1.75, ''], ['#7a4a22', 1.5, `${0.32 * em} ${0.55 * em}`, 'butt'], ['#c3cad2', 0.95, ''], ['#33231a', 0.6, ''], ['#7a4a22', 0.6, `${0.32 * em} ${0.55 * em}`, 'butt']]
    : [['rgba(0,0,0,0.35)', 0.75, ''], ['rgba(255,230,180,0.45)', 0.28, `${0.5 * em} ${0.45 * em}`]];
  for (const [stroke, w, dash, cap] of TRACK) {
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', d); path.setAttribute('fill', 'none'); path.setAttribute('stroke', stroke);
    path.setAttribute('stroke-width', String(w * em)); path.setAttribute('stroke-linecap', cap || 'round');
    if (dash) path.setAttribute('stroke-dasharray', dash);
    svg.appendChild(path);
  }
  inner.appendChild(svg);
  // 판 원
  for (let n = n0 + 1; n <= n1; n++) {
    const b = document.createElement('button');
    const rec = p.stages[n];
    const open = isUnlocked(p, n);
    b.className = 'node' + (rec ? ' open' : '') + (open && !rec ? ' next' : '') + (!open ? ' locked' : '');
    b.style.left = pts[n - 1 - n0][0] + '%';
    b.style.top = (pts[n - 1 - n0][1] * em) + 'px';   // px로(.node 글자 크기 1.05em 때문에 em이면 아래로 밀림)
    b.innerHTML = `<span>${n}</span>`;
    if (rec) { const s = document.createElement('i'); s.className = 'st'; s.textContent = '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars); b.appendChild(s); }
    if (p.crowns.includes(n)) { const k = document.createElement('i'); k.className = 'crown'; b.appendChild(k); }
    b.setAttribute('aria-label', `${n}판` + (rec ? ` 별 ${rec.stars}개${p.crowns.includes(n) ? ' 왕관' : ''}` : open ? ' 열림' : ' 잠김'));
    b.onclick = () => { if (!open) { toast('앞 판을 먼저 깨요'); sfx('nope'); return; } sfx('tap'); startStage(n); };
    inner.appendChild(b);
  }
  // 다음 판 옆에 서 있는 꼬마 광부(보석상자 반대쪽)
  if (lookReady() && nx > n0 && nx <= n1) {
    const m = document.createElement('div'), left = pts[nx - 1 - n0][0];
    m.className = 'minerpic idle';
    m.style.left = Math.min(88, Math.max(12, left > 50 ? left + 19 : left - 19)) + '%'; m.style.top = (pts[nx - 1 - n0][1] * em) + 'px';
    inner.appendChild(m);
  }
  // 동굴 끝 보물상자
  for (let i = n0 / 5; i * 5 + 5 <= n1; i++) {
    const n = i * 5 + 5;
    const b = document.createElement('button');
    const opened = p.chests.includes(i), ready = chestReady(p, i);
    b.className = 'chestnode' + (ready ? ' ready' : opened ? ' opened' : ' locked');
    const left = pts[n - 1 - n0][0];
    b.style.left = (left > 50 ? left - 22 : left + 22) + '%';
    b.style.top = ((pts[n - 1 - n0][1] + 0.6) * em) + 'px';
    const cvs = document.createElement('canvas');
    const px = Math.round(3.2 * em * (window.devicePixelRatio || 1));
    cvs.width = px; cvs.height = px;
    const g = cvs.getContext('2d');
    drawChest(g, px / 2, px * 0.56, px * 0.8, opened);
    b.appendChild(cvs);
    b.setAttribute('aria-label', `${LAYERS[i].name} 보물상자` + (ready ? ' 열 수 있음' : opened ? ' 열었음' : ' 잠김'));
    b.onclick = () => {
      if (ready) { sfx('tap'); openChestScreen(i, 'map'); return; }
      sfx('nope');
      toast(opened ? '이미 연 상자예요' : `${n}판까지 깨면 열려요`);
    };
    inner.appendChild(b);
  }
  // 구역 옮기기: 맨 위 앞 구역, 맨 아래 다음 구역
  const hop = (cls, text, r) => { const b = document.createElement('button'); b.className = 'mini hop ' + cls; b.textContent = text; b.onclick = () => { sfx('tap'); goMap(true, r); }; inner.appendChild(b); };
  if (hasPrev) hop('up', `▲ ${n0 - REGION + 1}~${n0}판`, mapRegion - 1);
  if (hasNext) hop('down', `▼ ${n1 + 1}~${Math.min(STAGE_COUNT, n1 + REGION)}판`, mapRegion + 1);
  curStage = nx;
  syncLevel();
  $('btnPlayNext').textContent = p.stages[STAGE_COUNT] ? `▶ ${STAGE_COUNT}판 다시 하기` : `▶ ${nx}판 시작`;
  show('scrMap');
  if (moved && Math.floor((nx - 1) / REGION) !== mapRegion) $('mapScroll').scrollTop = nx > n1 ? total * em : 0;
  else placeMapScroll();
  if (!quiet && readyChests(p).length) later(() => { if (mode === 'map') toast('열 수 있는 보물상자가 있어요!'); });
}
// 보통·어려움 고르기(사람마다 기억)
let pick = null;       // 저장이 끝나기 전의 마지막 고름 {c, hard}: 바로 시작하거나 다시 눌러도 마지막 고름대로
const isHard = () => (pick && pick.c === cur ? pick.hard : !!(player() && player().hard));
function syncLevel() {
  const h = isHard();
  for (const [id, on] of [['lvEasy', !h], ['lvHard', h], ['tlEasy', !h], ['tlHard', h]]) { $(id).classList.toggle('on', on); $(id).setAttribute('aria-pressed', String(on)); }
}
function setLevel(hard) {
  initAudio();
  const c = cur;
  if (!save.players[c] || isHard() === hard) return;
  const my = pick = { c, hard };
  if (mode === 'title') goTitle(); else syncLevel();
  mutate((s) => { if (!s.players[c]) return false; s.players[c].hard = hard; }).then((st) => {
    if (pick !== my) return;            // 그새 다시 골랐으면 마지막 것이 알림
    pick = null;
    if (mode === 'title') goTitle();     // 글자 맞추기 + 미뤄 둔 새 버전 받기
    if ((mode !== 'map' && mode !== 'title') || cur !== c) return;
    syncLevel();
    if (!isOk(st)) { sfx('nope'); return; }
    sfx('tap');
    toast(hard ? `이동이 줄어요. 깨면 왕관과 금화 ${CROWN_COINS}개!` : '보통으로 바꿨어요');
  });
}
for (const id of ['lvEasy', 'tlEasy']) $(id).onclick = () => setLevel(false);
for (const id of ['lvHard', 'tlHard']) $(id).onclick = () => setLevel(true);
$('btnShop').onclick = () => { sfx('tap'); goShop(); };

// ---------- 보물상자 ----------
let chestIdx = -1, chestFrom = 'map', chestOpenedAt = 0;
function openChestScreen(i, from) {
  chestIdx = i; chestFrom = from; chestOpenedAt = 0;
  mode = 'chest'; game = null;
  stopMusic();
  $('chestTitle').textContent = `${LAYERS[i].name} 보물상자!`;
  $('chestGot').textContent = `금화 ${CHEST_COINS} · 곡괭이 1 · 다이너마이트 1 · 흔들기 1`;
  $('chestGot').classList.remove('hl');
  $('btnChestOpen').hidden = false;
  $('btnChestNext').hidden = true;
  $('btnChestMap').hidden = true;
  show('scrChest');
}
$('btnChestOpen').onclick = () => {
  initAudio();
  const i = chestIdx, c = cur;
  $('btnChestOpen').hidden = true;
  mutate((s) => openChest(s.players[c], i)).then((st) => {
    if (mode !== 'chest') return;
    if (!isOk(st)) {
      if (st === 'refused') { toast('이미 연 상자예요'); goMap(); } else $('btnChestOpen').hidden = false;
      return;
    }
    chestOpenedAt = performance.now();
    sfx('chest'); vibrate([40, 60, 40]);
    $('chestGot').textContent = `받았어요! 금화 ${CHEST_COINS} · 곡괭이 1 · 다이너마이트 1 · 흔들기 1`;
    $('chestGot').classList.add('hl');
    const p = player();
    const more = readyChests(p);
    if (chestFrom === 'clear' && !more.length && curStage < STAGE_COUNT) { $('btnChestNext').textContent = `다음 판 ▶`; $('btnChestNext').hidden = false; $('btnChestMap').hidden = false; }
    else if (more.length) { $('btnChestNext').textContent = '다음 상자 열기 ▶'; $('btnChestNext').hidden = false; $('btnChestMap').hidden = false; }
    else { $('btnChestMap').hidden = true; $('btnChestNext').textContent = '지도로'; $('btnChestNext').hidden = false; }
  });
};
$('btnChestNext').onclick = () => {
  sfx('tap');
  const more = readyChests(player());
  if (more.length) { openChestScreen(more[0], chestFrom); return; }
  if (chestFrom === 'clear' && curStage < STAGE_COUNT) startStage(curStage + 1); else goMap(true);
};
$('btnChestMap').onclick = () => { sfx('tap'); goMap(true); };

// ---------- 도구 가게 ----------
function goShop() {
  mode = 'shop';
  renderShop();
  show('scrShop');
}
function renderShop() {
  const p = player();
  const coins = Math.max(0, coinsOf(p));
  $('shopCoins').textContent = String(coins);
  const box = $('shopList');
  box.innerHTML = '';
  const em = parseFloat(getComputedStyle(stageEl).fontSize);
  for (const k of TOOL_KINDS) {
    const row = document.createElement('div');
    row.className = 'shoprow';
    const cvs = document.createElement('canvas');
    const px = Math.round(2.8 * em * (window.devicePixelRatio || 1));
    cvs.width = px; cvs.height = px;
    drawTool(cvs.getContext('2d'), k, px / 2, px / 2, px * 0.8);
    row.appendChild(cvs);
    const info = document.createElement('div');
    info.className = 'info';
    info.innerHTML = '<b></b><span></span>';
    info.querySelector('b').textContent = TOOL_NAMES[k];
    info.querySelector('span').textContent = `가진 것 ${toolCount(p, k)}개`;
    row.appendChild(info);
    const buy = document.createElement('button');
    buy.className = 'mini buy';
    buy.innerHTML = '<i class="coin"></i> ';
    buy.appendChild(document.createTextNode(`${PRICE[k]} 사기`));
    buy.disabled = coins < PRICE[k];
    buy.setAttribute('aria-label', `${TOOL_NAMES[k]} 금화 ${PRICE[k]}개로 사기`);
    buy.onclick = () => {
      const c = cur;
      mutate((s) => buyTool(s.players[c], k)).then((st) => {
        if (isOk(st)) { sfx('coin'); vibrate(20); toast(`${TOOL_NAMES[k]}를 샀어요`); }
        else if (st === 'refused') { sfx('nope'); toast('금화가 모자라요'); }
        if (mode === 'shop') renderShop();
      });
    };
    row.appendChild(buy);
    box.appendChild(row);
  }
  $('shopHelp').textContent = `별 1개 ${STAR_COINS}개 · 어려움 왕관 ${CROWN_COINS}개 · 보물상자 ${CHEST_COINS}개`;
}
$('btnShopClose').onclick = () => { sfx('tap'); goMap(true); };
function placeMapScroll() {
  const sc = $('mapScroll');
  const em = parseFloat(getComputedStyle(stageEl).fontSize);
  const y = ((mapRegion ? TOP_HOP : 3) + ((curStage - 1) % REGION) * NODE_GAP) * em;
  sc.scrollTop = Math.max(0, y - sc.clientHeight / 2);
}
$('btnPlayNext').onclick = () => { initAudio(); sfx('tap'); startStage(curStage); };
$('btnMapHome').onclick = () => goTitle();

// ---------- 판 ----------
// 판 음악: 동굴마다 한 곡(못 받으면 옛 가락)
function stageMusic(resume) { startFileMusic(`assets/music${layerOf(curStage) + 1}.ogg`, resume); }
function startStage(n) {
  initAudio();
  curStage = n;
  const stage = stageFor(n, isHard());
  const seed = (Date.now() ^ (n * 2654435761)) >>> 0;
  const c = cur;
  const g = new Game(stage, seed, {
    sfx, vibrate, toast,
    onEnd: (r) => { if (g === game) onResult(r); },
    toolCount: (k) => toolCount(save.players[c], k),
    // 도구 한 개 쓰기를 먼저 저장하고, 성공하면 true(그때만 효과)
    // 잠금을 얻은 순간에도 이 판이 그대로 도구를 기다릴 때만 차감(그새 판을 나갔으면 차감 안 함)
    requestTool: (k) => mutate((s) => (g === game && g.state === 'toolwait' && mode !== 'result' ? spendTool(s.players[c], k) : false)).then((st) => {
      if (st === 'refused' && g === game && g.state === 'toolwait') toast('도구가 없어요');
      if (st === 'fail') toast('저장하지 못해 도구를 쓰지 않았어요');
      return g === game && isOk(st);
    }),
  });
  game = g;
  mode = 'play';
  show(null);
  stageMusic(false);
  last = performance.now();
}

function onResult(r) {
  if (!game || mode !== 'play') return;
  mode = 'result';
  stopMusic();
  for (const el of document.querySelectorAll('.minerpic')) el.hidden = !game.look;
  const n = curStage, hard = !!game.stage.hard;
  if (r.win) {
    const c = cur;
    let rr = { improved: false, first: false, crown: false, stars: 0 };
    $('clearTitle').textContent = `${n}판 성공!`; $('clearCrown').hidden = true;
    $('clearScore').textContent = `점수 ${r.score.toLocaleString()}`;
    $('clearNew').hidden = true; $('clearCoins').hidden = true; $('clearChest').hidden = true;
    $('btnChestNow').hidden = true;
    $('btnNext').hidden = true;
    mutate((s) => { rr = recordResult(s, c, n, r.stars, r.score, hard); }, true).then(() => {
      if (mode !== 'result') return;
      const p = player();
      $('clearNew').hidden = !(rr.improved && !rr.first);
      const gain = rr.stars * STAR_COINS + (rr.crown ? CROWN_COINS : 0);
      $('clearCrown').hidden = !rr.crown;
      if (gain) { $('clearCoins').querySelector('b').textContent = `+${gain}`; $('clearCoins').hidden = false; }
      const chestNow = n % 5 === 0 && chestReady(p, caveOf(n));
      $('clearChest').hidden = !chestNow;
      $('btnChestNow').hidden = !chestNow;
      $('btnNext').hidden = chestNow || n >= STAGE_COUNT;
    });
    const is = $('clearStars').querySelectorAll('i');
    is.forEach(i => i.classList.remove('on'));
    is.forEach((el, i) => { if (i < r.stars) setTimeout(() => { el.classList.add('on'); sfx('star'); vibrate(20); }, 350 + i * 330); });
    $('btnClearMap').textContent = n >= STAGE_COUNT ? '지금 있는 판을 다 깼어요! 지도로' : '지도로';
    sfx('win');
    show('scrClear');
  } else {
    const NAMES = ['루비', '호박', '황수정', '에메랄드', '사파이어', '자수정'];
    const label = (x) => x.kind === 'score' ? `점수 ${x.left.toLocaleString()}점` : x.kind === 'rock' ? `바위 ${x.left}개` : x.kind === 'ice' ? `얼음 ${x.left}개` : x.kind === 'cart' ? `수레 ${x.left}대` : `${NAMES[x.color]} ${x.left}개`;
    $('failLeft').textContent = r.left.map(label).join(', ') + ' 남았어요';
    sfx('fail');
    show('scrFail');
  }
}
$('btnNext').onclick = () => { sfx('tap'); startStage(curStage + 1); };
$('btnChestNow').onclick = () => { sfx('tap'); openChestScreen(caveOf(curStage), 'clear'); };
$('btnClearMap').onclick = () => { sfx('tap'); goMap(); };
$('btnRetry').onclick = () => { sfx('tap'); startStage(curStage); };
$('btnFailMap').onclick = () => { sfx('tap'); goMap(); };

// 잠깐 멈춤
function releasePtr() {
  if (ptr !== null) { try { cv.releasePointerCapture(ptr); } catch { /* 무시 */ } }
  ptr = null;
  if (game) { game.drag = null; game.aim = null; }
}
function pause() {
  releasePtr();
  if (mode !== 'play') return;
  mode = 'pause';
  syncToggles();
  stopMusic();
  suspendAudio();
  show('scrPause');
}
$('btnPause').onclick = () => { sfx('tap'); pause(); };
$('btnResume').onclick = () => { resumeAudio(); mode = 'play'; show(null); last = performance.now(); stageMusic(true); };
$('btnQuit').onclick = () => { resumeAudio(); goMap(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('pagehide', pause);

// ---------- 손가락·마우스 ----------
function toLogic(e) {
  const r = cv.getBoundingClientRect();
  return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H];
}
let ptr = null;
cv.addEventListener('pointerdown', (e) => {
  if (mode !== 'play' || !game || ptr !== null) return;
  ptr = e.pointerId;
  try { cv.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
  game.down(...toLogic(e));
});
cv.addEventListener('pointermove', (e) => { if (e.pointerId === ptr && game && mode === 'play') game.move(...toLogic(e)); });
const endPtr = (e) => { if (e.pointerId !== ptr) return; ptr = null; if (game && mode === 'play') game.up(...toLogic(e)); };
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', (e) => { if (e.pointerId === ptr) releasePtr(); });
cv.addEventListener('lostpointercapture', (e) => { if (e.pointerId === ptr) { ptr = null; if (game && game.drag && !game.drag.done) game.drag = null; } });
window.addEventListener('keydown', (e) => { if ((e.key === 'Escape' || e.key === 'p') && mode === 'play') pause(); });

// ---------- 루프 ----------
let last = performance.now();
const demo = Array.from({ length: 16 }, (_, i) => ({ x: (i * 53) % W, y: (i * 97) % H, v: 14 + (i % 4) * 8, color: i % 6, r: i * 0.7, sp: i === 5 ? 'rainbow' : i === 9 ? 'row' : null }));
// 지금 화면의 동굴 번호(0부터, LAYERS 순서). 그림이 없으면 -1
function sceneCave() {
  if (!lookReady()) return -1;
  if (mode === 'map' && Math.floor((curStage - 1) / REGION) !== mapRegion) return mapRegion * REGION / 5;
  if (game || mode === 'map' || mode === 'shop') return caveOf(curStage);
  return mode === 'chest' ? chestIdx : 0;
}
const host = new Miner();     // 첫 화면 광부
function frame(now) {
  let dt = now - last; last = now;
  if (dt > 100) dt = 100; if (dt < 0) dt = 0;
  const px = cv.width / W;
  const cave = sceneCave(); syncBackdrop($('bg'), cave < 0 ? -1 : LAYERS[cave].look, cave < 0 ? 0 : LAYERS[cave].hue);
  if (game && (mode === 'play' || mode === 'result')) { game.update(dt); game.draw(ctx, px, box); }
  else if (game && mode === 'pause') game.draw(ctx, px, box);
  else drawDemo(now / 1000, dt, px);
  if (mode === 'chest') drawChestScene(now);
  requestAnimationFrame(frame);
}
function drawChestScene(now) {
  const t = now / 1000;
  const k = chestOpenedAt ? Math.min(1, (now - chestOpenedAt) / 500) : 0;
  const wob = chestOpenedAt ? 0 : Math.sin(t * 9) * 0.06 * (Math.sin(t * 2) > 0.3 ? 1 : 0);
  ctx.save();
  ctx.translate(W / 2, 228); ctx.rotate(wob); ctx.scale(1 + 0.15 * Math.sin(k * Math.PI), 1 + 0.15 * Math.sin(k * Math.PI));
  drawChest(ctx, 0, 0, 150, !!chestOpenedAt, t);
  ctx.restore();
}
function drawDemo(t, dt, px) {
  const look = lookReady();
  if (look) { ctx.clearRect(0, 0, W, H); drawAir(ctx, W, H, t, box, LAYERS[sceneCave()].look, mode === 'title'); if (mode === 'chest') return; }
  else drawCave(ctx, W, H, 0, t);
  for (const d of demo) {
    d.y -= d.v * dt / 1000;
    if (d.y < -30) { d.y = H + 30; }
    const x = d.x + Math.sin(t + d.r) * 10;
    drawCell(ctx, { t: 'gem', color: d.color, sp: d.sp, id: 0 }, x, d.y, 30, 30 * px, t, 1, mode === 'title' ? 0.28 : 0.18);
  }
  if (mode === 'title' && look) {
    host.update(dt);
    if (host.name === 'idle' && t % 6 < 0.05) host.play('cheer');      // 가끔 만세
    [[68, 350, 2, 44], [106, 362, 0, 36], [256, 362, 4, 38], [293, 349, 3, 44]].forEach(([x, y, c, s]) => drawCell(ctx, { t: 'gem', color: c, sp: null, id: 0 }, x, y, s, s * px, t));
    host.draw(ctx, W / 2 - 92, 212, 184);
  } else if (mode === 'title') {
    // 가운데 큰 보석 세 개
    const cx = W / 2, cy = 300;
    [[-56, 4, 2], [0, -8, 0], [56, 4, 4]].forEach(([dx, dy, c], i) => {
      drawCell(ctx, { t: 'gem', color: c, sp: null, id: 0 }, cx + dx, cy + dy + Math.sin(t * 2 + i) * 5, 56, 56 * px, t, 1, 1);
    });
  }
}

// ---------- 시작 ----------
readSave();
loadLook().then((ok) => {
  if (!ok) return;
  setSkin({ gems: lookImg('gems'), objs: lookImg('objs') });
  stageEl.classList.add('newlook');
  if (mode === 'map') { const y = $('mapScroll').scrollTop; goMap(true, mapRegion); $('mapScroll').scrollTop = y; }   // 보던 자리 그대로
  else if (mode === 'shop') renderShop();
});
fit();
$('ver').textContent = 'v' + VERSION;
goTitle();
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').then((reg) => {
    navigator.serviceWorker.ready.then(() => { $('offline').textContent = '오프라인 준비 완료 ·'; });
    // 새 버전이 받아졌으면: 지금 첫 화면이면 바로, 아니면 다음에 첫 화면으로 올 때 새로고침
    const ready = (w) => {
      if (!navigator.serviceWorker.controller) return;          // 맨 처음 설치
      waitingWorker = w; tryUpdate();
    };
    const watch = (w) => { if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') ready(w); }); };
    // 이 코드가 돌기 전에 이미 받는 중이거나 다 받은 것도 놓치지 않음(그림을 옮겨 써서 설치가 빨라짐)
    if (reg.waiting) ready(reg.waiting);
    watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg.installing));
  }).catch(() => { /* 오프라인 저장 실패해도 게임은 됨 */ });
  let reloaded = !navigator.serviceWorker.controller;      // 맨 처음 설치면 새로고침할 필요 없음
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; wantReload = true; tryUpdate(); } });
}

// 시험용 창구 (자동 시험에서만 씀)
window.__srgem = {
  get game() { return game; }, get mode() { return mode; }, get save() { return save; }, VERSION, startStage, goMap, music: musicState,
  coins: () => coinsOf(player()), tools: (k) => toolCount(player(), k),
};
