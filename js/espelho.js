/* Espelho legível para a planilha do Google: monta as abas a partir do estado (lógica pura, sem DOM).
   A planilha é só leitura/backup; a base de verdade é o estado completo (estado-atual.json no Drive). */
(function (g) {
  const FA = g.FA, r2 = v => FA.r2(v);
  const hoje = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
  const porMes = (a, b) => (a.mes || '').localeCompare(b.mes || '') || (a.data || '').localeCompare(b.data || '');

  FA.espelho = s => {
    const ix = FA.indices(s), abas = [];
    const aba = (nome, cab, tipos, linhas) => abas.push({ nome, cab, tipos, linhas });

    /* meses com algum movimento */
    const ms = new Set();
    for (const L of s.lancamentos) if (L.mes) ms.add(L.mes);
    for (const r of s.rendas) if (r.mes) ms.add(r.mes);
    const meses = [...ms].sort();
    if (meses.length) { const ate = FA.mAdd(meses[meses.length - 1], 0); for (let m = meses[0]; FA.mIdx(m) <= FA.mIdx(ate); m = FA.mAdd(m, 1)) ms.add(m); }

    aba('Resumo por mês', ['Mês', 'Renda', 'Renda ainda prevista', 'Total das faturas e contas', 'Meu custo', 'Fixos', 'Parcelas', 'Variável', 'Guardado nas caixinhas', 'Sobra', 'A receber no mês', 'Já recebido'],
      ['mes', 'real', 'real', 'real', 'real', 'real', 'real', 'real', 'real', 'real', 'real', 'real'],
      [...ms].sort().map(m => {
        const R = FA.resumoMes(s, m, 'minha'), T = FA.resumoMes(s, m, 'total'), gcx = FA.guardadoNoMes(s, m);
        const meu = r2(R.total + R.previstoFixo);
        return [m, R.renda, R.rendaPrevista, r2(T.total + T.previstoFixo), meu, r2(R.porTipo.Fixo + R.previstoFixo), R.porTipo.Parcela, R.porTipo['Variável'],
          r2(gcx), r2(R.renda - meu - gcx), R.receber, R.receberPago];
      }));

    aba('Lançamentos', ['Mês da fatura', 'Data', 'Descrição', 'Categoria', 'Conta', 'Tipo', 'Parcela', 'Valor', 'Minha parte', 'Outras pessoas', 'Pago em', 'Observação'],
      ['mes', 'data', 'txt', 'txt', 'txt', 'txt', 'txt', 'real', 'real', 'txt', 'data', 'txt'],
      s.lancamentos.slice().sort((a, b) => (a.mes || '').localeCompare(b.mes || '') || (a.conta || '').localeCompare(b.conta || '') || (a.data || '').localeCompare(b.data || ''))
        .map(L => [L.mes, L.data || '', L.desc, L.cat || '', L.conta || '', FA.tipoDe(L), L.parc ? `${L.parc.n}/${L.parc.N}` : '', L.valor,
          FA.minhaParte(L, ix) ?? '', (ix.recPorLanc[L.id] || []).map(c => `${c.pessoa} ${String(r2(c.valor).toFixed(2)).replace('.', ',')}`).join('; '),
          L.pago || '', L.obs || '']));

    aba('A receber', ['Mês', 'Pessoa', 'Descrição', 'Valor', 'Já pago', 'Falta', 'Situação', 'Tipo', 'Observação'],
      ['mes', 'txt', 'txt', 'real', 'real', 'real', 'txt', 'txt', 'txt'],
      s.receber.slice().sort((a, b) => porMes(a, b) || (a.pessoa || '').localeCompare(b.pessoa || '')).map(c => {
        const p = FA.pagoDe(c, ix), st = FA.statusDe(c, ix);
        return [c.mes, c.pessoa, c.desc, c.valor, r2(p), r2(c.valor - p), st === 'pago' ? 'Pago' : st === 'parcial' ? 'Pago em parte' : 'Em aberto',
          FA.ehEmprestimo(c) ? 'Empréstimo' : '', c.obs || ''];
      }));

    aba('Pagamentos recebidos', ['Data', 'Pessoa', 'Valor', 'Observação'], ['data', 'txt', 'real', 'txt'],
      s.pagamentos.slice().sort((a, b) => (a.data || '').localeCompare(b.data || '')).map(p => [p.data || '', p.pessoa, p.valor, p.obs || '']));

    aba('Renda', ['Mês', 'Data', 'Tipo', 'Descrição', 'Valor', 'Situação', 'Observação'], ['mes', 'data', 'txt', 'txt', 'real', 'txt', 'txt'],
      s.rendas.slice().sort(porMes).map(r => [r.mes, r.data || '', r.tipo || '', r.desc || '', r.valor, r.confirmada === false ? 'Prevista' : 'Confirmada', r.obs || '']));

    const nomeCx = {}; for (const c of s.caixinhas) nomeCx[c.id] = c.nome;
    const movs = s.movCaixinhas.slice().sort((a, b) => (a.data || '').localeCompare(b.data || ''))
      .map(m => [m.data || '', nomeCx[m.cx] || m.cx, m.tipo === 'saida' ? 'Saída' : 'Entrada', r2(m.tipo === 'saida' ? -m.valor : m.valor), m.motivo || '']);
    const h = hoje();
    movs.push(['', '', '', '', ''], ['', 'SALDO HOJE', '', '', 'Meta']);
    for (const c of s.caixinhas) movs.push(['', c.nome, '', FA.saldoCaixinha(s, c.id, h), c.meta ? c.meta : '']);
    aba('Caixinhas', ['Data', 'Caixinha', 'Movimento', 'Valor', 'Motivo'], ['data', 'txt', 'txt', 'real', 'txt'], movs);

    aba('Fixos', ['Ativo', 'Descrição', 'Categoria', 'Conta', 'Valor', 'Minha parte', 'Desde', 'Até', 'Dividido com'],
      ['txt', 'txt', 'txt', 'txt', 'real', 'real', 'mes', 'mes', 'txt'],
      s.recorrencias.map(R => [R.ativo ? 'Sim' : 'Não', R.desc, R.cat || '', R.conta || '', R.valor, R.minha ?? '', R.inicio || '', R.fim || '',
        (R.partes || []).map(p => `${p.pessoa} ${String(r2(p.valor).toFixed(2)).replace('.', ',')}`).join('; ')]));

    aba('VR e VA', ['Mês', 'Data', 'Bolso', 'Descrição', 'Valor', 'Quem gastou'], ['mes', 'data', 'txt', 'txt', 'real', 'txt'],
      (s.vr || []).slice().sort(porMes).map(v => [v.mes, v.data || '', v.bolso || 'VR', v.desc || '', v.valor, v.quem || '']));

    return abas;
  };
})(typeof window !== 'undefined' ? window : globalThis);
