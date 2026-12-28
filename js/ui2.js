/* Telas: A receber, Renda e VR, Caixinhas, Parcelas, Configurações. */
(function () {
  const FA = window.FA, UI = FA.UI, ACT = UI.ACT, V = UI.v, esc = UI.esc, brl = UI.brl;
  const S = () => UI.S();

  /* =================== A RECEBER =================== */
  UI.vReceber = () => {
    const s = S(), hoje = V.mes, prox = FA.mAdd(hoje, 1), ix = FA.indices(s);
    const q = FA.quemMeDeve(s, hoje).sort((a, b) => b.aPagar - a.aPagar || b.proxAPagar - a.proxAPagar || a.pessoa.localeCompare(b.pessoa, 'pt'));
    const tot = k => FA.r2(q.reduce((a, p) => a + p[k], 0));
    const stP = p => p.aPagar <= 0.004 ? ['pago', 'em dia'] : p.atrasado > 0.004 ? ['atrasado', 'atrasado'] : p.pagoMes > 0.004 ? ['parcial', 'pagou parte'] : ['aberto', 'em aberto'];
    const linhas = q.map(p => { const pe = esc(p.pessoa), ab = V.qAberta.has(p.pessoa), [sc, sl] = stP(p);
      return `<tr class="clic rq ${ab ? 'aberta' : ''}" data-act="qAbrir" data-p="${pe}"><td><span class="seta">${ab ? '&#9662;' : '&#9656;'}</span> <b>${pe}</b></td>
        <td class="num">${p.doMes > 0.004 ? brl(p.doMes) : '-'}${p.previstoMes > 0.004 ? `<br><small style="color:var(--mut)" title="fixos divididos que ainda não viraram lançamento neste mês">+ ${brl(p.previstoMes)} fixos previstos</small>` : ''}</td><td class="num ${p.atrasado > 0.004 ? 'neg' : ''}">${p.atrasado > 0.004 ? brl(p.atrasado) : '-'}</td>
        <td class="num">${p.pagoMes > 0.004 ? brl(p.pagoMes) : '-'}</td><td class="num minha ${p.aPagar > 0.004 ? 'neg' : 'pos'}">${p.aPagar > 0.004 ? brl(p.aPagar) : '-'}</td>
        <td class="num">${p.proxAPagar > 0.004 ? brl(p.proxAPagar) : '-'}${p.saldo > 0.004 ? `<br><small class="pos">saldo ${brl(p.saldo)}</small>` : ''}</td>
        <td><span class="chip ${sc}">${sl}</span></td>
        <td class="num">${p.aPagar > 0.004 ? `<button class="mini prim" data-act="pagouTudo" data-p="${pe}">Pagou tudo</button> <button class="mini" data-act="copiarCobranca" data-p="${pe}" title="Copia o texto da cobrança para colar no WhatsApp">Cobrar</button>` : ''}</td></tr>
        ${ab ? `<tr class="qdet"><td colspan="8">${UI.detalhePessoa(p, hoje, ix)}</td></tr>` : ''}`; }).join('');
    const quadro = `<div class="card mb"><div class="linha entre"><h3 style="margin:0">Quem me deve · ${FA.mNome(hoje)}</h3>
        <span class="linha"><button class="mini" data-act="qTodas">${q.every(p => V.qAberta.has(p.pessoa)) && q.length ? 'Fechar todos' : 'Abrir todos'}</button><button class="prim" data-act="novoPagamento" data-livre="1">Registrar pagamento</button></span></div>
      <p class="ajuda">Clique na pessoa para ver o que compõe o valor. Só aparece o que está em aberto; meses já pagos ficam no histórico.</p>
      <div class="tab-wrap plan"><table class="tq"><thead><tr><th>Pessoa</th><th class="num">Conta do mês</th><th class="num">Atrasado</th><th class="num">Já pagou</th><th class="num minha">Falta pagar</th>
        <th class="num">${FA.mCurto(prox)}</th><th>Situação</th><th></th></tr></thead><tbody>
      ${linhas || '<tr><td colspan="8" class="vazio">Ninguém te deve nada neste mês.</td></tr>'}</tbody>
      ${q.length ? `<tfoot><tr><th>Total</th><th class="num">${brl(tot('doMes'))}</th><th class="num">${brl(tot('atrasado'))}</th><th class="num">${brl(tot('pagoMes'))}</th>
        <th class="num minha">${brl(tot('aPagar'))}</th><th class="num">${brl(tot('proxAPagar'))}</th><th colspan="2"></th></tr></tfoot>` : ''}</table></div></div>`;
    const emps = s.receber.filter(FA.ehEmprestimo).sort((a, b) => a.mes.localeCompare(b.mes));
    const cardEmp = `<div class="card mb"><div class="linha entre"><h3 style="margin:0">Empréstimos (à parte das contas do mês)</h3><button class="mini" data-act="novoEmprestimo">+ Novo empréstimo</button></div>
      <p class="ajuda">Não entram no "falta pagar" do mês. A pessoa devolve quando puder e cada devolução abate do total.</p>
      ${emps.length ? `<table><tr><th>Pessoa</th><th>Descrição</th><th>Desde</th><th class="num">Emprestado</th><th class="num">Devolvido</th><th class="num minha">Falta</th><th style="width:16%"></th><th></th></tr>
      ${emps.map(c => { const pg = FA.pagoDe(c, ix), f = FA.r2(c.valor - pg);
        return `<tr><td><b>${esc(c.pessoa)}</b></td><td>${esc(c.desc)}${c.obs ? ` <small style="color:var(--mut)">${esc(c.obs)}</small>` : ''}</td><td>${FA.mCurto(c.mes)}</td>
        <td class="num">${brl(c.valor)}</td><td class="num pos">${brl(pg)} <small>(${UI.pctDe(pg, c.valor)})</small></td><td class="num minha ${f > 0.004 ? 'neg' : 'pos'}">${f > 0.004 ? brl(f) : 'quitado'}</td>
        <td><div class="barra" style="margin:0"><i style="width:${c.valor ? Math.min(100, pg / c.valor * 100) : 0}%;background:var(--ok)"></i></div></td>
        <td class="num">${f > 0.004 ? `<button class="mini prim" data-act="novoPagamento" data-emp="${c.id}">Registrar devolução</button>` : ''} <button class="mini leve" data-act="editarReceber" data-id="${c.id}">editar</button></td></tr>`; }).join('')}</table>`
        : '<div class="vazio">Nenhum empréstimo registrado.</div>'}</div>`;
    return `<div class="linha entre mb"><h2>A receber · ${FA.mNome(hoje)}</h2><span>Falta pagar: <b class="${tot('aPagar') > 0.004 ? 'neg' : 'pos'}">${brl(tot('aPagar'))}</b> · previsto ${FA.mCurto(prox)}: <b>${brl(tot('proxAPagar'))}</b>
      <button class="mini" data-act="novo" data-t="receber">+ A receber avulso</button></span></div>${quadro}${cardEmp}`;
  };
  ACT.pessoa = d => { V.pessoa = d.p; V.sel.clear(); UI.render(); };
  ACT.qAbrir = d => { V.qAberta.has(d.p) ? V.qAberta.delete(d.p) : V.qAberta.add(d.p); if (V.pessoa !== d.p) V.sel.clear(); V.pessoa = d.p; UI.render(); };
  ACT.qTodas = () => { const q = FA.quemMeDeve(S(), V.mes); if (q.every(p => V.qAberta.has(p.pessoa))) V.qAberta.clear(); else q.forEach(p => V.qAberta.add(p.pessoa)); UI.render(); };
  ACT.qSub = d => { V.qSub.has(d.k) ? V.qSub.delete(d.k) : V.qSub.add(d.k); UI.render(); };

  /* Detalhe de uma pessoa (dentro do quadro): tabela com o que compõe o valor do mês; atrasado, pagamentos e histórico em expansões. */
  const TIPO = c => c.parc ? ['parc', `parcela ${c.parc.n}/${c.parc.N}`] : c.fixo ? ['fixo', 'fixo'] : c.lancId ? ['', 'variável'] : ['', 'avulso'];
  const ORD = c => c.parc ? 2 : c.fixo ? 0 : 1;
  const linhaIt = (c, ix, atras) => { const st = FA.statusDe(c, ix), pg = FA.pagoDe(c, ix), f = FA.r2(c.valor - pg), [tc, tl] = TIPO(c);
    const chip = st === 'pago' ? `<span class="chip pago">${c.quitado && !(ix.alocPorRec[c.id] > 0) ? 'acertado' : 'pago'}</span>` : st === 'parcial' ? '<span class="chip parcial">pagou parte</span>' : atras ? '<span class="chip atrasado">atrasado</span>' : '<span class="chip aberto">em aberto</span>';
    return `<tr class="${V.sel.has(c.id) ? 'sel' : ''} ${atras ? 'at' : ''}"><td class="ck">${f > 0.004 ? `<input type="checkbox" data-act="selItem" data-id="${c.id}" data-p="${esc(c.pessoa)}" ${V.sel.has(c.id) ? 'checked' : ''}>` : ''}</td>
      <td>${atras ? `<span class="tag">${FA.mCurto(c.mes)}</span> ` : ''}${esc(c.desc)}${c.obs ? ` <small class="tag" title="${esc(c.obs)}">nota</small>` : ''}</td><td><span class="tag ${tc}">${tl}</span></td>
      <td class="num">${brl(c.valor)}</td><td class="num">${pg > 0.004 ? brl(pg) : '-'}</td><td class="num ${f > 0.004 ? 'neg' : ''}">${f > 0.004 ? brl(f) : '-'}</td><td>${chip}</td>
      <td class="num"><button class="mini leve" data-act="editarReceber" data-id="${c.id}">editar</button></td></tr>`; };
  UI.detalhePessoa = (p, m, ix) => {
    const s = S(), pe = esc(p.pessoa), k = x => `${p.pessoa}|${x}`, ab = x => V.qSub.has(k(x));
    ix = ix || FA.indices(s);
    const mes = [...p.itensMes].sort((a, b) => ORD(a) - ORD(b) || a.desc.localeCompare(b.desc, 'pt'));
    const atr = [...p.itensAtraso].sort((a, b) => a.mes.localeCompare(b.mes) || ORD(a) - ORD(b));
    const mesesAt = [...new Set(atr.map(c => c.mes))].map(FA.mCurto).join(', ');
    const sel = [...V.sel].map(id => s.receber.find(c => c.id === id)).filter(c => c && c.pessoa === p.pessoa), selSoma = FA.r2(sel.reduce((a, c) => a + c.valor - FA.pagoDe(c, ix), 0));
    const togg = (x, rot, n) => `<tr class="tg clic" data-act="qSub" data-k="${esc(k(x))}"><td colspan="8"><span class="seta">${ab(x) ? '&#9662;' : '&#9656;'}</span> ${rot}${n !== undefined ? ` <small>(${n})</small>` : ''}</td></tr>`;
    const prevM = [...(p.itensPrevMes || [])].sort((a, b) => a.desc.localeCompare(b.desc, 'pt'));
    const linhaPrev = x => `<tr class="prev"><td class="ck"></td><td>${esc(x.desc)}</td><td><span class="tag fixo">fixo previsto</span></td><td class="num">${brl(x.valor)}</td><td class="num">-</td><td class="num">${brl(x.valor)}</td>
      <td><small style="color:var(--mut)">vira lançamento em ${FA.mCurto(FA.mAdd(m, -1))}</small></td><td></td></tr>`;
    let corpo = `<tr class="gr"><td colspan="8">${FA.mNome(m)} · conta ${brl(p.doMes)}${p.previstoMes > 0.004 ? ` + ${brl(p.previstoMes)} de fixos previstos` : ''}${p.pagoMes > 0.004 ? ` · já pagou ${brl(p.pagoMes)}` : ''}${p.faltaMes > 0.004 ? ` · falta <b>${brl(p.faltaMes)}</b>` : ''}</td></tr>`
      + ((mes.map(c => linhaIt(c, ix, false)).join('') + prevM.map(linhaPrev).join('')) || '<tr><td colspan="8" class="vazio" style="padding:8px">Nada neste mês.</td></tr>');
    if (atr.length) corpo += togg('atr', `<b class="neg">Atrasado de meses anteriores: ${brl(p.atrasado)}</b> · ${mesesAt}`, atr.length + ' item(ns)') + (ab('atr') ? atr.map(c => linhaIt(c, ix, true)).join('') : '');
    const acoes = `<div class="linha qacoes">${p.aPagar > 0.004 ? `<button class="mini prim" data-act="pagouTudo" data-p="${pe}">Pagou tudo (${brl(p.aPagar)})</button>` : ''}
      ${p.faltaMes > 0.004 && p.atrasado > 0.004 ? `<button class="mini" data-act="pagouMes" data-p="${pe}" data-m="${m}">Pagou só ${FA.mCurto(m)} (${brl(p.faltaMes)})</button>` : ''}
      <button class="mini" data-act="novoPagamento" data-pp="${pe}">Pagou outro valor</button>
      ${sel.length ? `<button class="mini prim" data-act="novoPagamento" data-pp="${pe}" data-sel="1">Pagar ${sel.length} marcado(s) (${brl(selSoma)})</button> <button class="mini leve" data-act="limparSel">desmarcar</button>` : ''}
      <button class="mini" data-act="copiarCobranca" data-p="${pe}">Copiar cobrança</button>
      ${p.atrasado > 0.004 ? '' : '<small class="ajuda" style="margin:0">Se não pagar, não precisa fazer nada: no mês seguinte vira atrasado sozinho.</small>'}</div>`;
    const pgs = s.pagamentos.filter(x => x.pessoa === p.pessoa).sort((a, b) => (b.data || '').localeCompare(a.data || ''));
    const byId = Object.fromEntries(s.receber.map(c => [c.id, c]));
    let extra = togg('pgs', 'Pagamentos recebidos', pgs.length);
    if (ab('pgs')) extra += pgs.length ? pgs.map(x => { const usado = (x.aloc || []).reduce((a, y) => a + y.valor, 0);
        return `<tr class="h"><td></td><td colspan="2">${UI.dataBR(x.data)}${x.obs ? ` · <small>${esc(x.obs)}</small>` : ''}<br>${(x.aloc || []).map(a => { const c = byId[a.rid]; return c ? `<span class="chip pago">${FA.mCurto(c.mes)} ${esc(c.desc)} ${brl(a.valor)}</span>` : ''; }).join(' ')}${x.valor < 0 ? '<span class="chip pendente">devolvi dinheiro</span>' : ''}</td>
          <td class="num">${brl(x.valor)}</td><td class="num" colspan="2">${x.valor > 0 && x.valor - usado > 0.004 ? `sobrou ${brl(FA.r2(x.valor - usado))}` : ''}</td><td></td><td class="num"><button class="mini perigo" data-act="desfazerPagamento" data-id="${x.id}">desfazer</button></td></tr>`; }).join('')
      : '<tr class="h"><td></td><td colspan="7"><small>Nenhum pagamento registrado pelo app (o histórico da planilha está como "acertado").</small></td></tr>';
    const hist = s.receber.filter(c => c.pessoa === p.pessoa && !FA.ehEmprestimo(c) && FA.mIdx(c.mes) < FA.mIdx(m) && FA.statusDe(c, ix) === 'pago').sort((a, b) => b.mes.localeCompare(a.mes));
    extra += togg('hist', 'Histórico (meses já pagos ou acertados)', hist.length);
    if (ab('hist')) extra += hist.slice(0, 120).map(c => `<tr class="h"><td></td><td><span class="tag">${FA.mCurto(c.mes)}</span> ${esc(c.desc)}</td><td><span class="tag ${TIPO(c)[0]}">${TIPO(c)[1]}</span></td><td class="num">${brl(c.valor)}</td><td colspan="2"></td>
        <td><span class="chip pago">${c.quitado ? 'acertado' : 'pago'}</span></td><td class="num">${c.quitado ? `<button class="mini leve" data-act="toggleQuitado" data-id="${c.id}" title="Volta para em aberto: entra como atrasado">não pagou</button>` : ''}</td></tr>`).join('')
      + (hist.length > 120 ? `<tr class="h"><td></td><td colspan="7"><small>mostrando os 120 mais recentes de ${hist.length}</small></td></tr>` : '');
    return `<div class="qbox"><table class="tin"><thead><tr><th class="ck"></th><th>Item</th><th>Tipo</th><th class="num">Valor</th><th class="num">Pago</th><th class="num">Falta</th><th>Status</th><th></th></tr></thead>
      <tbody>${corpo}</tbody><tbody class="ext">${extra}</tbody>
      <tfoot><tr><th></th><th colspan="4">Falta pagar até ${FA.mCurto(m)}</th><th class="num neg">${brl(p.aPagar)}</th><th colspan="2"></th></tr></tfoot></table>${acoes}</div>`;
  };
  const abertosAte = (pessoa, ate, so) => { const s = S(), ix = FA.indices(s);
    return s.receber.filter(c => c.pessoa === pessoa && !FA.ehEmprestimo(c) && (so ? c.mes === so : FA.mIdx(c.mes) <= FA.mIdx(ate)) && c.valor - FA.pagoDe(c, ix) > 0.004)
      .map(c => ({ c, falta: FA.r2(c.valor - FA.pagoDe(c, ix)) })); };
  const registrar = (pessoa, its, obs) => { const v = FA.r2(its.reduce((a, x) => a + x.falta, 0)); if (!(v > 0)) return UI.toast('Nada em aberto');
    const dt = prompt(`${pessoa} pagou ${brl(v)}. Data do pagamento (dd/mm/aaaa):`, UI.dataBR(UI.hojeISO())); if (dt === null) return;
    const [d, mm, a] = dt.trim().split('/'), data = a && mm && d ? `${a.length === 2 ? '20' + a : a}-${mm.padStart(2, '0')}-${d.padStart(2, '0')}` : UI.hojeISO();
    FA.registrarPagamento(S(), { pessoa, valor: v, data, obs, ids: its.map(x => x.c.id) }); UI.commit(`Pagamento de ${brl(v)} de ${pessoa} registrado`); };
  ACT.pagouMes = d => registrar(d.p, abertosAte(d.p, d.m, d.m), `Pagou ${FA.mCurto(d.m)}`);
  ACT.pagouTudo = d => registrar(d.p, abertosAte(d.p, V.mes), `Pagou tudo até ${FA.mCurto(V.mes)}`);
  ACT.naoPagouMes = d => { const its = S().receber.filter(c => c.pessoa === d.p && c.mes === d.m && c.quitado && !FA.ehEmprestimo(c));
    for (const c of its) { c.quitado = false; c.obs = c.obs ? `${c.obs} · não pagou` : 'não pagou'; }
    UI.commit(`${FA.mCurto(d.m)} de ${d.p} voltou para em aberto (${its.length} item(ns))`); };
  ACT.copiarCobranca = d => { const txt = FA.textoCobranca(S(), d.p, V.mes);
    const fim = okk => okk ? UI.toast('Cobrança copiada. É só colar no WhatsApp.') : prompt('Copie o texto abaixo (Ctrl+C):', txt);
    if (navigator.clipboard && window.isSecureContext !== false) navigator.clipboard.writeText(txt).then(() => fim(true), () => fallback());
    else fallback();
    function fallback() { const ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select();
      let okk = false; try { okk = document.execCommand('copy'); } catch (e) {} ta.remove(); fim(okk); } };
  ACT.rfiltro = d => { V.rfiltro = d.k; UI.render(); };
  ACT.selItem = d => { if (d.p && V.pessoa !== d.p) { V.sel.clear(); V.pessoa = d.p; } V.sel.has(d.id) ? V.sel.delete(d.id) : V.sel.add(d.id); UI.render(); };
  ACT.limparSel = () => { V.sel.clear(); UI.render(); };
  ACT.toggleQuitado = d => { const c = S().receber.find(x => x.id === d.id); c.quitado = !c.quitado; UI.commit(c.quitado ? 'Marcado como acertado' : 'Desmarcado'); };
  ACT.desfazerPagamento = d => { if (!confirm('Desfazer este pagamento? Os itens voltam a ficar em aberto.')) return;
    S().pagamentos = S().pagamentos.filter(p => p.id !== d.id); FA.recalcularAlocacoes(S()); UI.commit('Pagamento desfeito'); };

  /* =================== RENDA E VR =================== */
  UI.vRenda = () => {
    const s = S(), m = V.mes, ano = m.slice(0, 4), meses = Array.from({ length: 12 }, (_, k) => `${ano}-${String(k + 1).padStart(2, '0')}`);
    const rs = s.rendas.filter(r => r.mes === m), rp = FA.rendasPrevistasDoMes(s, m), vr = FA.vrDoMes(s, m), cfg = s.config.vr;
    const totMes = FA.r2(rs.reduce((a, r) => a + r.valor, 0) + rp.reduce((a, R) => a + R.valor, 0));
    const nPrev = rs.filter(r => r.confirmada === false).length + rp.length;
    const totAno = meses.map(x => FA.resumoMes(s, x, 'minha').renda);
    const P = s.config.previdencia || { versoes: [] }, pv = FA.prevCalc(P, m), pm = FA.prevDoMes(s, m), cx = s.caixinhas.find(c => c.id === P.caixinha);
    const cardPrev = `<div class="card"><div class="linha entre"><h3 style="margin:0">Previdência (caixinha à parte)</h3><button class="mini prim" data-act="mudarPrev">Mudar a partir de um mês</button></div>
      ${P.ativo ? `<p style="font-size:13px;margin:8px 0">Em ${FA.mCurto(m)} entram <b>${brl(FA.r2(pm.voce + pm.empresa))}</b> na ${esc(cx ? cx.nome : 'caixinha')}: você ${brl(pm.voce)} (${pv.pctVoce || 0}%, descontado do salário) + empresa ${brl(pm.empresa)} (${pv.pctEmpresa || 0}%).
        Saldo na caixinha: <b>${cx ? brl(FA.saldoCaixinha(s, cx.id)) : '-'}</b>.</p>
      <table><tr><th>A partir de</th><th class="num">Salário base</th><th class="num">Você</th><th class="num">Empresa</th><th class="num">Total/mês</th></tr>
      ${(P.versoes || []).map(v => `<tr><td>${FA.mCurto(v.desde)}</td><td class="num">${brl(v.salarioBase)}</td><td class="num">${v.pctVoce}% · ${brl(v.salarioBase * v.pctVoce / 100)}</td>
        <td class="num">${v.pctEmpresa}% · ${brl(v.salarioBase * v.pctEmpresa / 100)}</td><td class="num"><b>${brl(FA.r2(v.salarioBase * v.pctVoce / 100) + FA.r2(v.salarioBase * v.pctEmpresa / 100))}</b></td></tr>`).join('')}</table>
      <p style="font-size:12px;color:var(--mut)">Entra sozinho todo fim de mês. Se for promovido ou mudar o % (ex.: 6%), clique em "Mudar a partir de um mês" e informe o novo salário base e o %. Os meses antes disso ficam como estão. Contrapartida da empresa: conferir no extrato da previdência.</p>`
      : '<p class="vazio">Previdência desligada (crie uma caixinha do tipo Previdência).</p>'}</div>`;
    const cardFixa = `<div class="card"><h3>Renda fixa todo mês</h3><p style="font-size:12px;color:var(--mut);margin:0 0 8px">Entra prevista sozinha a cada mês. Quando cair na conta, clique em "Confirmar" e ajuste o valor se veio diferente.</p>
      <table><tr><th>Ativa</th><th>Descrição</th><th>Dia</th><th class="num">Valor</th><th>Desde</th><th></th></tr>
      ${(s.recRendas || []).map(R => `<tr><td><input type="checkbox" data-act="toggleRecRenda" data-id="${R.id}" ${R.ativo ? 'checked' : ''}></td><td>${esc(R.desc)}</td><td>${R.dia || ''}</td>
        <td class="num">${brl(R.valor)}</td><td>${FA.mCurto(R.inicio)}</td><td class="num"><button class="mini" data-act="editarRecRenda" data-id="${R.id}">Mudar valor</button></td></tr>`).join('') || '<tr><td colspan="6" class="vazio">Nenhuma renda fixa.</td></tr>'}
      <tr><td></td><td><b>Total</b></td><td></td><td class="num"><b>${brl((s.recRendas || []).filter(R => R.ativo).reduce((a, R) => a + R.valor, 0))}</b></td><td></td><td></td></tr></table></div>`;
    return `<div class="linha entre mb"><h2>Renda e VR · ${FA.mNome(m)}</h2><div class="linha"><button class="prim" data-act="novo" data-t="renda">+ Renda</button><button data-act="novo" data-t="vr">+ VR</button></div></div>
      <div class="grid g2">
        <div class="card"><h3>Renda do mês: ${brl(totMes)}${nPrev ? ` <small class="tag prevt">${nPrev} prevista(s)</small>` : ''}</h3>
          <table><tr><th>Tipo</th><th>Descrição</th><th>Data</th><th class="num">Valor</th><th></th></tr>
          ${rs.map(r => `<tr class="${r.confirmada === false ? 'prev' : ''}"><td><span class="tag">${esc(r.tipo)}</span>${r.confirmada === false ? ' <span class="tag prevt">previsto</span>' : ''}</td><td>${esc(r.desc)}${r.obs ? ` <small style="color:var(--mut)">${esc(r.obs)}</small>` : ''}</td><td>${UI.dataBR(r.data)}</td><td class="num">${brl(r.valor)}</td>
            <td class="num">${r.confirmada === false ? `<button class="mini prim" data-act="confirmarRenda" data-id="${r.id}">Confirmar</button> ` : ''}<button class="mini" data-act="editarRenda" data-id="${r.id}">Editar</button></td></tr>`).join('')}
          ${rp.map(R => `<tr class="prev"><td><span class="tag">${esc(R.tipo)}</span> <span class="tag prevt">previsto</span></td><td>${esc(R.desc)}</td><td>${UI.dataBR(FA.diaDoMes(m, R.dia))}</td><td class="num">${brl(R.valor)}</td>
            <td class="num"><button class="mini prim" data-act="lancarRendaPrev" data-id="${R.id}">Confirmar</button></td></tr>`).join('')}
          ${rs.length + rp.length ? '' : '<tr><td colspan="5" class="vazio">Nenhuma renda neste mês.</td></tr>'}</table>
          <div class="linha mt"><button class="mini" data-act="copiarRenda">Copiar rendas do mês anterior</button></div></div>
        <div class="card"><h3>${vr.temVA ? 'VR + VA' : 'VR'}: saldo ${brl(vr.saldo)}</h3>
          <p style="margin:0 0 8px;color:var(--mut);font-size:13px">Crédito automático: ${cfg.ativo ? `${brl(cfg.valorMensal)} por mês desde ${FA.mCurto(cfg.inicio)}${+cfg.va ? ` (VR ${brl(cfg.valorMensal - cfg.va)} + VA ${brl(+cfg.va)})` : ''}` : 'desligado'} (ajuste em Configurações). Lançar os gastos é opcional.</p>
          ${(vr.temVA ? ['VR', 'VA'] : ['VR']).map(b => { const x = vr.temVA ? vr.por[b] : vr; return `${vr.temVA ? `<p style="font-size:13px;margin:6px 0 2px"><b>${b}</b>: sobra <b>${brl(x.saldo)}</b></p>` : ''}
          <div class="barra"><i style="width:${x.credito ? Math.min(100, x.gasto / x.credito * 100) : 0}%;background:${b === 'VA' ? '#16a34a' : '#d97706'}"></i></div>
          <p style="font-size:13px;margin-top:2px">Crédito ${brl(x.credito)} · gasto ${brl(x.gasto)}</p>`; }).join('')}
          ${(() => { const q = {}; vr.itens.filter(v => v.tipo === 'gasto' && v.quem).forEach(v => { q[v.quem] = (q[v.quem] || 0) + v.valor; });
            const t = Object.entries(q).map(([p, x]) => `${esc(p)} ${brl(FA.r2(x))}`).join(' · ');
            return t ? `<p style="font-size:12px;color:var(--mut);margin:4px 0 8px">Gasto por outras pessoas (sem cobrança): ${t}</p>` : ''; })()}
          <table><tr><th>Tipo</th><th>Descrição</th><th>Data</th><th class="num">Valor</th><th></th></tr>
          ${vr.itens.map(v => `<tr><td>${vr.temVA ? `<span class="tag">${v.bolso || 'VR'}</span> ` : ''}<span class="tag">${v.tipo === 'credito' ? 'crédito extra' : 'gasto'}</span></td><td>${esc(v.desc)}${v.quem ? ` <span class="tag prevt">${esc(v.quem)}</span>` : ''}</td><td>${UI.dataBR(v.data)}</td><td class="num">${brl(v.valor)}</td><td class="num"><button class="mini perigo" data-act="excluirVR" data-id="${v.id}">x</button></td></tr>`).join('') || '<tr><td colspan="5" class="vazio">Sem gastos de VR lançados.</td></tr>'}</table></div>
        ${cardFixa}${cardPrev}
      </div>
      <div class="card mt"><h3>Renda em ${ano}</h3><div class="chart-box" style="height:220px"><canvas id="chRenda"></canvas></div>
      <p style="font-size:13px">Total no ano (com previstas): <b>${brl(totAno.reduce((a, b) => a + b, 0))}</b></p></div>`;
  };
  UI.posRender.renda = () => {
    const s = S(), ano = V.mes.slice(0, 4), meses = Array.from({ length: 12 }, (_, k) => `${ano}-${String(k + 1).padStart(2, '0')}`);
    const tipos = [...new Set(s.rendas.map(r => r.tipo).concat((s.recRendas || []).map(R => R.tipo)))];
    UI.chart('chRenda', { type: 'bar', data: { labels: meses.map(FA.mCurto), datasets: tipos.map((t, i) => ({ label: t, backgroundColor: UI.CORES[i % 14],
      data: meses.map(x => FA.r2(s.rendas.filter(r => r.mes === x && r.tipo === t).reduce((a, r) => a + r.valor, 0) + FA.rendasPrevistasDoMes(s, x).filter(R => R.tipo === t).reduce((a, R) => a + R.valor, 0))) })) },
      options: { maintainAspectRatio: false, scales: { x: { stacked: true }, y: { stacked: true } } } });
  };
  const pedirValor = (txt, v) => { const r = prompt(txt, String(v).replace('.', ',')); if (r === null) return null;
    const x = r.trim(), n = parseFloat(x.includes(',') ? x.replace(/\./g, '').replace(',', '.') : x); if (!(n >= 0)) { alert('Valor inválido'); return null; } return FA.r2(n); };
  ACT.confirmarRenda = d => { const r = S().rendas.find(x => x.id === d.id), v = pedirValor(`Quanto caiu de ${r.desc} em ${FA.mNome(r.mes)}?`, r.valor); if (v === null) return;
    r.valor = v; r.confirmada = true; UI.commit('Renda confirmada'); };
  ACT.lancarRendaPrev = d => { const s = S(), R = s.recRendas.find(x => x.id === d.id), m = V.mes, v = pedirValor(`Quanto caiu de ${R.desc} em ${FA.mNome(m)}?`, R.valor); if (v === null) return;
    s.rendas.push({ id: FA.uid('R'), mes: m, data: FA.diaDoMes(m, R.dia), tipo: R.tipo, desc: R.desc, valor: v, confirmada: true, recId: R.id }); UI.commit('Renda confirmada'); };
  ACT.toggleRecRenda = d => { const R = S().recRendas.find(x => x.id === d.id); R.ativo = !R.ativo; UI.commit(R.ativo ? 'Renda fixa ligada' : 'Renda fixa desligada'); };
  ACT.editarRecRenda = d => { const R = S().recRendas.find(x => x.id === d.id);
    UI.abrirModal(`<h2>Mudar renda fixa · ${esc(R.desc)}</h2><div class="form"><label>Novo valor líquido<input id="rrValor" type="number" step="0.01" value="${R.valor}"></label>
      <label>Dia que cai<input id="rrDia" type="number" min="1" max="31" value="${R.dia || ''}"></label><label>A partir de<input id="rrDesde" type="month" value="${V.mes}"></label>
      <label class="full">Descrição<input id="rrDesc" value="${esc(R.desc)}"></label></div>
      <p style="font-size:12px;color:var(--mut)">Atualiza as rendas ainda não confirmadas desse mês em diante. As já confirmadas ficam como estão.</p>
      <input type="hidden" id="rrId" value="${R.id}"><div class="acoes"><button data-act="fecharModal">Cancelar</button><button class="prim" data-act="salvarRecRenda">Salvar</button></div>`); };
  ACT.salvarRecRenda = () => { const s = S(), $v = id => document.getElementById(id).value, R = s.recRendas.find(x => x.id === $v('rrId'));
    const v = FA.r2(parseFloat($v('rrValor')) || 0), desde = $v('rrDesde') || V.mes; if (!v) return alert('Informe o valor');
    Object.assign(R, { valor: v, dia: parseInt($v('rrDia')) || R.dia, desc: $v('rrDesc').trim() || R.desc });
    let n = 0; for (const r of s.rendas) if (r.recId === R.id && r.confirmada === false && FA.mIdx(r.mes) >= FA.mIdx(desde)) { r.valor = v; r.desc = R.desc; r.data = FA.diaDoMes(r.mes, R.dia); n++; }
    UI.fecharModal(); UI.commit(`Renda fixa atualizada${n ? ` (${n} mês(es) previstos ajustados)` : ''}`); };
  ACT.mudarPrev = () => { const s = S(), P = s.config.previdencia, v = FA.prevCalc(P, V.mes), ult = (P.versoes || []).slice(-1)[0] || {};
    UI.abrirModal(`<h2>Mudar previdência</h2><div class="form"><label>A partir de<input id="pvDesde" type="month" value="${FA.mAdd(FA.mHoje(), 1)}"></label>
      <label>Salário base (bruto)<input id="pvBase" type="number" step="0.01" value="${v.salarioBase || ult.salarioBase || ''}"></label>
      <label>% que você contribui<input id="pvVoce" type="number" step="0.5" value="${v.pctVoce || ult.pctVoce || 4}"></label>
      <label>% que a empresa coloca<input id="pvEmp" type="number" step="0.5" value="${v.pctEmpresa || ult.pctEmpresa || 4}"></label>
      <label class="ck"><input type="checkbox" id="pvAtivo" ${P.ativo ? 'checked' : ''}> Previdência ligada</label></div>
      <div class="preview" id="pvPrev">Ex.: promovido para salário 8.000 com 6%: você 480 + empresa 480 por mês.</div>
      <div class="acoes"><button data-act="fecharModal">Cancelar</button><button class="prim" data-act="salvarPrev">Salvar</button></div>`); };
  ACT.salvarPrev = () => { const s = S(), P = s.config.previdencia, $v = id => document.getElementById(id).value;
    const desde = $v('pvDesde'), dados = { salarioBase: FA.r2(parseFloat($v('pvBase')) || 0), pctVoce: parseFloat($v('pvVoce')) || 0, pctEmpresa: parseFloat($v('pvEmp')) || 0 };
    if (!desde || !dados.salarioBase) return alert('Informe o mês e o salário base');
    P.ativo = document.getElementById('pvAtivo').checked; const n = FA.mudarPrevidencia(s, desde, dados);
    UI.fecharModal(); UI.commit(`Previdência a partir de ${FA.mCurto(desde)}: ${brl(dados.salarioBase * (dados.pctVoce + dados.pctEmpresa) / 100)}/mês${n ? ` (${n} lançamento(s) ajustados)` : ''}`); };
  ACT.copiarRenda = () => { const s = S(), ant = FA.mAdd(V.mes, -1), rs = s.rendas.filter(r => r.mes === ant);
    if (!rs.length) return UI.toast('Mês anterior sem renda');
    let n = 0; for (const r of rs) { if (r.recId && (s.rendas.some(x => x.recId === r.recId && x.mes === V.mes) || FA.rendasPrevistasDoMes(s, V.mes).some(R => R.id === r.recId))) continue;
      const c = Object.assign({}, r, { id: FA.uid('R'), mes: V.mes, data: null, confirmada: true }); delete c.recId; s.rendas.push(c); n++; }
    if (!n) return UI.toast('As rendas fixas já estão neste mês; nada a copiar');
    UI.commit(`${n} renda(s) copiadas, ajuste os valores se mudou algo`); };
  ACT.excluirVR = d => { S().vr = S().vr.filter(v => v.id !== d.id); UI.commit('Removido'); };

  /* =================== CAIXINHAS =================== */
  UI.vCaixinhas = () => {
    const s = S(), hoje = UI.hojeISO(), tot = s.caixinhas.reduce((a, c) => a + FA.saldoCaixinha(s, c.id, hoje), 0);
    const livres = s.caixinhas.filter(c => c.tipo !== 'previdencia').reduce((a, c) => a + FA.saldoCaixinha(s, c.id, hoje), 0);
    return `<div class="linha entre mb"><h2>Caixinhas</h2><div class="linha"><span>Total guardado: <b>${brl(tot)}</b> (fora previdência: ${brl(livres)})</span>
      <button class="prim" data-act="novaCaixinha">+ Nova caixinha</button></div></div>
      <div class="grid g3">${s.caixinhas.map(c => { const sd = FA.saldoCaixinha(s, c.id, hoje), fut = FA.r2(FA.saldoCaixinha(s, c.id) - sd), pct = c.meta ? Math.min(100, sd / c.meta * 100) : 0;
        return `<div class="card cx-card" style="border-left-color:${esc(c.cor || '#4f46e5')}"><div class="linha entre"><h3 style="margin:0">${esc(c.nome)}</h3>${c.travada ? '<span class="tag" title="Caixinha de longo prazo / não mexer">não mexer</span>' : ''}</div>
          <div class="kpi"><div class="val">${brl(sd)}</div>${fut ? `<div class="sub" style="font-size:12px">${fut > 0 ? '+' : '−'} ${brl(Math.abs(fut))} previsto (ainda não caiu)</div>` : ''}<div class="sub">${c.meta ? `meta ${brl(c.meta)} · ${pct.toFixed(0)}%${c.prazo ? ` · até ${FA.mCurto(c.prazo)}` : ''}` : 'sem meta definida'}</div></div>
          ${c.meta ? `<div class="barra"><i style="width:${pct}%;background:${esc(c.cor || '#4f46e5')}"></i></div>` : ''}
          ${c.meta && c.prazo && sd < c.meta ? (() => { const n = FA.mIdx(c.prazo) - FA.mIdx(FA.mHoje()) + 1; return n > 0 ? `<div class="sub" style="font-size:12px;color:var(--mut);margin-top:6px">Faltam ${brl(c.meta - sd)}: ${brl((c.meta - sd) / n)}/mês por ${n} meses</div>` : ''; })() : ''}
          <div class="linha mt"><button class="mini prim" data-act="movCx" data-id="${c.id}" data-t="entrada">Entrada</button><button class="mini" data-act="movCx" data-id="${c.id}" data-t="saida">Saída</button>
          <button class="mini" data-act="movCx" data-id="${c.id}" data-t="transf">Transferir</button><button class="mini leve" data-act="histCx" data-id="${c.id}">Histórico</button><button class="mini leve" data-act="editarCaixinha" data-id="${c.id}">Editar</button></div></div>`; }).join('')}</div>
      <div class="card mt"><h3>Evolução do total guardado</h3><div class="chart-box"><canvas id="chCx"></canvas></div></div>
      <div class="card mt"><h3>Últimas movimentações</h3>${UI.tabMov(s.movCaixinhas.slice().sort((a, b) => (b.data || '').localeCompare(a.data || '')).slice(0, 15))}</div>`;
  };
  UI.tabMov = movs => {
    const s = S(), nome = Object.fromEntries(s.caixinhas.map(c => [c.id, c.nome]));
    return movs.length ? `<table><tr><th>Data</th><th>Caixinha</th><th>Tipo</th><th>Motivo</th><th class="num">Valor</th><th></th></tr>${movs.map(m => `<tr><td>${(m.data || '').split('-').reverse().join('/')}</td><td>${esc(nome[m.cx] || '?')}</td>
      <td><span class="chip ${m.tipo === 'entrada' ? 'pago' : 'pendente'}">${m.transf ? 'transferência ' : ''}${m.tipo}</span></td><td>${esc(m.motivo)}</td><td class="num ${m.tipo === 'entrada' ? 'pos' : 'neg'}">${m.tipo === 'entrada' ? '+' : '−'}${brl(m.valor)}</td>
      <td class="num"><button class="mini perigo" data-act="excluirMov" data-id="${m.id}">x</button></td></tr>`).join('')}</table>` : '<div class="vazio">Nenhuma movimentação ainda. Comece lançando o saldo atual de cada caixinha como uma entrada.</div>';
  };
  UI.posRender.caixinhas = () => {
    const s = S(); if (!s.movCaixinhas.length) return;
    const datas = s.movCaixinhas.map(m => m.data.slice(0, 7)).sort(), ini = datas[0], fim = FA.mHoje() > datas[datas.length - 1] ? FA.mHoje() : datas[datas.length - 1];
    const meses = []; for (let i = FA.mIdx(ini); i <= FA.mIdx(fim); i++) meses.push(FA.mStr(i));
    UI.chart('chCx', { type: 'line', data: { labels: meses.map(FA.mCurto), datasets: s.caixinhas.map(c => ({ label: c.nome, borderColor: c.cor, backgroundColor: c.cor + '55', fill: true,
      data: meses.map(m => FA.saldoCaixinha(s, c.id, m + '-31')) })) }, options: { maintainAspectRatio: false, scales: { y: { stacked: true } } } });
  };
  ACT.excluirMov = d => { const s = S(), m = s.movCaixinhas.find(x => x.id === d.id); if (!m) return;
    if (!confirm(m.transf ? 'Esta é uma transferência: as duas pontas (saída e entrada) serão excluídas. Continuar?' : 'Excluir esta movimentação?')) return;
    s.movCaixinhas = s.movCaixinhas.filter(x => x.id !== d.id && !(m.transf && x.transf === m.transf)); UI.commit('Movimentação excluída'); };
  ACT.histCx = d => { const s = S(), c = s.caixinhas.find(x => x.id === d.id);
    UI.abrirModal(`<h2>Histórico · ${esc(c.nome)}</h2>${UI.tabMov(s.movCaixinhas.filter(m => m.cx === d.id).sort((a, b) => (b.data || '').localeCompare(a.data || '')))}<div class="acoes"><button data-act="fecharModal">Fechar</button></div>`); };

  /* =================== PARCELAS =================== */
  UI.vParcelas = () => {
    const todas = FA.parceladasAtivas(S(), V.mes), f = V.parcP || '';
    const pess = {}; const addP = (n, mes, falta, qtd) => { const o = pess[n] = pess[n] || { n, mes: 0, falta: 0, qtd: 0 }; o.mes += mes; o.falta += falta; o.qtd += qtd; };
    for (const p of todas) { if ((p.minha || 0) > 0.004 || p.restanteMinha > 0.004) addP('Eu', p.nAtual ? p.minha || 0 : 0, p.restanteMinha, 1);
      const nomes = new Set([...(p.partes || []).map(x => x.pessoa), ...Object.keys(p.restantePorPessoa || {})]);
      for (const n of nomes) addP(n, p.nAtual ? (p.partes || []).filter(x => x.pessoa === n).reduce((a, x) => a + x.valor, 0) : 0, (p.restantePorPessoa || {})[n] || 0, 1); }
    const lp = Object.values(pess).sort((a, b) => (a.n === 'Eu' ? -1 : b.n === 'Eu' ? 1 : b.falta - a.falta));
    const passa = p => !f || (f === 'Eu' ? (p.minha || 0) > 0.004 || p.restanteMinha > 0.004 : (p.partes || []).some(x => x.pessoa === f) || ((p.restantePorPessoa || {})[f] || 0) > 0.004);
    const ps = todas.filter(passa);
    const sm = (a, fn) => FA.r2(a.reduce((x, p) => x + (fn(p) || 0), 0));
    const totV = sm(ps, p => p.nAtual ? p.valor : 0), totM = sm(ps, p => p.nAtual ? p.minha : 0), totO = sm(ps, p => p.nAtual ? (p.partes || []).reduce((a, x) => a + x.valor, 0) : 0);
    const restM = sm(ps, p => p.restanteMinha), restO = sm(ps, p => p.restanteOutros);
    const cardP = `<div class="card mb"><h3>Quem paga as parcelas</h3><p class="ajuda">Clique numa linha para ver só as parcelas daquela pessoa.</p>
      <table class="tq"><thead><tr><th>Pessoa</th><th class="num">Parcelas</th><th class="num">Em ${FA.mCurto(V.mes)}</th><th class="num minha">Falta até o fim</th></tr></thead><tbody>
      <tr class="clic ${!f ? 'sel' : ''}" data-act="parcP" data-p=""><td><b>Todas</b></td><td class="num">${todas.length}</td><td class="num">${brl(sm(todas, p => p.nAtual ? p.valor : 0))}</td><td class="num minha">${brl(sm(todas, p => p.restanteTotal))}</td></tr>
      ${lp.map(o => `<tr class="clic ${f === o.n ? 'sel' : ''}" data-act="parcP" data-p="${esc(o.n)}"><td>${o.n === 'Eu' ? '<b>Minha parte</b>' : esc(o.n)}</td><td class="num">${o.qtd}</td><td class="num">${brl(FA.r2(o.mes))}</td><td class="num minha">${brl(FA.r2(o.falta))}</td></tr>`).join('')}</tbody></table></div>`;
    const chips = p => (p.partes || []).length ? p.partes.map(x => `<span class="chip ${x.status === 'pago' ? 'pago' : ''}" data-act="irPessoa" data-p="${esc(x.pessoa)}">${esc(x.pessoa)} ${brl(x.valor)}</span>`).join(' ') : p.pagoPor && !(p.minha > 0.004) ? `<small style="color:var(--mut)">pago por ${esc(p.pagoPor)}</small>` : !(p.minha > 0.004) ? '<small style="color:var(--mut)">não é minha</small>' : '<small style="color:var(--mut)">só minha</small>';
    return `<div class="linha entre mb"><h2>Parcelas ativas a partir de ${FA.mNome(V.mes)}</h2><span>Minha parte neste mês: <b>${brl(totM)}</b> · ainda a pagar: <b>${brl(restM)}</b><br><small style="color:var(--mut)">Inclui parcelas marcadas como fixo (ex.: faculdade), que no Painel entram em "Fixo".</small></span></div>
      <div class="grid g2 mb" style="grid-template-columns:minmax(280px,380px) 1fr">${cardP}
      <div class="card"><h3>Quanto das parcelas é seu em cada mês (o alívio ao longo do tempo)</h3><div class="chart-box" style="height:230px"><canvas id="chParc"></canvas></div></div></div>
      <div class="card"><h3>${f ? (f === 'Eu' ? 'Parcelas com parte minha' : `Parcelas divididas com ${esc(f)}`) + ` <button class="mini leve" data-act="parcP" data-p="">ver todas</button>` : 'Todas as parcelas'}</h3>
      <div class="tab-wrap plan"><table><thead><tr><th>Compra</th><th>Conta</th><th>Parcela</th><th>Termina</th><th class="num">Valor parcela</th><th class="num minha">Minha</th><th>Dos outros</th><th class="num">Falta (minha)</th><th class="num">Falta (outros)</th><th></th></tr></thead><tbody>
      ${ps.map(p => `<tr><td>${esc(p.desc)}${p.fixo ? ' <span class="tag fixo">fixo</span>' : ''}</td><td>${esc(p.conta)}</td>
        <td>${p.nAtual ? `${p.nAtual}/${p.N}` : `começa ${FA.mCurto(p.comeca)}`}</td><td>${FA.mCurto(p.fim)}</td><td class="num">${brl(p.valor)}</td><td class="num minha ${(p.minha || 0) > 0.004 ? '' : 'zero'}">${brl(p.minha)}</td>
        <td>${chips(p)}</td><td class="num">${brl(p.restanteMinha)}</td><td class="num">${p.restanteOutros > 0.004 ? brl(p.restanteOutros) : '-'}</td>
        <td class="num"><button class="mini" data-act="verCompra" data-g="${p.grupo}">Detalhes</button></td></tr>`).join('') || '<tr><td colspan="10" class="vazio">Nenhuma parcela.</td></tr>'}
      </tbody><tfoot><tr><th colspan="4">Total ${f ? 'filtrado' : ''} (${ps.length})</th><th class="num">${brl(totV)}</th><th class="num minha">${brl(totM)}</th><th>outros ${brl(totO)}</th><th class="num">${brl(restM)}</th><th class="num">${brl(restO)}</th><th></th></tr></tfoot></table></div></div>`;
  };
  ACT.parcP = d => { V.parcP = d.p || ''; UI.render(); };
  UI.posRender.parcelas = () => {
    const pj = FA.projecao(S(), V.mes, 24);
    UI.chart('chParc', { type: 'bar', data: { labels: pj.map(p => FA.mCurto(p.mes)), datasets: [{ label: 'Parcelas (minha parte)', data: pj.map(p => p.parcelas), backgroundColor: '#db2777' }] },
      options: { maintainAspectRatio: false, plugins: { tooltip: { callbacks: { label: c => brl(c.raw) } } } } });
  };
  ACT.verCompra = d => {
    const s = S(), ix = FA.indices(s), ls = s.lancamentos.filter(L => L.grupo === d.g).sort((a, b) => a.mes.localeCompare(b.mes));
    UI.abrirModal(`<h2>${esc(ls[0].desc)}</h2><p>${esc(ls[0].conta)} · ${ls.length} parcela(s) registradas de ${ls[0].parc.N}</p>
      <div class="tab-wrap" style="max-height:50vh"><table><tr><th>Mês</th><th>Parcela</th><th class="num">Valor</th><th class="num">Minha</th><th>Devedores</th><th></th></tr>
      ${ls.map(L => `<tr><td>${FA.mCurto(L.mes)}</td><td>${L.parc.n}/${L.parc.N}</td><td class="num">${brl(L.valor)}</td><td class="num">${brl(FA.minhaParte(L, ix))}</td><td>${UI.chipsPartes(L, ix)}</td>
        <td class="num"><button class="mini" data-act="editarLanc" data-id="${L.id}">Editar</button></td></tr>`).join('')}</table></div>
      <div class="acoes"><button class="perigo" data-act="quitarCompra" data-g="${d.g}">Quitei antecipado (remover parcelas futuras)</button><button data-act="fecharModal">Fechar</button></div>`);
  };
  ACT.quitarCompra = d => {
    const s = S(), ids = s.lancamentos.filter(L => L.grupo === d.g && FA.mIdx(L.mes) > FA.mIdx(FA.mHoje())).map(L => L.id);
    if (!ids.length) return UI.toast('Não há parcelas depois do mês atual');
    const set = new Set(ids), recs = s.receber.filter(c => set.has(c.lancId));
    let manterRec = true;
    if (recs.length) manterRec = confirm(`Remover ${ids.length} parcela(s) depois de ${FA.mNome(FA.mHoje())}?\n\nHá ${recs.length} parcela(s) de devedores ligadas. OK = elas continuam a receber (quitar o cartão não quita a dívida deles). Cancelar = escolher depois.`);
    else if (!confirm(`Remover ${ids.length} parcela(s) depois de ${FA.mNome(FA.mHoje())}?`)) return;
    if (recs.length && !manterRec) { if (!confirm('Remover também as parcelas a receber dos devedores?')) return; }
    if (manterRec) for (const c of recs) { c.lancId = null; c.obs = `${c.obs ? c.obs + ' · ' : ''}compra quitada antecipado`; }
    FA.excluirLancamentos(s, ids); UI.fecharModal(); UI.commit(`${ids.length} parcela(s) removidas`);
  };

  /* =================== CONFIGURAÇÕES =================== */
  UI.htmlNuvem = () => { const N = FA.nuvem;
    const stN = { off: 'Não conectado. Os dados ficam só neste aparelho.', verificando: 'Conferindo a nuvem...', enviando: 'Enviando...', pendente: 'Tem mudança indo para a nuvem.',
      ok: 'Tudo salvo na nuvem.', offline: 'Sem internet agora. As mudanças vão quando a conexão voltar.', erro: 'Problema: ' + esc(N.msg) }[N.status] || '';
    const cardNuvem = N.ativa() ? `<p><b>Conectado.</b> ${stN}${N.status !== 'erro' && N.msg ? ' ' + esc(N.msg) : ''}</p>
        <p style="font-size:13px">Último envio ou conferência: <b>${N.ultimoOk ? new Date(N.ultimoOk).toLocaleString('pt-BR') : '—'}</b> · Este aparelho: <b>${esc(N.aparelho())}</b>${N.planilha ? ` · <a href="${esc(N.planilha)}" target="_blank" rel="noopener">Abrir a planilha</a>` : ''}</p>
        <div class="linha"><button class="prim" data-act="nuvemEnviar">Enviar agora</button><button data-act="nuvemSync">Conferir a nuvem</button><button data-act="nuvemBaixar">Baixar da nuvem (substitui este aparelho)</button><button class="leve" data-act="nuvemDesconectar">Desconectar</button></div>`
      : `<p>${stN} Para usar no celular e no PC com os mesmos dados, cole aqui o <b>link de conexão</b> que a planilha "Minhas Finanças - Nuvem" mostra (menu Minhas Finanças → Ver o link de novo). Ou simplesmente abra esse link neste aparelho.</p>
        <div class="linha"><input id="linkNuvem" placeholder="Cole o link de conexão aqui" style="flex:1;min-width:220px" autocomplete="off"><button class="prim" data-act="nuvemConectar">Conectar</button></div>`;
    return cardNuvem;
  };
  UI.vConfig = () => {
    const s = S();
    const pessoas = UI.pessoas(), res = FA.resumoPessoas(s, FA.mHoje());
    return `<h2>Configurações</h2>
      <div class="grid g2">
      <div class="card"><h3>Nuvem (Google Drive)</h3><div id="cardNuvem">${UI.htmlNuvem()}</div>
        <p style="font-size:12px;color:var(--mut)">O app salva primeiro neste aparelho (funciona sem internet) e manda para a planilha no seu Google Drive logo depois. A planilha guarda a base completa, uma cópia por dia e abas legíveis (resumo por mês, lançamentos, a receber...). Não edite as abas da planilha: elas são reescritas a cada envio.</p>
        <h3 class="mt">Backup e exportação</h3>
        <div class="linha"><button data-act="backup">Baixar backup (.json)</button><label class="linha"><button data-act="clicarImport">Restaurar backup</button><input type="file" id="impJson" accept=".json" hidden></label>
          <button data-act="exportar">Exportar Excel (.xlsx)</button></div>
        <p style="font-size:12px;color:var(--mut)">O Excel sai no formato de planilha mensal (uma aba por mês do ano selecionado), mais abas de quem me deve, empréstimos e lançamentos.</p>
        <p style="font-size:12px;color:var(--mut)">Última gravação: ${s.salvoEm ? new Date(s.salvoEm).toLocaleString('pt-BR') : '—'} · ${s.lancamentos.length} lançamentos · ${s.receber.length} itens a receber</p></div>
      <div class="card"><h3>Geral</h3><div class="form">
        <label>Meta de poupança (% da renda)<input type="number" step="0.5" value="${s.config.metaPoupancaPct}" data-cfg="metaPoupancaPct"></label>
        <label>VR por mês (crédito automático)<input type="number" step="0.01" value="${s.config.vr.valorMensal}" data-cfg="vr.valorMensal"></label>
        <label>VR a partir de<input type="month" value="${s.config.vr.inicio}" data-cfg="vr.inicio"></label>
        <label>Desse total, quanto é VA (mercado)<input type="number" step="0.01" value="${s.config.vr.va || 0}" data-cfg="vr.va"></label>
        <label class="ck"><input type="checkbox" ${s.config.vr.ativo ? 'checked' : ''} data-cfg="vr.ativo"> Crédito de VR automático ligado</label>
        <label class="full">Contas / cartões (separe por vírgula)<input value="${esc(s.config.contas.join(', '))}" data-cfg="contas"></label>
        <div class="full" style="grid-column:1/-1"><div style="font-size:12px;color:var(--mut);margin-bottom:4px">Quais são cartões de crédito? (no Painel viram uma fatura só para marcar como paga)</div>
          <div class="linha">${s.config.contas.map(c => `<label class="ck"><input type="checkbox" data-cartao="${esc(c)}" ${(s.config.cartoes || []).includes(c) ? 'checked' : ''}> ${esc(c)}</label>`).join('')}</div></div>
      </div><div class="acoes"><button class="prim" data-act="salvarCfg">Salvar configurações</button></div></div>
      <div class="card"><h3>Categorias</h3><p style="font-size:12px;color:var(--mut);margin:0 0 8px">Aparecem como lista para escolher ao lançar. Renomear ou excluir muda todos os lançamentos dessa categoria.</p>
        <div class="linha mb"><input id="novaCat" placeholder="Nova categoria"><button class="mini prim" data-act="addCat">Adicionar</button></div>
        <div class="tab-wrap" style="max-height:40vh"><table><tr><th>Categoria</th><th class="num">Lançamentos</th><th></th></tr>
        ${UI.categorias().map(c => `<tr><td>${esc(c)}</td><td class="num">${s.lancamentos.filter(L => L.cat === c).length}</td><td class="num"><button class="mini" data-act="renCat" data-c="${esc(c)}">Renomear</button> <button class="mini perigo" data-act="excCat" data-c="${esc(c)}">Excluir</button></td></tr>`).join('')}</table></div></div>
      <div class="card"><h3>Fixos que se repetem todo mês</h3><p style="font-size:12px;color:var(--mut)">Viram lançamento sozinhos a cada mês. Valor diferente só num mês (ex.: luz)? Use "Paguei" no Painel com o valor real. Mudou de vez (ex.: Netflix aumentou, uma pessoa saiu da divisão e entrou outra)? Clique em Editar e escolha a partir de quando vale. Desative quando cancelar.</p>
        <div class="tab-wrap" style="max-height:40vh"><table><tr><th>Ativo</th><th>Descrição</th><th>Conta</th><th class="num">Valor</th><th class="num minha">Minha</th><th>Desde</th><th></th></tr>
        ${s.recorrencias.map(R => `<tr><td><input type="checkbox" data-act="toggleRec" data-id="${R.id}" ${R.ativo ? 'checked' : ''}></td><td>${esc(R.desc)}${(R.partes || []).length ? ` <small>(${R.partes.map(p => esc(p.pessoa)).join(', ')})</small>` : ''}</td><td>${esc(R.conta)}</td>
          <td class="num">${brl(R.valor)}</td><td class="num minha">${brl(R.minha ?? 0)}</td><td>${FA.mCurto(R.inicio)}</td><td class="num"><button class="mini" data-act="editarRec" data-id="${R.id}">Editar</button></td></tr>`).join('')}</table></div>
        <div class="acoes"><button data-act="novaRec">+ Novo fixo</button></div>
        ${(s.recReceber || []).length ? `<h3 class="mt">A receber todo mês (avulsos)</h3><table><tr><th>Ativo</th><th>Pessoa</th><th>Descrição</th><th class="num">Valor</th><th>Desde</th><th></th></tr>
        ${s.recReceber.map(R => `<tr><td><input type="checkbox" data-act="toggleRec" data-id="${esc(R.id)}" ${R.ativo ? 'checked' : ''}></td><td>${esc(R.pessoa)}</td><td>${esc(R.desc)}</td><td class="num">${brl(R.valor)}</td><td>${FA.mCurto(R.inicio)}</td>
          <td class="num"><button class="mini perigo" data-act="excluirRecReceber" data-id="${esc(R.id)}">Excluir</button></td></tr>`).join('')}</table>` : ''}</div>
      <div class="card"><h3>Pessoas</h3><p style="font-size:12px;color:var(--mut)">Renomeie ou junte nomes repetidos (ex.: se "Ana" e "Ana Paula" forem a mesma pessoa, renomeie uma para a outra).</p>
        <div class="tab-wrap" style="max-height:40vh"><table><tr><th>Nome</th><th class="num">Itens</th><th class="num">Pendente hoje</th><th></th></tr>
        ${pessoas.map(p => `<tr><td>${esc(p)}</td><td class="num">${res[p] ? res[p].itens : 0}</td><td class="num">${brl(res[p] ? res[p].pendenteAteHoje : 0)}</td><td class="num"><button class="mini" data-act="renomearPessoa" data-p="${esc(p)}">Renomear / juntar</button></td></tr>`).join('')}</table></div></div>
      </div>`;
  };
  UI.posRender.config = () => { const i = document.getElementById('impJson'); i && i.addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return; try { const d = JSON.parse(await f.text()); if (!d.lancamentos) throw new Error('arquivo não é um backup do app');
      if (confirm('Substituir TODOS os dados atuais por este backup?')) UI.trocarEstado(d, 'Backup restaurado'); } catch (err) { alert('Não consegui ler: ' + err.message); } }); };
  ACT.clicarImport = () => document.getElementById('impJson').click();
  ACT.salvarCfg = () => { const s = S();
    document.querySelectorAll('[data-cfg]').forEach(el => { const k = el.dataset.cfg, v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? +el.value : el.value;
      if (k === 'contas') s.config[k] = v.split(',').map(x => x.trim()).filter(Boolean);
      else if (k.startsWith('vr.')) s.config.vr[k.slice(3)] = v; else s.config[k] = v; });
    const ck = document.querySelectorAll('[data-cartao]'); if (ck.length) s.config.cartoes = [...ck].filter(e => e.checked).map(e => e.dataset.cartao);
    UI.commit('Configurações salvas'); };
  ACT.addCat = () => { const el = document.getElementById('novaCat'), c = (el.value || '').trim(); if (!c) return UI.toast('Escreva o nome');
    const s = S(); if (s.config.categorias.some(x => x.toLowerCase() === c.toLowerCase())) return UI.toast('Já existe');
    s.config.categorias.push(c); s.config.categorias.sort((a, b) => a.localeCompare(b)); UI.commit(`Categoria "${c}" criada`); };
  ACT.renCat = d => { const novo = (prompt(`Novo nome para "${d.c}" (se já existir, junta as duas):`, d.c) || '').trim(); if (!novo || novo === d.c) return;
    FA.renomearCategoria(S(), d.c, novo); UI.commit(`"${d.c}" agora é "${novo}"`); };
  ACT.excCat = d => { const s = S(), n = s.lancamentos.filter(L => L.cat === d.c).length + s.recorrencias.filter(R => R.cat === d.c).length;
    if (!n) { if (!confirm(`Excluir a categoria "${d.c}"?`)) return; s.config.categorias = s.config.categorias.filter(c => c !== d.c); return UI.commit('Categoria excluída'); }
    const dest = (prompt(`"${d.c}" é usada em ${n} lançamento(s)/fixo(s). Mover para qual categoria?`, 'Outros') || '').trim(); if (!dest || dest === d.c) return;
    FA.renomearCategoria(s, d.c, dest); UI.commit(`"${d.c}" excluída, itens movidos para "${dest}"`); };
  ACT.toggleRec = d => { const R = S().recorrencias.find(x => x.id === d.id) || S().recReceber.find(x => x.id === d.id); R.ativo = !R.ativo;
    if (R.ativo) { const ant = FA.mAdd(FA.mHoje(), -1);
      if (R.ultimo && FA.mIdx(R.ultimo) < FA.mIdx(ant) && !confirm(`Ficou pausado desde ${FA.mNome(FA.mAdd(R.ultimo, 1))}. Lançar também os meses pausados? (Cancelar = só a partir de ${FA.mNome(FA.mHoje())})`)) R.ultimo = ant;
      if (!R.ultimo && R.inicio && FA.mIdx(R.inicio) < FA.mIdx(ant) && !confirm(`Começa em ${FA.mNome(R.inicio)}. Lançar os meses passados? (Cancelar = só a partir de ${FA.mNome(FA.mHoje())})`)) R.ultimo = ant; }
    UI.commit(R.ativo ? 'Fixo reativado' : 'Fixo desativado'); };
  ACT.excluirRecReceber = d => { if (!confirm('Parar de gerar este a receber mensal? Os itens já criados continuam.')) return;
    S().recReceber = S().recReceber.filter(r => r.id !== d.id); UI.commit('A receber mensal excluído'); };
  ACT.renomearPessoa = d => { const novo = prompt(`Novo nome para "${d.p}" (se já existir, os registros são juntados):`, d.p);
    if (!novo || novo.trim() === d.p) return; FA.renomearPessoa(S(), d.p, novo.trim()); UI.commit(`"${d.p}" agora é "${novo.trim()}"`); };
  ACT.nuvemConectar = async () => { const el = document.getElementById('linkNuvem'), c = FA.nuvem.lerLink(el && el.value);
    if (!c) return alert('Esse link não parece o link de conexão. Ele começa com o endereço do app e tem "#nuvem=" e "&codigo=" no meio. Copie de novo na planilha (menu Minhas Finanças → Ver o link de novo).');
    await FA.nuvem.conectar(c); UI.render(); UI.toast('Conectando à nuvem...'); };
  ACT.nuvemDesconectar = async () => { if (!confirm('Desconectar este aparelho da nuvem? Os dados continuam aqui e na planilha, mas param de sincronizar.')) return;
    await FA.nuvem.desconectar(); UI.render(); UI.toast('Desconectado da nuvem'); };
  ACT.nuvemEnviar = () => { FA.nuvem.enviarAgora(); UI.toast('Enviando...'); };
  ACT.nuvemBaixar = () => { if (!confirm('Trocar os dados deste aparelho pela versão da nuvem? O que não foi enviado daqui se perde (baixe um backup antes, se tiver dúvida).')) return;
    FA.nuvem.baixarDaNuvem(); };
  ACT.backup = () => FA.baixar(`financas-backup-${UI.hojeISO()}.json`, JSON.stringify(S(), null, 1));

})();
