/* Nuvem: sincroniza a base com o Google Drive do dono (Apps Script em "Minhas Finanças - Nuvem").
   O app continua salvando primeiro neste aparelho (IndexedDB); a nuvem recebe a base completa + um espelho legível na planilha.
   Celular e PC: cada envio leva a versão (rev) que o aparelho conhece. Se a nuvem mudou nesse meio tempo, o app junta as
   mudanças registro a registro (pelo id) contra a última versão em comum; só pergunta quando o MESMO registro mudou dos dois lados. */
(function (g) {
  const FA = g.FA;
  const N = FA.nuvem = { cfg: null, rev: null, pendente: false, hashEnviado: null, ultimoOk: null, planilha: '', status: 'off', msg: '', ui: null };
  let base = null;            // texto JSON da última versão em comum com a nuvem
  let fila = Promise.resolve(), timer = null, ultimaConferida = 0;

  const URL_OK = /^https:\/\/script\.google\.com\/(a\/macros\/[^\/]+|macros)\/s\/[A-Za-z0-9_-]+\/exec$/;
  const COD_OK = /^[A-Za-z0-9]{16,80}$/;
  /* só para testar no próprio PC (servidor local que imita o Apps Script) */
  const TESTE_LOCAL = /^(localhost|127\.0\.0\.1)$/.test(g.location && g.location.hostname) ? /^http:\/\/(localhost|127\.0\.0\.1):\d+\/exec$/ : null;
  const urlOk = u => URL_OK.test(u) || !!(TESTE_LOCAL && TESTE_LOCAL.test(u));
  N.ativa = () => !!(N.cfg && N.cfg.url && N.cfg.codigo);
  N.aparelho = () => { const u = navigator.userAgent || '';
    const tipo = /Android/i.test(u) ? 'Celular Android' : /iPhone|iPad/i.test(u) ? 'iPhone' : 'PC';
    const nav = /Edg\//.test(u) ? 'Edge' : /Firefox\//.test(u) ? 'Firefox' : /Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'navegador';
    return `${tipo} (${nav})`; };

  /* Link de conexão: ...#nuvem=<endereço do App da Web>&codigo=<código>. Aceita o link inteiro ou só o pedaço depois do #. */
  N.lerLink = texto => {
    const t = String(texto || '').trim(), i = t.indexOf('#'), p = new URLSearchParams(i >= 0 ? t.slice(i + 1) : t);
    const url = (p.get('nuvem') || '').trim(), codigo = (p.get('codigo') || '').trim();
    return urlOk(url) && COD_OK.test(codigo) ? { url, codigo } : null;
  };

  const meta = () => ({ cfg: N.cfg, rev: N.rev, pendente: N.pendente, hashEnviado: N.hashEnviado, ultimoOk: N.ultimoOk, planilha: N.planilha });
  const salvarMeta = () => FA.idbSet('nuvem', meta()).catch(e => console.error(e));
  const salvarBase = txt => { base = txt; return FA.idbSet('nuvemBase', txt).catch(e => console.error(e)); };

  N.carregar = async () => {
    try { const m = await FA.idbGet('nuvem'); if (m) Object.assign(N, m); } catch (e) { console.error(e); }
    try { base = (await FA.idbGet('nuvemBase')) || null; } catch (e) { base = null; }
    await linkNaBarra(true);
    status(N.ativa() ? 'verificando' : 'off');
  };
  async function linkNaBarra(silencioso) {
    if (!/[#&]nuvem=/.test(location.hash)) return;
    const c = N.lerLink(location.hash);
    history.replaceState(null, '', location.pathname + location.search);   // o código não fica na barra nem no histórico
    if (c) await N.conectar(c, silencioso); else { N.linkInvalido = true; N.ui && N.ui.status(); }
  }
  g.addEventListener('hashchange', () => linkNaBarra(false));   // link colado na barra com o app já aberto

  N.conectar = async (c, silencioso) => {
    const mesma = N.cfg && N.cfg.url === c.url;
    N.cfg = c; N.conectadoAgora = true; N.parado = false; N.bloqueioEncolheu = null;
    if (!mesma) { N.rev = null; N.hashEnviado = null; await salvarBase(null); }
    await salvarMeta();
    if (!silencioso) N.sincronizar();
  };
  N.desconectar = async () => { N.cfg = null; N.rev = null; N.hashEnviado = null; N.pendente = false; N.planilha = ''; await salvarBase(null); await salvarMeta(); status('off'); };

  function status(st, msg) { N.status = st; N.msg = msg || ''; N.ui && N.ui.status(); }
  const serial = fn => (fila = fila.then(fn, fn).catch(e => console.error(e)));

  async function chamar(corpo, ms) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms || 60000);
    try {
      const r = await fetch(N.cfg.url, { method: 'POST', body: JSON.stringify(Object.assign({}, corpo, { codigo: N.cfg.codigo })), signal: ctl.signal, redirect: 'follow' });
      if (!r.ok) throw new Error('a nuvem respondeu HTTP ' + r.status);
      const txt = await r.text();
      try { return JSON.parse(txt); } catch (e) { const x = new Error('a nuvem não respondeu como esperado (no Apps Script, o App da Web precisa ter acesso "Qualquer pessoa")'); x.servidor = true; throw x; }
    } finally { clearTimeout(t); }
  }
  function falha(e) {
    console.warn('nuvem', e);
    const rede = !navigator.onLine || e.name === 'AbortError' || (e.name === 'TypeError' && /fetch|network|load failed/i.test(e.message || ''));
    if (rede) status('offline', N.pendente ? 'As mudanças ficam salvas neste aparelho e vão para a nuvem quando a internet voltar.' : '');
    else status('erro', e.message || String(e));
  }
  function erroServidor(r) {
    const txt = { codigo: 'O código de conexão não vale mais (foi trocado na planilha?). Abra o link novo neste aparelho.', ocupado: 'A nuvem estava ocupada. Tento de novo daqui a pouco.',
      grande: 'A base ficou grande demais para enviar.', formato: 'A nuvem recusou a base (formato).', 'sem-arquivo': 'A nuvem perdeu o arquivo da base. Envie de novo em Configurações.' }[r.erro];
    status('erro', txt || ('erro da nuvem: ' + (r.erro || '?')));
    if (r.erro === 'codigo') N.parado = true;            // não adianta repetir sozinho; espera link novo ou clique
    if (r.erro === 'ocupado') agendar(20000);
  }

  /* ---------- juntar mudanças (3 vias: base em comum, este aparelho, nuvem) ---------- */
  const LISTAS = ['lancamentos', 'receber', 'pagamentos', 'rendas', 'vr', 'recorrencias', 'recReceber', 'recRendas', 'compras', 'caixinhas', 'movCaixinhas'];
  const J = x => x === undefined ? undefined : JSON.stringify(x);
  N.juntar = (b, l, r) => {
    const out = JSON.parse(JSON.stringify(r)), conflitos = [];
    const escolher = (vb, vl, vr, rotulo, k) => {
      const lp = x => k === 'pagamentos' && x ? Object.assign({}, x, { aloc: undefined }) : x;   // aloc é recalculado sempre
      const jb = J(lp(vb)), jl = J(lp(vl)), jr = J(lp(vr));
      if (jl === jb) return { v: vr }; if (jr === jb || jl === jr) return { v: vl };
      conflitos.push(rotulo); return { v: vr };
    };
    for (const k of LISTAS) {
      const mb = new Map((b[k] || []).map(x => [x.id, x])), ml = new Map((l[k] || []).map(x => [x.id, x])), mr = new Map((r[k] || []).map(x => [x.id, x]));
      const ids = [...mr.keys()].concat([...ml.keys()].filter(id => !mr.has(id)));
      const res = [];
      for (const id of ids) { const { v } = escolher(mb.get(id), ml.get(id), mr.get(id), `${k}:${(ml.get(id) || mr.get(id) || {}).desc || id}`, k); if (v !== undefined) res.push(v); }
      // apagado nos dois lados ou só neste aparelho: some; apagado só na nuvem e mudado aqui: conflito (tratado em escolher)
      out[k] = res;
    }
    const fb = b.faturas || {}, fl = l.faturas || {}, fr = r.faturas || {}; out.faturas = {};
    for (const key of new Set(Object.keys(fr).concat(Object.keys(fl)))) { const { v } = escolher(fb[key], fl[key], fr[key], 'fatura ' + key); if (v !== undefined) out.faturas[key] = v; }
    out.config = escolher(b.config, l.config, r.config, 'configurações').v;
    out.ajustesFeitos = [...new Set((r.ajustesFeitos || []).concat(l.ajustesFeitos || []))];
    deduplicarGerados(b, l, out);
    return { estado: out, conflitos };
  };
  /* Fixos/rendas/previdência gerados sozinhos nos dois aparelhos no mesmo mês (com ids diferentes): fica só o da nuvem. */
  function deduplicarGerados(b, l, out) {
    const naBase = k => new Set((b[k] || []).map(x => x.id)), doLocal = k => new Set((l[k] || []).map(x => x.id));
    const chave = { lancamentos: L => L.recId && L.fixo ? `${L.recId}|${L.mes}` : null, rendas: x => x.recId ? `${x.recId}|${x.mes}` : null,
      movCaixinhas: m => m.auto ? `${m.auto}|${m.cx}|${m.mes}|${m.empresa ? 1 : 0}` : null, receber: c => c.fixo && !c.lancId ? `${c.pessoa}|${c.desc}|${c.mes}` : null };
    const tirados = new Set();
    for (const k of Object.keys(chave)) {
      const bs = naBase(k), ls = doLocal(k), vistos = new Set();
      for (const x of out[k]) if (!bs.has(x.id) && !ls.has(x.id)) { const c = chave[k](x); if (c) vistos.add(c); }   // novos que vieram da nuvem
      out[k] = out[k].filter(x => { if (bs.has(x.id) || !ls.has(x.id)) return true; const c = chave[k](x);
        if (c && vistos.has(c)) { tirados.add(x.id); return false; } return true; });
    }
    if (tirados.size) out.receber = out.receber.filter(c => !(c.lancId && tirados.has(c.lancId)));
  }

  /* ---------- operações ---------- */
  /* forcado = o usuário pediu para trocar pela nuvem. Sem isso, se algo mudou aqui durante o download, junta em vez de substituir. */
  async function baixarEUsar(msg, forcado) {
    status('verificando');
    const h0 = FA.hashDe(N.ui.estado());
    const l = await chamar({ acao: 'ler' }, 90000);
    if (!l.ok) return erroServidor(l);
    if (!l.estado) { N.rev = 0; await salvarMeta(); if (N.pendente) return enviar(); status('ok', 'A nuvem ainda está vazia.'); return; }
    if (!forcado && (N.pendente || FA.hashDe(N.ui.estado()) !== h0)) return juntarCom(l);
    N.bloqueioEncolheu = null;
    const txt = JSON.stringify(l.estado);
    N.rev = l.rev; N.pendente = false; N.hashEnviado = FA.hashDe(l.estado);
    await salvarBase(txt); await salvarMeta();
    N.ui.substituir(JSON.parse(txt), msg || `Atualizado da nuvem (${quando(l.salvoEm)}${l.aparelho ? ', ' + l.aparelho : ''})`);
    N.ultimoOk = new Date().toISOString(); await salvarMeta();
    if (!N.pendente) status('ok');
  }
  async function enviar(forcar) {
    const S = N.ui.estado(); if (!S) return;
    const txt = JSON.stringify(S), h = FA.hashDe(S);
    if (!forcar && N.bloqueioEncolheu === h) return status('erro', MSG_ENCOLHEU);   // já cancelado; só reenvia por "Enviar agora"
    status('enviando');
    let esp = null; try { esp = FA.espelho(S); } catch (e) { console.error('espelho', e); }
    const r = await chamar({ acao: 'salvar', revBase: N.rev || 0, estado: S, espelho: esp, aparelho: N.aparelho(), forcar: !!forcar }, 180000);
    if (r.ok) {
      N.rev = r.rev; N.hashEnviado = h; N.ultimoOk = new Date().toISOString();
      N.pendente = FA.hashDe(N.ui.estado()) !== h;
      await salvarBase(txt); await salvarMeta();
      status(N.pendente ? 'pendente' : 'ok', r.espelho === false ? 'A base foi salva, mas a planilha (espelho) não atualizou desta vez.' : '');
      if (N.pendente) agendar();
      return;
    }
    if (r.erro === 'conflito') return conferir(true);
    if (r.erro === 'encolheu') {
      if (confirm(`Atenção: a nuvem tem ${r.nLanc} lançamentos e este aparelho só ${r.novo}. Enviar mesmo assim vai APAGAR o resto na nuvem.\n\nOK = enviar assim mesmo · Cancelar = não enviar (recomendado; depois use "Baixar da nuvem")`)) return enviar(true);
      N.bloqueioEncolheu = h;
      return status('erro', MSG_ENCOLHEU);
    }
    erroServidor(r);
  }
  async function conferir(depoisDeConflito) {
    status('verificando');
    const i = await chamar({ acao: 'info' }, 30000);
    if (!i.ok) return erroServidor(i);
    if (i.planilha) N.planilha = i.planilha;
    ultimaConferida = Date.now();
    const S = N.ui.estado(), temDados = !!(S && S.lancamentos && S.lancamentos.length);
    if (!i.rev) { N.rev = 0; if (temDados) return enviar(); await salvarMeta(); return status('ok', 'A nuvem ainda está vazia.'); }
    if (N.rev === i.rev && !depoisDeConflito) { if (N.pendente) return enviar(); await salvarMeta(); return status('ok'); }
    if (!N.pendente || !temDados) return baixarEUsar();
    /* os dois lados mudaram: tenta juntar */
    const l = await chamar({ acao: 'ler' }, 90000);
    if (!l.ok) return erroServidor(l);
    if (!l.estado) { N.rev = 0; await salvarMeta(); return enviar(); }
    return juntarCom(l);
  }
  async function juntarCom(l) {
    const S = N.ui.estado();                  // pega o estado de agora (pode ter mudado durante o download)
    if (base && l.estado) {
      const j = N.juntar(JSON.parse(base), JSON.parse(JSON.stringify(S)), l.estado);
      if (!j.conflitos.length) {
        N.rev = l.rev; await salvarBase(JSON.stringify(l.estado));
        N.ui.substituir(j.estado, 'Mudanças da nuvem juntadas com as deste aparelho');
        return enviar();
      }
      return escolherLado(l, j.conflitos);
    }
    return escolherLado(l, []);
  }
  async function escolherLado(l, conflitos) {
    const lista = conflitos.length ? `\n\nMudou dos dois lados: ${conflitos.slice(0, 5).join('; ')}${conflitos.length > 5 ? ` e mais ${conflitos.length - 5}` : ''}.` : '';
    const usarNuvem = confirm(`A nuvem tem uma versão mais nova (${quando(l.salvoEm)}${l.aparelho ? ', ' + l.aparelho : ''}) e este aparelho tem mudanças que não foram enviadas.${lista}\n\n` +
      'OK = usar a versão da NUVEM (as mudanças deste aparelho vão para um arquivo de backup baixado agora)\nCancelar = manter a versão DESTE APARELHO e mandar por cima da nuvem (a da nuvem vai para um arquivo de backup)');
    const dia = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
    if (usarNuvem) { FA.baixar(`financas-deste-aparelho-${dia}.json`, JSON.stringify(N.ui.estado())); N.pendente = false; return baixarEUsar('Usando a versão da nuvem (a deste aparelho foi baixada como backup)', true); }
    FA.baixar(`financas-da-nuvem-${dia}.json`, JSON.stringify(l.estado));
    N.rev = l.rev; await salvarBase(JSON.stringify(l.estado));
    return enviar(true);
  }
  const MSG_ENCOLHEU = 'Envio cancelado: este aparelho tem bem menos lançamentos que a nuvem. Use "Baixar da nuvem" ou "Enviar agora" em Configurações.';
  const quando = iso => iso ? new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'agora';

  /* ---------- chamadas públicas (sempre uma de cada vez) ---------- */
  N.sincronizar = () => N.ativa() ? serial(() => conferir().catch(falha)) : Promise.resolve();
  N.enviarAgora = forcar => N.ativa() ? serial(() => { N.bloqueioEncolheu = null; N.parado = false; return (N.rev === null ? conferir() : enviar(forcar)).catch(falha); }) : Promise.resolve();
  N.baixarDaNuvem = () => N.ativa() ? serial(() => { N.parado = false; return baixarEUsar('Base baixada da nuvem', true).catch(falha); }) : Promise.resolve();
  function agendar(ms) { clearTimeout(timer); timer = setTimeout(() => serial(() => {
    if (!N.ativa()) return;
    if (N.rev === null) return conferir().catch(falha);
    if (!N.pendente && N.status !== 'erro') return;          // já foi junto com outro envio
    return (N.pendente ? enviar() : conferir()).catch(falha); }), ms || 2500); }

  /* Chamado depois de cada gravação no aparelho. */
  N.depoisDeSalvar = s => {
    if (!N.ativa()) return;
    if (N.rev === null && !(s.lancamentos || []).length) return;   // aparelho novo, ainda vazio: espera baixar
    if (FA.hashDe(s) === N.hashEnviado) return;
    N.pendente = true; salvarMeta(); status('pendente'); agendar();
  };

  g.addEventListener('online', () => N.sincronizar());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !N.ativa()) return;
    if (Date.now() - ultimaConferida > 15000) N.sincronizar();
  });
  setInterval(() => { if (document.visibilityState === 'visible' && N.ativa() && !N.parado && !N.bloqueioEncolheu && (N.pendente || N.status === 'offline' || N.status === 'erro')) N.sincronizar(); }, 90000);
})(window);
