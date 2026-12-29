// Guarda tudo no próprio aparelho (IndexedDB). Nada sai daqui.
const abrir = new Promise((ok, erro) => {
  const p = indexedDB.open("minha-rotina", 1);
  p.onupgradeneeded = () => p.result.createObjectStore("dados");
  p.onsuccess = () => ok(p.result);
  p.onerror = () => erro(p.error);
});

export async function ler() {
  const db = await abrir;
  return new Promise((ok, erro) => {
    const p = db.transaction("dados").objectStore("dados").get("estado");
    p.onsuccess = () => ok(p.result ?? null);
    p.onerror = () => erro(p.error);
  });
}

export async function gravar(estado) {
  const db = await abrir;
  return new Promise((ok, erro) => {
    const t = db.transaction("dados", "readwrite");
    t.objectStore("dados").put(estado, "estado");
    t.oncomplete = () => ok();
    t.onerror = t.onabort = () => erro(t.error);
  });
}
