// Guarda os arquivos do app para ele abrir sem internet. Nunca toca nos dados.
// A versão muda sozinha: rode "node testes/versao.mjs" antes de publicar.
const VERSAO = "minha-rotina-1d4e13d720";
const ARQUIVOS = [
  "./index.html", "./estilo.css", "./app.js", "./agenda.js", "./motor.js", "./financas.js", "./gladiador.js", "./frases.js", "./motor-financas.js", "./telas-financas.js", "./banco.js", "./manifest.webmanifest",
  "./imagens/logo.webp", "./imagens/financas.webp", "./imagens/gladiador.webp", "./imagens/hercules.webp", "./imagens/pergaminho.webp", "./imagens/meandro.webp",
  "./icones/icone-180.png", "./icones/icone-192.png", "./icones/icone-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ARQUIVOS.map((a) => new Request(a, { cache: "reload" })))));
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const nome of await caches.keys()) if (nome.startsWith("minha-rotina-") && nome !== VERSAO) await caches.delete(nome);
    await self.clients.claim();
  })());
});
// Só troca de versão quando ele toca em "Atualizar".
self.addEventListener("message", (e) => { if (e.data === "atualizar") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  const pedido = e.request.mode === "navigate" ? "./index.html" : e.request;
  e.respondWith(caches.open(VERSAO).then((c) => c.match(pedido, { ignoreSearch: true })).then((r) => r ?? fetch(e.request)));
});
