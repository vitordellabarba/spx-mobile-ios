# Como instalar o App Nativo SPX Gestor no iPhone (Conectado ao Google Cloud Run)

Este app abre `https://spx.shopee.com.br/` nativamente (você faz login normal direto no celular, sem extensão e sem precisar de PC no dia a dia) e baixa automaticamente a última versão do script direto do seu **Google Cloud Run**:
`https://spx-gestor-3235795376.southamerica-east1.run.app/spx_mobile_suite_v6.js`

---

## Passo a Passo Rápido (no seu Mac com Xcode)

1. **Abra o projeto pronto:**
   - Extraia o `SPXGestorApp.zip` no seu Mac e dê **2 cliques** em **`SPXGestorApp.xcodeproj`**.
2. **Selecione sua conta Apple:**
   - Clique em **SPXGestorApp** (ícone azul no topo esquerdo do Xcode) &rarr; aba **Signing & Capabilities**.
   - Em **Team**, selecione seu Apple ID (se não aparecer, clique em *Add an Account...* e entre com seu Apple ID gratuito).
   - Em **Bundle Identifier**, mude `com.spxgestor.mobileapp` para algo único seu (ex.: `com.vitor.spxgestor`).
3. **Instale no iPhone:**
   - Conecte o iPhone no Mac pelo cabo, selecione o seu **iPhone** no topo do Xcode e clique em **Play (▶)**.
   - Na 1ª vez no iPhone: vá em **Ajustes > Geral > Gestão de VPN e Dispositivo**, toque no seu Apple ID e toque em **Confiar**.
   - *(Se o iOS 16+ pedir Modo Desenvolvedor: **Ajustes > Privacidade e Segurança > Modo Desenvolvedor > Ativar**.)*

## Como funciona a atualização pela nuvem
- Toda vez que você abrir o app (ou puxar a tela para baixo para recarregar), ele busca o `spx_mobile_suite_v6.js` no seu **Cloud Run** e atualiza o app sozinho, sem precisar reinstalar pelo cabo!
