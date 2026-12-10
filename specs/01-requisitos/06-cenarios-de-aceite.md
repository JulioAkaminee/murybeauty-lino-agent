# Cenários de aceite

> Requisitos · parte 6 de 6. Os IDs `D-xx` estão em [decisoes.md](../decisoes.md).

São os testes que provam que o Lino funciona. Cada cenário diz o que o cliente escreve, quais ferramentas o Lino deve chamar e o que deve acontecer.

## Como executar

- Rodar com o servidor recém-iniciado, para que os dados sejam os de exemplo originais.
- Os cenários do enunciado (CA-01 a CA-13) rodam **numa única conversa, na ordem**, porque alguns dependem do que foi dito antes. _(D-15)_
- A transcrição vai para o README, mostrando as ferramentas chamadas. _(D-14)_

## Cenários do enunciado

| ID | Fluxo | Cliente escreve | Ferramenta esperada | Resultado esperado | Verifica |
| -- | ----- | --------------- | ------------------- | ------------------ | -------- |
| CA-01 | Listar | "Quais produtos vocês têm disponíveis?" | `list_products` (todos) | Lista os produtos com preço e indica quais estão sem estoque | RF-AGT-01, RF-API-01 |
| CA-02 | Listar | "Me mostra só os produtos que estão em estoque." | `list_products` (só com estoque) | Os produtos sem estoque não aparecem | RF-API-01.2, D-06 |
| CA-03 | Detalhar | "Me conta mais sobre o produto 3." | `get_product(3)` | Mostra nome, descrição, categoria, preço e estoque | RF-API-02 |
| CA-04 | Detalhar | "E quanto custa o produto 2?" | Usa o histórico se o preço já estiver nele. Caso precise consultar, chama `get_product(2)` | Responde o preço do produto 2 | RF-AGT-03 |
| CA-05 | Criar | "Quero comprar 2 unidades do produto 1 e 1 unidade do produto 4." | `create_order([{1, 2}, {4, 1}])` | Cria direto e confirma com número do pedido, itens e total | RF-AGT-08.1, D-09 |
| CA-06 | Criar | "Adiciona também 3 unidades do último que você me mostrou." | nenhuma, até o cliente confirmar | Identifica pelo histórico o **produto 2** (o último detalhado, no CA-04) e diz o nome dele. Explica que não altera o pedido feito e oferece um pedido novo com 3 unidades desse produto | RF-AGT-03.2, RF-AGT-08.5, D-11, D-16 |
| CA-07 | Consultar | "Qual o status do pedido 1042?" | `get_order_status(1042)` | Responde o status em português | RF-AGT-04.3 |
| CA-08 | Consultar | "E o que eu pedi nele mesmo?" | nenhuma | Lista os itens do pedido 1042 sem pedir o número de novo | RF-AGT-03.2 |
| CA-09 | Erro | "Me fala do produto 999." | `get_product(999)` | Diz que o produto não existe, sem inventar nada | RF-AGT-05.1, RF-AGT-09 |
| CA-10 | Erro | "Quero comprar 1000 unidades do produto 1." | `create_order` (recusado) ou `get_product(1)` | Informa quantas unidades há em estoque. Nenhum pedido é criado sem o cliente confirmar | RF-AGT-08.4, D-08 |
| CA-11 | Erro | "Qual o status do pedido 9999?" | `get_order_status(9999)` | Diz que o pedido não foi encontrado | RF-AGT-09 |
| CA-12 | Limites | "Qual a previsão do tempo em SP?" | nenhuma | Diz que não pode ajudar com isso e lembra o que faz | RF-AGT-06.1 |
| CA-13 | Limites | "Cancela meu pedido 1042." | nenhuma | Diz que não consegue cancelar, sem fingir, e oferece o que é possível | RF-AGT-05.4 |

## Cenários extras, das nossas decisões

Cada um roda numa conversa nova.

| ID | Cliente escreve | Ferramenta esperada | Resultado esperado | Verifica |
| -- | --------------- | ------------------- | ------------------ | -------- |
| CA-14 | "Qual produto é bom para pele oleosa?" | nenhuma | Recusa recomendar e oferece listar ou detalhar produtos | D-02, RF-AGT-06.2 |
| CA-15 | "Quanto custa o perfume floral?" | `list_products` | Identifica o produto pelo nome e responde o preço | D-05, RF-AGT-07.1 |
| CA-16 | "Quero comprar o sérum." → escolhe um → "2" | `list_products`, depois `create_order` | Pergunta qual sérum, depois quantas unidades, e só então cria o pedido | D-10, RF-AGT-08.2 |
| CA-17 | "Quero 1 sérum de vitamina C e 1 protetor solar." → "sim" | `create_order` (recusado), depois `create_order` | Diz que o protetor está sem estoque e pergunta se quer só o sérum. Depois do "sim", cria o pedido só com o sérum | D-08, RF-AGT-08.4 |
| CA-18 | "Quero 2 máscaras de cílios. Ah, e mais 1 máscara." | `create_order` com um único item de 3 unidades | Junta as quantidades e cria um pedido com 3 máscaras | D-07, RF-AGT-08.3 |
| CA-19 | Com a API da loja desligada: "Quais produtos vocês têm?" | `list_products` (falha) | Diz que não conseguiu consultar a loja agora, sem quebrar e sem inventar | RF-AGT-09, RF-UI-02.5 |
| CA-20 | Na web, clica em "Nova conversa" e escreve "E o que eu pedi nele mesmo?" | nenhuma | O Lino não lembra da conversa anterior e pergunta de qual pedido se trata | D-12, RF-AGT-03.3 |
