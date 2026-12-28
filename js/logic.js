/* Lógica pura do app (sem DOM). Tudo em window.FA. */
(function (g) {
  const FA = g.FA = g.FA || {};
  const r2 = v => Math.round((+v || 0) * 100) / 100;
  FA.r2 = r2;
  FA.uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /* ---------- meses ---------- */
  FA.mIdx = m => { const [a, b] = m.split('-').map(Number); return a * 12 + b - 1; };
  FA.mStr = i => `${Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`;
  FA.mAdd = (m, k) => FA.mStr(FA.mIdx(m) + k);
  FA.mHoje = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const NOMES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  FA.mNome = m => { const [a, b] = m.split('-'); return `${NOMES[+b - 1]} ${a}`; };
  FA.mCurto = m => { const [a, b] = m.split('-'); return `${NOMES[+b - 1].slice(0, 3)}/${a.slice(2)}`; };

  /* ---------- estado ---------- */
  FA.novoEstado = () => ({ versao: 4, config: { contas: ['Cartão de crédito', 'Débito', 'Pix', 'Dinheiro'],
    cartoes: ['Cartão de crédito'], categorias: ['Outros'], vr: { valorMensal: 0, inicio: FA.mHoje(), ativo: false }, metaPoupancaPct: 20,
    previdencia: { ativo: false, caixinha: null, inicio: FA.mHoje(), ultimo: null, versoes: [] } },
    lancamentos: [], receber: [], pagamentos: [], rendas: [], vr: [], recorrencias: [], recReceber: [], recRendas: [], compras: [],
    caixinhas: [], movCaixinhas: [], faturas: {} });

  FA.normalizar = s => {
    const base = FA.novoEstado();
    if (s.versao === undefined) s.versao = 1; // backup antigo sem versão: passa pelas migrações
    for (const k of Object.keys(base)) if (s[k] === undefined) s[k] = base[k];
    s.config = Object.assign(base.config, s.config || {});
    return FA.migrar ? FA.migrar(s) : s;
  };

  /* ---------- índices ---------- */
  FA.indices = s => {
    const recPorLanc = {}, alocPorRec = {};
    for (const c of s.receber) if (c.lancId) (recPorLanc[c.lancId] = recPorLanc[c.lancId] || []).push(c);
    for (const p of s.pagamentos) for (const a of p.aloc || []) alocPorRec[a.rid] = r2((alocPorRec[a.rid] || 0) + a.valor);
    return { recPorLanc, alocPorRec };
  };

  /* ---------- a receber ---------- */
  FA.pagoDe = (c, ix) => c.quitado ? c.valor : Math.min(c.valor, ix.alocPorRec[c.id] || 0);
  FA.statusDe = (c, ix) => { const p = FA.pagoDe(c, ix); return p >= c.valor - 0.005 ? 'pago' : p > 0 ? 'parcial' : 'pendente'; };

  FA.minhaParte = (L, ix) => {
    if (L.minha !== null && L.minha !== undefined) return L.minha;
    return null; // desconhecida -> revisar
  };

  FA.ehEmprestimo = c => c.tipo === 'emprestimo';
  const ordemRec = (a, b) => a.mes.localeCompare(b.mes) || String(a.id).localeCompare(String(b.id));

  /* Saldo corrido por pessoa: a cada mudança as alocações são refeitas do zero.
     1) pagamentos com itens escolhidos (alvo) quitam esses itens; 2) devoluções (valor negativo) tiram do saldo;
     3) o resto quita as contas em aberto das mais antigas para as mais novas (empréstimos só por alvo).
     O que sobra é saldo adiantado e abate sozinho das próximas contas que entrarem. */
  FA.recalcularAlocacoes = s => {
    const byId = {}, porPessoa = {}, falta = {}, disp = {};
    for (const c of s.receber) { byId[c.id] = c; falta[c.id] = c.quitado ? 0 : r2(c.valor);
      if (!FA.ehEmprestimo(c)) (porPessoa[c.pessoa] = porPessoa[c.pessoa] || []).push(c); }
    for (const k in porPessoa) porPessoa[k].sort(ordemRec);
    const pgs = s.pagamentos.slice().sort((a, b) => (a.data || '').localeCompare(b.data || '') || String(a.id).localeCompare(String(b.id)));
    const dar = (p, c) => { const v = r2(Math.min(falta[c.id], disp[p.id]));
      if (v > 0.004) { p.aloc.push({ rid: c.id, valor: v }); falta[c.id] = r2(falta[c.id] - v); disp[p.id] = r2(disp[p.id] - v); } };
    for (const p of pgs) { p.aloc = []; disp[p.id] = Math.max(0, r2(p.valor)); }
    for (const p of pgs) for (const id of p.alvo || []) { const c = byId[id]; if (c && c.pessoa === p.pessoa && disp[p.id] > 0.004) dar(p, c); }
    for (const p of pgs) if (p.valor < 0) { let tirar = r2(-p.valor);
      for (const q of pgs.slice().reverse()) { if (tirar <= 0.004) break; if (q.pessoa !== p.pessoa || q.valor <= 0) continue;
        const x = r2(Math.min(disp[q.id], tirar)); disp[q.id] = r2(disp[q.id] - x); tirar = r2(tirar - x); } }
    for (const p of pgs) { if (disp[p.id] <= 0.004) continue;
      for (const c of porPessoa[p.pessoa] || []) { if (disp[p.id] <= 0.004) break; if (falta[c.id] > 0.004) dar(p, c); } }
  };

  /* Resumo por pessoa. hoje = mês de referência (inclusive). Empréstimos ficam à parte. */
  FA.resumoPessoas = (s, hoje) => {
    const ix = FA.indices(s), out = {}, hi = FA.mIdx(hoje);
    const P = n => out[n] = out[n] || { pessoa: n, devidoAteHoje: 0, pagoAteHoje: 0, pendenteAteHoje: 0, futuroTotal: 0,
      futuroPago: 0, futuroPendente: 0, credito: 0, saldo: 0, itens: 0, emprestimo: 0, emprestimoPago: 0, emprestimoFalta: 0 };
    for (const c of s.receber) {
      const p = P(c.pessoa), pg = FA.pagoDe(c, ix); p.itens++;
      if (FA.ehEmprestimo(c)) { p.emprestimo += c.valor; p.emprestimoPago += pg; continue; }
      if (FA.mIdx(c.mes) <= hi) { p.devidoAteHoje += c.valor; p.pagoAteHoje += pg; }
      else { p.futuroTotal += c.valor; p.futuroPago += pg; }
    }
    for (const pg of s.pagamentos) P(pg.pessoa).credito += pg.valor - (pg.aloc || []).reduce((a, x) => a + x.valor, 0);
    for (const p of Object.values(out)) {
      for (const k of ['devidoAteHoje', 'pagoAteHoje', 'futuroTotal', 'futuroPago', 'credito', 'emprestimo', 'emprestimoPago']) p[k] = r2(p[k]);
      p.pendenteAteHoje = r2(p.devidoAteHoje - p.pagoAteHoje);
      p.futuroPendente = r2(p.futuroTotal - p.futuroPago);
      p.emprestimoFalta = r2(p.emprestimo - p.emprestimoPago);
      p.saldo = r2(p.credito + p.futuroPago);
    }
    return out;
  };

  /* Simula um pagamento novo (o último da fila) sem mexer no estado. */
  FA.simularPagamento = (s, { pessoa, valor, alvo }) => {
    const tmp = { id: 'P~sim', pessoa, valor: r2(valor), data: '9999-12-31', alvo: alvo || [], aloc: [] };
    FA.recalcularAlocacoes({ receber: s.receber, pagamentos: s.pagamentos.map(p => Object.assign({}, p)).concat([tmp]) });
    return { aloc: tmp.aloc, sobra: r2(tmp.valor - tmp.aloc.reduce((a, x) => a + x.valor, 0)) };
  };
  FA.alocar = (s, pessoa, valor, ids) => FA.simularPagamento(s, { pessoa, valor, alvo: ids });

  FA.registrarPagamento = (s, { pessoa, valor, data, obs, ids }) => {
    const pg = { id: FA.uid('P'), pessoa, valor: r2(valor), data, obs: obs || '', alvo: ids || [], aloc: [] };
    s.pagamentos.push(pg); FA.recalcularAlocacoes(s);
    return { pg, sobra: r2(pg.valor - pg.aloc.reduce((a, x) => a + x.valor, 0)) };
  };

  /* Quem me deve no mês m: conta do mês, atrasado, saldo adiantado, próximo mês (inclui fixos previstos), empréstimo. */
  FA.quemMeDeve = (s, m) => {
    const ix = FA.indices(s), mi = FA.mIdx(m), prox = FA.mAdd(m, 1), out = {};
    const P = n => out[n] = out[n] || { pessoa: n, doMes: 0, pagoMes: 0, atrasado: 0, pagoFuturo: 0, credito: 0, prox: 0, proxPago: 0,
      emprestimo: 0, previstoMes: 0, itensMes: [], itensProx: [], itensAtraso: [], itensPrevMes: [], emprestimos: [] };
    for (const c of s.receber) {
      const p = P(c.pessoa), pg = FA.pagoDe(c, ix), i = FA.mIdx(c.mes);
      if (FA.ehEmprestimo(c)) { if (c.valor - pg > 0.004) { p.emprestimo += c.valor - pg; p.emprestimos.push(c); } continue; }
      if (i < mi) { if (c.valor - pg > 0.004) { p.atrasado += c.valor - pg; p.itensAtraso.push(c); } }
      else if (i === mi) { p.doMes += c.valor; p.pagoMes += pg; p.itensMes.push(c); }
      else { if (i === mi + 1) { p.prox += c.valor; p.proxPago += pg; p.itensProx.push(c); } p.pagoFuturo += pg; }
    }
    /* Fixos do próprio mês que ainda não viraram lançamento (meses futuros): aparecem como previstos, sem entrar no "falta pagar". */
    const recAtiva = (R, mm) => R.ativo && FA.mIdx(mm) >= FA.mIdx(R.inicio) && (!R.ultimo || FA.mIdx(mm) > FA.mIdx(R.ultimo)) && (!R.fim || FA.mIdx(mm) <= FA.mIdx(R.fim));
    for (const R of FA.previstasDoMes(s, m)) for (const pt of R.partes || []) {
      const p = P(pt.pessoa); p.previstoMes += pt.valor; p.itensPrevMes.push({ desc: pt.desc || R.desc, valor: pt.valor, previsto: true, fixo: true }); }
    for (const R of s.recReceber || []) if (recAtiva(R, m)) {
      const p = P(R.pessoa); p.previstoMes += R.valor; p.itensPrevMes.push({ desc: R.desc, valor: R.valor, previsto: true, fixo: true }); }
    for (const R of FA.previstasDoMes(s, prox)) for (const pt of R.partes || []) {
      const p = P(pt.pessoa); p.prox += pt.valor; p.itensProx.push({ desc: pt.desc || R.desc, valor: pt.valor, previsto: true }); }
    for (const R of s.recReceber || []) if (R.ativo && FA.mIdx(prox) >= FA.mIdx(R.inicio) && (!R.ultimo || FA.mIdx(prox) > FA.mIdx(R.ultimo)) && (!R.fim || FA.mIdx(prox) <= FA.mIdx(R.fim))) {
      const p = P(R.pessoa); p.prox += R.valor; p.itensProx.push({ desc: R.desc, valor: R.valor, previsto: true }); }
    for (const pg of s.pagamentos) P(pg.pessoa).credito += pg.valor - (pg.aloc || []).reduce((a, x) => a + x.valor, 0);
    return Object.values(out).map(p => {
      for (const k of ['doMes', 'pagoMes', 'atrasado', 'pagoFuturo', 'credito', 'prox', 'proxPago', 'emprestimo', 'previstoMes']) p[k] = r2(p[k]);
      p.faltaMes = r2(p.doMes - p.pagoMes); p.aPagar = r2(p.atrasado + p.faltaMes);
      p.saldo = r2(p.pagoFuturo + p.credito);
      p.proxAPagar = r2(Math.max(0, p.prox - p.proxPago - Math.max(0, p.credito)));
      return p;
    }).filter(p => p.aPagar > 0.004 || p.doMes > 0.004 || p.saldo > 0.004 || p.prox > 0.004 || p.emprestimo > 0.004 || p.previstoMes > 0.004)
      .sort((a, b) => b.aPagar - a.aPagar || b.proxAPagar - a.proxAPagar || a.pessoa.localeCompare(b.pessoa));
  };

  /* ---------- despesas ---------- */
  /* d = {data, mes, desc, cat, conta, valor (por parcela), N, fixo, obs, partes:[{pessoa, valor}] (por parcela)} */
  FA.criarDespesa = (s, d) => {
    const N = Math.max(1, parseInt(d.N) || 1), grupo = N > 1 ? FA.uid('G') : null, criados = [];
    const somaPartes = r2((d.partes || []).reduce((a, p) => a + (+p.valor || 0), 0));
    for (let n = 1; n <= N; n++) {
      const mes = FA.mAdd(d.mes, n - 1);
      const L = { id: FA.uid('L'), mes, data: n === 1 ? d.data || null : null, desc: d.desc, cat: d.cat, conta: d.conta,
        valor: r2(d.valor), valorTotal: N > 1 ? r2(d.valor * N) : null, parc: N > 1 ? { n, N } : null, fixo: !!d.fixo,
        minha: d.minha !== undefined ? (d.minha === null ? null : r2(d.minha)) : r2(d.valor - somaPartes), minhaOrigem: 'app', grupo, revisar: [], obs: d.obs || '', origem: 'app', recId: d.recId || null };
      s.lancamentos.push(L); criados.push(L);
      for (const p of d.partes || []) if (+p.valor > 0)
        s.receber.push({ id: FA.uid('C'), mes, pessoa: p.pessoa.trim(), desc: p.desc || `${d.desc}`, cat: d.cat, valor: r2(p.valor),
          parc: L.parc, fixo: !!d.fixo, quitado: false, lancId: L.id, obs: '', origem: 'app' });
    }
    if (grupo) s.compras.push({ id: grupo, desc: d.desc, N, valorParcela: r2(d.valor), valorTotal: r2(d.valor * N), inicio: d.mes, conta: d.conta, cat: d.cat });
    return criados;
  };

  FA.excluirLancamentos = (s, ids) => {
    const set = new Set(ids);
    const rids = new Set(s.receber.filter(c => set.has(c.lancId)).map(c => c.id));
    s.lancamentos = s.lancamentos.filter(L => !set.has(L.id));
    s.receber = s.receber.filter(c => !rids.has(c.id));
    FA.recalcularAlocacoes(s); // o que estava pago nesses itens volta como saldo da pessoa
  };

  FA.ajustarAlocacoes = s => FA.recalcularAlocacoes(s);

  /* ---------- recorrências (fixos que se repetem) ---------- */
  FA.materializarRecorrencias = (s, ate) => {
    let n = 0;
    for (const R of s.recorrencias) {
      if (!R.ativo) continue;
      let m = R.ultimo ? FA.mAdd(R.ultimo, 1) : R.inicio;
      if (R.inicio && FA.mIdx(m) < FA.mIdx(R.inicio)) m = R.inicio;
      while (FA.mIdx(m) <= FA.mIdx(ate) && (!R.fim || FA.mIdx(m) <= FA.mIdx(R.fim))) {
        FA.criarDespesa(s, { mes: m, desc: R.desc, cat: R.cat, conta: R.conta, valor: R.valor, N: 1, fixo: true, recId: R.id, minha: R.minha ?? null,
          partes: (R.partes || []).map(p => ({ pessoa: p.pessoa, valor: p.valor, desc: p.desc })) });
        R.ultimo = m; m = FA.mAdd(m, 1); n++;
      }
    }
    for (const R of s.recReceber || []) {
      if (!R.ativo) continue;
      let m = R.ultimo ? FA.mAdd(R.ultimo, 1) : R.inicio;
      if (R.inicio && FA.mIdx(m) < FA.mIdx(R.inicio)) m = R.inicio;
      while (FA.mIdx(m) <= FA.mIdx(ate) && (!R.fim || FA.mIdx(m) <= FA.mIdx(R.fim))) {
        s.receber.push({ id: FA.uid('C'), mes: m, pessoa: R.pessoa, desc: R.desc, valor: R.valor, fixo: true, quitado: false, lancId: null, obs: '', origem: 'app' });
        R.ultimo = m; m = FA.mAdd(m, 1); n++;
      }
    }
    for (const R of s.recRendas || []) {
      if (!R.ativo) continue;
      let m = R.ultimo ? FA.mAdd(R.ultimo, 1) : R.inicio;
      if (R.inicio && FA.mIdx(m) < FA.mIdx(R.inicio)) m = R.inicio;
      while (FA.mIdx(m) <= FA.mIdx(ate) && (!R.fim || FA.mIdx(m) <= FA.mIdx(R.fim))) {
        if (!s.rendas.some(r => r.recId === R.id && r.mes === m))
          s.rendas.push({ id: FA.uid('R'), mes: m, data: FA.diaDoMes(m, R.dia), tipo: R.tipo, desc: R.desc, valor: r2(R.valor), confirmada: false, recId: R.id });
        R.ultimo = m; m = FA.mAdd(m, 1); n++;
      }
    }
    const P = s.config.previdencia;
    if (P && P.ativo && P.inicio && s.caixinhas.some(c => c.id === P.caixinha)) {
      let m = P.ultimo ? FA.mAdd(P.ultimo, 1) : P.inicio;
      while (FA.mIdx(m) <= FA.mIdx(FA.mHoje())) {
        const v = FA.prevCalc(P, m);
        if (v.voce > 0) s.movCaixinhas.push({ id: FA.uid('M'), cx: P.caixinha, tipo: 'entrada', valor: v.voce, data: FA.mesFim(m), mes: m, auto: 'prev', motivo: `PGBL descontado em folha (você ${v.pctVoce}%)` });
        if (v.empresa > 0) s.movCaixinhas.push({ id: FA.uid('M'), cx: P.caixinha, tipo: 'entrada', valor: v.empresa, data: FA.mesFim(m), mes: m, auto: 'prev', empresa: true, motivo: `Contrapartida da empresa ${v.pctEmpresa}% (conferir no extrato da previdência)` });
        P.ultimo = m; m = FA.mAdd(m, 1); n++;
      }
    }
    return n;
  };

  /* Recorrências previstas (não materializadas) para meses futuros: usadas em projeções. */
  FA.previstasDoMes = (s, mes) => s.recorrencias.filter(R => R.ativo && FA.mIdx(mes) >= FA.mIdx(R.inicio)
    && (!R.ultimo || FA.mIdx(mes) > FA.mIdx(R.ultimo)) && (!R.fim || FA.mIdx(mes) <= FA.mIdx(R.fim)));

  FA.tipoDe = L => L.fixo ? 'Fixo' : L.parc ? 'Parcela' : 'Variável';

  /* ---------- resumo do mês ---------- */
  /* visao: 'minha' | 'total' | nome da pessoa */
  FA.resumoMes = (s, mes, visao = 'minha') => {
    const ix = FA.indices(s);
    const ls = s.lancamentos.filter(L => L.mes === mes);
    const prev = FA.previstasDoMes(s, mes);
    const val = L => {
      if (visao === 'minha') return FA.minhaParte(L, ix) ?? 0;
      if (visao === 'total') return L.valor;
      return (ix.recPorLanc[L.id] || []).filter(c => c.pessoa === visao).reduce((a, c) => a + c.valor, 0);
    };
    const out = { mes, total: 0, porTipo: { Fixo: 0, Parcela: 0, 'Variável': 0 }, porCat: {}, porConta: {}, faturaConta: {},
      semMinha: 0, nSemMinha: 0, previstoFixo: 0, renda: 0, vrCredito: 0, vrGasto: 0, receber: 0, receberPago: 0 };
    for (const L of ls) {
      const v = val(L); if (FA.minhaParte(L, ix) === null) { out.semMinha += L.valor; out.nSemMinha++; }
      out.total += v; out.porTipo[FA.tipoDe(L)] += v;
      out.porCat[L.cat || 'Outros'] = (out.porCat[L.cat || 'Outros'] || 0) + v;
      out.porConta[L.conta || '—'] = (out.porConta[L.conta || '—'] || 0) + v;
      out.faturaConta[L.conta || '—'] = (out.faturaConta[L.conta || '—'] || 0) + L.valor;
    }
    for (const R of prev) { if (visao === 'minha' && (R.minha === null || R.minha === undefined)) { out.semMinha += R.valor; out.nSemMinha++; }
      const v = visao === 'minha' ? (R.minha ?? 0) : visao === 'total' ? R.valor :
      (R.partes || []).filter(p => p.pessoa === visao).reduce((a, p) => a + p.valor, 0);
      out.previstoFixo += v; }
    const rs = s.rendas.filter(r => r.mes === mes), rp = FA.rendasPrevistasDoMes(s, mes);
    out.renda = rs.reduce((a, r) => a + r.valor, 0) + rp.reduce((a, R) => a + R.valor, 0);
    out.rendaPrevista = rs.filter(r => r.confirmada === false).reduce((a, r) => a + r.valor, 0) + rp.reduce((a, R) => a + R.valor, 0);
    const vr = FA.vrDoMes(s, mes); out.vrCredito = vr.credito; out.vrGasto = vr.gasto;
    for (const c of s.receber.filter(c => c.mes === mes && !FA.ehEmprestimo(c) && (visao === 'minha' || visao === 'total' || c.pessoa === visao))) {
      out.receber += c.valor; out.receberPago += FA.pagoDe(c, ix);
    }
    for (const k of Object.keys(out)) if (typeof out[k] === 'number') out[k] = r2(out[k]);
    return out;
  };

  /* ---------- VR ---------- */
  FA.vrDoMes = (s, mes) => {
    const cfg = s.config.vr || {};
    const auto = cfg.ativo && cfg.inicio && FA.mIdx(mes) >= FA.mIdx(cfg.inicio) ? +cfg.valorMensal || 0 : 0;
    const ext = s.vr.filter(v => v.mes === mes);
    const credito = auto + ext.filter(v => v.tipo === 'credito').reduce((a, v) => a + v.valor, 0);
    const gasto = ext.filter(v => v.tipo === 'gasto').reduce((a, v) => a + v.valor, 0);
    const autoVA = auto ? Math.min(auto, +cfg.va || 0) : 0, por = {};
    const soma = (b, t) => ext.filter(v => (v.bolso || 'VR') === b && v.tipo === t).reduce((a, v) => a + v.valor, 0);
    for (const b of ['VR', 'VA']) { const c = (b === 'VA' ? autoVA : auto - autoVA) + soma(b, 'credito'), g = soma(b, 'gasto'); por[b] = { credito: r2(c), gasto: r2(g), saldo: r2(c - g) }; }
    return { credito: r2(credito), gasto: r2(gasto), saldo: r2(credito - gasto), itens: ext, auto, por, temVA: autoVA > 0 || ext.some(v => v.bolso === 'VA') };
  };

  /* ---------- caixinhas ---------- */
  FA.saldoCaixinha = (s, id, ate) => r2(s.movCaixinhas.filter(m => m.cx === id && (!ate || m.data <= ate))
    .reduce((a, m) => a + (m.tipo === 'entrada' ? m.valor : -m.valor), 0));

  /* ---------- projeção de compromissos (minha parte) ---------- */
  FA.projecao = (s, de, meses) => {
    const ix = FA.indices(s), out = [];
    for (let k = 0; k < meses; k++) {
      const m = FA.mAdd(de, k), ls = s.lancamentos.filter(L => L.mes === m);
      let fixo = 0, parc = 0, varr = 0;
      for (const L of ls) { const v = FA.minhaParte(L, ix) ?? 0; if (L.fixo) fixo += v; else if (L.parc) parc += v; else varr += v; }
      for (const R of FA.previstasDoMes(s, m)) fixo += R.minha ?? 0;
      out.push({ mes: m, fixo: r2(fixo), parcelas: r2(parc), variavel: r2(varr) });
    }
    return out;
  };

  /* Últimos gastos registrados: compras com data (uma linha por compra parcelada), mais recentes primeiro. Fixos recorrentes ficam de fora. */
  FA.ultimosGastos = (s, n = 10, filtro = () => true) => {
    const ix = FA.indices(s), vistos = new Set(), criado = L => { const m = /^L([a-z0-9]{8})/.exec(L.id); return m ? parseInt(m[1], 36) : 0; };
    return s.lancamentos.filter(L => L.data && !L.recId && filtro(L, ix)).sort((a, b) => b.data.localeCompare(a.data) || criado(b) - criado(a))
      .filter(L => !L.grupo || (vistos.has(L.grupo) ? false : vistos.add(L.grupo))).slice(0, n)
      .map(L => ({ L, minha: FA.minhaParte(L, ix) ?? 0, partes: (ix.recPorLanc[L.id] || []).map(c => ({ pessoa: c.pessoa, valor: c.valor, status: FA.statusDe(c, ix) })) }));
  };

  /* Gastos de um mês de fatura (variáveis, parcelas e fixos): os com data primeiro, do mais recente; depois os sem data. */
  FA.gastosDoMes = (s, mes, filtro = () => true) => {
    const ix = FA.indices(s), criado = L => { const m = /^L([a-z0-9]{8})/.exec(L.id); return m ? parseInt(m[1], 36) : 0; };
    const ordem = L => L.fixo ? 2 : L.parc ? 1 : 0;
    return s.lancamentos.filter(L => L.mes === mes && filtro(L, ix))
      .sort((a, b) => (b.data ? 1 : 0) - (a.data ? 1 : 0) || String(b.data || '').localeCompare(String(a.data || '')) || criado(b) - criado(a) || ordem(a) - ordem(b) || String(a.desc).localeCompare(String(b.desc)))
      .map(L => ({ L, minha: FA.minhaParte(L, ix) ?? 0, partes: (ix.recPorLanc[L.id] || []).map(c => ({ pessoa: c.pessoa, valor: c.valor, status: FA.statusDe(c, ix) })) }));
  };

  /* Compras parceladas ativas a partir de um mês */
  FA.parceladasAtivas = (s, mes) => {
    const ix = FA.indices(s), grupos = {};
    const outrosDe = (L0, restantes) => { const porPessoa = {};
      for (const L of restantes) for (const c of ix.recPorLanc[L.id] || []) porPessoa[c.pessoa] = r2((porPessoa[c.pessoa] || 0) + c.valor - FA.pagoDe(c, ix));
      return { partes: (ix.recPorLanc[L0.id] || []).map(c => ({ pessoa: c.pessoa, valor: c.valor, status: FA.statusDe(c, ix) })), restantePorPessoa: porPessoa,
        restanteOutros: r2(Object.values(porPessoa).reduce((a, v) => a + v, 0)) }; };
    for (const L of s.lancamentos) if (L.grupo) (grupos[L.grupo] = grupos[L.grupo] || []).push(L);
    const out = [];
    for (const [g, ls] of Object.entries(grupos)) {
      ls.sort((a, b) => a.mes.localeCompare(b.mes));
      const ult = ls[ls.length - 1]; if (FA.mIdx(ult.mes) < FA.mIdx(mes)) continue;
      const atual = ls.find(L => L.mes === mes);
      const restantes = ls.filter(L => FA.mIdx(L.mes) >= FA.mIdx(mes));
      out.push({ grupo: g, desc: ult.desc, conta: ult.conta, cat: ult.cat, N: ult.parc.N, nAtual: atual ? atual.parc.n : null,
        fim: ult.mes, valor: (atual || ult).valor, minha: FA.minhaParte(atual || ult, ix), fixo: ult.fixo,
        restanteMinha: r2(restantes.reduce((a, L) => a + (FA.minhaParte(L, ix) ?? 0), 0)),
        restanteTotal: r2(restantes.reduce((a, L) => a + L.valor, 0)), comeca: ls[0].mes, pagoPor: (atual || ult).pagoPor || '', ...outrosDe(atual || restantes[0] || ult, restantes) });
    }
    return out.sort((a, b) => a.fim.localeCompare(b.fim));
  };

  /* Renomear / mesclar pessoa */
  FA.renomearPessoa = (s, de, para) => {
    for (const c of s.receber) if (c.pessoa === de) c.pessoa = para;
    for (const p of s.pagamentos) if (p.pessoa === de) p.pessoa = para;
    for (const R of s.recorrencias) for (const p of R.partes || []) if (p.pessoa === de) p.pessoa = para;
    for (const R of s.recReceber || []) if (R.pessoa === de) R.pessoa = para;
  };

  /* ---------- utilidades novas (v2) ---------- */
  FA.mesFim = m => { const [a, b] = m.split('-').map(Number); return `${m}-${String(new Date(a, b, 0).getDate()).padStart(2, '0')}`; };
  FA.diaDoMes = (m, dia) => dia ? `${m}-${String(Math.min(+dia, +FA.mesFim(m).slice(8))).padStart(2, '0')}` : null;
  FA.rendasPrevistasDoMes = (s, mes) => (s.recRendas || []).filter(R => R.ativo && FA.mIdx(mes) >= FA.mIdx(R.inicio)
    && (!R.ultimo || FA.mIdx(mes) > FA.mIdx(R.ultimo)) && (!R.fim || FA.mIdx(mes) <= FA.mIdx(R.fim)) && !(s.rendas || []).some(r => r.recId === R.id && r.mes === mes));

  /* Previdência: versão vigente no mês (salário base e % seus e da empresa). */
  FA.prevCalc = (P, mes) => {
    const v = (P.versoes || []).filter(x => FA.mIdx(x.desde) <= FA.mIdx(mes)).sort((a, b) => a.desde.localeCompare(b.desde)).pop();
    if (!v || !P.ativo || FA.mIdx(mes) < FA.mIdx(P.inicio)) return { voce: 0, empresa: 0, pctVoce: 0, pctEmpresa: 0 };
    return { voce: r2(v.salarioBase * v.pctVoce / 100), empresa: r2(v.salarioBase * v.pctEmpresa / 100), pctVoce: v.pctVoce, pctEmpresa: v.pctEmpresa, salarioBase: v.salarioBase };
  };
  /* Valor da previdência no mês: o que já entrou na caixinha ou, se ainda não entrou, o previsto. */
  FA.prevDoMes = (s, mes) => {
    const ms = s.movCaixinhas.filter(m => m.auto === 'prev' && m.mes === mes);
    if (ms.length) return { voce: r2(ms.filter(m => !m.empresa).reduce((a, m) => a + m.valor, 0)), empresa: r2(ms.filter(m => m.empresa).reduce((a, m) => a + m.valor, 0)) };
    const P = s.config.previdencia; return P ? FA.prevCalc(P, mes) : { voce: 0, empresa: 0 };
  };
  /* Muda a previdência a partir de um mês: atualiza também o que já entrou desse mês em diante. */
  FA.mudarPrevidencia = (s, desde, dados) => {
    const P = s.config.previdencia;
    P.versoes = (P.versoes || []).filter(v => v.desde !== desde).concat([Object.assign({ desde }, dados)]).sort((a, b) => a.desde.localeCompare(b.desde));
    let n = 0;
    for (const m of s.movCaixinhas) if (m.auto === 'prev' && FA.mIdx(m.mes) >= FA.mIdx(desde)) {
      const v = FA.prevCalc(P, m.mes); m.valor = m.empresa ? v.empresa : v.voce; n++;
      m.motivo = m.empresa ? `Contrapartida da empresa ${v.pctEmpresa}% (conferir no extrato da previdência)` : `PGBL descontado em folha (você ${v.pctVoce}%)`; }
    s.movCaixinhas = s.movCaixinhas.filter(m => !(m.auto === 'prev' && m.valor <= 0));
    return n;
  };

  /* Para onde vai o salário no mês (minha parte). Base = renda + PGBL descontado em folha. */
  FA.guardadoNoMes = (s, mes) => {
    const ms = s.movCaixinhas.filter(x => x.data && x.data.slice(0, 7) === mes && !x.transf && !x.inicial && !x.terceiros && x.auto !== 'prev');
    return r2(ms.filter(x => x.tipo === 'entrada').reduce((a, x) => a + x.valor, 0) - ms.filter(x => x.tipo === 'saida').reduce((a, x) => a + x.valor, 0));
  };
  FA.ondeVaiSalario = (s, mes) => {
    const R = FA.resumoMes(s, mes, 'minha'), prev = FA.prevDoMes(s, mes), guardado = FA.guardadoNoMes(s, mes);
    const base = r2(R.renda + prev.voce);
    const linhas = [['Fixos (casa, contas, assinaturas)', R.porTipo.Fixo + R.previstoFixo], ['Parcelas', R.porTipo.Parcela],
      ['Variável / lazer', R.porTipo['Variável']], ['Previdência (PGBL descontado)', prev.voce], ['Guardado nas caixinhas', guardado]];
    const usado = linhas.reduce((a, l) => a + l[1], 0); linhas.push(['Sobra livre', base - usado]);
    return { base, renda: R.renda, rendaPrevista: R.rendaPrevista, guardado, prev, R,
      linhas: linhas.map(([nome, v]) => ({ nome, valor: r2(v), pct: base ? v / base * 100 : 0 })) };
  };

  /* Contas a pagar do mês: cartão = uma fatura por conta; o resto (débito, pix) item a item. */
  FA.ehCartao = (s, conta) => (s.config.cartoes || []).includes(conta);
  FA.chaveFatura = (conta, mes) => `${conta}|${mes}`;
  FA.contasAPagar = (s, m) => {
    const ix = FA.indices(s), fat = {}, itens = [], ord = { Fixo: 0, Parcela: 1, 'Variável': 2 };
    const add = (conta, it) => { const f = fat[conta] = fat[conta] || { tipo: 'fatura', conta, total: 0, minha: 0, n: 0, itens: [], porGrupo: { Fixo: [0, 0], Parcela: [0, 0], 'Variável': [0, 0] } };
      f.total += it.total; f.minha += it.minha; f.n++; f.itens.push(it); f.porGrupo[it.grupo][0] += it.total; f.porGrupo[it.grupo][1] += it.minha; };
    for (const L of s.lancamentos.filter(L => L.mes === m)) {
      const it = { tipo: 'lanc', L, grupo: FA.tipoDe(L), total: L.valor, minha: FA.minhaParte(L, ix) ?? 0, pago: L.pago || null, pagoPor: L.pagoPor || '',
        partes: (ix.recPorLanc[L.id] || []).map(c => ({ pessoa: c.pessoa, valor: c.valor, status: FA.statusDe(c, ix) })) };
      if (FA.ehCartao(s, L.conta)) add(L.conta, it); else itens.push(it);
    }
    for (const R of FA.previstasDoMes(s, m)) { const it = { tipo: 'previsto', R, grupo: 'Fixo', total: R.valor, minha: R.minha ?? 0, partes: (R.partes || []).map(p => ({ pessoa: p.pessoa, valor: p.valor })) };
      if (FA.ehCartao(s, R.conta)) add(R.conta, it); else itens.push(it); }
    const desc = it => (it.L || it.R).desc;
    const porTipo = (a, b) => ord[a.grupo] - ord[b.grupo] || desc(a).localeCompare(desc(b));
    const fs = Object.values(fat).sort((a, b) => a.conta.localeCompare(b.conta)).map(f => { const p = (s.faturas || {})[FA.chaveFatura(f.conta, m)];
      f.itens.sort(porTipo); for (const k in f.porGrupo) f.porGrupo[k] = f.porGrupo[k].map(r2);
      return Object.assign(f, { total: r2(f.total), minha: r2(f.minha), pago: p ? p.data : null, valorPago: p ? p.valor : null }); });
    itens.sort(porTipo);
    return fs.concat(itens);
  };

  /* Meses de uma pessoa até "ate": o que devia em cada mês, o que pagou e o que falta (empréstimos ficam de fora).
     Mostra sempre os últimos "janela" meses e qualquer mês mais antigo que ainda tenha algo em aberto. */
  FA.mesesDaPessoa = (s, pessoa, ate, janela = 3) => {
    const ix = FA.indices(s), hi = FA.mIdx(ate), por = {};
    for (const c of s.receber) {
      if (c.pessoa !== pessoa || FA.ehEmprestimo(c) || FA.mIdx(c.mes) > hi) continue;
      const pg = FA.pagoDe(c, ix), M = por[c.mes] = por[c.mes] || { mes: c.mes, itens: [], total: 0, pago: 0, falta: 0, nAcertado: 0, nApp: 0 };
      M.itens.push({ c, pago: r2(pg), falta: r2(c.valor - pg) }); M.total += c.valor; M.pago += pg; M.falta += c.valor - pg;
      if (c.quitado) M.nAcertado++; else if ((ix.alocPorRec[c.id] || 0) > 0.004) M.nApp++;
    }
    return Object.values(por).map(M => Object.assign(M, { total: r2(M.total), pago: r2(M.pago), falta: r2(M.falta),
      status: M.falta <= 0.004 ? (M.nAcertado === M.itens.length ? 'acertado' : 'pago') : M.pago > 0.004 ? 'parcial' : FA.mIdx(M.mes) < hi ? 'atrasado' : 'aberto' }))
      .filter(M => M.falta > 0.004 || FA.mIdx(M.mes) > hi - janela).sort((a, b) => a.mes.localeCompare(b.mes));
  };

  /* Texto de cobrança para mandar no WhatsApp: tudo o que está em aberto até o mês m, mês a mês. */
  FA.textoCobranca = (s, pessoa, m) => {
    const ms = FA.mesesDaPessoa(s, pessoa, m, 0).filter(M => M.falta > 0.004), q = FA.quemMeDeve(s, m).find(p => p.pessoa === pessoa) || {};
    const b = v => 'R$ ' + r2(v).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    if (!ms.length) return `Oi, ${pessoa}! Está tudo certo até ${FA.mCurto(m)}, nada em aberto.${q.saldo > 0.004 ? ` Você ainda tem ${b(q.saldo)} de saldo adiantado.` : ''}`;
    /* Um item por linha: data - o que é - parcela (se tiver) - valor; em ordem de data, fixos sem data no fim. */
    const limpa = d => d.replace(new RegExp(`\\s*\\(${pessoa}\\)`, 'gi'), '').trim();
    const porId = {}, dataGrupo = {};
    for (const L of s.lancamentos) { porId[L.id] = L; if (L.grupo && L.data && (!dataGrupo[L.grupo] || L.data < dataGrupo[L.grupo])) dataGrupo[L.grupo] = L.data; }
    const dataDe = c => { const L = porId[c.lancId]; if (c.fixo || (L && L.fixo)) return ''; return c.data || (L && (L.data || (L.grupo && dataGrupo[L.grupo]))) || ''; };
    /* Compra antiga (mais de 3 meses antes da fatura) mostra o ano, para não confundir. */
    const dm = (d, mes) => !d ? '' : `${d.slice(8, 10)}/${d.slice(5, 7)}` + (FA.mIdx(mes) - FA.mIdx(d.slice(0, 7)) > 3 ? `/${d.slice(2, 4)}` : '');
    const blocos = ms.map(M => {
      const itens = M.itens.filter(x => x.falta > 0.004).map(x => ({ x, d: dataDe(x.c) }))
        .sort((a, b) => (a.d ? 0 : 1) - (b.d ? 0 : 1) || a.d.localeCompare(b.d))
        .map(({ x, d }) => '• ' + [dm(d, M.mes), limpa(x.c.desc), x.c.parc ? `${x.c.parc.n}/${x.c.parc.N}` : '', b(x.falta)].filter(Boolean).join(' - '));
      return `*${FA.mCurto(M.mes)}*${FA.mIdx(M.mes) < FA.mIdx(m) ? ' (atrasado)' : ''}\n` + itens.join('\n') + (ms.length > 1 ? `\nSubtotal: ${b(M.falta)}` : ''); });
    return `Oi, ${pessoa}! Segue o que ficou em aberto até ${FA.mCurto(m)}:\n\n` + blocos.join('\n\n') + `\n\n*Total: ${b(ms.reduce((a, M) => a + M.falta, 0))}*`;
  };

  /* Troca os devedores de um lançamento (mantém o item quando a pessoa continua; o pago é recalculado). */
  FA.definirPartes = (s, L, partes) => {
    const atuais = s.receber.filter(c => c.lancId === L.id), manter = new Set();
    for (const p of partes) {
      let c = (p.rid && atuais.find(c => c.id === p.rid && !manter.has(c.id))) || atuais.find(c => c.pessoa === p.pessoa && !manter.has(c.id));
      if (c) Object.assign(c, { pessoa: p.pessoa, valor: r2(p.valor) });
      else { c = { id: FA.uid('C'), mes: L.mes, pessoa: p.pessoa, desc: p.desc || L.desc, cat: L.cat, valor: r2(p.valor), parc: L.parc, fixo: L.fixo,
        quitado: false, lancId: L.id, obs: '', origem: 'app' }; s.receber.push(c); }
      manter.add(c.id);
    }
    const fora = new Set(atuais.filter(c => !manter.has(c.id)).map(c => c.id));
    s.receber = s.receber.filter(c => !fora.has(c.id));
    return fora.size;
  };
  /* Aplica os valores atuais do fixo nos meses já lançados a partir de "desde" (pula os já pagos). */
  FA.aplicarRecDesde = (s, R, desde) => {
    let alterados = 0, pulados = 0;
    for (const L of s.lancamentos) {
      if (L.recId !== R.id || FA.mIdx(L.mes) < FA.mIdx(desde)) continue;
      if (L.pago) { pulados++; continue; }
      Object.assign(L, { desc: R.desc, cat: R.cat, conta: R.conta, valor: r2(R.valor), minha: r2(R.minha ?? 0), minhaOrigem: 'app' });
      FA.definirPartes(s, L, (R.partes || []).map(p => ({ pessoa: p.pessoa, valor: p.valor, desc: p.desc || R.desc }))); alterados++;
    }
    return { alterados, pulados };
  };

  FA.renomearCategoria = (s, de, para) => {
    for (const L of s.lancamentos) if (L.cat === de) L.cat = para;
    for (const R of s.recorrencias) if (R.cat === de) R.cat = para;
    for (const c of s.receber) if (c.cat === de) c.cat = para;
    for (const c of s.compras || []) if (c.cat === de) c.cat = para;
    s.config.categorias = [...new Set(s.config.categorias.map(c => c === de ? para : c).concat([para]))].filter(Boolean).sort((a, b) => a.localeCompare(b));
  };
})(typeof window !== 'undefined' ? window : globalThis);
