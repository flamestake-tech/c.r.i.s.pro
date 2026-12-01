/* Service worker (somente na hospedagem própria): atende /_blob/{id} baixando do Storage privado com o token do usuário.
   O Supabase verifica a permissão de leitura de cada arquivo (políticas em server/supabase/schema.sql). */
let AUTH = null; const waiters = [];
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { if (e.data && e.data.type === 'auth') { AUTH = e.data; waiters.splice(0).forEach(r => r()); } });
async function auth() {
  if (AUTH) return AUTH;
  const cs = await self.clients.matchAll(); cs.forEach(c => c.postMessage({ type: 'need-auth' }));
  await new Promise(r => { waiters.push(r); setTimeout(r, 4000); }); return AUTH;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); const m = /\/_blob\/([0-9a-f-]{36})_([px])_([a-z0-9]+)$/.exec(u.pathname);
  if (!m || u.origin !== self.location.origin) return;
  e.respondWith((async () => {
    const a = await auth(); if (!a) return new Response('Sem sessão', { status: 401 });
    const r = await fetch(`${a.url}/storage/v1/object/authenticated/files/${m[1]}/${m[2]}/${m[3]}`, { headers: { Authorization: 'Bearer ' + a.token, apikey: a.key } });
    if (r.status === 400 || r.status === 401 || r.status === 403) { const cs = await self.clients.matchAll(); cs.forEach(c => c.postMessage({ type: 'need-auth' })); }
    return r;
  })());
});
