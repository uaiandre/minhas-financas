/* Minhas Finanças - nuvem (Google Apps Script).
   Cole este arquivo inteiro em Extensões > Apps Script da planilha "Minhas Finanças - Nuvem".
   O app (celular e PC) guarda aqui a base completa (estado-atual.json no Drive) e a planilha
   recebe um espelho legível a cada salvamento. Só quem tem o link com o código secreto acessa. */

var SITE = 'https://uaiandre.github.io/minhas-financas/';
var PASTA_NOME = 'Minhas Finanças - Nuvem';
var ABA_CONFIG = 'Configuração';
var ABA_SOBRE = 'Sobre';
var MANTER_DIAS = 60;
var LIMITE_BYTES = 20 * 1024 * 1024;
var FUSO = 'America/Sao_Paulo';

/* ---------------- menu da planilha ---------------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Minhas Finanças')
    .addItem('1. Preparar conexão (gerar link)', 'preparar')
    .addItem('Ver o link de novo', 'verLink')
    .addItem('Trocar código (desconecta todos os aparelhos)', 'trocarCodigo')
    .addToUi();
}

function preparar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), ui = SpreadsheetApp.getUi();
  props_().setProperty('SS_ID', ss.getId());
  garantirPasta_(ss);
  var resp = ui.prompt('Preparar conexão',
    'Cole aqui o endereço do App da Web (começa com https://script.google.com e termina em /exec).\n' +
    'Ele aparece em Implantar > Gerenciar implantações.', ui.ButtonSet.OK_CANCEL);
  if (resp.getSelectedButton() !== ui.Button.OK) return null;
  var url = String(resp.getResponseText() || '').trim();
  if (!urlValida_(url)) { ui.alert('Esse endereço não parece o do App da Web. Ele precisa terminar em /exec. Tente de novo.'); return null; }
  props_().setProperty('URL', url);
  if (!props_().getProperty('CODIGO')) props_().setProperty('CODIGO', novoCodigo_());
  return mostrarLink_();
}

function verLink() {
  if (!props_().getProperty('URL') || !props_().getProperty('CODIGO')) { avisar_('Ainda não preparado. Use o menu Minhas Finanças > 1. Preparar conexão.'); return null; }
  return mostrarLink_();
}

function trocarCodigo() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.alert('Trocar código', 'Todos os aparelhos ficam desconectados até você abrir o link novo neles. Continuar?', ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) return null;
  props_().setProperty('CODIGO', novoCodigo_());
  return verLink();
}

function mostrarLink_() {
  var link = linkDe_();
  escreverConfig_(link);
  try {
    var html = HtmlService.createHtmlOutput(
      '<div style="font:14px Arial;line-height:1.5">' +
      '<p>Abra este link em cada aparelho (celular e PC). Ele conecta o app a esta planilha:</p>' +
      '<p><a href="' + link + '" target="_blank" style="word-break:break-all">' + link + '</a></p>' +
      '<p style="color:#b45309"><b>Não compartilhe este link.</b> Quem tiver ele consegue ver suas finanças.</p>' +
      '<p>O mesmo link fica na aba "' + ABA_CONFIG + '".</p></div>').setWidth(520).setHeight(300);
    SpreadsheetApp.getUi().showModalDialog(html, 'Link de conexão');
  } catch (e) { Logger.log(link); }
  return link;
}

function escreverConfig_(link) {
  var ss = planilha_(), aba = ss.getSheetByName(ABA_CONFIG) || ss.insertSheet(ABA_CONFIG, 0);
  aba.clearContents();
  aba.getRange(1, 1, 4, 2).setValues([
    ['Link de conexão (abra em cada aparelho, NÃO compartilhe)', link],
    ['Endereço do App da Web', props_().getProperty('URL')],
    ['Pasta com a base completa', PASTA_NOME],
    ['Preparado em', new Date()]]);
  aba.getRange(4, 2, 1, 1).setNumberFormat('dd/mm/yyyy hh:mm');
  aba.getRange(1, 1, 4, 1).setFontWeight('bold');
}

/* ---------------- web app ---------------- */
function doGet() {
  return ContentService.createTextOutput('Minhas Finanças: nuvem funcionando.');
}

function doPost(e) {
  var corpo = (e && e.postData && e.postData.contents) || '', r;
  try { r = tratar_(JSON.parse(corpo || '{}'), corpo.length); }
  catch (err) { r = { ok: false, erro: 'pedido' }; }
  if (r && r.__bruto) return ContentService.createTextOutput(r.__bruto).setMimeType(ContentService.MimeType.JSON);
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

function tratar_(p, tamanho) {
  if (tamanho > LIMITE_BYTES) return { ok: false, erro: 'grande' };
  var cod = props_().getProperty('CODIGO');
  if (!cod || String((p && p.codigo) || '') !== cod) return { ok: false, erro: 'codigo' };
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, erro: 'ocupado' };
  try {
    var info = lerInfo_();
    if (p.acao === 'info') return { ok: true, rev: info.rev || 0, salvoEm: info.salvoEm || null, aparelho: info.aparelho || '', nLanc: info.nLanc || 0, planilha: urlPlanilha_() };
    if (p.acao === 'ler') return ler_(info);
    if (p.acao === 'salvar') return salvar_(p, info);
    return { ok: false, erro: 'acao' };
  } finally {
    lock.releaseLock();
  }
}

function ler_(info) {
  if (!info.rev) return { ok: true, rev: 0, salvoEm: null, estado: null };
  var pasta = pastaPorId_(props_().getProperty('PASTA_ID'));
  var it = pasta && pasta.getFilesByName('estado-atual.json');
  if (!it || !it.hasNext()) return { ok: false, erro: 'sem-arquivo' };
  var txt = it.next().getBlob().getDataAsString();
  return { __bruto: '{"ok":true,"rev":' + (info.rev || 0) + ',"salvoEm":' + JSON.stringify(info.salvoEm || null) +
    ',"aparelho":' + JSON.stringify(info.aparelho || '') + ',"estado":' + txt + '}' };
}

function salvar_(p, info) {
  var e = p.estado;
  if (!e || typeof e !== 'object' || !Array.isArray(e.lancamentos) || !Array.isArray(e.receber) || !Array.isArray(e.rendas) || !e.config)
    return { ok: false, erro: 'formato' };
  var rev = info.rev || 0;
  if (!p.forcar && Number(p.revBase) !== rev)
    return { ok: false, erro: 'conflito', rev: rev, salvoEm: info.salvoEm || null, aparelho: info.aparelho || '' };
  var n = e.lancamentos.length;
  /* proteção: um aparelho limpo ou com defeito não pode apagar uma base boa sem confirmação */
  if (!p.forcar && (info.nLanc || 0) > 20 && n < info.nLanc * 0.5)
    return { ok: false, erro: 'encolheu', nLanc: info.nLanc, novo: n };
  var ss = planilha_(), pasta = garantirPasta_(ss), agora = new Date();
  var txt = JSON.stringify(e);
  gravarArquivo_(pasta, 'estado-atual.json', txt);
  gravarArquivo_(pasta, 'estado-' + Utilities.formatDate(agora, FUSO, 'yyyy-MM-dd') + '.json', txt);
  limparAntigos_(pasta);
  info.rev = rev + 1; info.salvoEm = agora.toISOString(); info.aparelho = String(p.aparelho || '').slice(0, 60);
  info.nLanc = n; info.bytes = txt.length;
  var espelhoOk = true;
  try { escreverEspelho_(ss, p.espelho, info, agora); delete info.erroEspelho; }
  catch (err) { espelhoOk = false; info.erroEspelho = String(err && err.message || err).slice(0, 200); }
  salvarInfo_(info);
  return { ok: true, rev: info.rev, salvoEm: info.salvoEm, espelho: espelhoOk };
}

/* ---------------- espelho na planilha ---------------- */
function texto_(v) {
  var s = v == null ? '' : String(v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;   /* nunca vira fórmula */
}
function valor_(v) { if (v === '' || v == null) return ''; var n = Number(v); return isFinite(n) ? Math.round(n * 100) / 100 : ''; }
function data_(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : '';
}
function mesTxt_(mes) {
  var n = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var m = /^(\d{4})-(\d{2})$/.exec(String(mes || ''));
  return m ? m[1] + '-' + m[2] + ' (' + n[+m[2] - 1] + ')' : texto_(mes);
}

function escreverEspelho_(ss, abas, info, agora) {
  if (!Array.isArray(abas)) return;
  var REAL = '"R$" #,##0.00', usadas = [ABA_CONFIG, ABA_SOBRE];
  abas.forEach(function (a) {
    if (!a || !Array.isArray(a.cab) || !Array.isArray(a.linhas)) return;
    var nome = String(a.nome || '').replace(/[\[\]\*\?\/\\:]/g, ' ').slice(0, 60).trim();
    if (!nome || usadas.indexOf(nome) >= 0) return;
    usadas.push(nome);
    var nc = a.cab.length, tipos = a.tipos || [];
    var linhas = [a.cab.map(texto_)];
    a.linhas.forEach(function (l) {
      var o = [];
      for (var j = 0; j < nc; j++) {
        var v = l[j], t = tipos[j];
        o.push(t === 'real' ? valor_(v) : t === 'data' ? data_(v) : t === 'mes' ? mesTxt_(v) : texto_(v));
      }
      linhas.push(o);
    });
    var aba = ss.getSheetByName(nome) || ss.insertSheet(nome);
    tamanho_(aba, linhas.length, nc);
    aba.clearContents();
    tipos.forEach(function (t, j) {
      var f = t === 'real' ? REAL : t === 'data' ? 'dd/mm/yyyy' : '@';
      if (linhas.length > 1) aba.getRange(2, j + 1, linhas.length - 1, 1).setNumberFormat(f);
    });
    aba.getRange(1, 1, linhas.length, nc).setValues(linhas);
    aba.getRange(1, 1, 1, nc).setFontWeight('bold');
    aba.setFrozenRows(1);
  });
  var sobre = ss.getSheetByName(ABA_SOBRE) || ss.insertSheet(ABA_SOBRE);
  sobre.clearContents();
  sobre.getRange(1, 1, 6, 2).setValues([
    ['Atualizado em', agora], ['Por', texto_(info.aparelho || '')], ['Versão da base', info.rev],
    ['Lançamentos', info.nLanc], ['App', SITE],
    ['Aviso', 'Esta planilha é um espelho para consulta. Mudanças feitas aqui NÃO voltam para o app.']]);
  sobre.getRange(1, 2, 1, 1).setNumberFormat('dd/mm/yyyy hh:mm');
  sobre.getRange(1, 1, 6, 1).setFontWeight('bold');
  ss.getSheets().forEach(function (s) {
    if (usadas.indexOf(s.getName()) < 0 && ss.getSheets().length > 1) ss.deleteSheet(s);
  });
}

function tamanho_(aba, nl, nc) {
  var mr = aba.getMaxRows(), mc = aba.getMaxColumns();
  if (mr < nl) aba.insertRowsAfter(mr, nl - mr);
  if (mc < nc) aba.insertColumnsAfter(mc, nc - mc);
}

/* ---------------- apoio ---------------- */
function urlValida_(u) { return /^https:\/\/script\.google\.com\/(a\/macros\/[^\/]+|macros)\/s\/[A-Za-z0-9_-]+\/exec$/.test(u); }
function linkDe_() {
  return SITE + '#nuvem=' + encodeURIComponent(props_().getProperty('URL')) + '&codigo=' + props_().getProperty('CODIGO');
}
function novoCodigo_() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8); }
function props_() { return PropertiesService.getScriptProperties(); }
function lerInfo_() { try { return JSON.parse(props_().getProperty('INFO') || '{}'); } catch (e) { return {}; } }
function salvarInfo_(info) { props_().setProperty('INFO', JSON.stringify(info)); }
function avisar_(msg) { try { SpreadsheetApp.getUi().alert(msg); } catch (e) { Logger.log(msg); } }
function planilha_() {
  var id = props_().getProperty('SS_ID');
  if (id) return SpreadsheetApp.openById(id);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  props_().setProperty('SS_ID', ss.getId());
  return ss;
}
function urlPlanilha_() { try { return planilha_().getUrl(); } catch (e) { return ''; } }
function pastaPorId_(id) {
  if (!id) return null;
  try { return DriveApp.getFolderById(id); } catch (e) { return null; }
}
function garantirPasta_(ss) {
  var p = pastaPorId_(props_().getProperty('PASTA_ID'));
  if (p) return p;
  p = DriveApp.createFolder(PASTA_NOME);
  props_().setProperty('PASTA_ID', p.getId());
  try { DriveApp.getFileById(ss.getId()).moveTo(p); } catch (e) { /* fica onde está */ }
  return p;
}
function gravarArquivo_(pasta, nome, txt) {
  var it = pasta.getFilesByName(nome);
  if (it.hasNext()) it.next().setContent(txt);
  else pasta.createFile(nome, txt, 'application/json');
}
function limparAntigos_(pasta) {
  var it = pasta.getFiles(), diarios = [];
  while (it.hasNext()) {
    var f = it.next();
    if (/^estado-\d{4}-\d{2}-\d{2}\.json$/.test(f.getName())) diarios.push(f);
  }
  diarios.sort(function (a, b) { return a.getName() < b.getName() ? 1 : -1; });
  diarios.slice(MANTER_DIAS).forEach(function (f) { f.setTrashed(true); });
}
