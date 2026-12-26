// 보석 광산 — 효과음·배경음(코드로 합성, 파일 없음)·진동
let ac = null, master = null, musicGain = null, on = true;
// 동굴 음악 파일: 풀어 놓은 소리는 마지막 한 곡만 기억(폰 메모리)
let fileGain = null, fileSrc = null, fileAt = 0, filePos = 0, musicTok = 0;
let fileBuf = { url: '', buf: null }, filePending = { url: '', p: null }, fileUrl = '';
let musicTimer = null, musicStep = 0, nextNote = 0;
const lastPlay = {};

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain(); master.gain.value = on ? 0.5 : 0; master.connect(ac.destination);
  musicGain = ac.createGain(); musicGain.gain.value = 0.16; musicGain.connect(master);
  fileGain = ac.createGain(); fileGain.gain.value = 0.55; fileGain.connect(master);
}

export function setSound(v) {
  on = !!v;
  if (master) master.gain.value = on ? 0.5 : 0;
}
export function soundOn() { return on; }

export function suspendAudio() { if (ac && ac.state === 'running') ac.suspend(); }
export function resumeAudio() { if (ac && ac.state === 'suspended') ac.resume(); }

function tone(freq, dur, type = 'square', vol = 0.2, slide = 0, delay = 0, dest = master) {
  if (!ac || !on) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.3, delay = 0) {
  if (!ac || !on) return;
  const t = ac.currentTime + delay;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 1800;
  s.buffer = buf; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t);
}

/** 같은 소리가 너무 자주 나지 않게 */
function gate(name, gap) {
  const now = performance.now();
  if (lastPlay[name] && now - lastPlay[name] < gap) return false;
  lastPlay[name] = now; return true;
}

export function sfx(name, level = 1) {
  if (!ac || !on) return;
  const up = Math.pow(2, Math.min(8, level - 1) / 12 * 2);   // 연쇄마다 한 음씩 올라감
  switch (name) {
    case 'tap': tone(700, 0.05, 'sine', 0.12); break;
    case 'nope': tone(220, 0.12, 'triangle', 0.16, -60); break;
    case 'swap': tone(520, 0.06, 'sine', 0.1, 200); break;
    case 'pop': if (gate(name, 40)) { tone(660 * up, 0.12, 'triangle', 0.2, 300); tone(1320 * up, 0.1, 'sine', 0.1, 200, 0.03); } break;
    case 'blast': noise(0.35, 0.35); tone(880 * up, 0.25, 'square', 0.12, -400); tone(1320 * up, 0.18, 'sine', 0.12, 0, 0.05); break;
    case 'bonus': if (gate(name, 60)) tone(1047, 0.1, 'square', 0.1, 400); break;
    case 'shuffle': [600, 700, 800, 900].forEach((f, k) => tone(f, 0.06, 'sine', 0.1, 0, k * 0.05)); break;
    case 'goal': [784, 988, 1175].forEach((f, k) => tone(f, 0.14, 'square', 0.13, 0, k * 0.08)); break;
    case 'win': [523, 659, 784, 659, 784, 1047].forEach((f, k) => tone(f, 0.2, 'triangle', 0.2, 0, k * 0.12)); break;
    case 'star': tone(1319, 0.15, 'square', 0.12); tone(1760, 0.2, 'sine', 0.12, 0, 0.06); break;
    case 'praise': { const base = [523, 587, 659, 784, 880][Math.min(4, Math.max(0, level - 2))]; [1, 1.25, 1.5].forEach((m, k) => tone(base * m, 0.16, 'triangle', 0.14, 0, k * 0.06)); break; }
    case 'ice': if (gate(name, 50)) { tone(2200, 0.08, 'sine', 0.12, -900); noise(0.12, 0.18); } break;
    case 'cart': [1319, 1568, 2093].forEach((f, k) => tone(f, 0.12, 'square', 0.1, 0, k * 0.07)); break;
    case 'pick': noise(0.1, 0.3); tone(330, 0.12, 'square', 0.14, -120); break;
    case 'dyn': tone(1400, 0.25, 'sawtooth', 0.05, 600); noise(0.5, 0.5, 0.18); tone(110, 0.4, 'square', 0.18, -60, 0.18); break;
    case 'chest': [523, 659, 784, 1047, 1319].forEach((f, k) => tone(f, 0.18, 'triangle', 0.17, 0, k * 0.09)); break;
    case 'coin': tone(1568, 0.08, 'square', 0.1); tone(2093, 0.14, 'square', 0.1, 0, 0.07); break;
    case 'fail': [392, 330, 262].forEach((f, k) => tone(f, 0.3, 'triangle', 0.18, 0, k * 0.22)); break;
  }
}

let vibOn = true;
export function setVibrate(v) { vibOn = !!v; }
export function vibrate(ms) {
  if (vibOn && navigator.vibrate) { try { navigator.vibrate(ms); } catch { /* 무시 */ } }
}

// 간단한 배경음: 밝은 8마디 반복
// 동굴 느낌의 잔잔한 배경음(라 단조 펜타토닉)
const MEL = [69, 72, 76, 74, 72, 69, 67, 69, 72, 76, 79, 76, 74, 72, 69, 67];
const BASS = [45, 45, 41, 41, 43, 43, 40, 40];
const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);

// 새 단장 판의 음악 파일(직접 작곡, tools/make_music1.py). from = 이어서 틀 자리(초)
// 받는 동안 멈춤·판 바꿈이 있었으면(번호가 다르면) 틀지 않는다. 못 읽으면 옛 가락
export function startFileMusic(url, resume = false) {
  if (!ac) return;
  stopMusic();
  if (!resume || url !== fileUrl) filePos = 0;
  fileUrl = url;
  const tok = musicTok, from = filePos;
  loadMusic(url).then((buf) => {
    if (url === fileUrl) fileBuf = { url, buf };                // 멈춘 사이에 와도 기억은 해 둠
    if (tok !== musicTok) return;
    fileSrc = ac.createBufferSource(); fileSrc.buffer = buf; fileSrc.loop = true;
    fileSrc.connect(fileGain); fileAt = ac.currentTime - from; fileSrc.start(0, from);
  }).catch(() => { if (tok === musicTok) startMusic(); });
}
function loadMusic(url) {
  if (fileBuf.url === url) return Promise.resolve(fileBuf.buf);
  if (filePending.url === url) return filePending.p;            // 받는 중이면 같이 기다림
  const p = fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => {
    if (fileUrl !== url) throw new Error('다른 곡으로 바뀜');     // 필요 없어진 곡은 풀지 않음
    return ac.decodeAudioData(b);
  });
  const done = () => { if (filePending.p === p) filePending = { url: '', p: null }; };
  filePending = { url, p }; p.then(done, done);
  return p;
}
export const musicState = () => ({ file: fileSrc ? fileUrl : '', synth: !!musicTimer });

export function startMusic() {
  if (!ac || musicTimer) return;
  stopMusic();                                 // 늦게 도착할 음악 파일 요청도 함께 취소
  musicGain.gain.value = 0.16;
  nextNote = ac.currentTime + 0.05;
  musicTimer = setInterval(() => {
    if (!ac || ac.state !== 'running') return;
    while (nextNote < ac.currentTime + 0.25) {
      const st = musicStep % 16;
      if (on) {
        const t = nextNote - ac.currentTime;
        tone(mf(MEL[st]), 0.22, 'triangle', 0.6, 0, t, musicGain);
        if (st % 2 === 0) tone(mf(BASS[(st / 2) % 8]), 0.3, 'triangle', 0.9, 0, t, musicGain);
      }
      musicStep++;
      nextNote += 0.26;
    }
  }, 60);
}

export function stopMusic() {
  musicTok++;
  if (fileSrc) { filePos = (ac.currentTime - fileAt) % fileSrc.buffer.duration; try { fileSrc.stop(); } catch { /* 이미 멈춤 */ } fileSrc.disconnect(); fileSrc = null; }
  if (musicGain) musicGain.gain.value = 0;      // 미리 잡아 둔 음까지 바로 끔
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
}
