/* Persistência: IndexedDB neste aparelho (sempre, primeiro) + nuvem (js/nuvem.js) depois de cada gravação. */
(function (g) {
  const FA = g.FA = g.FA || {};
  const DB = 'financas-app', ST = 'kv';
  const abrir = () => new Promise((ok, err) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => ok(r.result); r.onerror = () => err(r.error);
  });
  const op = async (modo, fn) => { const db = await abrir(); return new Promise((ok, err) => {
    const tx = db.transaction(ST, modo), st = tx.objectStore(ST), req = fn(st);
    tx.oncomplete = () => { db.close(); ok(req && req.result); }; tx.onerror = () => { db.close(); err(tx.error); }; }); };
  FA.idbGet = k => op('readonly', st => st.get(k));
  FA.idbSet = (k, v) => op('readwrite', st => st.put(v, k));

  /* "Impressão digital" da base (sem a hora de gravação): diz se algo mudou desde o último envio. */
  FA.hashDe = s => { const { salvoEm, ...resto } = s; const j = JSON.stringify(resto); let h = 5381;
    for (let i = 0; i < j.length; i++) h = ((h << 5) + h + j.charCodeAt(i)) | 0; return j.length + ':' + (h >>> 0).toString(36); };

  FA.pedirArmazenamentoFixo = () => {
    const instalado = g.matchMedia && g.matchMedia('(display-mode: standalone)').matches;
    try { if ((instalado || !/firefox/i.test(navigator.userAgent)) && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { }
  };

  /* Gravações em fila (nunca duas ao mesmo tempo); a última versão sempre vence. */
  let timer = null, pendente = null, fila = Promise.resolve();
  const gravar = async (s) => {
    const json = JSON.stringify(s);
    try { await FA.idbSet('estado', JSON.parse(json)); } catch (e) { console.error(e); alert('Não consegui salvar neste aparelho: ' + e.message + '\nBaixe um backup em Configurações.'); }
    try { FA.nuvem && FA.nuvem.depoisDeSalvar(s); } catch (e) { console.error(e); }
    FA.onSalvo && FA.onSalvo();
  };
  FA.salvar = (s) => {
    s.salvoEm = new Date().toISOString(); pendente = s;
    clearTimeout(timer);
    return new Promise(ok => { timer = setTimeout(() => { const x = pendente; pendente = null; fila = fila.then(() => gravar(x)).then(ok); }, 250); });
  };
  /* Ao fechar a aba: grava na hora o que estiver pendente. */
  g.addEventListener('beforeunload', e => {
    if (!pendente) return; clearTimeout(timer); const x = pendente; pendente = null;
    fila = fila.then(() => gravar(x)); e.preventDefault(); e.returnValue = '';
  });
  /* App indo para segundo plano (celular): grava na hora. */
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || !pendente) return; clearTimeout(timer); const x = pendente; pendente = null; fila = fila.then(() => gravar(x));
  });

  FA.baixar = (nome, conteudo, tipo = 'application/json') => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
})(window);
