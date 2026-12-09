# Design das Interfaces (Web e Terminal)

> Design · rodada 4 (fechada — fim da fase 2). Atende aos requisitos `RF-UI-01` a `RF-UI-03`, `RNF-03`, `RNF-05` e `RNF-06`. As decisões desta rodada (`D-29` e `D-30`) estão em [decisoes.md](../decisoes.md).

## Regra central (`RF-UI-01`)

As duas interfaces são apenas cascas finas em cima do mesmo agente (`sendMessage` e `resetConversation` de [03-agente.md](03-agente.md)). Nenhuma regra de negócio, prompt ou acesso direto à loja ou à Anthropic existe em `src/interfaces/` ou `public/`.

Na inicialização (tanto da web quanto do terminal), se `ANTHROPIC_API_KEY` estiver ausente ou vazia no `.env`, o processo encerra com uma mensagem clara em português explicando como preencher o `.env` (`RNF-03`).

## 1. Interface Web (`src/interfaces/web.ts` e `public/`)

O servidor Express sobe na porta `3000` (configurável por `WEB_PORT` no `.env`, `D-21`), serve os arquivos estáticos de `public/` e expõe dois endpoints em JSON (`D-20`).

### Endpoints do servidor web

| Rota | Entrada | Saída `200` | Erros |
| --- | --- | --- | --- |
| `GET /` | — | `public/index.html` | — |
| `POST /chat` | `{ conversationId, message }` | `{ reply, toolsCalled }` | `400` se `conversationId` ou `message` vier vazio/inválido; `500`/`503` com `{ error }` em português se algo inesperado falhar (`RF-UI-02.5`) |
| `POST /chat/reset` | `{ conversationId }` | `{ ok: true }` | `400` se `conversationId` faltar |

- **`toolsCalled`:** lista de `{ name, display, ok }` retornada pelo agente (`D-28`).
- **Segurança:** mensagens de erro para o cliente web nunca expõem stack trace nem a `ANTHROPIC_API_KEY` (`RNF-03`).

### Página web (`public/index.html`, `public/style.css`, `public/app.js`)

HTML, CSS e JavaScript puro, sem framework nem bundler (`D-04`, `RNF-05`).

- **Uma conversa por aba (`RF-UI-02.2`):** ao carregar a página, `app.js` gera `let conversationId = crypto.randomUUID()` apenas em memória da aba (não usa `localStorage` compartilhado). Duas abas abertas nunca misturam históricos.
- **Saudação inicial (`D-30`):** mensagem fixa de boas-vindas do Lino renderizada no cliente (sem chamada à Anthropic).
- **Fluxo de envio (`RF-UI-02.3` a `RF-UI-02.5`):**
  1. Cliente digita e envia (Enter ou botão "Enviar"). Mensagens vazias ou só com espaços são ignoradas.
  2. A mensagem do cliente aparece na conversa; o campo de texto e o botão ficam desabilitados e surge o balão `"Lino está pensando…"` (evita envio duplicado).
  3. O navegador chama `POST /chat` com `{ conversationId, message }`.
  4. **Sucesso:** remove `"Lino está pensando…"`, exibe a resposta do Lino e, logo abaixo dela, a linha discreta de ferramentas usadas no turno (ex.: `Ferramentas: get_product(3)` ou `Ferramentas: nenhuma`, `D-29`).
  5. **Falha (`RF-UI-02.5`):** remove `"Lino está pensando…"`, exibe um aviso claro em português (ex.: *"Não foi possível falar com o Lino agora. Tente novamente."*) sem quebrar a página, reabilita o campo e permite tentar de novo.
- **Botão "Nova conversa" (`RF-UI-02.6`, `D-12`, `CA-20`):**
  1. Se não houver envio em andamento, chama `POST /chat/reset` com o `conversationId` atual (melhor esforço: mesmo se falhar, a tela recomeça limpa).
  2. Gera um novo `conversationId = crypto.randomUUID()`.
  3. Limpa as mensagens da tela e exibe novamente a saudação inicial (`D-30`).

## 2. Interface Terminal (`src/interfaces/cli.ts`)

Executa com `npm run cli`, usando `readline/promises` nativo do Node.js e um `conversationId = crypto.randomUUID()` para a sessão (`RF-UI-03`).

1. Imprime cabeçalho curto (`Lino · MuryBeauty — digite "sair" para encerrar`) e entra no loop.
2. Lê a linha após `Você: `. Se vazia, volta ao prompt.
3. Se `input.trim().toLowerCase() === "sair"` (`RF-UI-03.2`), encerra com despedida curta e código `0`.
4. Mostra `Lino está pensando...` enquanto chama `sendMessage(conversationId, input)`.
5. Exibe a linha de ferramentas (`[ferramentas] get_product(3)` ou `[ferramentas] nenhuma`, `D-14`, `D-28`, `D-29`) e em seguida `Lino: <reply>`.
6. Se `sendMessage` lançar erro inesperado (`RF-UI-03.4`), imprime `[erro] Não foi possível obter resposta agora. Tente novamente.` e continua aceitando mensagens.

## Variáveis de ambiente (`.env.example`, `RNF-03`, `RNF-06`)

```dotenv
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=claude-sonnet-5-5
ANTHROPIC_EFFORT=low
API_PORT=3001
WEB_PORT=3000
API_BASE_URL=http://localhost:3001
```

Com o `.env` configurado após `npm install`, dá para subir com 1 comando ou em processos separados (`RNF-06`, `D-21`, `D-31`):
- **API + Web em um comando:** `npm start`
- **API + Terminal em um comando:** `npm run start:cli`
- **Em dois terminais separados:** `npm run api` no primeiro e `npm run web` (ou `npm run cli`) no segundo.

## Decisões desta rodada

| ID | Em uma linha |
| -- | ------------ |
| D-29 | Mostrar `Ferramentas: nenhuma` explicitamente quando nenhuma tool rodar |
| D-30 | Saudação fixa inicial do Lino na página web ao abrir e ao reiniciar |
