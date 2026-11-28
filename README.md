# 💰 CaixaPro — Controle Financeiro & Fluxo de Caixa (PWA)

![Status](https://img.shields.io/badge/Status-Em%20Produ%C3%A7%C3%A3o-10b981?style=for-the-badge)
![Architecture](https://img.shields.io/badge/Architecture-Serverless%20%2F%20Offline--First-3b82f6?style=for-the-badge)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6%2B-f7df1e?style=for-the-badge&logo=javascript&logoColor=black)
![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-CDN-38bdf8?style=for-the-badge&logo=tailwind-css&logoColor=white)
![Chart.js](https://img.shields.io/badge/Chart.js-Analytics-ff6384?style=for-the-badge&logo=chartdotjs&logoColor=white)

> **Aplicação web estática (SPA + PWA) projetada para gestão financeira diária de pequenos negócios e operações de delivery**, combinando ergonomia *Mobile-First*, persistência offline e sincronização em nuvem sem custo de infraestrutura.

🔗 **Acesse a aplicação:** [https://CleyGB-Dev.github.io/fluxo-loja/](https://CleyGB-Dev.github.io/fluxo-loja/)

---

## 🎯 O Problema Real & A Solução

Operações comerciais corridas (como balcão e delivery) sofrem com dois gargalos na gestão financeira diária:
1. **Atrito operacional:** Planilhas tradicionais são difíceis de operar no celular durante o expediente, fazendo com que pequenos gastos e descontos passem batidos.
2. **Ilusão de faturamento:** Lançar o valor bruto de vendas em aplicativos ou maquininhas sem descontar taxas percentuais mascara o lucro líquido real, além de misturar vendas futuras (a receber) com o saldo efetivamente disponível em caixa.

O **CaixaPro** resolve isso entregando uma interface estilo *fintech* otimizada para uso com uma mão, cálculo automático de taxas por canal e sincronização entre dispositivos sem depender de servidores pagos.

---

## 🏗️ Decisões de Arquitetura & Engenharia

Este projeto foi construído sob a restrição intencional de **custo zero de hospedagem e zero etapa de build**, mantendo comportamento próximo a um aplicativo nativo:

* **Persistência Offline-First (`localStorage`):** Todas as leituras e escritas ocorrem instantaneamente no armazenamento local, garantindo zero latência mesmo em conexões instáveis.
* **Nuvem Serverless via GitHub Gist API:** Para permitir o uso contínuo entre smartphone e desktop sem backend dedicado, a aplicação integra-se diretamente à API REST do GitHub, versionando o estado da aplicação em um arquivo JSON privado (`financeiro-loja.json`) autenticado via *Personal Access Token*.
* **Progressive Web App (PWA):** Implementação de `manifest.json` e `service-worker.js` com estratégia *Cache-First* para assets estáticos e bypass automático para requisições de API externa, permitindo instalação na tela inicial (Android/iOS) e funcionamento 100% offline.
* **Segurança Client-Side:** Tela de bloqueio rápido com PIN numérico de 4 dígitos armazenado via hashing local para proteger a visualização de métricas sensíveis no dispositivo.

---

## ✨ Funcionalidades Principais

* **📊 Dashboard Executivo & KPIs em Tempo Real:** Visão imediata de Faturamento Bruto, Gastos/Taxas, Lucro Líquido Real e Margem de Lucro (%).
* **💵 Regime de Caixa vs. Competência:** Separação clara entre valores **Efetivados (Em Caixa)** e valores **Pendentes / A Receber** (ex: repasses agendados de plataformas), com alternância de status em 1 toque no extrato.
* **🧮 Motor de Taxas Automáticas por Categoria:** Configuração de alíquotas padrão por canal (ex: `27%` para apps de delivery). Ao lançar uma venda bruta, o sistema calcula o valor líquido em tempo real e registra o desconto automaticamente no extrato.
* **⚡ Atalhos de 1 Toque & Lançamento em Lote:** Barra superior de templates configuráveis para despesas/receitas recorrentes e modo *"Salvar e Adicionar Outro"* para agilizar o fechamento de turno.
* **📈 Análise Visual Interativa (Chart.js):** Gráficos dinâmicos de distribuição de receitas, maiores centros de custo e comparativo diário de entradas vs. saídas.
* **💾 Redundância de Dados:** Exportação e importação manual de backups completos em formato `.json`.

---

## 🛠️ Stack Tecnológica

* **Core:** HTML5 Semântico, Vanilla JavaScript (ES6+ modularizado)
* **Estilização:** Tailwind CSS (Dark/Light Mode nativo, layout responsivo *Mobile-First*)
* **Visualização de Dados:** Chart.js & Lucide Icons
* **APIs & Browser Specs:** Fetch API (GitHub Gist REST API), Web Storage API (`localStorage`), Service Workers API, Web App Manifest

---

## 🚀 Como Executar ou Implantar

Como a aplicação não exige transpilação ou *bundlers*, basta servir os arquivos estáticos:

1. Faça um fork ou clone este repositório:

   ```bash
   git clone [https://github.com/CleyGB-Dev/fluxo-loja.git](https://github.com/CleyGB-Dev/fluxo-loja.git)
