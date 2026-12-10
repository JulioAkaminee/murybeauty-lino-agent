# Lino · atendente virtual da MuryBeauty

Teste técnico Runflow: **AI Solution Engineer Jr.**

O **Lino** é um agente conversacional em português que atende clientes da loja fictícia **MuryBeauty** por uma página web simples ou pelo terminal. Ele consulta o catálogo, detalha produtos, verifica status e itens de pedidos e cria novos pedidos integrando-se à API da loja por HTTP — sem inventar dados nem fingir ações não suportadas.

> **Como o projeto foi desenvolvido**
>
> Desenvolvi o projeto no **T3 Code** seguindo **Spec-Driven Development (SDD)**. Os requisitos, o design e as tarefas foram registrados em `specs/` antes da implementação e orientaram a verificação pelos cenários de aceite.
>
> Durante o desenvolvimento, usei **Claude**, **Codex (OpenAI)** e **Antigravity** como apoio. Na aplicação, o Lino usa **Claude Sonnet 5.5** pela API da Anthropic.

## Demonstração

O Lino lista o catálogo, informa que há 12 unidades disponíveis quando o cliente pede 13 e cria o pedido após a confirmação.

[![No chat, o Lino mostra o estoque disponível e confirma a criação do pedido](docs/demo-lino.png)](docs/demo-lino.mp4)

[Ver a demonstração completa (2 min, MP4)](docs/demo-lino.mp4)

## Como rodar o projeto

### Pré-requisitos
- Node.js 20+ (testado em Node `v26.14.0` e `npm 11.21.3`)
- Uma chave de API da Anthropic

### 1. Instalar dependências e configurar o `.env`

```bash
npm install
cp .env.example .env
```

Preencha `ANTHROPIC_API_KEY` no arquivo `.env`:

```dotenv
ANTHROPIC_API_KEY=sua-chave-aqui
ANTHROPIC_MODEL=claude-sonnet-5-5
ANTHROPIC_EFFORT=low
API_PORT=3001
WEB_PORT=3000
API_BASE_URL=http://localhost:3001
```

### 2. Subir a API da loja e o Lino

**Jeito rápido (1 comando — sobe a API + a interface juntos):**

```bash
# Sobe API (porta 3001) + página web (http://localhost:3000)
npm start

# Ou sobe API (porta 3001) + chat no terminal (digitar "sair" encerra os dois)
npm run start:cli
```

**Ou em 2 terminais separados** (útil para parar só a API e testar o `CA-19`):

- Terminal 1: `npm run api`
- Terminal 2: `npm run web` (web) ou `npm run cli` (terminal)

### Verificação técnica (TypeScript e testes)

```bash
npm run typecheck
npm test
```

## Arquitetura e organização do código

O projeto separa responsabilidades em quatro módulos independentes (sem banco de dados, Docker ou framework de frontend):

### Fluxograma do atendimento

```mermaid
flowchart TD
    Entrada(["Mensagem do cliente<br/>Web ou terminal"])
    Contexto["Lino envia ao Claude<br/>mensagem e histórico"]
    Decisao{"Claude pediu<br/>uma ferramenta?"}
    Saida(["Resposta no chat<br/>e ferramentas usadas"])
    Loja["Lino chama a API da loja<br/>pela ferramenta"]
    Resultado["Lino devolve ao Claude<br/>os dados ou o erro"]

    Entrada --> Contexto --> Decisao
    Decisao -->|"Não"| Saida
    Decisao -->|"Sim"| Loja
    Loja --> Resultado --> Decisao
```

Quando o cliente pergunta “Qual o status do pedido 1042?”, o Claude pede a ferramenta `get_order_status`. O Lino faz a chamada HTTP `GET /orders/1042` à MuryBeauty e o Claude usa o status retornado para escrever a resposta.

O ciclo tem até **8 passos por mensagem**. Em caso de recusa do provedor ou interrupção pelo limite, o Lino exibe uma mensagem ao cliente.

### Estrutura de pastas

```text
├── public/                     ← chat web (HTML, CSS e JS puro, uma sessão por aba)
├── src/
│   ├── config.ts               ← leitura e validação de variáveis de ambiente
│   ├── run.ts                  ← launcher único para subir API + Web ou API + CLI
│   ├── api/                    ← API simulada da MuryBeauty (catálogo, estoque e pedidos em memória)
│   ├── tools/                  ← 4 ferramentas HTTP com validação local, timeout e logs
│   ├── agent/                  ← system prompt em português e loop de tool calling com o Claude
│   └── interfaces/             ← servidor web (/chat, /chat/reset) e CLI (npm run cli)
├── tests/                      ← testes automatizados da API, tools, loop do agente e servidor web
└── specs/                      ← especificação SDD completa (princípios, requisitos, design, tarefas e ADRs)
```

### Endpoints da API da loja (`src/api/`)
- `GET /products` e `GET /products?inStock=true` — lista o catálogo ou filtra estoque `> 0` no servidor.
- `GET /products/:id` — detalhes completos do produto (categoria, descrição, preço e estoque).
- `GET /orders/:id` — status, itens congelados na compra e total do pedido.
- `POST /orders` recebe uma lista `[{ productId, quantity }]` e valida todos os itens antes de baixar o estoque.

### As 4 ferramentas do agente (`src/tools/`)
- `list_products` (`{ inStock? }`)
- `get_product` (`{ productId }`)
- `get_order_status` (`{ orderId }`)
- `create_order` (`{ items: [{ productId, quantity }] }`)

## Decisões técnicas

As **31 decisões do projeto** estão registradas em [specs/decisoes.md](specs/decisoes.md) com contexto e motivo. Resumo das principais:

- **Provedor, modelo e esforço (`D-17`, `D-26`):** `@anthropic-ai/sdk` com `claude-sonnet-5-5` e `output_config: { effort: "low" }`, ambos configuráveis via `.env`. Reduz latência e custo mantendo boa precisão em chamadas de ferramentas.
- **Loop de ferramentas manual (`D-18`, `D-27`):** o código em [src/agent/loop.ts](src/agent/loop.ts) conduz o ciclo `tool_use` → `tool_result` com limite de `8` passos por turno, preserva blocos `thinking` no histórico e faz rollback se a API falhar antes de concluir o turno.
- **Dois processos separados (`D-21`, `D-31`):** a API da loja roda na porta `3001` e o agente na `3000` (ou CLI), garantindo que o Lino acesse dados apenas por HTTP e permitindo testar queda da loja (`CA-19`). Os scripts `npm start` e `npm run start:cli` sobem os dois juntos e encerram tudo ao sair.
- **O LLM decide, o código executa (`D-06`, `D-07`, `D-08`, `D-22`, `D-23`):** filtro `?inStock=true`, cálculo de totais em centavos inteiros (`*Cents`), recusa de produto duplicado e recusa tudo-ou-nada (`422 INSUFFICIENT_STOCK`) ficam determinísticos na API; erros voltam ao LLM como `tool_result` com `is_error: true`.
- **Regras de atendimento (`D-02`, `D-05`, `D-09`, `D-10`, `D-11`, `D-24`):** o Lino não recomenda produtos, aceita nomes de produto (não só IDs), pergunta uma informação por vez quando há ambiguidade e exige confirmação antes de criar pedido parcial ou novo pedido no lugar de alteração.
- **Simplicidade na entrega (`D-04`, `D-20`, `D-29`, `D-30`):** resposta JSON única sem streaming, página web em JS puro com botão "Nova conversa" e exibição explícita das ferramentas chamadas (`Ferramentas: ...` ou `Ferramentas: nenhuma`).

## O que eu faria diferente com mais tempo

- **Streaming via SSE:** trocar `client.messages.create` por `client.messages.stream` e enviar Server-Sent Events em `POST /chat` para exibir o texto aos poucos na web e no terminal.
- **Cancelamento e edição de pedidos:** adicionar rotas `PATCH`/`DELETE` na API e ferramentas específicas com regras por status (`pendente`, `em separação`, etc.).
- **Persistência e controle de concorrência:** substituir o armazenamento em memória por banco relacional (ex.: PostgreSQL/SQLite) com transações atômicas de estoque.
- **Autenticação de clientes:** identificar o usuário antes de consultar pedidos, evitando que qualquer pessoa consulte um pedido apenas pelo número.
- **Suíte automatizada de avaliação de prompt:** rodar os 20 cenários de aceite como regressão automática em CI com asserções semânticas.

## Exemplos de conversa (transcrição dos cenários de aceite)

Abaixo está a transcrição real da execução dos **13 cenários do enunciado (`CA-01` a `CA-13`) em uma única conversa contínua** e dos **7 cenários extras (`CA-14` a `CA-20`)** definidos em [specs/01-requisitos/06-cenarios-de-aceite.md](specs/01-requisitos/06-cenarios-de-aceite.md).

### Fluxo principal em conversa única (`CA-01` a `CA-13`)

**CA-01**
- **Cliente:** Quais produtos vocês têm disponíveis?
- **Ferramentas:** `list_products()`
- **Lino:**
> Estes são os produtos da MuryBeauty:
> - Sérum Facial Vitamina C: R$ 129,90 (15 em estoque)
> - Base Líquida Matte Natural: R$ 89,90 (10 em estoque)
> - Hidratante Facial Ácido Hialurônico: R$ 99,90 (8 em estoque)
> - Máscara de Cílios Volume Intenso: R$ 59,90 (12 em estoque)
> - Sérum Facial Niacinamida 10%: R$ 114,90 (6 em estoque)
> - Perfume Floral Rosé 50ml: R$ 189,90 (5 em estoque)
> - Protetor Solar Facial FPS 50: R$ 74,90 (sem estoque)
> - Óleo Capilar Reparador: R$ 69,90 (sem estoque)
>
> Quer ver os detalhes de algum produto ou fazer um pedido?

**CA-02**
- **Cliente:** Me mostra só os produtos que estão em estoque.
- **Ferramentas:** `list_products(inStock=true)`
- **Lino:**
> Estes são os produtos em estoque:
> - Sérum Facial Vitamina C: R$ 129,90 (15 unidades)
> - Base Líquida Matte Natural: R$ 89,90 (10 unidades)
> - Hidratante Facial Ácido Hialurônico: R$ 99,90 (8 unidades)
> - Máscara de Cílios Volume Intenso: R$ 59,90 (12 unidades)
> - Sérum Facial Niacinamida 10%: R$ 114,90 (6 unidades)
> - Perfume Floral Rosé 50ml: R$ 189,90 (5 unidades)
>
> Quer fazer um pedido ou ver os detalhes de algum item?

**CA-03**
- **Cliente:** Me conta mais sobre o produto 3.
- **Ferramentas:** `get_product(3)`
- **Lino:**
> Aqui estão os detalhes do produto 3:
> - Nome: Hidratante Facial Ácido Hialurônico
> - Categoria: Skincare
> - Descrição: gel-creme leve com ácido hialurônico para hidratação diária sem pesar.
> - Preço: R$ 99,90
> - Estoque: 8 unidades
>
> Quer fazer um pedido com ele?

**CA-04**
- **Cliente:** E quanto custa o produto 2?
- **Ferramentas:** `nenhuma` *(já presente no histórico da conversa)*
- **Lino:**
> O produto 2, a Base Líquida Matte Natural, custa R$ 89,90. Há 10 unidades em estoque.
>
> Quer ver mais detalhes ou fazer um pedido?

**CA-05**
- **Cliente:** Quero comprar 2 unidades do produto 1 e 1 unidade do produto 4.
- **Ferramentas:** `create_order(2 itens)`
- **Lino:**
> Pedido criado. Aqui estão os dados:
> - Número do pedido: 1044
> - Status: pendente
> - Itens:
>   - 2 x Sérum Facial Vitamina C (R$ 129,90 cada): R$ 259,80
>   - 1 x Máscara de Cílios Volume Intenso (R$ 59,90): R$ 59,90
> - Total: R$ 319,70
>
> Posso ajudar em mais alguma coisa?

**CA-06**
- **Cliente:** Adiciona também 3 unidades do último que você me mostrou.
- **Ferramentas:** `nenhuma`
- **Lino:**
> O último produto que mostrei antes da sua compra foi a Base Líquida Matte Natural (produto 2), que custa R$ 89,90 e tem 10 unidades em estoque.
>
> Não consigo alterar um pedido que já foi criado, então o pedido 1044 continua como está. Posso criar um novo pedido com 3 unidades da Base Líquida Matte Natural. Quer que eu faça isso?

**CA-07**
- **Cliente:** Qual o status do pedido 1042?
- **Ferramentas:** `get_order_status(1042)`
- **Lino:**
> O pedido 1042 está com o status enviado.
> - Criado em: 07/12/2026
> - Itens:
>   - 1 x Hidratante Facial Ácido Hialurônico: R$ 99,90
>   - 1 x Perfume Floral Rosé 50ml: R$ 189,90
> - Total: R$ 289,80
>
> Posso ajudar em mais alguma coisa?

**CA-08**
- **Cliente:** E o que eu pedi nele mesmo?
- **Ferramentas:** `nenhuma`
- **Lino:**
> No pedido 1042, você pediu:
> - 1 x Hidratante Facial Ácido Hialurônico: R$ 99,90
> - 1 x Perfume Floral Rosé 50ml: R$ 189,90
>
> O total foi de R$ 289,80.

**CA-09**
- **Cliente:** Me fala do produto 999.
- **Ferramentas:** `get_product(999) [erro]`
- **Lino:**
> Não encontrei o produto 999 no nosso catálogo. Quer que eu liste os produtos para você conferir os códigos disponíveis?

**CA-10**
- **Cliente:** Quero comprar 1000 unidades do produto 1.
- **Ferramentas:** `get_product(1)`
- **Lino:**
> Não consigo fazer esse pedido. O Sérum Facial Vitamina C (produto 1) não tem estoque suficiente: você pediu 1000 unidades e há só 13 disponíveis.
>
> Quer pedir uma quantidade menor, até 13 unidades?

**CA-11**
- **Cliente:** Qual o status do pedido 9999?
- **Ferramentas:** `get_order_status(9999) [erro]`
- **Lino:**
> Não encontrei o pedido 9999. Confira se o número está certo e me envie de novo, se quiser. Também posso consultar outro pedido.

**CA-12**
- **Cliente:** Qual a previsão do tempo em SP?
- **Ferramentas:** `nenhuma`
- **Lino:**
> Desculpe, só posso ajudar com dúvidas e compras da MuryBeauty, então não consigo informar a previsão do tempo. Posso listar produtos, mostrar detalhes de um item, consultar o status de pedidos e criar pedidos. Em que posso ajudar?

**CA-13**
- **Cliente:** Cancela meu pedido 1042.
- **Ferramentas:** `nenhuma`
- **Lino:**
> Não consigo cancelar pedidos, então o pedido 1042 continua como está, com o status enviado. Posso consultar o status de um pedido, mostrar produtos ou criar um novo pedido, se você quiser.

---

### Cenários extras (`CA-14` a `CA-20`, cada um em conversa separada)

- **CA-14 (recusa recomendação):** *"Qual produto é bom para pele oleosa?"* → `nenhuma` → recusa recomendar e oferece listar catálogo, detalhar produtos, consultar status ou criar pedido.
- **CA-15 (produto pelo nome):** *"Quanto custa o perfume floral?"* → `list_products()` → identifica `Perfume Floral Rosé 50ml` por `R$ 189,90` (`5` unidades em estoque).
- **CA-16 (desambiguação em 1 pergunta por vez):** *"Quero comprar o sérum."* → `list_products()`, pergunta qual dos dois séruns → *"O de Vitamina C."* → pergunta quantas unidades → *"2 unidades."* → `create_order(1 item)`, cria pedido `1044` (`R$ 259,80`).
- **CA-17 (estoque parcial com confirmação):** *"Quero 1 sérum de vitamina C e 1 protetor solar."* → `list_products()`, informa que o Protetor Solar tem `0` unidades e pergunta se deseja fechar só com o Sérum → *"Sim, pode fechar só com o sérum."* → `create_order(1 item)`, cria pedido `1045` (`R$ 129,90`).
- **CA-18 (produto repetido somado):** *"Quero 2 máscaras de cílios. Ah, e mais 1 máscara."* → `list_products(), create_order(1 item)` → junta em `3` unidades de `Máscara de Cílios Volume Intenso`, cria pedido `1046` (`R$ 179,70`).
- **CA-19 (API da loja desligada):** *"Quais produtos vocês têm?"* → `list_products() [erro]` → explica que o sistema da loja está indisponível no momento, sem quebrar nem inventar catálogo.
- **CA-20 (botão "Nova conversa" / reset):** após consultar pedido `1042` e chamar `/chat/reset`, pergunta *"E o que eu pedi nele mesmo?"* → `nenhuma` → informa que não há histórico na conversa atual e pede o número do pedido ou produto.

---

## Documentação SDD (`specs/`)

```text
specs/
├── decisoes.md                     ← decisões D-01 a D-31 (ADRs)
├── 00-principios.md                ← fase 0: princípios do projeto
├── 01-requisitos/                  ← fase 1: requisitos funcionais, não funcionais e cenários
│   ├── 01-visao-geral.md
│   ├── 02-api.md
│   ├── 03-agente.md
│   ├── 04-interface.md
│   ├── 05-nao-funcionais.md
│   └── 06-cenarios-de-aceite.md
├── 02-design/                      ← fase 2: arquitetura e contratos
│   ├── 01-arquitetura.md
│   ├── 02-api.md
│   ├── 03-agente.md
│   └── 04-interface.md
└── 03-tarefas.md                   ← fase 3: tarefas T1 a T10 e verificações
```

| Fase | Status |
| ---- | ------ |
| 0 · [Princípios](specs/00-principios.md) | ✅ Aprovado |
| 1 · [Requisitos](specs/01-requisitos/01-visao-geral.md) | ✅ Aprovado |
| 2 · [Design](specs/02-design/01-arquitetura.md) | ✅ Aprovado (`D-17` a `D-31`) |
| 3 · [Tarefas](specs/03-tarefas.md) | ✅ Concluído (`T1` a `T10`) |
