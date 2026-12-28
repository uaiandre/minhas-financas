/* Formulários (modais): lançar, editar, pagamentos, caixinhas, fixos. */
(function () {
  const FA = window.FA, UI = FA.UI, ACT = UI.ACT, V = UI.v, esc = UI.esc, brl = UI.brl;
  const S = () => UI.S();
  const $ = s => document.querySelector(s), val = id => ($('#' + id) || {}).value, num = id => parseFloat(String(val(id) || '').replace(',', '.')) || 0;
  const dl = () => `<datalist id="dlP">${UI.pessoas().map(p => `<option value="${esc(p)}">`).join('')}</datalist>
    <datalist id="dlC">${UI.categorias().map(p => `<option value="${esc(p)}">`).join('')}</datalist><datalist id="dlK">${UI.contas().map(p => `<option value="${esc(p)}">`).join('')}</datalist>`;
  UI.catSelect = (id, cur) => { const cs = UI.categorias(); if (cur && !cs.includes(cur)) cs.push(cur);
    return `<select id="${id}" onchange="FA.UI.novaCatSel(this)"><option value="">(escolha)</option>${cs.map(c => `<option value="${esc(c)}" ${c === cur ? 'selected' : ''}>${esc(c)}</option>`).join('')}<option value="__nova">+ Nova categoria...</option></select>`; };
  UI.novaCatSel = el => { if (el.value !== '__nova') return; const c = (prompt('Nome da nova categoria:') || '').trim(); if (!c) { el.value = ''; return; }
    const s = S(); if (!s.config.categorias.includes(c)) { s.config.categorias.push(c); s.config.categorias.sort((a, b) => a.localeCompare(b)); }
    const o = document.createElement('option'); o.value = c; o.textContent = c; el.insertBefore(o, el.lastElementChild); el.value = c; };
  const TABS = [['despesa', 'Despesa'], ['renda', 'Renda'], ['vr', 'VR'], ['pagamento', 'Pagamento recebido'], ['caixinha', 'Caixinha'], ['receber', 'A receber avulso']];
  const tabs = t => `<div class="tabs-m">${TABS.map(([k, n]) => `<button class="${k === t ? 'on' : ''}" data-act="novo" data-t="${k}">${n}</button>`).join('')}</div>`;
  const rodape = (salvar, extra = '') => `<div class="acoes">${extra}<button data-act="fecharModal">Cancelar</button><button class="prim" data-act="${salvar}">Salvar</button></div>`;
  const parteRow = (p = {}, man) => `<div class="pl"><input placeholder="Nome da pessoa" list="dlP" class="pp" value="${esc(p.pessoa || '')}" data-rid="${p.id || ''}">
    <input placeholder="Parte (R$ ou %)" class="pv" value="${p.valor ?? ''}" ${man ? 'data-man="1"' : ''} oninput="if(this.value.trim())this.dataset.man=1;else delete this.dataset.man"><input placeholder="Já pagou agora (R$)" class="pa" ${p.id ? 'disabled title="Para registrar pagamento use a aba A receber"' : ''}>
    <button class="mini perigo" data-act="rmParte" type="button">x</button></div>`;
  ACT.addParte = () => { $('#partes').insertAdjacentHTML('beforeend', parteRow()); atualizarDesp(); const i = [...document.querySelectorAll('#partes .pp')].pop(); if (i) i.focus(); };
  /* "De quem é esse gasto?": meu (tudo meu) / outro (100% de outra(s) pessoa(s)) / div (eu + pessoas).
     Sem o seletor (form de fixo), tudo funciona como antes. */
  const QUEM = [['meu', 'Só meu'], ['outro', 'De outra pessoa'], ['div', 'Dividido']];
  const modoQuem = () => { const b = document.querySelector('#fQuem button.on'); return b ? b.dataset.m : null; };
  const quemBloco = (modo, rows, minhaAttrs) => `<h3 class="mt">De quem é esse gasto?</h3>
    <div class="seg" id="fQuem">${QUEM.map(([k, n]) => `<button type="button" class="${k === modo ? 'on' : ''}" data-act="quem" data-m="${k}">${n}</button>`).join('')}</div>
    <div id="quemCorpo" ${modo === 'meu' ? 'hidden' : ''}>
      <div id="quemEu" class="pl eu" ${modo !== 'div' ? 'hidden' : ''}><span class="eu-n">Eu (minha parte)</span><input id="fMinha" type="number" step="0.01" ${minhaAttrs || ''} oninput="if(this.value.trim())this.dataset.manual=1;else delete this.dataset.manual"></div>
      <div id="partes" class="partes">${rows || ''}</div>
      <div class="linha"><button class="mini" type="button" data-act="addParte">+ Pessoa</button><button class="mini" type="button" data-act="dividirIgual">Dividir igual</button>
      <small id="quemDica" style="color:var(--mut)"></small></div>
    </div>`;
  ACT.quem = d => { document.querySelectorAll('#fQuem button').forEach(b => b.classList.toggle('on', b.dataset.m === d.m));
    $('#quemCorpo').hidden = d.m === 'meu'; $('#quemEu').hidden = d.m !== 'div';
    if (d.m !== 'meu' && !document.querySelector('#partes .pl')) ACT.addParte(); else atualizarDesp(); };
  const pvNum = (raw, vp) => { raw = String(raw || '').trim(); if (!raw) return 0; return raw.endsWith('%') ? FA.r2(vp * parseFloat(raw) / 100) : (parseFloat(raw.replace(',', '.')) || 0); };
  /* Preenche os valores que a pessoa não digitou: divide o que sobra em partes iguais (no Dividido, eu fico com o centavo do arredondamento). */
  function autoSplit(vp) {
    const modo = modoQuem(); if (!modo || modo === 'meu') return;
    const slots = [...document.querySelectorAll('#partes .pl .pv')].map(el => ({ el, man: !!el.dataset.man })), me = $('#fMinha');
    if (modo === 'div' && me) { if (me.dataset.nulo && !slots.length) return; slots.push({ el: me, man: !!me.dataset.manual }); }
    const autos = slots.filter(x => !x.man); if (!autos.length) return;
    if (!(vp > 0)) { autos.forEach(x => { x.el.value = ''; }); return; }
    const resto = Math.max(0, FA.r2(vp - slots.filter(x => x.man).reduce((a, x) => a + pvNum(x.el.value, vp), 0)));
    const cada = Math.floor(resto / autos.length * 100) / 100;
    autos.forEach((x, i) => { x.el.value = i === autos.length - 1 ? FA.r2(resto - cada * (autos.length - 1)) : cada; });
  }
  /* Erro que impede salvar (ou '' se ok). */
  const erroQuem = (vp, partes) => {
    const m = modoQuem(); if (!m || m === 'meu') return '';
    const nulo = $('#fMinha') && $('#fMinha').dataset.nulo;
    if (!partes.length && !(m === 'div' && nulo)) return m === 'outro' ? 'Diga de quem é o gasto (nome da pessoa e valor).' : 'Adicione com quem você divide, ou escolha "Só meu".';
    const soma = FA.r2(partes.reduce((a, p) => a + p.valor, 0));
    if (m === 'outro' && Math.abs(soma - vp) > 0.005) return `No "De outra pessoa" as partes precisam somar ${brl(vp)} (${soma < vp ? 'faltam ' + brl(vp - soma) : 'passou ' + brl(soma - vp)}). Se uma parte é sua, use "Dividido".`;
    return '';
  };
  ACT.rmParte = (d, el) => { el.closest('.pl').remove(); atualizarDesp(); };
  const lerPartes = (valor) => modoQuem() === 'meu' ? [] : [...document.querySelectorAll('#partes .pl')].map(r => {
    const raw = r.querySelector('.pv').value.trim(), pct = raw.endsWith('%');
    const v = pct ? FA.r2(valor * parseFloat(raw) / 100) : parseFloat(raw.replace(',', '.')) || 0;
    return { pessoa: r.querySelector('.pp').value.trim(), valor: v, adiantou: parseFloat((r.querySelector('.pa').value || '').replace(',', '.')) || 0, rid: r.querySelector('.pp').dataset.rid };
  }).filter(p => p.pessoa && p.valor > 0);
  /* Devedor com nome mas sem valor: a minha parte fica desconhecida (nunca o valor cheio). */
  const parteIncompleta = () => [...document.querySelectorAll('#partes .pl')].some(r => r.querySelector('.pp').value.trim() && !(parseFloat(r.querySelector('.pv').value.replace(',', '.')) > 0));
  /* Minha parte calculada: null se incompleta, ou se era desconhecida e nada foi informado. */
  const minhaCalc = (vp, partes) => {
    const el = $('#fMinha'), modo = modoQuem();
    if (modo === 'meu') return FA.r2(vp);
    if (modo === 'outro') return 0;
    if (el && el.dataset.manual && el.value !== '') return FA.r2(num('fMinha'));
    if (parteIncompleta()) return null;
    if (el && el.dataset.nulo && !partes.length) return null;
    return FA.r2(vp - partes.reduce((a, p) => a + p.valor, 0));
  };
  UI.minhaCalc = minhaCalc;
  ACT.dividirIgual = () => { const rows = document.querySelectorAll('#partes .pl'); if (!rows.length) return UI.toast('Adicione as pessoas primeiro');
    if (modoQuem()) { rows.forEach(r => delete r.querySelector('.pv').dataset.man); const me = $('#fMinha'); if (me) delete me.dataset.manual; return atualizarDesp(); }
    const v = valorParcela(), cada = FA.r2(v / (rows.length + 1)); rows.forEach(r => r.querySelector('.pv').value = cada); atualizarDesp(); };
  const valorParcela = () => { const v = num('fValor'), N = Math.max(1, parseInt(val('fN')) || 1); return ($('#fModo') && val('fModo') === 'total') ? FA.r2(v / N) : v; };

  function atualizarDesp() {
    if (!$('#fValor')) return;
    const N = Math.max(1, parseInt(val('fN')) || 1), vp = valorParcela(), modo = modoQuem(); autoSplit(vp);
    const partes = lerPartes(vp), soma = partes.reduce((a, p) => a + p.valor, 0);
    const minhaEl = $('#fMinha'), mc = minhaCalc(vp, partes); if (minhaEl && !minhaEl.dataset.manual && modo !== 'meu' && modo !== 'outro') minhaEl.value = mc ?? '';
    const dica = $('#quemDica'); if (dica) dica.textContent = (modo === 'outro' ? 'O valor todo fica com a pessoa. Com mais de uma, divide igual entre elas.' : 'Divide igual entre você e as pessoas. Mude qualquer valor e o resto se ajusta.')
      + (N > 1 ? ' Valores por parcela.' : '') + ($('#fRepetir') ? ' "Já pagou agora" quita as primeiras parcelas dela.' : '');
    const pv = $('#fPrev'); if (!pv) return;
    if (modo) { const pg = (val('fPagoPor') || '').trim(), tot = FA.r2((mc ?? 0) + soma), quando = $('#fN') ? (N > 1 ? `<b>${N}x de ${brl(vp)}</b> (total ${brl(vp * N)}), de ${FA.mCurto(val('fMes') || V.mes)} até ${FA.mCurto(FA.mAdd(val('fMes') || V.mes, N - 1))}.` : `<b>${brl(vp)}</b> em ${FA.mCurto(val('fMes') || V.mes)}.`) : `<b>${brl(vp)}</b> em ${FA.mCurto(val('fMes') || V.mes)}.`;
      const rep = $('#fRepetir'); if (rep) rep.closest('label').style.display = ($('#fFixo').checked && N === 1) ? '' : 'none';
      if (!vp) { pv.innerHTML = 'Preencha o valor.'; return; }
      const lista = partes.map(p => `${esc(p.pessoa)} te deve <b>${brl(p.valor)}</b>${p.adiantou ? ` (já pagou ${brl(p.adiantou)})` : ''}`).join(' · ');
      pv.innerHTML = `${quando} ` + (pg ? `Pago por ${esc(pg)}: sua parte fica <b>${brl(0)}</b>.` : modo === 'meu' ? 'Tudo seu: sua parte é o valor cheio.'
        : `Sua parte${N > 1 ? ' por parcela' : ''}: <b>${mc === null ? 'a definir' : brl(mc)}</b>${lista ? ' · ' + lista : ''}`)
        + (!pg && modo !== 'meu' && mc !== null && Math.abs(tot - vp) > 0.005 ? `<br><b class="neg">${tot < vp ? `Faltam ${brl(vp - tot)} sem dono` : `As partes passam ${brl(tot - vp)} do valor`}.</b>` : '');
      return; }
    const mes = val('fMes') || V.mes, rep = $('#fRepetir');
    if (rep) rep.closest('label').style.display = ($('#fFixo').checked && N === 1) ? '' : 'none';
    pv.innerHTML = vp ? `${N > 1 ? `<b>${N}x de ${brl(vp)}</b> (total ${brl(vp * N)}), de ${FA.mCurto(mes)} até ${FA.mCurto(FA.mAdd(mes, N - 1))}.` : `<b>${brl(vp)}</b> em ${FA.mCurto(mes)}.`}
      Minha parte por ${N > 1 ? 'parcela' : 'mês'}: <b>${mc === null ? 'a definir (falta o valor de algum devedor)' : brl(mc)}</b>${partes.length ? ` · ${partes.map(p => `${esc(p.pessoa)} ${brl(p.valor)}${p.adiantou ? ` (já pagou ${brl(p.adiantou)})` : ''}`).join(' · ')}` : ''}
      ${soma > vp + 0.005 ? '<br><b class="neg">As partes dos devedores passam do valor.</b>' : ''}` : 'Preencha o valor.';
  }
  UI.atualizarDesp = atualizarDesp;

  /* ---------- modal Lançar ---------- */
  ACT.novo = d => {
    const t = d.t || 'despesa', hoje = UI.hojeISO(), m = V.mes;
    const corpo = {
      despesa: () => `<div oninput="FA.UI.atualizarDesp()" onchange="FA.UI.atualizarDesp()"><div class="form">
        <label class="full">Descrição<input id="fDesc" placeholder="Ex.: Ração gatos, Uber"></label>
        <label>Valor<input id="fValor" type="number" step="0.01"></label>
        <label>Esse valor é<select id="fModo"><option value="total">o total da compra</option><option value="parcela">o valor de cada parcela</option></select></label>
        <label>Parcelas<input id="fN" type="number" min="1" value="1"></label></div>
        ${quemBloco('meu')}
        <h3 class="mt">Detalhes</h3><div class="form">
        <label>Mês da fatura (1ª parcela)<input id="fMes" type="month" value="${m}"></label>
        <label>Data da compra<input id="fData" type="date" value="${hoje}"></label>
        <label>Categoria${UI.catSelect('fCat', '')}</label><label>Cartão / conta<input id="fConta" list="dlK"></label>
        <label class="ck"><input type="checkbox" id="fFixo"> Fixo</label><label class="ck"><input type="checkbox" id="fRepetir" checked> Repetir todo mês a partir do próximo</label>
        <label class="full">Observação<input id="fObs"></label></div></div>
        <div class="preview" id="fPrev"></div>${rodape('salvarDespesa')}`,
      renda: () => `<div class="form"><label>Tipo<select id="rTipo">${['Salário', 'Adiantamento', '13º', 'Férias', 'PLR / Bônus', 'Reembolso empresa', 'Freela / extra', 'Outros'].map(x => `<option>${x}</option>`).join('')}</select></label>
        <label>Valor líquido<input id="rValor" type="number" step="0.01"></label><label>Mês<input id="rMes" type="month" value="${m}"></label><label>Data<input id="rData" type="date" value="${hoje}"></label>
        <label class="full">Descrição<input id="rDesc" placeholder="opcional"></label></div>${rodape('salvarRenda')}`,
      vr: () => `<div class="form"><label>Cartão<select id="vBolso"><option value="VR">VR (refeição)</option><option value="VA">VA (mercado)</option></select></label><label>Tipo<select id="vTipo"><option value="gasto">Gasto</option><option value="credito">Crédito extra</option></select></label>
        <label>Valor<input id="vValor" type="number" step="0.01"></label><label>Data<input id="vData" type="date" value="${hoje}"></label><label>Mês<input id="vMes" type="month" value="${m}"></label>
        <label>Quem gastou<input id="vQuem" list="dlP" placeholder="eu (deixe vazio)"></label>
        <label class="full">Descrição<input id="vDesc" placeholder="Ex.: Mercado semana, almoço"></label></div>
        <p style="font-size:12px;color:var(--mut)">O crédito mensal de ${brl(S().config.vr.valorMensal)} já entra sozinho.</p>${rodape('salvarVR')}`,
      pagamento: () => formPagamento(V.pessoa, null),
      caixinha: () => `<div class="form"><label>Caixinha<select id="xCx">${S().caixinhas.map(c => `<option value="${c.id}">${esc(c.nome)}</option>`).join('')}</select></label>
        <label>Tipo<select id="xTipo"><option value="entrada">Entrada</option><option value="saida">Saída</option></select></label>
        <label>Valor<input id="xValor" type="number" step="0.01"></label><label>Data<input id="xData" type="date" value="${hoje}"></label>
        <label class="full">Motivo<input id="xMotivo" placeholder="Obrigatório na saída"></label></div>${rodape('salvarMov')}`,
      receber: () => `<div class="form"><label>Pessoa<input id="aP" list="dlP" value="${esc(V.aba === 'receber' && V.pessoa ? V.pessoa : '')}"></label><label>Descrição<input id="aDesc" placeholder="Ex.: Empréstimo em dinheiro"></label>
        <label>Valor por parcela<input id="aValor" type="number" step="0.01"></label><label>Parcelas<input id="aN" type="number" value="1" min="1"></label>
        <label>Mês da 1ª<input id="aMes" type="month" value="${m}"></label><label class="ck"><input type="checkbox" id="aFixo"> Todo mês (fixo)</label></div>
        <p style="font-size:12px;color:var(--mut)">Use para algo que te devem sem ser uma despesa sua lançada (ex.: dinheiro emprestado por Pix). Se veio de uma compra sua, lance como Despesa com devedor.</p>${rodape('salvarReceber')}`,
    }[t]();
    UI.abrirModal(`<h2>Lançar</h2>${tabs(t)}${dl()}${corpo}`);
    if (t === 'despesa') atualizarDesp();
    if (t === 'pagamento') trocarPg();
  };

  ACT.salvarDespesa = () => {
    const desc = val('fDesc').trim(), N = Math.max(1, parseInt(val('fN')) || 1), vp = valorParcela();
    if (!desc || !vp) return alert('Preencha descrição e valor');
    const partes = lerPartes(vp); if (partes.reduce((a, p) => a + p.valor, 0) > vp + 0.005) return alert('As partes das pessoas passam do valor da parcela');
    const eq = erroQuem(vp, partes); if (eq) return alert(eq);
    const s = S(), mes = val('fMes') || V.mes, fixo = $('#fFixo').checked;
    const minha = minhaCalc(vp, partes);
    if (minha !== null && modoQuem() === 'div' && Math.abs(minha + partes.reduce((a, p) => a + p.valor, 0) - vp) > 0.005 && !confirm('A sua parte mais a das pessoas não fecha o valor. Salvar assim mesmo?')) return;
    if (minha === null && !confirm('Algum devedor está sem valor. A despesa fica com "minha parte" a definir (fora do seu custo) até você completar. Salvar assim?')) return;
    const d = { data: val('fData'), mes, desc, cat: val('fCat').trim() || 'Outros', conta: val('fConta').trim(), valor: vp, N, fixo, obs: val('fObs'), partes, minha };
    if (fixo && N === 1 && $('#fRepetir').checked) {
      const R = { id: FA.uid('F'), desc, cat: d.cat, conta: d.conta, valor: vp, minha, inicio: mes, ultimo: mes, fim: null, ativo: true,
        partes: partes.map(p => ({ pessoa: p.pessoa, valor: p.valor, desc })) };
      s.recorrencias.push(R); d.recId = R.id;
    }
    const criados = FA.criarDespesa(s, d), ids = new Set(criados.map(L => L.id));
    for (const p of partes.filter(p => p.adiantou > 0)) {
      const rids = s.receber.filter(c => ids.has(c.lancId) && c.pessoa === p.pessoa).sort((a, b) => a.mes.localeCompare(b.mes)).map(c => c.id);
      FA.registrarPagamento(s, { pessoa: p.pessoa, valor: p.adiantou, data: d.data || UI.hojeISO(), obs: `adiantou na compra: ${desc}`, ids: rids });
    }
    if (d.cat && !s.config.categorias.includes(d.cat)) s.config.categorias.push(d.cat);
    UI.fecharModal(); UI.commit(N > 1 ? `${N} parcelas criadas` : 'Despesa lançada');
  };
  ACT.salvarRenda = () => { const v = num('rValor'); if (!v) return alert('Informe o valor');
    S().rendas.push({ id: FA.uid('R'), mes: val('rMes'), data: val('rData'), tipo: val('rTipo'), desc: val('rDesc') || val('rTipo'), valor: FA.r2(v), confirmada: true }); UI.fecharModal(); UI.commit('Renda lançada'); };
  ACT.salvarVR = () => { const v = num('vValor'); if (!v) return alert('Informe o valor');
    S().vr.push({ id: FA.uid('V'), mes: val('vMes'), data: val('vData'), tipo: val('vTipo'), bolso: val('vBolso') || 'VR', quem: val('vQuem').trim() || null, desc: val('vDesc'), valor: FA.r2(v) }); UI.fecharModal(); UI.commit('VR lançado'); };
  ACT.salvarReceber = () => { const p = val('aP').trim(), v = num('aValor'), N = Math.max(1, parseInt(val('aN')) || 1); if (!p || !v) return alert('Preencha pessoa e valor');
    const s = S(), fixo = $('#aFixo').checked;
    if (fixo) { s.recReceber.push({ id: FA.uid('FR'), pessoa: p, desc: val('aDesc') || 'Mensal', valor: FA.r2(v), inicio: val('aMes'), ativo: true }); }
    else for (let n = 1; n <= N; n++) s.receber.push({ id: FA.uid('C'), mes: FA.mAdd(val('aMes'), n - 1), pessoa: p, desc: val('aDesc') || 'Avulso', valor: FA.r2(v),
      parc: N > 1 ? { n, N } : null, fixo: false, quitado: false, lancId: null, obs: '', origem: 'app' });
    UI.fecharModal(); UI.commit('A receber lançado'); };

  /* ---------- pagamento recebido ---------- */
  const pessoaPg = () => val('gSel') === '__outra' ? (val('gOutra') || '').trim() : (val('gSel') || '');
  const qDe = p => FA.quemMeDeve(S(), V.mes).find(x => x.pessoa === p);
  function formPagamento(pessoa, ids, empId) {
    const s = S(), ix = FA.indices(s), byId = Object.fromEntries(s.receber.map(c => [c.id, c])), prox = FA.mAdd(V.mes, 1);
    const emp = empId ? byId[empId] : null; if (emp) pessoa = emp.pessoa;
    const ativos = FA.quemMeDeve(s, V.mes).filter(p => p.aPagar > 0.004 || p.proxAPagar > 0.004 || p.emprestimo > 0.004 || p.saldo > 0.004);
    const outra = pessoa && !ativos.some(p => p.pessoa === pessoa);
    const sug = ids && ids.length ? FA.r2(ids.reduce((a, id) => a + byId[id].valor - FA.pagoDe(byId[id], ix), 0)) : '';
    const rot = p => p.aPagar > 0.004 ? `deve ${brl(p.aPagar)}` : p.proxAPagar > 0.004 ? `${FA.mCurto(prox)}: ${brl(p.proxAPagar)}` : p.emprestimo > 0.004 ? `empréstimo ${brl(p.emprestimo)}` : `em dia, saldo ${brl(p.saldo)}`;
    return `<div class="form" oninput="FA.UI.atualizarPg()"><label>Quem pagou<select id="gSel" onchange="FA.UI.trocarPg()"><option value="">Escolha a pessoa</option>
        ${ativos.map(p => `<option value="${esc(p.pessoa)}" ${p.pessoa === pessoa ? 'selected' : ''}>${esc(p.pessoa)} · ${rot(p)}${p.emprestimo > 0.004 && p.aPagar > 0.004 ? ` + empréstimo ${brl(p.emprestimo)}` : ''}</option>`).join('')}
        <option value="__outra" ${outra ? 'selected' : ''}>Outra pessoa...</option></select></label>
      <label id="gOutraL" style="${outra ? '' : 'display:none'}">Nome<input id="gOutra" list="dlP" value="${outra ? esc(pessoa) : ''}" oninput="FA.UI.trocarPg(1)"></label>
      <label>Valor recebido<input id="gValor" type="number" step="0.01" value="${sug}" ${sug ? 'data-manual="1"' : ''} oninput="this.dataset.manual=1"></label><label>Data<input id="gData" type="date" value="${UI.hojeISO()}"></label>
      <label class="ck" id="gEmpL" style="display:none"><input type="checkbox" id="gEmp" ${emp ? 'checked' : ''} onchange="FA.UI.trocarPg()"> É devolução do empréstimo</label>
      <label class="full">Observação<input id="gObs" placeholder="Ex.: Pix"></label></div><input type="hidden" id="gIds" value="${ids ? ids.join(',') : ''}">
      <div class="pinfo" id="gInfo"></div>
      <div class="preview" id="gPrev"></div><p style="font-size:12px;color:var(--mut)">Pagou a mais? A sobra vira saldo adiantado e abate sozinha das próximas contas. Valor negativo = você devolveu dinheiro para a pessoa.</p>${rodape('salvarPagamento')}`;
  }
  function trocarPg(soNome) {
    const sel = $('#gSel'); if (!sel) return;
    const outra = sel.value === '__outra'; $('#gOutraL').style.display = outra ? '' : 'none';
    const p = pessoaPg(), Q = p ? qDe(p) : null, info = $('#gInfo'), empL = $('#gEmpL'), emp = $('#gEmp'), prox = FA.mAdd(V.mes, 1);
    empL.style.display = Q && Q.emprestimo > 0.004 ? '' : 'none'; if (!(Q && Q.emprestimo > 0.004)) emp.checked = false;
    info.innerHTML = Q ? `<div>Conta de ${FA.mCurto(V.mes)}<b>${brl(Q.doMes)}</b></div><div>Já pagou<b class="pos">${brl(Q.pagoMes)}</b></div>
      <div>Atrasado<b class="${Q.atrasado > 0.004 ? 'neg' : ''}">${brl(Q.atrasado)}</b></div><div>Falta pagar<b class="${Q.aPagar > 0.004 ? 'neg' : 'pos'}">${brl(Q.aPagar)}</b></div>
      <div>Saldo adiantado<b class="pos">${brl(Q.saldo)}</b></div><div>Previsto ${FA.mCurto(prox)}<b>${brl(Q.proxAPagar)}</b></div>${Q.emprestimo > 0.004 ? `<div>Empréstimo<b>${brl(Q.emprestimo)}</b></div>` : ''}`
      : p ? `<div>${esc(p)} não tem contas em aberto: o valor fica como saldo adiantado.</div>` : '';
    info.style.display = info.innerHTML ? '' : 'none';
    const vEl = $('#gValor');
    if (!soNome && vEl && !vEl.dataset.manual) vEl.value = !Q ? '' : emp.checked ? '' : Q.aPagar > 0.004 ? Q.aPagar : Q.proxAPagar > 0.004 ? Q.proxAPagar : '';
    atualizarPg();
  }
  const idsPg = () => {
    const s = S(), ix = FA.indices(s), p = pessoaPg();
    if ($('#gEmp') && $('#gEmp').checked) return s.receber.filter(c => FA.ehEmprestimo(c) && c.pessoa === p && c.valor - FA.pagoDe(c, ix) > 0.004).map(c => c.id);
    return (val('gIds') || '').split(',').filter(Boolean);
  };
  function atualizarPg() {
    const pv = $('#gPrev'); if (!pv) return;
    const s = S(), p = pessoaPg(), v = num('gValor'), ids = idsPg(), emp = $('#gEmp') && $('#gEmp').checked;
    if (!p || !v) { pv.innerHTML = 'Escolha a pessoa e o valor para ver o que será quitado.'; return; }
    if (v < 0) { pv.innerHTML = `Valor negativo: você devolveu <b>${brl(-v)}</b> para ${esc(p)}. Sai do saldo adiantado dela.`; return; }
    const ix = FA.indices(s), { aloc, sobra } = FA.simularPagamento(s, { pessoa: p, valor: v, alvo: ids }), byId = Object.fromEntries(s.receber.map(c => [c.id, c]));
    const Q = qDe(p) || { aPagar: 0, emprestimo: 0 };
    const noMes = aloc.filter(a => !FA.ehEmprestimo(byId[a.rid]) && FA.mIdx(byId[a.rid].mes) <= FA.mIdx(V.mes)).reduce((a, x) => a + x.valor, 0);
    const noEmp = aloc.filter(a => FA.ehEmprestimo(byId[a.rid])).reduce((a, x) => a + x.valor, 0);
    const fut = aloc.filter(a => !FA.ehEmprestimo(byId[a.rid]) && FA.mIdx(byId[a.rid].mes) > FA.mIdx(V.mes));
    pv.innerHTML = (aloc.length ? `Vai quitar${ids.length && !emp ? ' (itens escolhidos)' : ''}:<br>${aloc.map(a => { const c = byId[a.rid];
      return `<span class="chip pago">${FA.mCurto(c.mes)} ${esc(c.desc)}${c.parc ? ` ${c.parc.n}/${c.parc.N}` : ''} ${brl(a.valor)}${a.valor < c.valor - FA.pagoDe(c, ix) - 0.004 ? ' (parcial)' : ''}</span>`; }).join('')}` : `Nada em aberto para ${esc(p)}.`)
      + `<br>Depois deste pagamento: falta pagar até ${FA.mCurto(V.mes)} <b class="${Q.aPagar - noMes > 0.004 ? 'neg' : 'pos'}">${brl(Math.max(0, Q.aPagar - noMes))}</b>`
      + (Q.emprestimo > 0.004 ? ` · empréstimo <b>${brl(Math.max(0, Q.emprestimo - noEmp))}</b>` : '')
      + (fut.length ? `<br>${fut.length} item(ns) de meses futuros: fica registrado como adiantamento.` : '')
      + (sobra > 0.004 ? `<br><b>Sobra ${brl(sobra)}</b> como saldo adiantado de ${esc(p)}: abate sozinho das próximas contas.` : '');
  }
  UI.atualizarPg = atualizarPg; UI.trocarPg = trocarPg;
  ACT.novoPagamento = d => { UI.abrirModal(`<h2>${d.emp ? 'Devolução do empréstimo' : 'Pagamento recebido'}</h2>${dl()}${formPagamento(d.pp || (d.livre ? '' : V.pessoa), d.sel ? [...V.sel] : null, d.emp || null)}`); trocarPg(); };
  ACT.salvarPagamento = () => { const p = pessoaPg(), v = num('gValor'); if (!p || !v) return alert('Escolha a pessoa e informe o valor');
    const emp = $('#gEmp') && $('#gEmp').checked, ids = idsPg();
    const { pg, sobra } = FA.registrarPagamento(S(), { pessoa: p, valor: v, data: val('gData'), obs: val('gObs') || (emp ? 'devolução do empréstimo' : ''), ids });
    V.sel.clear(); V.pessoa = p; UI.fecharModal();
    UI.commit(v < 0 ? `Devolução de ${brl(-v)} para ${p} registrada` : `${pg.aloc.length} item(ns) quitados${sobra > 0.004 ? `, saldo adiantado ${brl(sobra)}` : ''}`); };
  ACT.novoEmprestimo = () => UI.abrirModal(`<h2>Novo empréstimo</h2>${dl()}<div class="form"><label>Para quem<input id="ePes" list="dlP"></label>
    <label>Valor emprestado<input id="eVal" type="number" step="0.01"></label><label>Mês<input id="eMes" type="month" value="${V.mes}"></label>
    <label class="full">Descrição<input id="eDesc" value="Empréstimo"></label><label class="full">Observação<input id="eObs" placeholder="Ex.: devolve aos poucos, sem parcela fixa"></label></div>
    <p style="font-size:12px;color:var(--mut)">Fica à parte das contas do mês. Cada devolução abate do total.</p>${rodape('salvarEmprestimo')}`);
  ACT.salvarEmprestimo = () => { const p = (val('ePes') || '').trim(), v = num('eVal'); if (!p || !(v > 0)) return alert('Preencha pessoa e valor');
    S().receber.push({ id: FA.uid('C'), mes: val('eMes') || V.mes, pessoa: p, desc: (val('eDesc') || '').trim() || 'Empréstimo', cat: 'Empréstimo', valor: FA.r2(v), parc: null, fixo: false,
      quitado: false, lancId: null, tipo: 'emprestimo', obs: val('eObs') || '', origem: 'app' });
    V.pessoa = p; UI.fecharModal(); UI.commit(`Empréstimo de ${brl(v)} para ${p} registrado`); };

  /* ---------- editar lançamento ---------- */
  ACT.editarLanc = d => {
    const s = S(), L = s.lancamentos.find(x => x.id === d.id), ix = FA.indices(s), partes = ix.recPorLanc[L.id] || [];
    const prox = L.grupo ? s.lancamentos.filter(x => x.grupo === L.grupo && FA.mIdx(x.mes) > FA.mIdx(L.mes)).length : 0;
    const mp = FA.minhaParte(L, ix), soma = partes.reduce((a, c) => a + c.valor, 0);
    /* Modo inferido do que já está salvo. Valores iguais entre todos = divisão automática (re-divide se mudar o valor). */
    const modo = !partes.length ? (mp === null ? 'div' : 'meu') : (mp !== null && Math.abs(mp) < 0.005 ? 'outro' : 'div');
    const nDiv = partes.length + (modo === 'div' ? 1 : 0), igual = nDiv > 0 && partes.concat(modo === 'div' ? [{ valor: mp ?? -1 }] : []).every(c => Math.abs(c.valor - L.valor / nDiv) <= 0.02);
    const minhaMan = modo === 'div' && mp !== null && Math.abs(mp - (L.valor - soma)) > 0.01;
    const minhaAttrs = `value="${modo === 'div' ? (mp ?? '') : ''}" ${minhaMan ? 'data-manual="1"' : ''} ${mp === null ? 'data-nulo="1" placeholder="a definir"' : ''}`;
    UI.abrirModal(`<h2>Editar despesa</h2>${dl()}${(L.revisar || []).length ? `<div class="alerta">${L.revisar.map(esc).join('<br>')}</div>` : ''}
      <div oninput="FA.UI.atualizarDesp()" onchange="FA.UI.atualizarDesp()"><div class="form"><label class="full">Descrição<input id="fDesc" value="${esc(L.desc)}"></label>
      <label>Valor${L.parc ? ` (parcela ${L.parc.n}/${L.parc.N})` : ''}<input id="fValor" type="number" step="0.01" value="${L.valor}"></label></div>
      ${quemBloco(modo, partes.map(c => parteRow(c, !igual)).join(''), minhaAttrs)}
      <h3 class="mt">Detalhes</h3><div class="form">
      <label>Mês da fatura<input id="fMes" type="month" value="${L.mes}"></label><label>Categoria${UI.catSelect('fCat', L.cat || '')}</label>
      <label>Cartão / conta<input id="fConta" list="dlK" value="${esc(L.conta || '')}"></label><label class="ck"><input type="checkbox" id="fFixo" ${L.fixo ? 'checked' : ''}> Fixo</label>
      <label>Pago por outra pessoa<input id="fPagoPor" list="dlP" value="${esc(L.pagoPor || '')}" placeholder="vazio = sai do seu bolso"></label>
      <label class="full">Observação<input id="fObs" value="${esc(L.obs || '')}"></label></div></div>
      <p style="font-size:12px;color:var(--mut);margin:4px 0 0">"Pago por": quando outra pessoa paga a conta inteira e não te deve nada (ex.: seguro do carro, pago pelo pai). A sua parte fica 0, mas o valor continua registrado.</p>
      <div class="preview" id="fPrev"></div>
      ${prox ? `<label class="ck mt" style="display:flex;gap:6px"><input type="checkbox" id="eProx"> Aplicar valor, divisão, descrição, categoria e conta às próximas ${prox} parcela(s)</label>` : ''}
      ${L.recId ? `<div class="linha mt" style="font-size:13px"><label class="ck" style="display:flex;gap:6px"><input type="checkbox" id="eRec"> Mudou de vez: usar este valor e divisão no fixo a partir de</label>
        <input type="month" id="eRecDesde" value="${FA.mAdd(L.mes, 1)}"></div><small style="color:var(--mut)">Deixe desmarcado se só este mês veio diferente (ex.: conta de luz).</small>` : ''}
      <input type="hidden" id="eId" value="${L.id}">
      ${rodape('salvarEdicao', `<button class="perigo" data-act="excluirLanc" data-id="${L.id}" data-m="1">Excluir</button>${prox ? `<button class="perigo" data-act="excluirLanc" data-id="${L.id}" data-m="prox">Excluir esta e as próximas</button>` : ''}<span style="flex:1"></span>`)}`);
    atualizarDesp();
  };
  ACT.salvarEdicao = () => {
    const s = S(), L = s.lancamentos.find(x => x.id === val('eId')), v = num('fValor'), partes = lerPartes(v), pagoPor = (val('fPagoPor') || '').trim();
    if (partes.reduce((a, p) => a + p.valor, 0) > v + 0.005) return alert('As partes das pessoas passam do valor');
    const eq = pagoPor ? '' : erroQuem(v, partes); if (eq) return alert(eq);
    const minha = pagoPor ? 0 : minhaCalc(v, partes);
    if (!pagoPor && minha !== null && modoQuem() === 'div' && Math.abs(minha + partes.reduce((a, p) => a + p.valor, 0) - v) > 0.005 && !confirm('A sua parte mais a das pessoas não fecha o valor. Salvar assim mesmo?')) return;
    const alvos = [L].concat($('#eProx') && $('#eProx').checked ? s.lancamentos.filter(x => x.grupo === L.grupo && FA.mIdx(x.mes) > FA.mIdx(L.mes)) : []);
    const novoMes = val('fMes'), cat = val('fCat').trim();
    for (const T of alvos) {
      Object.assign(T, { desc: val('fDesc').trim(), cat, conta: val('fConta').trim(), valor: FA.r2(v), fixo: $('#fFixo').checked, catInferida: false });
      if (pagoPor) T.pagoPor = pagoPor; else delete T.pagoPor;
      if (minha !== null) Object.assign(T, { minha, minhaOrigem: pagoPor ? `pago por ${pagoPor}` : 'app', revisar: [] }); else if (T === L || T.minha === null) T.minha = null;
      if (T === L) T.obs = val('fObs');
      FA.definirPartes(s, T, partes.map(p => ({ pessoa: p.pessoa, valor: p.valor, rid: T === L ? p.rid : null, desc: T.desc })));
    }
    if (cat && !s.config.categorias.includes(cat)) s.config.categorias.push(cat);
    if (novoMes && novoMes !== L.mes) { for (const c of s.receber.filter(c => c.lancId === L.id)) c.mes = novoMes; L.mes = novoMes; }
    let extra = '';
    if (L.recId && $('#eRec') && $('#eRec').checked) { const R = s.recorrencias.find(r => r.id === L.recId);
      if (R) { Object.assign(R, { desc: L.desc, cat: L.cat, conta: L.conta, valor: L.valor, minha: minha ?? 0, partes: partes.map(p => ({ pessoa: p.pessoa, valor: p.valor, desc: L.desc })) });
        const desde = val('eRecDesde') || FA.mAdd(L.mes, 1), r = FA.aplicarRecDesde(s, R, desde);
        extra = ` · fixo atualizado a partir de ${FA.mCurto(desde)}${r.alterados ? ` (${r.alterados} mês(es) já lançados ajustados)` : ''}${r.pulados ? `, ${r.pulados} já pago(s) ficaram como estavam` : ''}`; } }
    FA.recalcularAlocacoes(s);
    UI.fecharModal(); UI.commit((alvos.length > 1 ? `${alvos.length} parcelas atualizadas` : 'Despesa atualizada') + extra);
  };
  ACT.excluirLanc = d => { const s = S(), L = s.lancamentos.find(x => x.id === d.id);
    const ids = d.m === 'prox' ? s.lancamentos.filter(x => x.grupo === L.grupo && FA.mIdx(x.mes) >= FA.mIdx(L.mes)).map(x => x.id) : [L.id];
    if (!confirm(`Excluir ${ids.length} lançamento(s)? Pagamentos já ligados a eles viram crédito da pessoa.`)) return;
    FA.excluirLancamentos(s, ids); UI.fecharModal(); UI.commit(`${ids.length} excluído(s)`); };

  /* ---------- editar a receber / renda ---------- */
  ACT.editarReceber = d => { const c = S().receber.find(x => x.id === d.id);
    UI.abrirModal(`<h2>Editar a receber</h2>${dl()}<div class="form"><label>Pessoa<input id="cP" list="dlP" value="${esc(c.pessoa)}"></label><label>Descrição<input id="cDesc" value="${esc(c.desc)}"></label>
      <label>Valor<input id="cValor" type="number" step="0.01" value="${c.valor}"></label><label>Mês<input id="cMes" type="month" value="${c.mes}"></label>
      <label class="full">Observação<input id="cObs" value="${esc(c.obs || '')}"></label></div>${c.lancId ? '<p style="font-size:12px;color:var(--mut)">Este item está ligado a uma despesa. Mudar o valor aqui não recalcula a sua parte; prefira editar pela despesa.</p>' : ''}
      <input type="hidden" id="cId" value="${c.id}">${rodape('salvarReceberEd', `<button class="perigo" data-act="excluirReceber" data-id="${c.id}">Excluir</button><span style="flex:1"></span>`)}`); };
  ACT.salvarReceberEd = () => { const c = S().receber.find(x => x.id === val('cId'));
    const s = S(), novaP = val('cP').trim();
    if (novaP !== c.pessoa && !FA.ehEmprestimo(c) && s.pagamentos.some(p => p.pessoa === c.pessoa && (p.aloc || []).some(a => a.rid === c.id))
      && !confirm(`Pagamentos de ${c.pessoa} já quitavam este item. Ao trocar para ${novaP}, esse valor volta como crédito de ${c.pessoa}. Continuar?`)) return;
    if (!novaP) return alert('Informe a pessoa');
    if (FA.ehEmprestimo(c) && novaP !== c.pessoa) for (const p of s.pagamentos) if (p.pessoa === c.pessoa && (p.alvo || []).includes(c.id)) p.pessoa = novaP; // devoluções vão junto
    Object.assign(c, { pessoa: novaP, desc: val('cDesc'), valor: FA.r2(num('cValor')), mes: val('cMes'), obs: val('cObs') });
    FA.ajustarAlocacoes(s, c.id); UI.fecharModal(); UI.commit('Atualizado'); };
  ACT.excluirReceber = d => { if (!confirm('Excluir este item a receber?')) return; const s = S(); s.receber = s.receber.filter(c => c.id !== d.id);
    FA.recalcularAlocacoes(s); UI.fecharModal(); UI.commit('Excluído'); };
  ACT.editarRenda = d => { const r = S().rendas.find(x => x.id === d.id);
    UI.abrirModal(`<h2>Editar renda</h2><div class="form"><label>Tipo<input id="rTipo" value="${esc(r.tipo)}"></label><label>Valor<input id="rValor" type="number" step="0.01" value="${r.valor}"></label>
      <label>Mês<input id="rMes" type="month" value="${r.mes}"></label><label>Data<input id="rData" type="date" value="${r.data || ''}"></label><label class="full">Descrição<input id="rDesc" value="${esc(r.desc)}"></label></div>
      <input type="hidden" id="rId" value="${r.id}">${rodape('salvarRendaEd', `<button class="perigo" data-act="excluirRenda" data-id="${r.id}">Excluir</button><span style="flex:1"></span>`)}`); };
  ACT.salvarRendaEd = () => { const r = S().rendas.find(x => x.id === val('rId'));
    Object.assign(r, { tipo: val('rTipo'), valor: FA.r2(num('rValor')), mes: val('rMes'), data: val('rData'), desc: val('rDesc') }); UI.fecharModal(); UI.commit('Renda atualizada'); };
  ACT.excluirRenda = d => { if (!confirm('Excluir esta renda?')) return; S().rendas = S().rendas.filter(r => r.id !== d.id); UI.fecharModal(); UI.commit('Renda excluída'); };

  /* ---------- caixinhas ---------- */
  ACT.movCx = d => { const s = S(), c = s.caixinhas.find(x => x.id === d.id), t = d.t;
    UI.abrirModal(`<h2>${t === 'entrada' ? 'Entrada em' : t === 'saida' ? 'Saída de' : 'Transferir de'} ${esc(c.nome)}</h2><p>Saldo atual: <b>${brl(FA.saldoCaixinha(s, c.id))}</b></p>
      <div class="form"><label>Valor<input id="xValor" type="number" step="0.01"></label><label>Data<input id="xData" type="date" value="${UI.hojeISO()}"></label>
      ${t === 'transf' ? `<label>Para<select id="xDest">${s.caixinhas.filter(x => x.id !== c.id).map(x => `<option value="${x.id}">${esc(x.nome)}</option>`).join('')}</select></label>` : ''}
      <label class="full">Motivo${t !== 'entrada' ? ' (obrigatório)' : ''}<input id="xMotivo" placeholder="${t === 'entrada' ? 'Ex.: aporte mensal, 13º' : 'Ex.: consulta no veterinário'}"></label></div>
      <input type="hidden" id="xCx" value="${c.id}"><input type="hidden" id="xTipo" value="${t}">${rodape('salvarMov')}`); };
  ACT.salvarMov = () => { const s = S(), cx = val('xCx'), t = val('xTipo'), v = FA.r2(num('xValor')), motivo = val('xMotivo').trim(), data = val('xData');
    if (!v) return alert('Informe o valor'); if (t !== 'entrada' && !motivo) return alert('Escreva o motivo da saída');
    const c = s.caixinhas.find(x => x.id === cx);
    if (t !== 'entrada' && v > FA.saldoCaixinha(s, cx) + 0.004 && !confirm('O valor é maior que o saldo da caixinha. Continuar mesmo assim?')) return;
    if (t !== 'entrada' && c.travada && !confirm(`"${c.nome}" está marcada como "não mexer". Confirma a saída?`)) return;
    if (t === 'transf' && !val('xDest')) return alert('Crie outra caixinha para poder transferir');
    if (t === 'transf') { const dest = val('xDest'), g = FA.uid('T');
      s.movCaixinhas.push({ id: FA.uid('M'), cx, tipo: 'saida', valor: v, data, motivo, transf: g }, { id: FA.uid('M'), cx: dest, tipo: 'entrada', valor: v, data, motivo, transf: g });
    } else s.movCaixinhas.push({ id: FA.uid('M'), cx, tipo: t, valor: v, data, motivo });
    UI.fecharModal(); UI.commit('Movimentação registrada'); };
  const formCx = (c = {}) => `<div class="form"><label>Nome<input id="kNome" value="${esc(c.nome || '')}"></label><label>Meta (R$)<input id="kMeta" type="number" step="0.01" value="${c.meta ?? ''}"></label>
    <label>Prazo da meta<input id="kPrazo" type="month" value="${c.prazo || ''}"></label><label>Cor<input id="kCor" type="color" value="${esc(c.cor || '#4f46e5')}"></label>
    <label>Tipo<select id="kTipo">${[['objetivo', 'Objetivo'], ['reserva', 'Reserva'], ['previdencia', 'Previdência / longo prazo']].map(([k, n]) => `<option value="${k}" ${c.tipo === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label class="ck"><input type="checkbox" id="kTrav" ${c.travada ? 'checked' : ''}> Não mexer (pede confirmação na saída)</label></div><input type="hidden" id="kId" value="${c.id || ''}">`;
  ACT.novaCaixinha = () => UI.abrirModal(`<h2>Nova caixinha</h2>${formCx()}${rodape('salvarCx')}`);
  ACT.editarCaixinha = d => { const c = S().caixinhas.find(x => x.id === d.id); UI.abrirModal(`<h2>Editar caixinha</h2>${formCx(c)}${rodape('salvarCx', `<button class="perigo" data-act="excluirCx" data-id="${c.id}">Excluir</button><span style="flex:1"></span>`)}`); };
  ACT.salvarCx = () => { const s = S(), id = val('kId'), dados = { nome: val('kNome').trim(), meta: num('kMeta') || null, prazo: val('kPrazo') || null, cor: val('kCor'), tipo: val('kTipo'), travada: $('#kTrav').checked };
    if (!dados.nome) return alert('Dê um nome'); if (id) Object.assign(s.caixinhas.find(x => x.id === id), dados); else s.caixinhas.push(Object.assign({ id: FA.uid('X') }, dados));
    UI.fecharModal(); UI.commit('Caixinha salva'); };
  ACT.excluirCx = d => { const s = S(), n = s.movCaixinhas.filter(m => m.cx === d.id).length;
    if (!confirm(n ? `Esta caixinha tem ${n} movimentações, que também serão apagadas. Excluir?` : 'Excluir caixinha?')) return;
    const nomeEx = (s.caixinhas.find(c => c.id === d.id) || {}).nome, grupos = new Set(s.movCaixinhas.filter(m => m.cx === d.id && m.transf).map(m => m.transf));
    for (const m of s.movCaixinhas) if (m.cx !== d.id && grupos.has(m.transf)) { m.motivo = `${m.motivo} (${m.tipo === 'entrada' ? 'veio de' : 'foi para'} ${nomeEx}, excluída)`; delete m.transf; }
    s.caixinhas = s.caixinhas.filter(c => c.id !== d.id); s.movCaixinhas = s.movCaixinhas.filter(m => m.cx !== d.id); UI.fecharModal(); UI.commit('Caixinha excluída'); };

  /* ---------- fixos recorrentes ---------- */
  const formRec = (R = {}) => `${dl()}<div class="form" oninput="FA.UI.atualizarDesp()"><label class="full">Descrição<input id="fDesc" value="${esc(R.desc || '')}"></label>
    <label>Valor mensal<input id="fValor" type="number" step="0.01" value="${R.valor ?? ''}" data-orig="${R.valor ?? ''}"></label><label>Minha parte<input id="fMinha" type="number" step="0.01" value="${R.minha ?? ''}" ${R.id && R.minha !== null && R.minha !== undefined && Math.abs(R.minha - (R.valor - (R.partes || []).reduce((a, p) => a + p.valor, 0))) > 0.01 ? 'data-manual="1"' : ''} ${R.id && (R.minha === null || R.minha === undefined) ? 'data-nulo="1" placeholder="a definir"' : ''} oninput="this.dataset.manual=1"></label>
    <label>Categoria${UI.catSelect('fCat', R.cat || '')}</label><label>Cartão / conta<input id="fConta" list="dlK" value="${esc(R.conta || '')}"></label>
    <label>Começa em<input id="fIni" type="month" value="${R.inicio || V.mes}"></label><label>Termina em (opcional)<input id="fFim" type="month" value="${R.fim || ''}"></label></div>
    <h3 class="mt">Divide com</h3><div id="partes" class="partes" oninput="FA.UI.atualizarDesp()">${(R.partes || []).map(p => parteRow({ pessoa: p.pessoa, valor: p.valor })).join('')}</div>
    <div class="linha"><button class="mini" data-act="addParte">+ Pessoa</button>${R.id ? `<button class="mini prim" data-act="reajustarPartes" title="Ex.: a Netflix subiu de preço. Muda o valor mensal acima e clique aqui: a parte de cada um sobe na mesma proporção.">Reajustar partes pelo novo valor</button>` : ''}
    <button class="mini" data-act="dividirIgual">Dividir igualmente comigo</button></div><input type="hidden" id="fId" value="${R.id || ''}">`;
  ACT.reajustarPartes = () => { const el = $('#fValor'), de = parseFloat(el.dataset.orig), para = num('fValor');
    if (!(de > 0) || !(para > 0)) return UI.toast('Mude o valor mensal primeiro');
    if (Math.abs(de - para) < 0.005) return UI.toast(`O valor ainda é ${brl(de)}. Mude o valor mensal e clique de novo.`);
    const f = para / de; document.querySelectorAll('#partes .pl .pv').forEach(i => { const v = parseFloat(String(i.value).replace(',', '.')); if (v > 0 && !String(i.value).trim().endsWith('%')) i.value = FA.r2(v * f); });
    const mi = $('#fMinha'); if (mi && mi.dataset.manual && mi.value !== '') mi.value = FA.r2(num('fMinha') * f);
    el.dataset.orig = para; atualizarDesp(); UI.toast(`Partes reajustadas em ${((f - 1) * 100).toFixed(1).replace('.', ',')}%. Confira e salve.`); };
  ACT.novaRec = () => UI.abrirModal(`<h2>Novo fixo mensal</h2>${formRec()}${rodape('salvarRec')}`);
  ACT.editarRec = d => { const R = S().recorrencias.find(x => x.id === d.id); UI.abrirModal(`<h2>Editar fixo</h2>${formRec(R)}
    <div class="form mt"><label>Mudança vale a partir de<input id="fDesde" type="month" value="${FA.mAdd(FA.mHoje(), 1)}"></label></div>
    <p style="font-size:12px;color:var(--mut)">Os meses já lançados desse mês em diante são atualizados (valor, divisão e devedores); os que você já marcou como pagos e os meses anteriores ficam como estão. Para trocar quem divide (ex.: alguém saiu da divisão da Netflix), mude a pessoa na lista acima.</p>${rodape('salvarRec', `<button class="perigo" data-act="excluirRec" data-id="${R.id}">Excluir fixo</button><span style="flex:1"></span>`)}`); };
  ACT.salvarRec = () => { const s = S(), id = val('fId'), v = num('fValor'), partes = lerPartes(v);
    const dados = { desc: val('fDesc').trim(), valor: FA.r2(v), cat: val('fCat').trim(), conta: val('fConta').trim(), inicio: val('fIni'), fim: val('fFim') || null,
      minha: minhaCalc(v, partes), partes: partes.map(p => ({ pessoa: p.pessoa, valor: p.valor, desc: val('fDesc').trim() })) };
    if (!dados.desc || !v) return alert('Preencha descrição e valor');
    let extra = '';
    if (id) { const R = Object.assign(s.recorrencias.find(x => x.id === id), dados), desde = val('fDesde');
      if (desde) { const r = FA.aplicarRecDesde(s, R, desde); FA.recalcularAlocacoes(s);
        extra = ` a partir de ${FA.mCurto(desde)}${r.alterados ? ` (${r.alterados} mês(es) já lançados ajustados)` : ''}${r.pulados ? `, ${r.pulados} já pago(s) mantidos` : ''}`; } }
    else s.recorrencias.push(Object.assign({ id: FA.uid('F'), ativo: true }, dados));
    if (dados.cat && !s.config.categorias.includes(dados.cat)) s.config.categorias.push(dados.cat);
    UI.fecharModal(); UI.commit('Fixo salvo' + extra); };
  ACT.excluirRec = d => { if (!confirm('Excluir este fixo? Lançamentos já criados continuam.')) return; S().recorrencias = S().recorrencias.filter(r => r.id !== d.id); UI.fecharModal(); UI.commit('Fixo excluído'); };
})();
