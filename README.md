# 💰 CaixaPro — Controle Financeiro & Fluxo de Caixa (PWA)

![Status](https://img.shields.io/badge/Status-Em%20Produ%C3%A7%C3%A3o-10b981?style=for-the-badge)
![Architecture](https://img.shields.io/badge/Architecture-Serverless%20%2F%20Offline--First-3b82f6?style=for-the-badge)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6%2B-f7df1e?style=for-the-badge&logo=javascript&logoColor=black)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-CDN-38bdf8?style=for-the-badge&logo=tailwind-css&logoColor=white)
![Chart.js](https://img.shields.io/badge/Chart.js-Analytics-ff6384?style=for-the-badge&logo=chartdotjs&logoColor=white)

> **Aplicação web estática (SPA + PWA) projetada para gestão financeira diária de pequenos negócios e operações de delivery**, combinando ergonomia *Mobile-First*, persistência offline, autenticação por usuário sobre GitHub Gists e sincronização adaptativa sem custo de infraestrutura.

🔗 **Acesse a aplicação:** [https://CleyGB-Dev.github.io/fluxo-loja/](https://CleyGB-Dev.github.io/fluxo-loja/)

---

## 🎯 O Problema Real & A Solução

Operações comerciais corridas (como balcão e delivery) sofrem com gargalos claros no controle financeiro diário:
1. **Atrito operacional:** Planilhas são lentas ou difíceis de operar no celular durante o expediente, fazendo com que despesas pequenas e descontos fiquem sem registro.
2. **Ilusão de faturamento:** Lançar o valor bruto de vendas em aplicativos ou maquininhas sem descontar taxas percentuais esconde o lucro líquido real e mistura repasses futuros com o saldo efetivamente disponível em caixa.
3. **Troca de contexto e múltiplos dispositivos:** Decorar IDs de Gist ou reenviar formulários longos de login a cada sessão atrapalha o uso rápido entre celular e computador.

O **CaixaPro** resolve isso com interface estilo *fintech* pensada para uso rápido, cálculo automático de taxas por categoria, acesso por usuário e senha com resolução automática de Gist e sincronização em segundo plano sem servidor próprio.

---

## 🏗️ Decisões de Arquitetura & Engenharia

Este projeto mantém **custo zero de hospedagem e zero etapa de build**, entregando comportamento próximo a um aplicativo nativo:

- **Persistência Offline-First (`localStorage`):** Leituras e gravações acontecem localmente de forma imediata, mantendo o caixa funcional mesmo com sinal instável.
- **Acesso por Usuário + Senha via GitHub Gist API:** Autenticação e cadastro gerenciam um Gist índice (`caixapro-users.json`) com hash de senha (`SHA-256` via Web Crypto API) e vinculam automaticamente o Gist privado de dados (`financeiro-loja.json`) de cada usuário, exibindo o `@usuario` no cabeçalho e ocultando os campos de login após autenticar (com logout direto).
- **Merge Incremental & Exclusão Rastreada:** Combina estados locais e remotos por `updatedAt` por item e registra exclusões em `deletedIds` (com limpeza periódica), evitando que itens apagados voltem após uma sincronização.
- **Polling Adaptativo & Controle de Visibilidade:** Sincroniza alterações com debounce, pausa polling quando a aba fica oculta e ajusta o intervalo automaticamente conforme a atividade recente do usuário (`10s` em uso ativo e `30s` em ociosidade).
- **Progressive Web App (PWA):** Configurado com `manifest.json` e `service-worker.js` para instalação na tela inicial e carregamento rápido de assets estáticos.
- **Segurança Client-Side:** Bloqueio opcional por PIN numérico de 4 dígitos e alternância de visibilidade (`mostrar/ocultar`) nos campos de token e senha no modal de configurações.

---

## ✨ Funcionalidades Principais

- **👤 Identidade na Tela Inicial & Sessão Limpa:** Exibe `@usuario` no topo após o login e substitui os campos de acesso pelo resumo da conta conectada com botão de **Logout**.
- **📊 Dashboard Executivo & KPIs em Tempo Real:** Acompanhamento de Entradas, Saídas, Saldo Líquido, Margem (%) e saldo efetivado em caixa.
- **💵 Efetivado vs. Pendente:** Separação entre valores já recebidos/pagos e valores a receber ou a pagar, com alternância rápida diretamente no extrato.
- **🧮 Motor de Taxas Automáticas por Categoria:** Definição de taxa percentual por categoria de entrada (ex: `27%` em delivery) com prévia de bruto/taxa/líquido e lançamento automático da taxa como saída quando ativado.
- **⚡ Atalhos de 1 Toque & Lançamento em Lote:** Barra de atalhos configuráveis para lançamentos recorrentes e botão **Salvar e Novo** para agilizar o registro sequencial.
- **📅 Filtros de Período e Busca no Extrato:** Filtros por *Hoje*, *7 Dias*, *Este Mês*, *Mês Passado*, *Personalizado* e *Tudo*, além de busca textual e filtros por tipo e status.
- **📈 Gráficos Interativos (Chart.js):** Visualizações de entradas por categoria, saídas por categoria e evolução diária de entradas vs. saídas.
- **💾 Backup & Restauração em JSON:** Exportação e importação de dados com mesclagem, carga de dados de exemplo e limpeza de lançamentos.

---

## 🛠️ Stack Tecnológica

- **Core:** HTML5 Semântico, Vanilla JavaScript (ES6+)
- **Estilização:** Tailwind CSS (Dark/Light Mode nativo, layout responsivo *Mobile-First*)
- **Visualização de Dados:** Chart.js & Lucide Icons
- **APIs & Browser Specs:** Fetch API (GitHub Gist REST API), Web Storage API (`localStorage`), Web Crypto API (`crypto.subtle`), Service Workers API, Web App Manifest

---

## 🚀 Como Executar ou Implantar

Como o projeto é composto por arquivos estáticos sem etapa de build, você pode abri-lo via servidor local ou publicar no GitHub Pages:

1. Clone o repositório:

   ```bash
   git clone [https://github.com/CleyGB-Dev/fluxo-loja.git](https://github.com/CleyGB-Dev/fluxo-loja.git)
