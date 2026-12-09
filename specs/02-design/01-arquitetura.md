# Arquitetura do Lino

> Design · rodada 1. As decisões desta rodada são da D-17 à D-21, em [decisoes.md](../decisoes.md).

## Como uma mensagem chega à loja

```mermaid
flowchart LR
    Web["Página web"] -->|"POST /chat (JSON)"| Lino["Lino em Node.js"]
    Terminal["Terminal"] -->|"chamada local"| Lino
    Lino <-->|"Messages API"| Claude["Claude · Anthropic"]
    Lino --> Ferramentas["Quatro ferramentas"]
    Ferramentas -->|"HTTP"| Loja["API da MuryBeauty"]
```

**Exemplo com o pedido 1042 (CA-07 e CA-08).**

1. O cliente pergunta "Qual o status do pedido 1042?". A web e o terminal entregam a mensagem e o ID da conversa à mesma função do Lino. Essa função envia ao Claude o histórico da conversa e as definições das quatro ferramentas.
2. Enquanto o Claude pensa e executa ferramentas, a interface web mostra "pensando…" (RF-UI-02). O raciocínio do modelo não aparece para o cliente.
3. O Claude pede `get_order_status` com o ID `1042`. O Lino registra essa chamada na lista de ferramentas do turno e executa a função, que chama `GET /orders/1042`; a loja devolve o status e os itens.
4. O Lino guarda no histórico a mensagem completa do Claude. Em seguida, manda ao Claude um bloco `tool_result` para cada `tool_use`, ligados pelo `tool_use_id`. O Claude redige a resposta final em português. Se o Claude pedir outra ferramenta, o ciclo se repete até a resposta final ou até o limite de passos do turno (RF-AGT-02). No fim do turno, a interface recebe e exibe a resposta pronta junto com as ferramentas chamadas (D-14, D-20). [Protocolo de ferramentas da Anthropic](https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls)
5. O cliente pergunta "E o que eu pedi nele mesmo?". Os itens já vieram na consulta anterior, então o Lino responde pelo histórico, sem chamar ferramenta. A interface mostra que nenhuma ferramenta foi usada nesse turno.

## O loop de um turno (D-18)

O turno começa com a mensagem do cliente e termina com a resposta do Lino. No meio, o Claude pode pedir ferramentas várias vezes. Este é o coração do agente:

```text
histórico da conversa += mensagem do cliente
ferramentas chamadas = []
repete até o limite de passos:
    chama o Claude com client.messages.create(...) (instruções, ferramentas, histórico)
    recebe mensagem completa + stop_reason
    se stop_reason = "end_turn":
        histórico += mensagem completa    → devolve texto + ferramentas chamadas
    se stop_reason = "tool_use":
        histórico += mensagem completa
        valida e executa cada ferramenta pedida, anotando em ferramentas chamadas
        histórico += UMA mensagem com todos os tool_result
        volta ao começo
    qualquer outro stop_reason ("refusal", "max_tokens"...):
        descarta a mensagem, explica em uma frase → devolve explicação + ferramentas chamadas (D-19)
se o limite de passos acabar → pedido de desculpas + ferramentas chamadas (RF-AGT-02.2)
```

Três regras do loop:

- **O histórico só cresce.** O Lino nunca edita nem apaga mensagens do histórico, inclusive os blocos de raciocínio (`thinking`) que os modelos Claude 5.5 devolvem. A API confere se esses blocos voltam intactos em turnos com ferramentas. "Nova conversa" cria um histórico novo e não mexe no antigo.
- **Só entram mensagens completas.** Se o Claude pedir uma ferramenta, o resultado dela vai na mensagem seguinte. Um `tool_use` sem o `tool_result` correspondente invalida a conversa na próxima chamada. Por isso uma resposta recusada ou cortada no meio é descartada, não guardada.
- **Erro é resultado.** Se a ferramenta falhar (produto não encontrado, falta de estoque, loja fora do ar, argumento inválido), o erro volta ao Claude como `tool_result` com `is_error: true`, e o Claude explica o problema ao cliente (RF-AGT-09, princípio 6).

O detalhamento (limite de passos, instruções do Lino, esquema de cada ferramenta) fica na rodada do agente.

## Resposta direta sem streaming (D-20)

- **Chamada.** Cada passo do loop usa `client.messages.create(...)`, recebendo a mensagem completa e o `stop_reason` de uma só vez.
- **"pensando…".** Enquanto o Claude processa e chama ferramentas, a página web exibe o indicador "pensando…" e bloqueia novo envio (RF-UI-02.3). O raciocínio interno do modelo não é exposto.
- **Validação.** Sem streaming fino de argumentos (`eager_input_streaming`), a própria API da Anthropic valida o JSON dos argumentos contra o schema antes de entregar o `tool_use`. Além disso, `src/tools/` valida os argumentos e regras antes de chamar a loja.
- **Lino → web e terminal.** No fim do turno, o agente devolve um objeto único com a resposta final em texto e a lista das ferramentas executadas (RF-UI-02.4, D-14). `POST /chat` responde com um JSON comum, e o navegador renderiza tudo de uma vez.
- **Falha no meio do turno.** Como nada parcial vai para a tela antes do fim, um erro da Anthropic ou da loja nunca deixa meia frase quebrada na conversa, e o histórico continua íntegro porque só recebe mensagens completas.
- **Melhoria futura.** Streaming via SSE fica registrado no README final em *"O que eu faria com mais tempo"*.

## Onde fica cada responsabilidade

| Local previsto | Responsabilidade |
| --- | --- |
| `src/api/` | Simula o sistema da loja. Guarda catálogo, estoque e pedidos em memória. Valida todos os itens de um pedido, calcula os valores em centavos e efetiva a compra inteira ou nada. Registra método, rota e status de cada chamada (RF-API-04, RNF-04, RNF-07). |
| `src/tools/` | Define `list_products`, `get_product`, `get_order_status` e `create_order`. Valida os argumentos, chama a rota correspondente por HTTP e registra qual ferramenta executou. Um erro de validação, de estoque ou de conexão também volta ao Claude como resultado, com `is_error: true` (RF-AGT-01, RF-AGT-09). |
| `src/agent/` | Mantém um histórico por conversa, aplica as instruções do Lino e conduz o loop com o SDK. Ao fim do turno, devolve a resposta final e a lista das ferramentas executadas (RF-AGT-02, RF-AGT-03, D-14, D-20). |
| `src/interfaces/` e `public/` | O servidor web recebe `POST /chat` em JSON, chama o agente, devolve a resposta com as ferramentas usadas e serve a página HTML com JavaScript. O terminal lê uma mensagem por vez e chama o mesmo agente. Cada aba e cada execução do terminal começam com uma conversa própria (RF-UI-01 a RF-UI-03). |

Regras de quem pode usar quem:

- `src/agent/` e `src/tools/` nunca importam nada de `src/api/`. Os dados da loja só chegam por HTTP (RF-AGT-01.2, D-21).
- A web e o terminal só chamam a função pública do agente, para que exista um único Lino (RF-UI-01).
- Só `src/agent/` conhece a Anthropic.

O estoque e os pedidos pertencem à loja e são compartilhados entre os atendimentos. O botão **Nova conversa** descarta somente o histórico daquela conversa. Assim, um pedido criado antes do clique ainda pode ser consultado pelo número (D-12).

Se a resposta de `POST /orders` se perder, o Lino informa que a criação ficou sem confirmação e não repete a compra sozinho. Se a loja já devolveu o pedido criado e o Claude falhar ao redigir a mensagem, o código pode mostrar o número e o total que vieram da API (RF-AGT-05).

## Como rodar a demonstração (D-21)

O projeto é um único pacote Node.js com TypeScript strict, Express para as rotas HTTP e `fetch` para as ferramentas acessarem a loja. Depois de `npm install` e do `.env` preenchido, dá para subir tudo com **1 comando** (`src/run.ts`, `D-31`), mantendo os dois processos isolados por HTTP (`D-21`), ou rodar cada processo separado em dois terminais (`RNF-01`, `RNF-02`, `RNF-06`):

| Modo | Comando | O que fica rodando |
| --- | --- | --- |
| Tudo junto (Web) | `npm start` | Sobe a API (`3001`) e em seguida a página web (`http://localhost:3000`). `Ctrl+C` encerra os dois. |
| Tudo junto (Terminal) | `npm run start:cli` | Sobe a API (`3001`) e abre o chat no terminal. Digitar `sair` encerra a API junto. |
| Separado · Terminal 1 | `npm run api` | Só a API da loja na porta `3001`. Reiniciar restaura o catálogo e os pedidos de exemplo. |
| Separado · Terminal 2 | `npm run web` **ou** `npm run cli` | Só o Lino (`http://localhost:3000` ou terminal). Útil para parar só a API e testar o `CA-19`. |

Essa divisão permite testar o CA-19. Com o chat aberto, basta parar o processo da loja e pedir a lista de produtos. A ferramenta falha, o Lino explica que a consulta está indisponível e continua aceitando mensagens.

O processo do Lino lê `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` e `ANTHROPIC_EFFORT` do `.env` e usa o pacote `@anthropic-ai/sdk`. O `.env.example` traz os campos com a chave em branco, o modelo padrão `claude-sonnet-5-5` (Claude Sonnet 5.5) e esforço `low` (`D-26`). Para trocar de modelo ou esforço, basta mudar uma linha do `.env` (RF-AGT-10, RNF-03). [SDK oficial para TypeScript](https://platform.claude.com/docs/en/cli-sdks-libraries/sdks/typescript) · [Modelos da Anthropic](https://platform.claude.com/docs/en/models/overview)

## Decisões desta rodada

| ID | Em uma linha |
| -- | ------------ |
| D-17 | Claude (Anthropic) pelo SDK oficial. Modelo no `.env` |
| D-18 | O loop de ferramentas é nosso, sem o Tool Runner |
| D-19 | Recusa do Claude: explicação curta, sem trocar de modelo |
| D-20 | Resposta completa de uma vez (sem streaming), via JSON |
| D-21 | Dois processos: loja (3001) e Lino (3000 ou terminal) |
