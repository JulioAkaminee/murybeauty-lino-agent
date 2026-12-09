# Decisões e questões em aberto

Registro único de todas as decisões do projeto, de todas as fases. Os outros arquivos citam as decisões pelo ID (`D-07`) em vez de repetir o texto. Quando uma decisão nova surgir no design ou na implementação, ela entra aqui.

## Decisões tomadas

| ID | Decisão | Motivo |
| -- | ------- | ------ |
| D-01 | A loja é um e-commerce de **produtos de beleza** | Escolha do time |
| D-02 | O agente **não recomenda produtos**. Quando pedirem uma recomendação, ele recusa com educação e oferece listar ou detalhar produtos | Evita aconselhar sobre cuidados com a pele sem base técnica e mantém o escopo enxuto |
| D-03 | A loja se chama **MuryBeauty** e o agente se chama **Lino** | Escolha do time |
| D-04 | Interface: **página web simples** (HTML e JavaScript puro, sem framework) **e chat no terminal** | A web dá uma demo melhor e mostra as tools chamadas. O terminal é barato e agiliza os testes |
| D-05 | O cliente pode citar um produto **pelo nome**, não só pelo número | Clientes reais não sabem IDs. O enunciado só usa números, mas um agente que exige ID atende mal |
| D-06 | O filtro "só os que têm estoque" fica **na API**. [Contrato HTTP da listagem](02-design/02-api.md) | Código filtra sempre certo. O LLM poderia deixar escapar um item com estoque 0 |
| D-07 | Produto repetido no mesmo pedido: a API **recusa** como requisição inválida. Cabe ao agente juntar as quantidades antes de enviar | API mais simples e estrita. Também evita o bug de checar cada item separado e vender mais do que o estoque |
| D-08 | Item sem estoque: a API recusa o pedido inteiro (tudo ou nada) e lista todos os itens com problema. O Lino diz o que falta e **pergunta se o cliente quer pedir só o que tem estoque** | O cliente decide. O Lino não cria um pedido diferente do pedido feito sem perguntar |
| D-09 | Com produto e quantidade claros, o Lino **cria o pedido direto**, sem pedir confirmação | O pedido foi explícito. É também o que o teste de aceite espera |
| D-10 | Com produto ambíguo ou quantidade faltando, o Lino **pergunta uma coisa de cada vez**: primeiro qual produto, depois quantas unidades. Nunca assume uma quantidade | Assumir seria inventar um dado (princípio 5) |
| D-11 | "Adicionar a um pedido já feito": o Lino explica que não dá, **oferece um pedido novo** e só cria depois do "sim" | A ação possível é diferente da pedida, então o cliente decide. Mesma lógica da D-08 |
| D-12 | Na web, uma conversa nova começa por um **botão "Nova conversa"** | Mais claro para o cliente do que ter que recarregar a página |
| D-13 | **Nomes no código em inglês**. Comentários, documentação e conversa em português | As tools e endpoints do enunciado já são em inglês |
| D-14 | O **terminal também mostra as ferramentas chamadas** | A transcrição do README prova que cada ferramenta foi chamada, como os testes de aceite exigem |
| D-15 | Os 13 cenários do enunciado (CA-01 a CA-13) rodam **numa única conversa, na ordem** | Os cenários se referem uns aos outros ("nele", "o último que você me mostrou"). Uma conversa longa testa a memória de verdade e rende uma transcrição contínua no README |
| D-16 | No CA-06, "o último que você me mostrou" é o **produto 2**, o último que o Lino detalhou (CA-04). Ao oferecer o pedido novo, o Lino **diz o nome do produto** | Consequência da D-15. Dizendo o nome, o cliente pode corrigir se a interpretação estiver errada, e nada é criado sem confirmação (D-11) |
| D-17 | O LLM é da **Anthropic** (Claude), usado pelo SDK oficial `@anthropic-ai/sdk`. O modelo continua configurável pelo `.env` | Escolha do time. O SDK oficial em TypeScript já traz os tipos de mensagens e ferramentas |
| D-18 | **Nosso código conduz o loop de ferramentas.** A cada passo ele chama o Claude, executa as ferramentas pedidas e devolve os resultados. Sem o Tool Runner do SDK _(Q-13)_ | O enunciado avalia o loop. Com o loop no nosso código, dá para mostrar onde a ferramenta roda, onde o resultado volta ao Claude, onde fica o limite de passos (RF-AGT-02) e onde saem os logs (RNF-07) |
| D-19 | Se o Claude recusar responder por segurança, o Lino **encerra o turno com uma explicação curta** e o chat continua. Sem troca automática de modelo _(Q-14)_ | Um modelo basta para a demonstração, e assim evitamos um recurso beta. Não confundir com a recusa de recomendar produtos (D-02), que é uma resposta normal do Lino. [Recusas na API da Anthropic](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback) |
| D-20 | **A resposta chega inteira de uma vez (sem streaming)**, via `POST /chat` em JSON comum _(Q-15, revista na rodada 2)_ | Mais simples e confiável para o prazo e para o JS puro (princípios 1 e 2). O indicador "pensando…" já atende à espera e evita código de parser de stream e estados parciais de erro. Streaming entra no README como melhoria futura |
| D-21 | **Dois processos:** a API da loja na porta 3001 e o Lino na porta 3000 (web) ou no terminal _(Q-16)_ | A API é um sistema externo. Separada, o Lino só alcança os dados por HTTP. Também dá para desligar só a loja e testar o CA-19 |
| D-22 | Campos monetários no JSON usam o sufixo **`Cents`** (`priceCents`, `unitPriceCents`, `subtotalCents`, `totalCents`) _(Q-17)_ | Deixa explícito no próprio JSON que o valor está em centavos (`RNF-04`), evitando que o código ou o LLM confundam `12990` com `R$ 12.990,00` |
| D-23 | Estoque insuficiente no `POST /orders` devolve **`422 Unprocessable Entity`** _(Q-18)_ | O JSON está bem formado (`400` fica para formato inválido ou produto repetido), mas a regra de negócio impede concluir o pedido |
| D-24 | Os valores de `status` no JSON já vêm em português: `"pendente"`, `"em separação"`, `"enviado"`, `"entregue"` _(Q-19)_ | Bate direto com `RF-API-04.1` e `RF-API-05.5` e evita o risco de o Lino responder o status em inglês sem querer |
| D-25 | `GET /products` devolve objeto **`{ products: [...] }`** em vez de array puro _(Q-20)_ | Mantém todas as respostas da API em um envelope de objeto JSON consistente |
| D-26 | Modelo padrão no `.env.example`: **`claude-sonnet-5-5`** com `output_config: { effort: "low" }` (também configurável via `ANTHROPIC_EFFORT`) _(Q-21)_ | Bom equilíbrio de velocidade, custo ($2/$10 por 1M tokens) e tool calling; `effort: "low"` reduz latência e gasto de tokens em atendimento de loja, mantendo `ANTHROPIC_MODEL` trocável no `.env` |
| D-27 | Limite de **`8` passos** no loop de ferramentas por turno _(Q-22)_ | Dá folga para fluxos com busca por nome + compra + recuperação de erro sem travar em loop infinito |
| D-28 | Exibir ferramentas chamadas com **nome + resumo dos argumentos** (ex.: `get_product(3)`) _(Q-23)_ | Bate com o exemplo dos requisitos (`RF-UI-02.4`) e deixa a transcrição do README fácil de conferir |
| D-29 | Mostrar **`Ferramentas: nenhuma`** explicitamente quando o turno não chamar nenhuma ferramenta _(Q-24)_ | Prova visualmente na transcrição do README que cenários como `CA-08`, `CA-12` e `CA-14` usaram só memória ou regras sem chamar tool |
| D-30 | Exibir **saudação fixa do Lino** ao abrir a página web e ao clicar em "Nova conversa" _(Q-25)_ | Acolhe o usuário e já apresenta o escopo da MuryBeauty na tela sem gastar chamada de API |
| D-31 | Comandos combinados **`npm start`** (API + Web) e **`npm run start:cli`** (API + Terminal) via launcher único em Node.js (`src/run.ts`), mantendo `api`, `web` e `cli` separados | Facilita subir tudo com 1 comando só (`RNF-06`), mantendo os dois processos isolados por HTTP (`D-21`) e encerrando a API automaticamente ao sair do terminal ou dar Ctrl+C |

## Questões em aberto

Nenhuma no momento. Fase 2 (Design) aprovada.
