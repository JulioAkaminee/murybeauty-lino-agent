# Design do Agente (Lino) e Ferramentas

> Design · rodada 3 (fechada). Atende aos requisitos `RF-AGT-01` a `RF-AGT-10`, `RNF-03`, `RNF-07` e `RNF-08`. As decisões desta rodada (`D-26` a `D-28`) estão em [decisoes.md](../decisoes.md).

## Contrato público do agente (`src/agent/`)

Tanto a interface web quanto o terminal usam exclusivamente estas duas funções (`RF-UI-01`):

```ts
export interface ToolCallRecord {
  name: "list_products" | "get_product" | "get_order_status" | "create_order";
  input: Record<string, unknown>;
  display: string; // ex.: "get_product(3)" (D-28)
  ok: boolean;
}

export interface AgentReply {
  reply: string;
  toolsCalled: ToolCallRecord[];
}

export function sendMessage(conversationId: string, userMessage: string): Promise<AgentReply>;
export function resetConversation(conversationId: string): void;
```

- **Memória por conversa (`RF-AGT-03`):** um `Map<string, Anthropic.MessageParam[]>` guarda o histórico de cada `conversationId`. `resetConversation` apaga só aquela entrada (`D-12`, `CA-20`).
- **Fila por conversa:** uma trava simples por `conversationId` garante que duas requisições simultâneas na mesma conversa nunca intercalem mensagens `user` fora de ordem na API da Anthropic.

## As 4 ferramentas (`src/tools/`, `RF-AGT-01`)

As definições enviadas para a Anthropic usam `Tool` do `@anthropic-ai/sdk`. Todas têm `additionalProperties: false` no `input_schema` e **não** usam `eager_input_streaming`, mantendo a validação de JSON no servidor da Anthropic (`D-20`).

| Ferramenta | `input_schema` | Chamada HTTP na loja |
| --- | --- | --- |
| `list_products` | `{ inStock?: boolean }` (`required: []`) | `GET /products` ou `GET /products?inStock=true` (`D-06`) |
| `get_product` | `{ productId: integer >= 1 }` (`required: ["productId"]`) | `GET /products/:id` |
| `get_order_status` | `{ orderId: integer >= 1 }` (`required: ["orderId"]`) | `GET /orders/:id` |
| `create_order` | `{ items: Array<{ productId: integer >= 1, quantity: integer >= 1 }> }` (`minItems: 1`, `required: ["items"]`) | `POST /orders` |

### Descrições pensadas para o LLM acertar os fluxos

- `list_products`: lista os produtos da MuryBeauty (`id`, `name`, `priceCents`, `stock`). Explicita que `inStock: true` retorna apenas itens com estoque maior que zero e que o agente deve usar esta ferramenta sempre que o cliente citar um produto pelo nome (`D-05`).
- `get_product`: retorna os detalhes completos de um produto (`category`, `description`, `priceCents`, `stock`) pelo `productId`.
- `get_order_status`: retorna `status`, `createdAt`, `items` e `totalCents` de um pedido pelo `orderId`.
- `create_order`: cria um pedido com a lista `items`. Explicita na descrição da ferramenta que cada `productId` pode aparecer **uma única vez** (somar antes se o cliente repetir — `D-07`) e que ela só deve ser chamada após o cliente informar produto(s) e quantidade(s) claros (`D-09`, `D-10`).

### Validação, timeout, logs e erros (`RF-AGT-09`, `RNF-07`, Princípio 6)

1. **Validação local antes do HTTP:** `src/tools/` confere os tipos e inteiros positivos dos argumentos. Se algum vier inválido, nem chama a loja e devolve `{ ok: false, content }` para virar `tool_result` com `is_error: true`.
2. **Cliente HTTP (`fetch`) com timeout:** usa `API_BASE_URL` (padrão `http://localhost:3001`) e `AbortSignal.timeout(5000)`.
3. **Erros viram dados para o Claude (`is_error: true`):**
   - **API fora do ar ou timeout (`CA-19`):** não lança exceção; retorna texto claro informando indisponibilidade da loja (`"Não foi possível consultar o sistema da loja no momento (serviço indisponível)."`).
   - **Erro HTTP (`400`, `404`, `422`, `500`):** repassa o JSON `{ error: { code, message, details } }` da loja como `tool_result` com `is_error: true`. Assim, no `422 INSUFFICIENT_STOCK`, o Claude lê exatamente os itens em falta e o `available` de cada um (`D-08`, `CA-10`, `CA-17`).
4. **Log de cada chamada (`RNF-07`):** imprime no console do processo do Lino o nome, argumentos, resultado (`ok` ou `erro`) e duração em ms.
5. **Formatação para a interface (`D-28`):** ex.: `list_products()`, `list_products(inStock=true)`, `get_product(3)`, `get_order_status(1042)`, `create_order(2 itens)`. Quando houver erro, inclui indicação curta (ex.: `create_order(2 itens) [erro]`).

## Loop do turno (`src/agent/loop.ts`, `D-18`)

Configuração de chamada à Anthropic:
- **Modelo e esforço (`D-26`, `RF-AGT-10`):** `model` lido de `ANTHROPIC_MODEL` no `.env` (padrão `claude-sonnet-5-5`) e `output_config: { effort }` lido de `ANTHROPIC_EFFORT` no `.env` (padrão `"low"`).
- **`max_tokens`:** `4096` (dá folga para o *Adaptive Thinking* ativo nos modelos Claude 5.5 + chamadas de ferramenta + resposta final).
- **`tool_choice`:** padrão (`auto`) — não forçar `tool_choice`, compatível com *Adaptive Thinking*.
- **Limite de passos (`D-27`, `RF-AGT-02.2`):** `MAX_STEPS = 8` por turno.

### Passo a passo seguro (sem corromper o histórico)

Antes de começar o turno, salvamos `historyCheckpoint = history.length` e `createdOrderInTurn: Order | null = null`.

```text
history.push({ role: "user", content: userMessage })
toolsCalled = []

para step = 1 .. MAX_STEPS:
    chama client.messages.create({ model, max_tokens: 4096, output_config: { effort }, system, tools, messages: history })
    // Se a chamada à Anthropic falhar (rede/API fora do ar):
    //   restaura history.length = historyCheckpoint
    //   se createdOrderInTurn != null → devolve mensagem informando o número e total do pedido já criado + toolsCalled
    //   senão → devolve mensagem amigável avisando indisponibilidade (RF-UI-02.5) ou propaga erro controlado

    se stop_reason === "end_turn":
        history.push({ role: "assistant", content: response.content })
        reply = concatena blocos com type === "text" (ignora blocos "thinking")
        retorna { reply, toolsCalled }

    se stop_reason === "tool_use":
        history.push({ role: "assistant", content: response.content }) // preserva thinking + text + tool_use intactos
        toolResults = []
        para cada bloco com type === "tool_use":
            executa a ferramenta em src/tools/
            se foi create_order com ok === true → guarda em createdOrderInTurn
            registra em toolsCalled
            adiciona { type: "tool_result", tool_use_id: block.id, content, is_error } em toolResults
        history.push({ role: "user", content: toolResults }) // UMA mensagem com todos os resultados
        continua loop

    qualquer outro stop_reason ("refusal", "max_tokens", etc.) (D-19):
        restaura history.length = historyCheckpoint + 1 (mantém a msg do usuário)
        fallback = resposta curta segura em português (ou dados de createdOrderInTurn se já criado)
        history.push({ role: "assistant", content: fallback })
        retorna { reply: fallback, toolsCalled }

se atingir MAX_STEPS sem resposta final (RF-AGT-02.2):
    restaura history.length = historyCheckpoint + 1
    fallback = pedido de desculpas claro (ou confirmação de createdOrderInTurn se já criado)
    history.push({ role: "assistant", content: fallback })
    retorna { reply: fallback, toolsCalled }
```

### Por que o checkpoint no histórico importa

1. **Falha da Anthropic (`RF-UI-02.5`):** voltando para `historyCheckpoint`, o histórico nunca fica com uma mensagem `user` órfã nem com um `tool_use` sem `tool_result`. O cliente pode tentar mandar a mesma mensagem de novo na hora.
2. **Blocos de raciocínio preservados (`thinking`):** `response.content` inteiro entra no histórico sem filtrar blocos `thinking`, como os modelos Claude 5.5 exigem em turnos com ferramentas. Para o usuário, só os blocos `text` são concatenados.
3. **Pedido já criado antes de uma falha (`RF-AGT-05`, `01-arquitetura.md:80`):** se `create_order` teve sucesso e a próxima chamada ao Claude falhar, o cliente recebe o ID e o total vindos da API da loja, evitando que tente comprar de novo em duplicidade.

## Instruções do Lino (`src/agent/prompt.ts`)

O `system` prompt é escrito em português (`D-13`) e organizado em blocos curtos e diretos:

1. **Identidade e idioma (`RF-AGT-04`):** você é o Lino, atendente virtual da MuryBeauty; responda sempre em português brasileiro, de forma cordial, clara e objetiva, em texto simples (sem tabelas Markdown nem `**`, para ficar legível na web e no terminal) e sem repetir ofertas antigas quando o cliente mudar de assunto.
2. **Verdade absoluta das ferramentas (`RF-AGT-05.1` e `.2`):** nunca invente produtos, descrições, preços, estoques, pedidos ou status. Nunca faça contas de valores na mão — use os valores retornados pela API. Valores `*Cents` são inteiros em centavos e devem ser exibidos em reais (ex.: `12990` → `R$ 129,90`).
3. **Escopo e limites (`RF-AGT-05.4`, `RF-AGT-06`, `D-02`):**
   - Fora do assunto da loja (ex.: clima) → recuse com educação e diga o que pode fazer (listar produtos, dar detalhes, consultar pedidos e criar pedidos).
   - Pedidos de recomendação ("qual é bom para pele oleosa?") → **não recomende**; explique com educação que não faz recomendações personalizadas e ofereça listar os produtos ou detalhar algum específico (`CA-14`).
   - Operações não suportadas (cancelar pedido, alterar pedido já feito, frete, pagamento) → diga claramente que não realiza essa operação (`CA-13`, `D-11`).
4. **Uso de ferramentas e memória (`RF-AGT-01`, `RF-AGT-03`, `D-05`, `D-06`):**
   - Só produtos em estoque → chame `list_products` com `inStock: true`.
   - Produto citado pelo nome → chame `list_products()` para descobrir o ID exato (`CA-15`).
   - Referências ao histórico ("último que você me mostrou", "nele") → use as informações já presentes na conversa sem pedir ao cliente de novo (`CA-06`, `CA-08`), e evite chamar ferramentas desnecessárias quando todos os dados já vieram no turno anterior.
   - Estoque atualizado após compra → se já tiver sido criado um pedido (`create_order`) na conversa e o cliente voltar a consultar produtos ou iniciar outra escolha ("o sérum", "quais produtos têm?"), chame `list_products()` novamente para ler o estoque atualizado.
5. **Regras de compra (`RF-AGT-08`, `D-07` a `D-11`, `D-16`):**
   - Produto e quantidade claros → some quantidades repetidas do mesmo produto num único item (`D-07`, `CA-18`) e chame `create_order` direto, sem pedir confirmação (`D-09`, `CA-05`). Na confirmação, informe número do pedido, itens e total.
   - Produto ambíguo ou sem quantidade → pergunte **uma coisa de cada vez**: primeiro qual produto (mostrando as opções encontradas), depois quantas unidades. Nunca assuma quantidade (`D-10`, `CA-16`).
   - Erro `INSUFFICIENT_STOCK` → informe quais itens faltam e a quantidade disponível de cada um; se houver outros itens disponíveis no pedido, pergunte se o cliente quer fechar um pedido só com o que tem estoque e só crie após o "sim" (`D-08`, `CA-10`, `CA-17`).
   - "Adiciona também a um pedido já criado" → identifique no histórico o produto referido citando o **nome dele** explicitamente (`D-16`), explique que não é possível alterar um pedido já feito, ofereça criar um pedido novo com esses itens e só chame `create_order` depois do "sim" (`D-11`, `CA-06`).
6. **Erros (`RF-AGT-09`):** quando uma ferramenta retornar erro (`is_error: true`), nunca quebre nem invente dados; explique o problema com clareza ao cliente (`CA-09`, `CA-11`, `CA-19`).

## Estrutura de arquivos prevista em `src/tools/` e `src/agent/`

- `src/tools/client.ts` — chamadas HTTP (`fetch` + timeout) para a API da loja e tratamento uniforme de rede/HTTP.
- `src/tools/index.ts` — definições (`Tool[]`) das 4 ferramentas para a Anthropic, validação de argumentos, executor (`executeTool`), formatação (`formatToolCall`) e log (`RNF-07`).
- `src/agent/prompt.ts` — system prompt do Lino em português.
- `src/agent/loop.ts` — armazenamento de sessões em memória, trava por conversa, loop de turno com o `@anthropic-ai/sdk` e funções públicas `sendMessage` e `resetConversation`.

## Decisões desta rodada

| ID | Em uma linha |
| -- | ------------ |
| D-26 | Modelo padrão `claude-sonnet-5-5` com `output_config: { effort: "low" }` |
| D-27 | Limite de `8` passos no loop de ferramentas por turno |
| D-28 | Ferramentas exibidas com nome + resumo dos argumentos (ex.: `get_product(3)`) |
