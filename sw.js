// 보석 광산 — 오프라인 저장. 배포마다 CACHE 이름(=js/ui.js VERSION)을 꼭 올린다.
// 새 버전은 받아 두고, 화면이 첫 화면일 때만 새로고침(게임 중엔 안 바뀜). 지우는 캐시는 이 앱 경로의 srgem- 것만.
const PREFIX = 'srgem-' + new URL(self.registration.scope).pathname + '-';   // 앱 경로까지 넣어 다른 앱 캐시와 안 겹침
const CACHE = PREFIX + '1.53.0';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/ui.js', 'js/core.js', 'js/board.js', 'js/stages.js', 'js/more.js', 'js/game.js', 'js/render.js', 'js/audio.js', 'js/look.js',
  'assets/cave1.png', 'assets/cave2.png', 'assets/cave3.png', 'assets/cave4.png', 'assets/cave5.png', 'assets/cave6.png', 'assets/objs.png', 'assets/gems1.png', 'assets/miner1.png', 'assets/lamp1.png', 
  'assets/music1.ogg', 'assets/music2.ogg', 'assets/music3.ogg', 'assets/music4.ogg', 'assets/music5.ogg', 'assets/music6.ogg',
  'icons/icon-192.png', 'icons/icon-512.png',
];
async function oldAsset(f) {
  for (const k of await caches.keys()) {
    if (!k.startsWith(PREFIX) || k === CACHE) continue;
    const r = await (await caches.open(k)).match(f);
    if (r && r.ok) return r;
  }
  return null;
}
self.addEventListener('install', (e) => {
  // cache:'reload' = 브라우저가 기억해 둔 옛 파일(10분)을 쓰지 않고 서버에서 새로 받음. 없으면 새·옛 파일이 섞여 굳음
  // 하나라도 못 받으면 설치 실패 → 옛 버전 그대로 유지
  // assets/(그림·음악)는 이름이 같으면 내용도 같다는 약속 → 옛 저장분을 옮겨 씀(데이터 아낌). 그림을 바꾸면 파일 이름을 바꿀 것
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await Promise.all(FILES.map(async (f) => {
      const old = f.startsWith('assets/') ? await oldAsset(f) : null;
      if (old) { await c.put(f, old); return; }
      // 주소 끝에 버전을 붙여 중간 서버가 기억한 옛 파일도 피함. 하나라도 못 받으면 설치 실패
      const r = await fetch(f + '?v=' + CACHE.slice(PREFIX.length), { cache: 'reload' });
      if (!r.ok) throw new Error(f + ' ' + r.status);
      await c.put(f, r);
    }));
  }));
});
self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
