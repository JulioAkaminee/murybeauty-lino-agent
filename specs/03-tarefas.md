# 03 · Tarefas de implementação

> Fase 3 (planejamento de execução). Cada tarefa aponta para os requisitos (`RF-*`, `RNF-*`), decisões (`D-*`) e documentos de design em [02-design/](02-design/01-arquitetura.md), e só é considerada pronta após passar na sua verificação.

## Ordem de execução

```text
T1 (base TS + config)
 ├─► T2 (dados da loja) ─► T3 (rotas + testes da API)
 └─► T4 (4 tools HTTP + testes) ─► T5 (prompt) ─► T6 (loop + testes)
                                                     ├─► T7 (CLI)
                                                     └─► T8 (Web)
                                                           └─► T9 (CA-01..CA-20) ─► T10 (README final)
```

---

### Bloco 1 · Base do projeto

#### T1 · Inicializar pacote Node.js e TypeScript estrito
- **Referências:** `RNF-01`, `RNF-02`, `RNF-03`, `RNF-05`, `RNF-06`, [01-arquitetura.md](02-design/01-arquitetura.md), [04-interface.md](02-design/04-interface.md).
- **O que fazer:**
  - Criar `package.json` com dependências (`express`, `@anthropic-ai/sdk`, `dotenv`) e devDependencies (`typescript`, `tsx`, `@types/express`, `@types/node`).
  - Configurar scripts: `api`, `web`, `cli`, `typecheck` (`tsc --noEmit`) e `test` (`tsx --test`).
  - Criar `tsconfig.json` com `"strict": true`.
  - Criar módulo leve de leitura/validação de ambiente (ex.: `src/config.ts`) com defaults de porta e checagem clara de `ANTHROPIC_API_KEY` para o processo do Lino.
- **Verificação:** `npm install` e `npm run typecheck` passam sem erros.

---

### Bloco 2 · API da MuryBeauty (`src/api/`)

#### T2 · Modelos e store inicial em memória
- **Referências:** `RF-API-05`, `RNF-04`, `D-22`, `D-24`, [02-api.md](02-design/02-api.md).
- **O que fazer:**
  - Criar `src/api/types.ts` (`ProductSummary`, `Product`, `OrderItem`, `Order`, `OrderStatus`, `ApiErrorBody`).
  - Criar `src/api/data.ts` exportando `createStore()` com os 8 produtos (5 categorias, 2 séruns, 2 esgotados) e os 4 pedidos de exemplo (`1040` a `1043`), iniciando `nextOrderId` em `1044`.
- **Verificação:** `npm run typecheck` passa e todos os valores estão inteiros em centavos.

#### T3 · Servidor Express, validações tudo-ou-nada e testes da API
- **Referências:** `RF-API-01` a `RF-API-06`, `RNF-07`, `D-06`, `D-07`, `D-08`, `D-23`, `D-25`, [02-api.md](02-design/02-api.md).
- **O que fazer:**
  - Criar `src/api/app.ts` (desacoplado do `listen` para facilitar testes) com:
    - middleware de log (`método`, `rota`, `status`, `ms`);
    - `GET /products` e `?inStock=true|false` (`400 INVALID_QUERY` para outros valores);
    - `GET /products/:id` e `GET /orders/:id` (`400 INVALID_ID`, `404 *_NOT_FOUND`);
    - `POST /orders` com a ordem estrita de validação (`INVALID_JSON` → `INVALID_ORDER_PAYLOAD` → `INVALID_ORDER_ITEM` → `DUPLICATE_PRODUCT` → `PRODUCT_NOT_FOUND` → `INSUFFICIENT_STOCK` `422` listando todos os itens sem estoque → efetivação atômica `201`);
    - fallback `404 ROUTE_NOT_FOUND` e middleware global de erro no envelope único `{ error: { code, message, details? } }`.
  - Criar `src/api/server.ts` subindo a API na `API_PORT` (`3001`).
  - Criar `tests/api.test.ts` usando `node:test` + `node:assert/strict`.
- **Verificação:** `npm test` valida todas as rotas, estoque tudo-ou-nada, produto repetido, snapshot de preço/nome e formato único de erro; `npm run api` sobe e responde em `http://localhost:3001/products`.

---

### Bloco 3 · Ferramentas HTTP (`src/tools/`)

#### T4 · Definir e testar as 4 ferramentas do Lino
- **Referências:** `RF-AGT-01`, `RF-AGT-09`, `RNF-07`, `D-05`, `D-06`, `D-07`, `D-28`, [03-agente.md](02-design/03-agente.md).
- **O que fazer:**
  - Criar `src/tools/client.ts` com chamadas `fetch` para `API_BASE_URL` e `AbortSignal.timeout(5000)`, tratando falha de conexão/timeout sem lançar exceção não tratada.
  - Criar `src/tools/index.ts` com os schemas `Tool[]` da Anthropic (`list_products`, `get_product`, `get_order_status`, `create_order`), validação local de tipos/inteiros positivos, `executeTool`, `formatToolCall` (`D-28`) e log `[tool]`.
  - Criar `tests/tools.test.ts` testando argumentos inválidos, erro `422` da loja repassado com `is_error: true`, loja indisponível (`CA-19`) e formatação `display`.
- **Verificação:** `npm run typecheck` e `npm test` passam.

---

### Bloco 4 · Agente Lino (`src/agent/`)

#### T5 · System prompt do Lino em português
- **Referências:** `RF-AGT-04` a `RF-AGT-08`, `D-02`, `D-05` a `D-11`, `D-13`, `D-16`, [03-agente.md](02-design/03-agente.md).
- **O que fazer:**
  - Criar `src/agent/prompt.ts` com instruções objetivas cobrindo persona MuryBeauty, conversão de centavos para `R$`, proibição de inventar dados ou fazer contas, recusa de recomendação (`D-02`), busca por nome (`D-05`), compra direta (`D-09`), junção de itens repetidos (`D-07`), desambiguação em uma pergunta por vez (`D-10`), estoque insuficiente (`D-08`) e oferta de pedido novo citando o nome do produto (`D-11`, `D-16`).
- **Verificação:** conferência ponto a ponto com `01-requisitos/03-agente.md` e `npm run typecheck`.

#### T6 · Loop do agente, memória por conversa e testes unitários
- **Referências:** `RF-AGT-02`, `RF-AGT-03`, `RF-AGT-10`, `D-17` a `D-20`, `D-26`, `D-27`, [03-agente.md](02-design/03-agente.md).
- **O que fazer:**
  - Criar `src/agent/loop.ts` expondo `sendMessage(conversationId, userMessage)` e `resetConversation(conversationId)`.
  - Usar `Map` de históricos em memória + trava por `conversationId`, `client.messages.create` com `ANTHROPIC_MODEL` (`claude-sonnet-5-5`), `output_config: { effort }` (`low`), `max_tokens: 4096` e `MAX_STEPS = 8`.
  - Preservar blocos `thinking` + `tool_use` no histórico, implementar rollback para `historyCheckpoint` em erro da Anthropic, tratar `refusal`/`max_tokens` (`D-19`) e retornar confirmação de `createdOrderInTurn` caso falhe após `create_order`.
  - Criar `tests/agent.test.ts` com cliente mockado da Anthropic testando ciclo `tool_use` → `end_turn`, preservação do histórico, `MAX_STEPS`, `resetConversation`, rollback em erro e fallback pós-`create_order`.
- **Verificação:** `npm run typecheck` e `npm test` passam.

---

### Bloco 5 · Interfaces (`src/interfaces/` e `public/`)

#### T7 · Interface de terminal (`npm run cli`)
- **Referências:** `RF-UI-01`, `RF-UI-03`, `D-14`, `D-28`, `D-29`, [04-interface.md](02-design/04-interface.md).
- **O que fazer:**
  - Criar `src/interfaces/cli.ts` usando `readline/promises`, checagem inicial da `ANTHROPIC_API_KEY`, comando `sair`, exibição de `[ferramentas] ...` (ou `nenhuma`) e captura de erro mantendo o loop ativo.
- **Verificação:** com `npm run api` rodando, iniciar `npm run cli`, trocar 2 mensagens (uma com tool e uma sem) e sair com `sair`.

#### T8 · Servidor web e página de chat (`npm run web`)
- **Referências:** `RF-UI-01`, `RF-UI-02`, `RNF-05`, `D-04`, `D-12`, `D-20`, `D-29`, `D-30`, [04-interface.md](02-design/04-interface.md).
- **O que fazer:**
  - Criar `src/interfaces/web.ts` com `GET /`, `POST /chat` e `POST /chat/reset` na `WEB_PORT` (`3000`).
  - Criar `public/index.html`, `public/style.css` e `public/app.js` em HTML/CSS/JS puro: `conversationId` em memória por aba, saudação inicial fixa (`D-30`), indicador `"Lino está pensando…"` com bloqueio de envio simultâneo, exibição das ferramentas abaixo de cada resposta (`Ferramentas: ...`), aviso claro em falhas e botão `"Nova conversa"`.
- **Verificação:** subir `npm run api` e `npm run web`, testar em `http://localhost:3000` duas abas independentes, indicador de carregamento, erro com API desligada e botão `"Nova conversa"`.

---

### Bloco 6 · Validação final e entrega

#### T9 · Executar e registrar os 20 cenários de aceite (`CA-01` a `CA-20`)
- **Referências:** [06-cenarios-de-aceite.md](01-requisitos/06-cenarios-de-aceite.md), `D-15`, `D-16`, Princípio 3.
- **O que fazer:**
  - Reiniciar `npm run api` para garantir dados originais.
  - Rodar `CA-01` a `CA-13` em sequência numa única conversa (`D-15`) registrando entradas, ferramentas chamadas e respostas reais do Lino.
  - Rodar `CA-14` a `CA-20` em conversas separadas (incluindo desligar a API no `CA-19` e resetar na web no `CA-20`).
  - Se algum cenário falhar ou exigir ajuste no prompt/código, atualizar a spec antes se houver mudança de comportamento (Princípio 3) e retestar.
- **Verificação:** todos os 20 cenários passam sem invenção de dados, sem quebra e com as ferramentas esperadas.

#### T10 · Escrever o `README.md` final na raiz
- **Referências:** `RNF-03`, `RNF-06`, Princípio 8, [README.md](../README.md).
- **O que fazer:**
  - Atualizar o [README.md](../README.md) removendo o aviso de construção e incluindo as seções exigidas:
    - visão geral do projeto e arquitetura;
    - como rodar (`npm install`, `.env`, `npm run api` e `npm run web` ou `npm run cli`);
    - modelo e variáveis de ambiente;
    - resumo das decisões técnicas com link para [specs/decisoes.md](decisoes.md);
    - o que faria diferente com mais tempo (ex.: streaming via SSE, edição/cancelamento de pedido, persistência em banco);
    - transcrição real dos testes de aceite rodando com as ferramentas chamadas.
- **Verificação:** conferir links, comandos exatos do `README.md` e rodar `npm run typecheck` e `npm test` após a última edição.
