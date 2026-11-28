# CaixaPro — Controle Financeiro e Fluxo de Caixa

Aplicação web estática (SPA + PWA) projetada para rodar gratuitamente no **GitHub Pages**, com armazenamento offline via `localStorage`, sincronização na nuvem via **GitHub Gist API**, cálculo automático de taxas por canal, regime de caixa vs. competência e bloqueio por PIN.

## Como Publicar no GitHub Pages

1. Crie um novo repositório no GitHub (público ou privado).
2. Envie os 5 arquivos (`index.html`, `app.js`, `manifest.json`, `service-worker.js` e `README.md`) para a raiz do repositório (`main`).
3. No repositório, acesse **Settings** > **Pages**.
4. Em **Build and deployment**, selecione **Deploy from a branch**, escolha a branch `main` e a pasta `/ (root)`, e clique em **Save**.
5. Em cerca de 1 minuto, seu link estará no ar (`https://seu-usuario.github.io/nome-do-repo/`).

## Como Instalar no Celular (PWA)

- **Android (Chrome):** Abra o link, toque nos três pontinhos (`⋮`) no canto superior direito e selecione **Adicionar à tela inicial** ou **Instalar aplicativo**.
- **iOS (Safari):** Abra o link, toque no ícone de **Compartilhar** e selecione **Adicionar à Tela de Início**.

## Como Ativar a Sincronização Automática na Nuvem (GitHub Gist)

Para sincronizar seus lançamentos entre o celular e o computador sem pagar servidor:

1. No GitHub, acesse **Settings** > **Developer settings** > **Personal access tokens** > **Tokens (classic)**.
2. Clique em **Generate new token (classic)**.
3. Dê um nome (ex: `CaixaPro Sync`), marque **apenas** a caixa **`gist`** e gere o token.
4. Copie o token gerado (`ghp_...`).
5. Abra o app, toque no ícone de **Engrenagem (Configurações)**, cole o token no campo **GitHub Personal Access Token** (deixe o Gist ID vazio na primeira vez) e clique em **Salvar e Sincronizar Gist**.
6. O sistema criará automaticamente um Gist privado na sua conta e preencherá o **Gist ID**. Para conectar outro aparelho, basta colar o mesmo Token e o Gist ID gerado.