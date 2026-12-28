/* Aba "Planilha" (leitura no formato da planilha 2026) e exportação para Excel no mesmo formato. */
(function () {
  const FA = window.FA, UI = FA.UI, ACT = UI.ACT, V = UI.v, esc = UI.esc, brl = UI.brl, r2 = FA.r2;
  const S = () => UI.S();

  /* Linhas de um mês do jeito da planilha: Despesas (A–J) e Renda / a receber (L–T). */
  UI.linhasPlanilha = (s, m) => {
    const ix = FA.indices(s), desp = [], renda = [];
    const ls = s.lancamentos.filter(L => L.mes === m).sort((a, b) => (b.fixo - a.fixo) || (a.conta || '').localeCompare(b.conta || '') || a.desc.localeCompare(b.desc));
    for (const L of ls) { const ps = ix.recPorLanc[L.id] || [];
      desp.push({ id: L.id, data: L.data, valor: L.valor, desc: L.desc, cat: L.cat || '', conta: L.conta || '', parc: L.parc ? `${L.parc.n}/${L.parc.N}` : '', N: L.parc ? L.parc.N : null,
        total: L.parc ? r2(L.valor * L.parc.N) : null, minha: FA.minhaParte(L, ix) ?? 0, devedor: ps.length ? 'Sim' : 'Não', fixo: L.fixo ? 'Fixo' : 'Não', pagoPor: L.pagoPor || '' }); }
    const prevs = FA.previstasDoMes(s, m);
    for (const R of prevs) desp.push({ previsto: true, data: null, valor: R.valor, desc: R.desc, cat: R.cat || '', conta: R.conta || '', parc: '', N: null, total: null,
      minha: R.minha ?? 0, devedor: (R.partes || []).length ? 'Sim' : 'Não', fixo: 'Fixo', pagoPor: '' });
    /* Organização: por forma de pagamento (Débito, depois os cartões, depois o resto); dentro de cada uma, fixos, variáveis e as parcelas no fim. */
    const cart = [...(s.config.cartoes || [])].sort((a, b) => a.localeCompare(b, 'pt'));
    const ordC = c => c === 'Débito' ? 0 : cart.includes(c) ? 1 + cart.indexOf(c) : c ? 100 : 200;
    for (const d of desp) d.tipoC = d.parc ? 'Parcela' : d.fixo === 'Fixo' ? 'Fixo' : 'Variável';
    const ordT = { Fixo: 0, 'Variável': 1, Parcela: 2 };
    desp.sort((a, b) => ordC(a.conta) - ordC(b.conta) || (a.conta || '').localeCompare(b.conta || '', 'pt') || ordT[a.tipoC] - ordT[b.tipoC]
      || (a.tipoC === 'Variável' ? (a.data || '9').localeCompare(b.data || '9') : 0) || a.desc.localeCompare(b.desc, 'pt'));
    const catRenda = t => ['Salário', 'Adiantamento'].includes(t) ? 'Salário' : t;
    for (const r of s.rendas.filter(r => r.mes === m).sort((a, b) => (a.data || '').localeCompare(b.data || '')))
      renda.push({ id: r.id, tipo: 'renda', data: r.data, valor: r.valor, desc: r.desc || r.tipo, cat: catRenda(r.tipo), devedor: 'Empresa', parc: '', N: null, total: null,
        status: r.confirmada === false ? 'Devendo' : 'Pago', previsto: r.confirmada === false, fixo: r.recId ? 'Fixo' : 'Não' });
    for (const R of FA.rendasPrevistasDoMes(s, m)) renda.push({ tipo: 'renda', data: FA.diaDoMes(m, R.dia), valor: R.valor, desc: R.desc, cat: catRenda(R.tipo), devedor: 'Empresa',
      parc: '', N: null, total: null, status: 'Devendo', previsto: true, fixo: 'Fixo' });
    const comNome = (d, p) => d.toLowerCase().includes(p.toLowerCase()) ? d : `${d} ${p}`;
    for (const c of s.receber.filter(c => c.mes === m && !FA.ehEmprestimo(c)).sort((a, b) => a.pessoa.localeCompare(b.pessoa) || a.desc.localeCompare(b.desc))) {
      const st = FA.statusDe(c, ix);
      renda.push({ id: c.id, tipo: 'receber', data: null, valor: c.valor, desc: comNome(c.desc, c.pessoa), cat: c.cat || '', devedor: c.pessoa, parc: c.parc ? `${c.parc.n}/${c.parc.N}` : '',
        N: c.parc ? c.parc.N : null, total: c.parc ? r2(c.valor * c.parc.N) : null, status: st === 'pago' ? 'Pago' : 'Devendo', pagoParcial: st === 'parcial' ? FA.pagoDe(c, ix) : 0, fixo: c.fixo ? 'Fixo' : 'Não' });
    }
    for (const R of prevs) for (const p of R.partes || []) renda.push({ tipo: 'receber', previsto: true, data: null, valor: p.valor, desc: comNome(p.desc || R.desc, p.pessoa), cat: R.cat || '',
      devedor: p.pessoa, parc: '', N: null, total: null, status: 'Devendo', fixo: 'Fixo' });
    const soma = (a, k) => r2(a.reduce((x, d) => x + (d[k] || 0), 0)), prev = FA.prevDoMes(s, m);
    const res = { renda: soma(renda, 'valor'), salario: soma(renda.filter(d => d.tipo === 'renda'), 'valor'), despesas: soma(desp, 'valor'), minha: soma(desp, 'minha'),
      economia: r2(FA.guardadoNoMes(s, m) + prev.voce), vr: FA.vrDoMes(s, m).saldo };
    res.saldo = r2(res.renda - res.despesas);
    return { desp, renda, res };
  };

  UI.vPlanilha = () => {
    const m = V.mes, P = UI.linhasPlanilha(S(), m), r = P.res;
    const vazio = n => `<tr><td colspan="${n}" class="vazio">Nada neste mês.</td></tr>`;
    const st = d => `<span class="chip ${d.status === 'Pago' ? 'pago' : d.pagoParcial ? 'parcial' : 'pendente'}">${d.status}${d.pagoParcial ? ` (pagou ${brl(d.pagoParcial)})` : ''}</span>`;
    const resumo = `<div class="grid g4 mb">${UI.kpi('Renda', brl(r.renda), 'salário + o que te pagam (soma da coluna Valor da Renda)')}${UI.kpi('Despesas', brl(r.despesas), 'valor cheio das faturas (soma da coluna Valor)')}
      ${UI.kpi('Renda − Despesas', brl(r.saldo), 'o mesmo cálculo da planilha', r.saldo >= 0 ? 'pos' : 'neg')}
      ${UI.kpi('Minha parte das despesas', brl(r.minha), `${UI.pctDe(r.minha, r.salario)} do salário de ${brl(r.salario)}`, '', 'destaque')}
      ${UI.kpi('Economia do mês', brl(r.economia), 'caixinhas + PGBL')}${UI.kpi('VR', brl(r.vr), 'saldo do mês')}</div>`;
    const desp = `<div class="card mb"><h3>Despesas <small style="font-weight:400;color:var(--mut);font-size:12px">por forma de pagamento: fixos, depois variáveis, parcelas no fim</small></h3><div class="tab-wrap plan"><table><thead><tr><th>Data</th><th class="num">Valor</th><th>Descrição</th><th>Categoria</th><th>Forma de pagamento</th><th>Parcelas</th><th class="num">Valor Total</th><th class="num minha">Minha parte</th><th>Tem devedor?</th><th>Fixo</th></tr></thead><tbody>
      ${P.desp.map((d, i) => { const ant = P.desp[i - 1], nova = !ant || ant.conta !== d.conta, novoT = nova || ant.tipoC !== d.tipoC;
        const doC = P.desp.filter(x => x.conta === d.conta), doT = doC.filter(x => x.tipoC === d.tipoC), sm = (a, k) => r2(a.reduce((x, y) => x + (y[k] || 0), 0));
        const ehCart = (S().config.cartoes || []).includes(d.conta);
        return `${nova ? `<tr class="pl-conta"><td colspan="10"><b>${esc(d.conta || 'Sem forma de pagamento')}</b>${ehCart ? ' <small>cartão</small>' : ''}<span>${doC.length} item(ns) · valor <b>${brl(sm(doC, 'valor'))}</b> · minha parte <b>${brl(sm(doC, 'minha'))}</b></span></td></tr>` : ''}
        ${novoT ? `<tr class="pl-tipo"><td colspan="10">${{ Fixo: 'Fixos', 'Variável': 'Variáveis', Parcela: 'Parcelas' }[d.tipoC]}<span>valor ${brl(sm(doT, 'valor'))} · minha ${brl(sm(doT, 'minha'))}</span></td></tr>` : ''}
        <tr class="${d.previsto ? 'prev' : 'clic'}" ${d.id ? `data-act="editarLanc" data-id="${d.id}"` : ''}><td>${UI.dataBR(d.data)}</td><td class="num">${brl(d.valor)}</td>
        <td>${esc(d.desc)}${d.previsto ? ' <small>(previsto)</small>' : ''}${d.pagoPor ? ` <span class="tag pai">pago por ${esc(d.pagoPor)}</span>` : ''}</td><td>${esc(d.cat)}</td><td>${esc(d.conta)}</td><td>${d.parc}</td>
        <td class="num">${d.total ? brl(d.total) : ''}</td><td class="num minha">${brl(d.minha)}</td><td>${d.devedor}</td><td>${d.fixo}</td></tr>`; }).join('') || vazio(10)}
      </tbody><tfoot><tr><th>Total</th><th class="num">${brl(r.despesas)}</th><th colspan="5"></th><th class="num minha">${brl(r.minha)}</th><th colspan="2"></th></tr></tfoot></table></div></div>`;
    const pess = [...new Set(P.renda.filter(d => d.tipo === 'receber').map(d => d.devedor))].sort((a, b) => a.localeCompare(b, 'pt'));
    const fp = pess.includes(V.plP) ? V.plP : '', linR = fp ? P.renda.filter(d => d.devedor === fp) : P.renda;
    const totR = r2(linR.reduce((a, d) => a + (d.valor || 0), 0)), pagoR = r2(linR.filter(d => d.status === 'Pago').reduce((a, d) => a + (d.valor || 0), 0) + linR.filter(d => d.status !== 'Pago').reduce((a, d) => a + (d.pagoParcial || 0), 0));
    const selP = `<label class="linha" style="gap:6px;font-size:13px">Devedor <select onchange="FA.UI.ACT.plP({p:this.value})"><option value="">Todos</option>${pess.map(p => `<option ${p === fp ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>`;
    const subP = fp ? `<div class="linha" style="gap:16px;font-size:13px;margin:4px 0 8px"><span>Total de ${esc(fp)} no mês: <b>${brl(totR)}</b></span><span>Pago: <b>${brl(pagoR)}</b></span><span>Devendo: <b>${brl(r2(totR - pagoR))}</b></span><button data-act="irPessoa" data-p="${esc(fp)}">Ver detalhe de ${esc(fp)}</button></div>` : '';
    const ren = `<div class="card mb"><div class="linha entre"><h3>Renda</h3>${selP}</div>${subP}<div class="tab-wrap plan"><table><thead><tr><th>Data</th><th class="num">Valor</th><th>Descrição</th><th>Categoria</th><th>Devedor</th><th>Parcela</th><th class="num">Valor Total</th><th>Status</th><th>Fixo</th></tr></thead><tbody>
      ${linR.map(d => `<tr class="${d.previsto && !d.id ? 'prev' : 'clic'}" ${d.id ? `data-act="${d.tipo === 'renda' ? 'editarRenda' : 'editarReceber'}" data-id="${d.id}"` : ''}><td>${UI.dataBR(d.data)}</td><td class="num">${brl(d.valor)}</td>
        <td>${esc(d.desc)}${d.previsto && d.tipo === 'renda' ? ' <small>(previsto)</small>' : ''}</td><td>${esc(d.cat)}</td><td>${esc(d.devedor)}</td><td>${d.parc}</td><td class="num">${d.total ? brl(d.total) : ''}</td><td>${st(d)}</td><td>${d.fixo}</td></tr>`).join('') || vazio(9)}
      </tbody><tfoot><tr><th>Total</th><th class="num">${brl(fp ? totR : r.renda)}</th><th colspan="7"></th></tr></tfoot></table></div></div>`;
    return `<div class="linha entre mb"><h2>Planilha · ${FA.mNome(m)}</h2><button data-act="exportar">Exportar ${m.slice(0, 4)} para Excel</button></div>
      <p style="color:var(--mut);font-size:13px;margin-top:-8px">Mesma organização da sua planilha 2026, só para leitura rápida. Clique numa linha para editar. Empréstimos ficam fora daqui (veja em A receber).</p>${resumo}${desp}${ren}`;
  };

  /* ---------- exportação ---------- */
  const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const FMT = '[$R$ -416]#,##0.00';
  const serial = iso => { const [a, b, c] = iso.split('-').map(Number); return (Date.UTC(a, b - 1, c) - Date.UTC(1899, 11, 30)) / 864e5; };
  UI.folhaMes = (s, m) => {
    const P = UI.linhasPlanilha(s, m), r = P.res, ws = {};
    const put = (a, v, o = {}) => { if ((v === null || v === undefined || v === '') && !o.f) return;
      const c = typeof v === 'number' ? { t: 'n', v } : { t: 's', v: String(v ?? '') }; if (o.z) c.z = o.z; if (o.f) c.f = o.f; ws[a] = c; };
    put('A1', 'Resumo'); put('K2', r.saldo, { z: FMT, f: 'A7-C7' }); put('K5', 'Economia do mês'); put('A6', 'Renda'); put('C6', 'Despesas');
    put('A7', r.renda, { z: FMT, f: 'SUM(M15:M997)' }); put('C7', r.despesas, { z: FMT, f: 'SUM(B15:B997)' }); put('K7', r.economia, { z: FMT });
    put('A10', 'Minha parte'); put('A11', r.minha, { z: FMT, f: 'SUM(H15:H997)' }); put('K10', 'VR'); put('K11', r.vr, { z: FMT });
    put('A12', 'Despesas'); put('L12', 'Renda');
    ['Data', 'Valor', 'Descrição', 'Categoria', 'Forma de pagamento', 'Parcelas', 'Valor Total', 'Minha parte', 'Tem devedor?', 'Fixo'].forEach((h, i) => put(XLSX.utils.encode_cell({ r: 13, c: i }), h));
    ['Data', 'Valor', 'Descrição', 'Categoria', 'Devedor', 'Parcela', 'Valor Total', 'Status', 'Fixo'].forEach((h, i) => put(XLSX.utils.encode_cell({ r: 13, c: 11 + i }), h));
    P.desp.forEach((d, i) => { const n = 15 + i;
      if (d.data) put(`A${n}`, serial(d.data), { z: 'dd/mm/yyyy' }); put(`B${n}`, d.valor, { z: FMT }); put(`C${n}`, d.desc + (d.previsto ? ' (previsto)' : '') + (d.pagoPor ? ` (pago por ${d.pagoPor})` : ''));
      put(`D${n}`, d.cat); put(`E${n}`, d.conta); put(`F${n}`, d.parc); if (d.N) put(`G${n}`, d.total, { z: FMT, f: `B${n}*${d.N}` });
      put(`H${n}`, d.minha, { z: FMT }); put(`I${n}`, d.devedor); put(`J${n}`, d.fixo); });
    P.renda.forEach((d, i) => { const n = 15 + i;
      if (d.data) put(`L${n}`, serial(d.data), { z: 'dd/mm/yyyy' }); put(`M${n}`, d.valor, { z: FMT }); put(`N${n}`, d.desc); put(`O${n}`, d.cat); put(`P${n}`, d.devedor);
      put(`Q${n}`, d.parc); if (d.N) put(`R${n}`, d.total, { z: FMT, f: `M${n}*${d.N}` }); put(`S${n}`, d.status); put(`T${n}`, d.fixo); });
    ws['!ref'] = `A1:T${14 + Math.max(1, P.desp.length, P.renda.length)}`;
    ws['!merges'] = ['A1:C3', 'K2:N4', 'A6:B6', 'A7:B8', 'C7:C8', 'K5:N5', 'K7:N9', 'A10:B10', 'A11:B11', 'K10:N10', 'K11:N11', 'A12:K13', 'L12:P13'].map(x => XLSX.utils.decode_range(x));
    ws['!cols'] = [11, 12, 23.13, 14.75, 19.38, 9, 12, 12, 12, 7, 20.25, 11, 12, 15.25, 12.63, 12, 9, 12, 10, 7].map(w => ({ wch: w }));
    return ws;
  };
  const tabela = (linhas, cols) => { const ws = XLSX.utils.json_to_sheet(linhas.length ? linhas : [{ '': 'vazio' }]);
    if (cols) ws['!cols'] = cols.map(w => ({ wch: w })); return ws; };

  ACT.plP = d => { V.plP = d.p || ''; UI.render(); };
  ACT.exportar = () => {
    if (!window.XLSX) return alert('Biblioteca de exportação não carregou');
    const s = S(), ano = V.mes.slice(0, 4), wb = XLSX.utils.book_new(), ix = FA.indices(s), lancById = Object.fromEntries(s.lancamentos.map(L => [L.id, L]));
    MESES.forEach((nome, k) => XLSX.utils.book_append_sheet(wb, UI.folhaMes(s, `${ano}-${String(k + 1).padStart(2, '0')}`), nome));
    const q = FA.quemMeDeve(s, V.mes);
    XLSX.utils.book_append_sheet(wb, tabela(q.map(p => ({ Pessoa: p.pessoa, [`Conta de ${FA.mCurto(V.mes)}`]: p.doMes, 'Já pagou': p.pagoMes, Atrasado: p.atrasado, 'Falta pagar': p.aPagar,
      'Saldo adiantado': p.saldo, [`Previsto ${FA.mCurto(FA.mAdd(V.mes, 1))}`]: p.proxAPagar, 'Empréstimo em aberto': p.emprestimo })), [16, 14, 12, 12, 13, 15, 15, 19]), 'Quem me deve');
    XLSX.utils.book_append_sheet(wb, tabela(s.receber.filter(FA.ehEmprestimo).map(c => { const pg = FA.pagoDe(c, ix);
      return { Pessoa: c.pessoa, Descricao: c.desc, Desde: c.mes, Emprestado: c.valor, Devolvido: pg, Falta: r2(c.valor - pg), Obs: c.obs || '' }; }), [14, 18, 10, 12, 12, 12, 40]), 'Empréstimos');
    XLSX.utils.book_append_sheet(wb, tabela(s.lancamentos.slice().sort((a, b) => a.mes.localeCompare(b.mes)).map(L => ({ Mes: L.mes, Data: L.data || '', Descricao: L.desc, Categoria: L.cat, Conta: L.conta,
      Tipo: FA.tipoDe(L), Parcela: L.parc ? `${L.parc.n}/${L.parc.N}` : '', Valor: L.valor, MinhaParte: FA.minhaParte(L, ix) ?? '', PagoPor: L.pagoPor || '', PagoEm: L.pago || '',
      Devedores: (ix.recPorLanc[L.id] || []).map(c => `${c.pessoa} ${c.valor}`).join('; '), Obs: L.obs || '' })), [9, 11, 28, 14, 13, 9, 8, 10, 11, 9, 11, 40, 30]), 'Lançamentos (tudo)');
    XLSX.utils.book_append_sheet(wb, tabela(s.receber.slice().sort((a, b) => a.mes.localeCompare(b.mes)).map(c => ({ Mes: c.mes, Pessoa: c.pessoa, Descricao: c.desc, Tipo: FA.ehEmprestimo(c) ? 'empréstimo' : '',
      Parcela: c.parc ? `${c.parc.n}/${c.parc.N}` : '', Valor: c.valor, Pago: FA.pagoDe(c, ix), Status: FA.statusDe(c, ix), Despesa: c.lancId && lancById[c.lancId] ? lancById[c.lancId].desc : 'avulso', Obs: c.obs || '' })),
      [9, 12, 26, 11, 8, 10, 10, 9, 26, 40]), 'A receber (tudo)');
    XLSX.utils.book_append_sheet(wb, tabela(s.pagamentos.map(p => ({ Data: p.data, Pessoa: p.pessoa, Valor: p.valor, Alocado: r2((p.aloc || []).reduce((a, x) => a + x.valor, 0)), Obs: p.obs || '' })), [11, 12, 10, 10, 50]), 'Pagamentos');
    const nomeCx = Object.fromEntries(s.caixinhas.map(c => [c.id, c.nome]));
    XLSX.utils.book_append_sheet(wb, tabela(s.movCaixinhas.slice().sort((a, b) => (a.data || '').localeCompare(b.data || '')).map(m => ({ Data: m.data, Caixinha: nomeCx[m.cx], Tipo: m.tipo, Valor: m.valor, Motivo: m.motivo || '',
      Saldo: '' })).map((x, i, arr) => x), [11, 22, 9, 10, 50]), 'Caixinhas');
    XLSX.writeFile(wb, `Planejamento Financeiro ${ano} (app ${UI.hojeISO()}).xlsx`); UI.toast('Excel gerado na pasta Downloads');
  };
})();
