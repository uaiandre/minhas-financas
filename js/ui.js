/* Núcleo da interface: estado da tela, navegação, Painel e Despesas. */
(function () {
  const FA = window.FA, UI = FA.UI = {};
  let S = null;
  const V = UI.v = { aba: 'painel', mes: FA.mHoje(), visao: 'minha', filtro: { q: '', cat: '', conta: '', tipo: '', rev: false, pessoa: '' },
    pessoa: null, rfiltro: 'aberto', sel: new Set(), graficos: false, fatAberta: new Set(), capFiltro: '', qAberta: new Set(), plP: '', qSub: new Set(), parcP: '' };
  const charts = [];
  const $ = s => document.querySelector(s);
  const esc = UI.esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const brl = UI.brl = v => v === null || v === undefined ? '—' : fmt.format(v);
  UI.num = v => (v === null || v === undefined || v === '') ? '' : String(FA.r2(v));
  UI.S = () => S;
  UI.hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  UI.pessoas = () => [...new Set(S.receber.map(c => c.pessoa).concat(S.pagamentos.map(p => p.pessoa)))].sort((a, b) => a.localeCompare(b));
  UI.categorias = () => [...new Set((S.config.categorias || []).concat(S.lancamentos.map(L => L.cat).filter(Boolean)))].sort();
  UI.contas = () => [...new Set((S.config.contas || []).concat(S.lancamentos.map(L => L.conta).filter(Boolean)))].sort();

  UI.toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2600); };
  UI.commit = (msg) => {
    FA.materializarRecorrencias(S, FA.mAdd(FA.mHoje(), 1)); FA.recalcularAlocacoes(S);
    $('#statusSalvo').textContent = 'Salvando...'; $('#statusSalvo').className = 'status';
    FA.salvar(S); UI.render(); if (msg) UI.toast(msg);
  };
  FA.onSalvo = () => UI.statusSalvo();
  FA.estadoAtual = () => S;
  /* Status no topo: sempre salva primeiro neste aparelho; depois a nuvem (Google Drive). */
  UI.statusSalvo = () => {
    const el = $('#statusSalvo'), b = $('#banner'), N = FA.nuvem; if (!el) return;
    const d = N.ultimoOk ? new Date(N.ultimoOk) : null, hoje = d && d.toDateString() === new Date().toDateString();
    const hora = d ? (hoje ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ') + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
    const T = { off: ['Salvo só neste aparelho', 'status aviso'], verificando: ['Conferindo a nuvem...', 'status'], enviando: ['Enviando para a nuvem...', 'status'],
      pendente: ['Salvo no aparelho · indo para a nuvem', 'status'], ok: [hora ? `Salvo na nuvem · ${hora}` : 'Salvo na nuvem', 'status ok'],
      offline: ['Sem internet · envia depois', 'status aviso'], erro: ['Nuvem com problema', 'status aviso'] }[N.status] || ['Salvo neste aparelho', 'status'];
    el.textContent = T[0]; el.className = T[1]; el.title = N.msg || '';
    const vazio = !S || !S.lancamentos.length;
    let h = '';
    if (N.linkInvalido) h = `O link de conexão que você abriu está incompleto ou errado. Copie de novo o link da planilha (menu Minhas Finanças → Ver o link de novo). <button class="mini leve" data-act="fecharLinkInv">Ok</button>`;
    else if (N.status === 'erro') h = `<b>Nuvem:</b> ${esc(N.msg || 'não consegui falar com a planilha.')} Seus dados continuam salvos neste aparelho. <button class="mini prim" data-act="nuvemSync">Tentar de novo</button> <button class="mini" data-act="aba" data-aba="config">Configurações</button>`;
    else if (N.ativa() && vazio && (N.status === 'verificando' || N.status === 'enviando')) h = 'Baixando seus dados da nuvem... (alguns segundos)';
    else if (N.status === 'offline' && N.pendente) h = esc(N.msg);
    else if (!N.ativa() && !sessionStorage.getItem('semBanner')) h = `Este aparelho ainda não está ligado à nuvem (Google Drive): os dados ficam só aqui. <button class="mini prim" data-act="aba" data-aba="config">Conectar</button> <button class="mini leve" data-act="fecharBanner">Agora não</button>`;
    b.innerHTML = h;
  };

  UI.trocarEstado = (novo, msg) => { S = FA.normalizar(novo); UI.commit(msg); };

  UI.iniciar = async () => {
    const N = FA.nuvem;
    N.ui = { estado: () => S, substituir: (novo, msg) => UI.trocarEstado(novo, msg), status: () => { if (!S) return; UI.statusSalvo(); const c = document.getElementById('cardNuvem'); if (c && !c.contains(document.activeElement)) c.innerHTML = UI.htmlNuvem(); } };
    await N.carregar(); FA.pedirArmazenamentoFixo();
    let s = null, falhaIdb = false;
    try { s = await FA.idbGet('estado'); } catch (e) { console.error(e); falhaIdb = true; }
    if (!s && falhaIdb) { document.getElementById('view').innerHTML = '<div class="card alerta">Não consegui ler os dados salvos neste aparelho. Para não apagar nada, o app não carregou. Feche e abra de novo; se continuar, use Restaurar backup.</div>'; return; }
    S = FA.normalizar(s || FA.novoEstado());
    const msg = (FA.ajustesNovos || []).length ? FA.ajustesNovos.join(' · ') : '';
    if (!N.ativa() && !S.lancamentos.length) V.aba = 'config';
    $('#mesSel').value = V.mes;
    $('#mesSel').addEventListener('change', e => { if (e.target.value) { V.mes = e.target.value; UI.render(); } });
    document.addEventListener('click', UI.onClick);
    document.addEventListener('input', e => { const f = e.target.dataset.f; if (f) { V.filtro[f] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; UI.render(true); } });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') UI.fecharModal(); });
    $('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') UI.fecharModal(); });
    UI.commit(msg);
    if (N.conectadoAgora) UI.toast('Aparelho conectado à nuvem');
    N.sincronizar();
  };

  /* ---------- ações por data-act ---------- */
  const ACT = UI.ACT = {
    aba: d => { V.aba = d.aba; UI.render(); window.scrollTo(0, 0); },
    mes: d => { V.mes = FA.mAdd(V.mes, +d.k); $('#mesSel').value = V.mes; UI.render(); },
    mesHoje: () => { V.mes = FA.mHoje(); $('#mesSel').value = V.mes; UI.render(); },
    visao: d => { V.visao = d.v; UI.render(); },
    fecharModal: () => UI.fecharModal(),
    fecharBanner: () => { sessionStorage.setItem('semBanner', '1'); $('#banner').innerHTML = ''; },
    fecharLinkInv: () => { FA.nuvem.linkInvalido = false; UI.statusSalvo(); },
    nuvemSync: () => FA.nuvem.sincronizar(),
    revisar: () => { V.aba = 'despesas'; V.filtro.rev = true; UI.render(); },
  };
  UI.onClick = e => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const fn = ACT[el.dataset.act]; if (!fn) return console.warn('ação sem handler', el.dataset.act);
    e.preventDefault(); fn(el.dataset, el, e);
  };

  UI.abrirModal = html => { $('#modalCorpo').innerHTML = html; $('#modal').classList.remove('hidden'); const i = $('#modalCorpo input:not([type=hidden]),#modalCorpo select'); i && i.focus(); };
  UI.fecharModal = () => $('#modal').classList.add('hidden');

  UI.render = (manterFoco) => {
    const foco = manterFoco && document.activeElement && document.activeElement.dataset.f;
    const pos = foco && document.activeElement.selectionStart;
    charts.splice(0).forEach(c => c.destroy());
    document.querySelectorAll('#abas button').forEach(b => b.classList.toggle('on', b.dataset.aba === V.aba));
    const views = { painel: vPainel, planilha: UI.vPlanilha, despesas: vDespesas, receber: UI.vReceber, renda: UI.vRenda, caixinhas: UI.vCaixinhas, parcelas: UI.vParcelas, config: UI.vConfig };
    $('#view').innerHTML = views[V.aba]();
    (UI.posRender[V.aba] || (() => {}))();
    if (foco) { const el = document.querySelector(`[data-f="${foco}"]`); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (e) {} } }
  };
  UI.posRender = {};
  UI.chart = (id, cfg) => { const el = document.getElementById(id); if (!el || !window.Chart) return; charts.push(new Chart(el, cfg)); };
  const CORES = ['#4f46e5', '#16a34a', '#d97706', '#dc2626', '#0891b2', '#9333ea', '#db2777', '#65a30d', '#ea580c', '#2563eb', '#475569', '#0d9488', '#a16207', '#be123c'];
  UI.CORES = CORES;

  UI.kpiMini = (rot, val, sub = '', cls = '', card = '', dica = '') => `<div class="card kpi mini ${card}" ${dica ? `title="${esc(dica)}"` : ''}><div class="rot">${rot}</div><div class="val ${cls}">${val}</div><div class="sub">${sub}</div></div>`;
  UI.kpi = (rot, val, sub = '', cls = '', card = '') => `<div class="card kpi ${card}"><div class="rot">${rot}</div><div class="val ${cls}">${val}</div><div class="sub">${sub}</div></div>`;

  /* =================== PAINEL =================== */
  const pctDe = UI.pctDe = (v, base) => base ? `${(v / base * 100).toFixed(1).replace('.', ',')}%` : '—';
  UI.dataBR = d => d ? String(d).split('-').reverse().join('/') : '';
  UI.tipoTag = L => L.fixo ? '<span class="tag fixo">fixo</span>' : L.parc ? `<span class="tag parc">${L.parc.n}/${L.parc.N}</span>` : '<span class="tag">variável</span>';
  UI.seletorVisao = () => { const vis = V.visao;
    return `<label class="linha verComo"><b>Ver como</b><select onchange="FA.UI.ACT.visao({v:this.value})">
      <option value="minha" ${vis === 'minha' ? 'selected' : ''}>Meu custo (só a minha parte)</option>
      <option value="total" ${vis === 'total' ? 'selected' : ''}>Valor total das faturas</option>
      <optgroup label="Quanto é de uma pessoa">${UI.pessoas().map(p => `<option value="${esc(p)}" ${p === vis ? 'selected' : ''}>Parte de ${esc(p)}</option>`).join('')}</optgroup></select></label>`; };
  ACT.graficos = () => { V.graficos = !V.graficos; UI.render(); };
  const acoesModal = UI.acoesModal = salvar => `<div class="acoes"><button data-act="fecharModal">Cancelar</button><button class="prim" data-act="${salvar}">Salvar</button></div>`;

  function vPainel() {
    const m = V.mes, vis = V.visao, eu = vis === 'minha' || vis === 'total', R = FA.resumoMes(S, m, vis), Rm = vis === 'minha' ? R : FA.resumoMes(S, m, 'minha');
    const renda = Rm.renda, custo = FA.r2(R.total + R.previstoFixo), meu = FA.r2(Rm.total + Rm.previstoFixo);
    let cards, blocos = '';
    if (eu) {
      const prev = FA.prevDoMes(S, m), P = S.config.previdencia || {}, cx = P.caixinha && S.caixinhas.find(c => c.id === P.caixinha);
      const guardCx = FA.guardadoNoMes(S, m), guardado = FA.r2(guardCx + prev.voce), meta = S.config.metaPoupancaPct || 20, pctG = renda ? guardado / renda * 100 : 0;
      const sobra = FA.r2(renda - meu - guardCx);
      const k = UI.kpiMini;
      cards = k('Renda do mês', brl(renda), !renda ? 'nenhuma renda lançada' : Rm.rendaPrevista > 0.004 ? `${brl(Rm.rendaPrevista)} previsto · <a href="#" data-act="aba" data-aba="renda">confirmar</a>` : 'tudo confirmado')
        + (vis === 'minha' ? k('Meu custo', brl(meu), `<b>${pctDe(meu, renda)}</b> da renda`, '', 'destaque')
          : k('Total das faturas', brl(custo), `minha parte ${brl(meu)}`))
        + k('Sobra', brl(sobra), `${pctDe(sobra, renda)} da renda${guardCx > 0.004 ? ` · já tirando ${brl(guardCx)} guardado` : ''}`, sobra >= 0 ? 'pos' : 'neg')
        + k('Guardado', brl(guardado), `<b>${pctDe(guardado, renda)}</b> · meta ${meta}%<div class="barra fina"><i style="width:${Math.min(100, pctG / meta * 100)}%"></i></div>`, '', '', `caixinhas ${brl(guardCx)} + PGBL ${brl(prev.voce)}`)
        + (P.ativo ? k('Previdência', brl(prev.voce + prev.empresa), `você ${brl(prev.voce)} + empresa ${brl(prev.empresa)}`, '', '', cx ? `saldo da caixinha ${brl(FA.saldoCaixinha(S, cx.id))}` : '') : '')
        + (() => { const vv = FA.vrDoMes(S, m); return vv.temVA ? k('VR + VA', brl(vv.saldo), `VR sobra ${brl(vv.por.VR.saldo)} · VA sobra ${brl(vv.por.VA.saldo)}`)
          : k('VR', brl(Rm.vrCredito - Rm.vrGasto), `gasto ${brl(Rm.vrGasto)} de ${brl(Rm.vrCredito)}`); })()
        + k('A receber', brl(Rm.receber - Rm.receberPago), `já pago ${brl(Rm.receberPago)} · <a href="#" data-act="aba" data-aba="receber">ver</a>`, '', '', `de ${brl(Rm.receber)} no mês`);
      blocos = ondeVai(m) + contasAPagar(m);
    } else {
      const q = FA.quemMeDeve(S, m).find(p => p.pessoa === vis) || { doMes: 0, pagoMes: 0, atrasado: 0, saldo: 0, proxAPagar: 0, aPagar: 0, emprestimo: 0 };
      const k = UI.kpiMini;
      cards = k(`Parte de ${esc(vis)} nas despesas`, brl(custo), `das faturas de ${FA.mCurto(m)}`)
        + k('Conta do mês', brl(FA.r2(q.doMes + (q.previstoMes || 0))), `já pagou ${brl(q.pagoMes)}${q.previstoMes > 0.004 ? ` · inclui ${brl(q.previstoMes)} de fixos previstos` : ''}`)
        + k('Falta pagar', brl(q.aPagar), q.atrasado > 0.004 ? `inclui ${brl(q.atrasado)} atrasado` : 'nada atrasado', q.aPagar > 0.004 ? 'neg' : 'pos')
        + k('Saldo adiantado', brl(q.saldo), 'abate sozinho das próximas contas', 'pos')
        + k(`Previsto ${FA.mCurto(FA.mAdd(m, 1))}`, brl(q.proxAPagar), 'já descontando o saldo')
        + (q.emprestimo > 0.004 ? k('Empréstimo em aberto', brl(q.emprestimo), 'à parte das contas') : '');
      blocos = `<div class="linha mt"><button class="prim" data-act="irPessoa" data-p="${esc(vis)}">Abrir a conta de ${esc(vis)}</button></div>`;
    }
    const alerta = R.nSemMinha && vis === 'minha' ? `<div class="alerta">${R.nSemMinha} lançamento(s) deste mês (${brl(R.semMinha)}) têm devedor mas sem "minha parte" definida, então ficam fora do custo. <button class="mini" data-act="revisar">Revisar</button></div>` : '';
    const previsto = R.previstoFixo ? `<div class="info">Inclui ${brl(R.previstoFixo)} de fixos previstos (recorrências que ainda não viraram lançamento neste mês).</div>` : '';
    const acabam = FA.parceladasAtivas(S, m).filter(p => FA.mIdx(p.fim) <= FA.mIdx(m) + 2 && (p.minha || 0) > 0);
    const graf = V.graficos ? `<div class="grid g2 mt">
        <div class="card"><h3>Por categoria</h3><div class="chart-box"><canvas id="chCat"></canvas></div></div>
        <div class="card"><h3>Últimos 12 meses</h3><div class="chart-box"><canvas id="chEvo"></canvas></div></div>
        <div class="card"><h3>Compromissos dos próximos 18 meses (minha parte)</h3><div class="chart-box"><canvas id="chProj"></canvas></div></div>
        <div class="card"><h3>Por cartão / conta</h3><div class="chart-box"><canvas id="chConta"></canvas></div></div></div>` : '';
    return `<div class="linha entre mb"><h2>Painel · ${FA.mNome(m)}</h2><div class="linha">${UI.seletorVisao()}<button class="mini" data-act="graficos">${V.graficos ? 'Esconder gráficos' : 'Mostrar gráficos'}</button></div></div>${alerta}${previsto}
      <div class="kpirow">${cards}</div>${ultimos(m, vis, eu)}${blocos}
      <div class="card mt"><h3>Parcelas terminando até ${FA.mNome(FA.mAdd(m, 2))}</h3>${acabam.length ? `<table><tr><th>Compra</th><th>Conta</th><th>Termina</th><th class="num">Libera por mês</th><th class="num">% da renda</th></tr>${acabam.map(p => `<tr><td>${esc(p.desc)}</td><td>${esc(p.conta)}</td><td>${FA.mCurto(p.fim)}</td><td class="num">${brl(p.minha)}</td><td class="num">${pctDe(p.minha, renda)}</td></tr>`).join('')}<tr><th colspan="3">Total que libera</th><th class="num">${brl(acabam.reduce((a, p) => a + p.minha, 0))}</th><th class="num">${pctDe(acabam.reduce((a, p) => a + p.minha, 0), renda)}</th></tr></table>` : '<div class="vazio">Nenhuma parcela sua terminando nos próximos 3 meses.</div>'}</div>
      ${graf}`;
  }

  /* Últimos gastos: em qualquer "Ver como" (na visão de uma pessoa, só o que tem parte dela), com filtro por cartão/conta. */
  ACT.ultConta = d => { V.ultConta = d.c || ''; V.ultTodos = false; UI.render(); };
  ACT.ultTodos = () => { V.ultTodos = !V.ultTodos; UI.render(); };
  /* Gastos da fatura do mês escolhido (acompanha o mês do topo), com filtro por cartão/conta. Na visão de uma pessoa, só o que tem parte dela. */
  function ultimos(m, vis, eu) {
    const dePessoa = (L, ix) => eu || (ix.recPorLanc[L.id] || []).some(c => c.pessoa === vis);
    const todos = FA.gastosDoMes(S, m, dePessoa), contas = [...new Set(todos.map(u => u.L.conta).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const ck = contas.includes(V.ultConta) ? V.ultConta : '';
    const fil = todos.filter(u => !ck || u.L.conta === ck), us = V.ultTodos ? fil : fil.slice(0, 10);
    if (!todos.length) return '';
    const tot = FA.r2(fil.reduce((a, u) => a + u.L.valor, 0)), meu = FA.r2(fil.reduce((a, u) => a + u.minha, 0));
    const dela = eu ? 0 : FA.r2(fil.reduce((a, u) => a + u.partes.filter(p => p.pessoa === vis).reduce((b, p) => b + p.valor, 0), 0));
    const filtros = `<div class="seg mini mt">${[''].concat(contas).map(c => `<button type="button" class="${c === ck ? 'on' : ''}" data-act="ultConta" data-c="${esc(c)}">${c ? esc(c) : 'Todos'}</button>`).join('')}</div>`;
    const mais = fil.length > 10 ? `<div class="linha mt"><button class="mini" data-act="ultTodos">${V.ultTodos ? 'Mostrar só os 10 mais recentes' : `Mostrar todos (${fil.length})`}</button></div>` : '';
    return `<div class="card mt"><div class="linha entre"><h3 style="margin:0">Gastos de ${FA.mNome(m)}${ck ? ` · ${esc(ck)}` : ''}${eu ? '' : ` com ${esc(vis)}`}</h3><span class="ajuda" style="margin:0">${fil.length} gasto(s) · total ${brl(tot)} · sua parte <b>${brl(meu)}</b>${eu ? '' : ` · parte de ${esc(vis)} <b>${brl(dela)}</b>`}</span></div>
      ${filtros}<small style="color:var(--mut)">Mais recentes primeiro; parcelas e fixos sem data de compra vêm depois.</small>
      <table class="ult"><tr><th>Data</th><th>Gasto</th><th>Conta</th><th class="num">Valor</th><th class="num">Sua parte</th><th>Quem divide</th><th></th></tr>
      ${us.map(({ L, minha, partes }) => `<tr><td>${L.data ? UI.dataBR(L.data) : '<small>sem data</small>'}</td><td><b>${esc(L.desc)}</b>${L.parc ? ` <span class="tag parc">${L.parc.n}/${L.parc.N}</span>` : L.fixo ? ' <span class="tag fixo">fixo</span>' : ''}${L.cat && L.cat.toLowerCase() !== String(L.desc).toLowerCase() ? ` <small style="color:var(--mut)">${esc(L.cat)}</small>` : ''}</td>
        <td>${esc(L.conta || '')}</td><td class="num">${brl(L.valor)}</td><td class="num minha">${brl(minha)}</td>
        <td>${L.pagoPor ? `<span class="tag pai">pago por ${esc(L.pagoPor)}</span>` : partes.length ? partes.map(p => `<span class="chip ${p.status === 'pago' ? 'pago' : ''}" data-act="irPessoa" data-p="${esc(p.pessoa)}">${esc(p.pessoa)} ${brl(p.valor)}</span>`).join(' ') : '<small style="color:var(--mut)">só minha</small>'}</td>
        <td class="num"><button class="mini leve" data-act="editarLanc" data-id="${L.id}">editar</button></td></tr>`).join('')}</table>${mais}</div>`;
  }

  const CORES_SAL = ['#6366f1', '#db2777', '#94a3b8', '#0891b2', '#16a34a', '#65a30d'];
  function ondeVai(m) {
    const o = FA.ondeVaiSalario(S, m); if (!o.base) return '';
    const ls = o.linhas.map((l, i) => Object.assign({ cor: CORES_SAL[i] }, l)), sobra = ls[ls.length - 1];
    return `<div class="card mt"><div class="linha entre"><h3 style="margin:0">Para onde vai meu salário em ${FA.mNome(m)}</h3><small style="color:var(--mut)">Base ${brl(o.base)} = renda ${brl(o.renda)} + PGBL descontado em folha ${brl(o.prev.voce)}${o.rendaPrevista > 0.004 ? ' (inclui renda prevista)' : ''}</small></div>
      <div class="pilha mt">${ls.filter(l => l.valor > 0.004).map(l => `<i style="width:${l.pct}%;background:${l.cor}" title="${esc(l.nome)}: ${pctDe(l.valor, o.base)}"></i>`).join('')}</div>
      <table class="mt"><tr><th>Destino</th><th class="num">Valor</th><th class="num">% do salário</th><th style="width:38%"></th></tr>
      ${ls.map(l => `<tr><td><span class="bolinha" style="background:${l.cor}"></span>${esc(l.nome)}</td><td class="num ${l.valor < 0 ? 'neg' : ''}">${brl(l.valor)}</td><td class="num"><b>${pctDe(l.valor, o.base)}</b></td>
        <td><div class="barra"><i style="width:${Math.max(0, Math.min(100, l.pct))}%;background:${l.cor}"></i></div></td></tr>`).join('')}</table>
      ${sobra.valor < 0 ? `<div class="alerta mt">Neste mês o custo passa da renda em ${brl(-sobra.valor)}.</div>` : ''}
      <p style="font-size:12px;color:var(--mut);margin:8px 0 0">Fixos, parcelas e variável contam só a minha parte. "Guardado" são entradas nas caixinhas (sem transferências e sem o PGBL, que já aparece na linha da previdência).</p></div>`;
  }

  /* Contas a pagar: primeiro os cartões (uma fatura cada, clique para ver o que compõe), depois o que é pago fora do cartão.
     Dentro de cada fatura: fixos primeiro, depois parcelas, depois variável. */
  const GRUPOS = [['Fixo', 'Fixos'], ['Parcela', 'Parcelas'], ['Variável', 'Variável']];
  ACT.abrirFat = d => { V.fatAberta.has(d.c) ? V.fatAberta.delete(d.c) : V.fatAberta.add(d.c); UI.render(); };
  ACT.todasFat = d => { if (d.k === '1') FA.contasAPagar(S, V.mes).filter(c => c.tipo === 'fatura').forEach(c => V.fatAberta.add(c.conta)); else V.fatAberta.clear(); UI.render(); };
  ACT.capFiltro = d => { V.capFiltro = d.k; UI.render(); };
  const chipsDe = it => it.L && it.L.pagoPor ? `<span class="tag pai">pago por ${esc(it.L.pagoPor)}</span>`
    : (it.partes || []).map(p => `<span class="chip ${p.status || ''}" data-act="irPessoa" data-p="${esc(p.pessoa)}" title="parte de ${esc(p.pessoa)}${p.status ? ' · ' + p.status : ''}">${esc(p.pessoa)} ${brl(p.valor)}</span>`).join('');
  const linhaItem = (it, sub) => { const X = it.L || it.R, prev = it.tipo === 'previsto';
    const tag = prev ? '<span class="tag fixo">fixo previsto</span>' : UI.tipoTag(it.L);
    const outros = FA.r2(it.total - it.minha), aviso = it.minha > it.total + 0.004 ? ' <span class="tag pai" title="A sua parte está maior que o valor da conta">minha parte > valor</span>' : '';
    const quem = chipsDe(it) || (outros > 0.004 && !(it.L && it.L.pagoPor) ? `<small style="color:var(--warn)">${brl(outros)} sem devedor</small>` : it.minha > 0.004 ? '<small style="color:var(--mut)">só minha</small>' : '');
    const acao = sub ? (it.L ? `<button class="mini leve" data-act="editarLanc" data-id="${it.L.id}">editar</button>` : '')
      : prev ? '<small>ainda não lançado</small>' : it.pagoPor ? '' : it.pago ? `<button class="mini leve" data-act="despagarLanc" data-id="${it.L.id}">desfazer</button>` : `<button class="mini prim" data-act="pagarLanc" data-id="${it.L.id}">Paguei</button>`;
    const sit = sub ? quem : `${it.pagoPor ? `<span class="tag pai">pago por ${esc(it.pagoPor)}</span>` : prev ? '' : it.pago ? `<span class="chip pago">paga ${UI.dataBR(it.pago).slice(0, 5)}</span>` : '<span class="chip pendente">em aberto</span>'} ${it.pagoPor ? '' : chipsDe(it)}`;
    return `<tr class="${sub ? 'sub' : ''} ${prev ? 'prev' : ''}"><td>${sub ? '<span class="rec"></span>' : ''}${esc(X.desc)}${sub ? '' : ` <small style="color:var(--mut)">${esc(X.conta)}</small>`}${aviso}</td><td>${tag}</td>
      <td class="num">${brl(it.total)}</td><td class="num minha ${it.minha <= 0.004 ? 'zero' : ''}">${brl(it.minha)}</td><td>${sit}</td><td class="num">${acao}</td></tr>`; };

  function contasAPagar(m) {
    const cs = FA.contasAPagar(S, m); if (!cs.length) return '';
    const fl = V.capFiltro || '', passa = it => !fl || it.grupo === fl;
    const ok = c => c.pago || c.pagoPor, reais = cs.filter(c => c.tipo !== 'previsto');
    const abertas = reais.filter(c => !ok(c)), soma = abertas.reduce((a, c) => a + c.total, 0), somaM = abertas.reduce((a, c) => a + c.minha, 0);
    const fats = cs.filter(c => c.tipo === 'fatura'), fora = cs.filter(c => c.tipo !== 'fatura');
    const resumoG = f => GRUPOS.filter(([g]) => f.porGrupo[g][0] > 0.004).map(([g, n]) => `<span class="${fl === g ? 'on' : ''}">${n.toLowerCase()} <b>${brl(f.porGrupo[g][1])}</b></span>`).join(' · ');
    const linhaFat = c => { const k = esc(FA.chaveFatura(c.conta, m)), aberta = V.fatAberta.has(c.conta);
      let h = `<tr class="fat clic" data-act="abrirFat" data-c="${esc(c.conta)}"><td><span class="seta">${aberta ? '&#9662;' : '&#9656;'}</span> <b>Fatura ${esc(c.conta)}</b> <small style="color:var(--mut)">${c.n} item(ns)</small>
        <div class="resg">minha parte: ${resumoG(c)}</div></td><td><span class="tag">cartão</span></td><td class="num">${brl(c.total)}</td><td class="num minha">${brl(c.minha)}</td>
        <td>${c.pago ? `<span class="chip pago">paga ${UI.dataBR(c.pago).slice(0, 5)}${c.valorPago !== null && Math.abs(c.valorPago - c.total) > 0.004 ? ` · ${brl(c.valorPago)}` : ''}</span>` : '<span class="chip pendente">em aberto</span>'}</td>
        <td class="num">${c.pago ? `<button class="mini leve" data-act="despagarFatura" data-k="${k}">desfazer</button>` : `<button class="mini prim" data-act="pagarFatura" data-k="${k}" data-v="${c.total}">Paguei</button>`}</td></tr>`;
      if (aberta) for (const [g, n] of GRUPOS) { const its = c.itens.filter(it => it.grupo === g && passa(it)); if (!its.length) continue;
        h += `<tr class="sub gr"><td colspan="2">${n} <small>(${its.length})</small></td><td class="num">${brl(its.reduce((a, x) => a + x.total, 0))}</td><td class="num minha">${brl(its.reduce((a, x) => a + x.minha, 0))}</td><td colspan="2"><small>quem divide comigo</small></td></tr>` + its.map(it => linhaItem(it, true)).join(''); }
      return h; };
    const foraF = fora.filter(passa);
    return `<div class="card mt"><div class="linha entre"><h3 style="margin:0">Contas a pagar em ${FA.mNome(m)}</h3><span>${reais.filter(ok).length} de ${reais.length} pagas · em aberto <b>${brl(soma)}</b> (minha parte ${brl(somaM)})</span></div>
      <div class="linha entre" style="margin:8px 0"><div class="seg">${[['', 'Tudo'], ['Fixo', 'Fixos'], ['Parcela', 'Parcelas'], ['Variável', 'Variável']].map(([k2, t]) => `<button class="${fl === k2 ? 'on' : ''}" data-act="capFiltro" data-k="${k2}">${t}</button>`).join('')}</div>
        <span><button class="mini" data-act="todasFat" data-k="1">Abrir todas as faturas</button> <button class="mini leve" data-act="todasFat" data-k="0">Fechar</button></span></div>
      <p style="font-size:12px;color:var(--mut);margin:0 0 8px">Clique numa fatura para ver o que compõe o valor: fixos, parcelas e variável, com a sua parte e quem divide com você. "Paguei" marca a fatura inteira. Contas fora do cartão (condomínio, luz, financiamento) são marcadas uma a uma.</p>
      <div class="tab-wrap" style="max-height:70vh"><table><thead><tr><th>Conta</th><th>Tipo</th><th class="num">Valor</th><th class="num minha">Minha parte</th><th>Situação / quem divide</th><th></th></tr></thead><tbody>
      <tr class="sec"><td colspan="6">Cartões de crédito</td></tr>${fats.map(linhaFat).join('') || '<tr><td colspan="6" class="vazio">Nenhuma fatura neste mês.</td></tr>'}
      <tr class="sec"><td colspan="6">Fora do cartão (débito, dinheiro)${fl ? ` · só ${fl === 'Fixo' ? 'fixos' : fl === 'Parcela' ? 'parcelas' : 'variável'}` : ''}</td></tr>${foraF.map(it => linhaItem(it, false)).join('') || '<tr><td colspan="6" class="vazio">Nada aqui.</td></tr>'}
      </tbody></table></div></div>`;
  }
  ACT.pagarFatura = d => { const [conta, mes] = d.k.split('|');
    UI.abrirModal(`<h2>Paguei a fatura ${esc(conta)} · ${FA.mNome(mes)}</h2><p style="color:var(--mut);font-size:13px">Marca a fatura inteira como paga (não precisa marcar compra por compra).</p>
      <div class="form"><label>Valor pago<input id="pfV" type="number" step="0.01" value="${d.v}"></label><label>Data<input id="pfD" type="date" value="${UI.hojeISO()}"></label></div>
      <input type="hidden" id="pfK" value="${esc(d.k)}">${acoesModal('salvarFatura')}`); };
  ACT.salvarFatura = () => { S.faturas[$('#pfK').value] = { data: $('#pfD').value || UI.hojeISO(), valor: FA.r2(parseFloat($('#pfV').value) || 0) }; UI.fecharModal(); UI.commit('Fatura marcada como paga'); };
  ACT.despagarFatura = d => { delete S.faturas[d.k]; UI.commit('Fatura voltou para em aberto'); };
  ACT.pagarLanc = d => { const L = S.lancamentos.find(x => x.id === d.id), R = L.recId && S.recorrencias.find(r => r.id === L.recId);
    UI.abrirModal(`<h2>Paguei: ${esc(L.desc)}</h2><p style="color:var(--mut)">${FA.mNome(L.mes)} · ${esc(L.conta)}</p>
      <div class="form"><label>Valor real desta conta<input id="plV" type="number" step="0.01" value="${L.valor}"></label><label>Data do pagamento<input id="plD" type="date" value="${UI.hojeISO()}"></label></div>
      ${R ? `<label class="ck mt" style="display:flex;gap:6px"><input type="checkbox" id="plRec"> Usar este valor como novo valor do fixo a partir de ${FA.mNome(FA.mAdd(L.mes, 1))}</label>
      <p style="font-size:12px;color:var(--mut)">Deixe desmarcado em contas que mudam todo mês (ex.: luz): muda só este mês, e o fixo continua prevendo ${brl(R.valor)}.</p>` : ''}
      <input type="hidden" id="plId" value="${L.id}">${acoesModal('salvarPagoLanc')}`); };
  ACT.salvarPagoLanc = () => { const L = S.lancamentos.find(x => x.id === $('#plId').value), v = FA.r2(parseFloat(String($('#plV').value).replace(',', '.')) || 0);
    if (!v) return alert('Informe o valor');
    const partes = S.receber.filter(c => c.lancId === L.id).reduce((a, c) => a + c.valor, 0);
    let msg = 'Conta marcada como paga';
    if (Math.abs(v - L.valor) > 0.004) { L.valor = v; if (L.parc) L.valorTotal = FA.r2(v * L.parc.N);
      if (!L.pagoPor) { L.minha = FA.r2(Math.max(0, v - partes)); L.minhaOrigem = 'app'; } msg += ` (valor ajustado para ${brl(v)})`; }
    L.pago = $('#plD').value || UI.hojeISO();
    const R = L.recId && S.recorrencias.find(r => r.id === L.recId);
    if (R && $('#plRec') && $('#plRec').checked) { const pr = (R.partes || []).reduce((a, p) => a + p.valor, 0); R.valor = v; R.minha = FA.r2(Math.max(0, v - pr));
      const r = FA.aplicarRecDesde(S, R, FA.mAdd(L.mes, 1)); msg += `; fixo atualizado (${r.alterados} mês(es) seguintes já lançados)`; }
    UI.fecharModal(); UI.commit(msg); };
  ACT.despagarLanc = d => { const L = S.lancamentos.find(x => x.id === d.id); delete L.pago; UI.commit('Voltou para em aberto'); };

  UI.posRender.painel = () => {
    if (!V.graficos) return;
    const m = V.mes, vis = V.visao, R = FA.resumoMes(S, m, vis);
    const cats = Object.entries(R.porCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]), somaCat = cats.reduce((a, [, v]) => a + v, 0);
    const top = cats.slice(0, 10), outros = cats.slice(10).reduce((a, [, v]) => a + v, 0);
    if (outros) top.push(['Demais', outros]);
    UI.chart('chCat', { type: 'doughnut', data: { labels: top.map(x => x[0]), datasets: [{ data: top.map(x => FA.r2(x[1])), backgroundColor: CORES }] },
      options: { maintainAspectRatio: false, plugins: { legend: { position: 'right' }, tooltip: { callbacks: { label: c => `${c.label}: ${brl(c.raw)} (${pctDe(c.raw, somaCat)})` } } } } });
    const meses = Array.from({ length: 12 }, (_, k) => FA.mAdd(m, k - 11)), rs = meses.map(x => FA.resumoMes(S, x, vis)), rm = meses.map(x => FA.resumoMes(S, x, 'minha').renda);
    UI.chart('chEvo', { type: 'bar', data: { labels: meses.map(FA.mCurto), datasets: [
      ...(vis === 'minha' || vis === 'total' ? [{ label: 'Renda', data: rs.map(r => r.renda), backgroundColor: '#16a34a' }] : []),
      { label: vis === 'minha' ? 'Meu custo' : vis === 'total' ? 'Total faturas' : `Parte de ${vis}`, data: rs.map(r => FA.r2(r.total + r.previstoFixo)), backgroundColor: '#4f46e5' }] },
      options: { maintainAspectRatio: false, plugins: { tooltip: { callbacks: { label: c => `${c.dataset.label}: ${brl(c.raw)}${c.dataset.label !== 'Renda' ? ` (${pctDe(c.raw, rm[c.dataIndex])} da renda)` : ''}` } } } } });
    const pj = FA.projecao(S, m, 18), rpj = pj.map(p => FA.resumoMes(S, p.mes, 'minha').renda);
    UI.chart('chProj', { type: 'bar', data: { labels: pj.map(p => FA.mCurto(p.mes)), datasets: [
      { label: 'Fixos', data: pj.map(p => p.fixo), backgroundColor: '#6366f1' }, { label: 'Parcelas', data: pj.map(p => p.parcelas), backgroundColor: '#db2777' },
      { label: 'Variável lançado', data: pj.map(p => p.variavel), backgroundColor: '#94a3b8' }] },
      options: { maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true } }, plugins: { tooltip: { callbacks: { label: c => `${c.dataset.label}: ${brl(c.raw)} (${pctDe(c.raw, rpj[c.dataIndex])} da renda)` } } } } });
    const contas = Object.keys(R.faturaConta).sort();
    const Rm = FA.resumoMes(S, m, 'minha');
    UI.chart('chConta', { type: 'bar', data: { labels: contas, datasets: [{ label: 'Fatura (total)', data: contas.map(c => FA.r2(R.faturaConta[c])), backgroundColor: '#cbd5e1' },
      { label: 'Minha parte', data: contas.map(c => FA.r2(Rm.porConta[c] || 0)), backgroundColor: '#4f46e5' }] },
      options: { maintainAspectRatio: false, indexAxis: 'y', plugins: { tooltip: { callbacks: { label: c => `${c.dataset.label}: ${brl(c.raw)}${c.datasetIndex ? ` (${pctDe(c.raw, R.faturaConta[contas[c.dataIndex]])} da fatura)` : ''}` } } } } });
  };

  /* =================== DESPESAS =================== */
  UI.chipsPartes = (L, ix) => (ix.recPorLanc[L.id] || []).map(c => { const st = FA.statusDe(c, ix);
    return `<span class="chip ${st}" data-act="irPessoa" data-p="${esc(c.pessoa)}" title="${esc(c.desc)} · ${st}">${esc(c.pessoa)} ${brl(c.valor)}</span>`; }).join('');
  ACT.irPessoa = d => { UI.fecharModal(); V.aba = 'receber'; V.pessoa = d.p; V.qAberta.add(d.p); UI.render(); };
  UI.situacaoLanc = (L, m) => `${L.pagoPor ? `<span class="tag pai">pago por ${esc(L.pagoPor)}</span> ` : ''}${L.pago ? `<span class="tag ok">paga ${UI.dataBR(L.pago).slice(0, 5)}</span>`
    : FA.ehCartao(S, L.conta) && S.faturas[FA.chaveFatura(L.conta, m)] ? '<span class="tag ok">fatura paga</span>' : ''}`;

  function vDespesas() {
    const m = V.mes, f = V.filtro, ix = FA.indices(S);
    let ls = S.lancamentos.filter(L => L.mes === m);
    const todosMes = ls;
    const q = f.q.trim().toLowerCase();
    ls = ls.filter(L => (!q || (L.desc + ' ' + L.cat + ' ' + L.obs).toLowerCase().includes(q) || (ix.recPorLanc[L.id] || []).some(c => c.pessoa.toLowerCase().includes(q)))
      && (!f.cat || L.cat === f.cat) && (!f.conta || L.conta === f.conta) && (!f.tipo || FA.tipoDe(L) === f.tipo)
      && (!f.rev || (L.revisar && L.revisar.length) || FA.minhaParte(L, ix) === null)
      && (!f.pessoa || (ix.recPorLanc[L.id] || []).some(c => c.pessoa === f.pessoa)));
    ls.sort((a, b) => (a.conta || '').localeCompare(b.conta || '') || (a.data || '').localeCompare(b.data || '') || a.desc.localeCompare(b.desc));
    const prev = FA.previstasDoMes(S, m);
    const tot = ls.reduce((a, L) => a + L.valor, 0), totM = ls.reduce((a, L) => a + (FA.minhaParte(L, ix) ?? 0), 0);
    const porConta = {}; for (const L of ls) { const c = L.conta || '—'; porConta[c] = porConta[c] || [0, 0]; porConta[c][0] += L.valor; porConta[c][1] += FA.minhaParte(L, ix) ?? 0; }
    const opt = (arr, cur) => arr.map(x => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('');
    const nRev = S.lancamentos.filter(L => (L.revisar && L.revisar.length) || FA.minhaParte(L, ix) === null).length;
    const Rm = FA.resumoMes(S, m, 'minha'), renda = Rm.renda, meu = FA.r2(Rm.total + Rm.previstoFixo), fx = Rm.porTipo.Fixo + Rm.previstoFixo;
    const totalFat = FA.r2(todosMes.reduce((a, L) => a + L.valor, 0) + prev.reduce((a, R) => a + R.valor, 0));
    const topo = `<div class="grid g4 mb">${UI.kpi('Minha parte no mês', brl(meu), `<b>${pctDe(meu, renda)}</b> da renda de ${brl(renda)}`, '', 'destaque')}
      ${UI.kpi('Fixos (minha parte)', brl(fx), `${pctDe(fx, renda)} da renda`)}${UI.kpi('Parcelas (minha parte)', brl(Rm.porTipo.Parcela), `${pctDe(Rm.porTipo.Parcela, renda)} da renda`)}
      ${UI.kpi('Variável (minha parte)', brl(Rm.porTipo['Variável']), `${pctDe(Rm.porTipo['Variável'], renda)} da renda`)}${UI.kpi('Total das faturas', brl(totalFat), 'inclui a parte dos devedores')}</div>`;
    return `<div class="linha entre mb"><h2>Despesas · ${FA.mNome(m)}</h2><button class="prim" data-act="novo" data-t="despesa">+ Nova despesa</button></div>${topo}
      <div class="filtros">
        <input placeholder="Buscar descrição, pessoa..." data-f="q" value="${esc(f.q)}" style="min-width:230px">
        <select data-f="cat"><option value="">Todas categorias</option>${opt(UI.categorias(), f.cat)}</select>
        <select data-f="conta"><option value="">Todas contas</option>${opt(UI.contas(), f.conta)}</select>
        <select data-f="tipo"><option value="">Fixo, parcela e variável</option>${opt(['Fixo', 'Parcela', 'Variável'], f.tipo)}</select>
        <select data-f="pessoa"><option value="">Qualquer devedor</option>${opt(UI.pessoas(), f.pessoa)}</select>
        <label class="linha"><input type="checkbox" data-f="rev" ${f.rev ? 'checked' : ''}> Só a revisar (${nRev} no total)</label>
      </div>
      <div class="linha mb">${Object.entries(porConta).map(([c, [t, mm]]) => `<span class="tag" style="font-size:12px;padding:4px 10px">${esc(c)}: fatura <b>${brl(t)}</b> · minha <b>${brl(mm)}</b>${FA.ehCartao(S, c) && S.faturas[FA.chaveFatura(c, m)] ? ' · <span class="pos">paga</span>' : ''}</span>`).join('')}</div>
      <div class="tab-wrap"><table><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Conta</th><th>Tipo</th><th class="num">Valor</th><th class="num minha">Minha parte</th><th>Devedores</th><th>Situação</th><th></th></tr></thead><tbody>
      ${ls.map(L => { const mp = FA.minhaParte(L, ix), rev = (L.revisar && L.revisar.length) || mp === null;
        return `<tr class="${rev ? 'rev' : ''}" title="${esc((L.revisar || []).join(' · '))}">
        <td>${L.data ? L.data.split('-').reverse().slice(0, 2).join('/') : ''}</td><td>${esc(L.desc)}${L.obs ? ` <small class="tag" title="${esc(L.obs)}">nota</small>` : ''}</td>
        <td>${esc(L.cat)}${L.catInferida ? ' <small title="categoria deduzida na importação">*</small>' : ''}</td><td>${esc(L.conta)}</td>
        <td>${L.fixo ? '<span class="tag fixo">Fixo</span> ' : ''}${L.parc ? `<span class="tag parc">${L.parc.n}/${L.parc.N}</span>` : (!L.fixo ? '<span class="tag">Variável</span>' : '')}</td>
        <td class="num">${brl(L.valor)}</td><td class="num minha">${mp === null ? '<b style="color:var(--warn)">definir</b>' : brl(mp)}</td><td>${UI.chipsPartes(L, ix)}</td><td>${UI.situacaoLanc(L, m)}</td>
        <td class="num"><button class="mini" data-act="editarLanc" data-id="${L.id}">Editar</button></td></tr>`; }).join('')}
      ${prev.map(R => `<tr class="prev"><td></td><td>${esc(R.desc)} <small>(previsto)</small></td><td>${esc(R.cat)}</td><td>${esc(R.conta)}</td><td><span class="tag fixo">Fixo</span></td><td class="num">${brl(R.valor)}</td><td class="num minha">${brl(R.minha ?? 0)}</td><td>${(R.partes || []).map(p => `<span class="chip">${esc(p.pessoa)} ${brl(p.valor)}</span>`).join('')}</td><td></td><td></td></tr>`).join('')}
      ${!ls.length && !prev.length ? '<tr><td colspan="10" class="vazio">Nada neste mês com esses filtros.</td></tr>' : ''}
      </tbody><tfoot><tr><th colspan="5">${ls.length} lançamento(s)</th><th class="num">${brl(tot)}</th><th class="num minha">${brl(totM)}<br><small>${pctDe(totM, renda)} da renda</small></th><th colspan="3"></th></tr></tfoot></table></div>
      <p class="sub" style="color:var(--mut);font-size:12px">A coluna "Minha parte" é o que sai do seu bolso. Linhas amarelas: algo a conferir. * = categoria deduzida na importação. Clique no nome de um devedor para abrir a conta dele.</p>`;
  }
})();
