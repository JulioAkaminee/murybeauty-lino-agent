# Requisitos: API da loja (mock)

> Requisitos · parte 2 de 6. Os IDs `D-xx` estão em [decisoes.md](../decisoes.md).

A API simula o sistema da MuryBeauty. O agente só acessa produtos e pedidos por meio dela, via HTTP.

## RF-API-01 · Listar produtos

1. QUANDO receber `GET /products`, a API DEVE responder com todos os produtos, cada um com ID, nome, preço e estoque.
2. QUANDO a listagem pedir só os produtos com estoque, a API DEVE responder só com os produtos com estoque maior que zero. _(D-06)_ [Contrato HTTP da listagem](../02-design/02-api.md)

## RF-API-02 · Detalhar produto

1. QUANDO receber `GET /products/:id` de um produto que existe, a API DEVE responder com os dados da listagem mais a descrição e a categoria.
2. SE o produto não existir, a API DEVE responder "não encontrado".
3. SE o ID não for um número inteiro positivo, a API DEVE responder "requisição inválida".

## RF-API-03 · Consultar pedido

1. QUANDO receber `GET /orders/:id` de um pedido que existe, a API DEVE responder com ID, status, itens (produto, quantidade, preço unitário e subtotal), total e data de criação.
2. SE o pedido não existir, a API DEVE responder "não encontrado".
3. SE o ID não for um número inteiro positivo, a API DEVE responder "requisição inválida".

## RF-API-04 · Criar pedido

1. QUANDO receber `POST /orders` com uma lista `[{ productId, quantity }]` válida e houver estoque para todos os itens, a API DEVE:
   - criar o pedido com status "pendente" e um ID novo;
   - baixar o estoque;
   - responder com o pedido criado (ID, itens e total).
2. SE a lista estiver vazia, ou algum item não tiver `productId` e `quantity` inteiros positivos, a API DEVE responder "requisição inválida" e não criar nada.
3. SE o mesmo produto aparecer mais de uma vez na lista, a API DEVE responder "requisição inválida" informando o produto repetido, sem criar nada. _(D-07)_
4. SE algum produto não existir, a API DEVE recusar o pedido informando qual produto.
5. SE algum produto não tiver estoque suficiente, a API DEVE recusar o pedido listando **todos** os produtos sem estoque suficiente, cada um com a quantidade disponível. Assim o agente consegue oferecer ao cliente um pedido só com o que tem estoque. _(D-08)_
6. SE qualquer item for recusado, a API NÃO DEVE criar o pedido nem alterar o estoque de nenhum produto (tudo ou nada). _(D-08)_
7. O total DEVE ser calculado pela API, nunca pelo agente.
8. Cada item DEVE guardar o nome e o preço do momento da compra, para que o pedido não mude se o preço do produto mudar depois.

## RF-API-05 · Dados de exemplo

1. A loja DEVE começar com 8 produtos de beleza, de categorias variadas, com pelo menos 2 sem estoque.
2. O catálogo DEVE ter pelo menos dois produtos com nomes parecidos (ex.: dois séruns), para que dê para testar o caso de nome ambíguo. _(D-10)_
3. A loja DEVE começar com alguns pedidos de exemplo em status diferentes, incluindo o pedido `1042`, que é usado nos cenários de aceite.
4. Um pedido novo NÃO DEVE repetir o ID de um pedido existente.
5. Os pedidos DEVEM usar estes status: pendente, em separação, enviado e entregue.

## RF-API-06 · Formato dos erros

1. Todo erro DEVE vir no mesmo formato, com:
   - um código legível por máquina (ex.: `INSUFFICIENT_STOCK`);
   - uma mensagem em português;
   - detalhes, quando forem úteis (ex.: a quantidade disponível).
2. Uma rota que não existe DEVE responder "não encontrado".
