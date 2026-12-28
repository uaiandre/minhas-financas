# Minhas Finanças

App pessoal de controle financeiro (gastos, faturas de cartão, quem me deve, renda, VR/VA, caixinhas).
Funciona no navegador do PC e do celular (pode ser instalado como app) e guarda os dados:

1. neste aparelho (IndexedDB), para funcionar sem internet;
2. numa planilha no Google Drive do dono, por um Apps Script (`nuvem-google/Codigo.gs`), que guarda a base completa,
   uma cópia por dia e abas legíveis.

Este repositório tem só o código. Nenhum dado pessoal fica aqui: o endereço da planilha e o código de acesso
ficam apenas nos aparelhos conectados.
