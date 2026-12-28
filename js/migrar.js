/* Migrações de estrutura: rodam sozinhas ao abrir o app, uma vez por base (ids fixos em s.ajustesFeitos).
   Este arquivo é público (GitHub): NUNCA colocar aqui dados pessoais (nomes, valores, descrições).
   Ajustes pontuais de dados são aplicados direto na base da nuvem. */
(function (g) {
  const FA = g.FA;
  const AJUSTES = [];
  FA.migrar = s => {
    s.ajustesFeitos = s.ajustesFeitos || []; const msgs = [];
    for (const a of AJUSTES) if (!s.ajustesFeitos.includes(a.id)) { msgs.push(...a.f(s)); s.ajustesFeitos.push(a.id); }
    FA.ajustesNovos = msgs; return s;
  };
})(typeof window !== 'undefined' ? window : globalThis);
