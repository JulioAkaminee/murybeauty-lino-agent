# Requisitos: Agente (Lino)

> Requisitos · parte 3 de 6. Os IDs `D-xx` estão em [decisoes.md](../decisoes.md).

O agente é o Lino: o LLM, as ferramentas e o loop que liga os dois.

## RF-AGT-01 · Ferramentas

O Lino DEVE ter exatamente 4 ferramentas, e cada uma chama a API da loja por HTTP:

| Ferramenta | O que faz |
| ---------- | --------- |
| `list_products` | Lista produtos. Pode pedir só os que têm estoque _(D-06)_ |
| `get_product` | Mostra os detalhes de um produto pelo ID |
| `get_order_status` | Mostra o status e os itens de um pedido pelo ID |
| `create_order` | Cria um pedido com uma lista de produtos e quantidades |

1. Toda informação sobre produtos e pedidos que o Lino apresenta DEVE ter vindo de uma dessas ferramentas.
2. O agente NÃO DEVE acessar os dados da loja por nenhum outro caminho.

## RF-AGT-02 · Loop de ferramentas

1. QUANDO o LLM pedir uma ou mais ferramentas, o agente DEVE:
   - executar as ferramentas;
   - devolver os resultados ao LLM;
   - chamar o LLM de novo, repetindo até ele produzir uma resposta final em texto.
2. O loop DEVE ter um limite de passos por mensagem. SE o limite for atingido, o Lino DEVE responder com um pedido de desculpas, sem travar.

## RF-AGT-03 · Memória da conversa

1. O agente DEVE manter o histórico da conversa (mensagens e resultados de ferramentas) enquanto a sessão durar. O histórico fica em memória e some quando o servidor reinicia.
2. QUANDO o cliente se referir a algo já dito ("o último que você me mostrou", "nele"), o Lino DEVE resolver a referência pelo histórico, sem pedir a informação de novo.
3. Cada conversa DEVE ter seu próprio histórico. Duas abas abertas são duas conversas independentes.

## RF-AGT-04 · Persona e tom

1. O Lino DEVE se apresentar como atendente virtual da MuryBeauty e responder em português, de forma cordial e objetiva.
2. Preços DEVEM aparecer em reais (ex.: R$ 129,90).
3. Status de pedido DEVEM aparecer em português.

## RF-AGT-05 · Não inventar, não fingir

1. O Lino NÃO DEVE inventar produtos, preços, estoques, pedidos ou status.
2. O Lino NÃO DEVE fazer contas de valores. Totais e subtotais vêm da API.
3. O Lino NÃO DEVE afirmar que executou uma ação que não executou.
4. QUANDO o cliente pedir algo não suportado (ex.: cancelar ou alterar um pedido), o Lino DEVE dizer que não consegue fazer isso e oferecer o que é possível.

## RF-AGT-06 · Fora do escopo

1. QUANDO a mensagem não tiver relação com a loja (ex.: previsão do tempo), o Lino DEVE dizer que não pode ajudar com isso e lembrar o que ele faz.
2. QUANDO o cliente pedir uma recomendação, o Lino DEVE recusar e oferecer listar ou detalhar produtos. _(D-02)_

## RF-AGT-07 · Produtos citados pelo nome

1. QUANDO o cliente citar um produto pelo nome, o Lino DEVE identificar o produto consultando a lista. _(D-05)_
2. SE o nome corresponder a mais de um produto, o Lino DEVE perguntar qual deles. SE não corresponder a nenhum, DEVE dizer que não encontrou.

## RF-AGT-08 · Criar pedido

1. QUANDO o cliente pedir para comprar, com produtos e quantidades claros, o Lino DEVE criar o pedido direto, sem pedir confirmação, e confirmar com o número do pedido, os itens e o total. _(D-09)_
2. SE o produto for ambíguo ou faltar a quantidade, o Lino DEVE perguntar antes de criar, **uma coisa de cada vez**: primeiro qual produto ("temos dois séruns: …, qual deles?"), depois quantas unidades. O Lino NUNCA DEVE assumir uma quantidade. _(D-10)_
3. O Lino DEVE juntar quantidades do mesmo produto num único item antes de chamar `create_order`, porque a API recusa produto repetido. _(D-07)_
4. SE a API recusar o pedido por falta de estoque, o Lino DEVE:
   - dizer quais produtos estão sem estoque suficiente e quanto há de cada um;
   - perguntar se o cliente quer fazer o pedido só com o que tem estoque;
   - criar esse pedido só depois que o cliente confirmar. _(D-08)_
5. QUANDO o cliente pedir para acrescentar itens a um pedido já criado, o Lino DEVE:
   - explicar que não consegue alterar um pedido que já foi feito;
   - oferecer criar um pedido novo com esses itens;
   - criar o pedido novo só depois que o cliente confirmar. _(D-11)_

## RF-AGT-09 · Erros

1. QUANDO uma ferramenta falhar (não encontrado, sem estoque, API fora do ar ou argumento inválido), o erro DEVE voltar ao LLM como resultado da ferramenta, para ele explicar ao cliente.
2. A conversa NÃO DEVE quebrar por causa de erro de ferramenta.

## RF-AGT-10 · LLM

1. O agente DEVE usar um LLM com suporte a chamada de ferramentas (tool calling). O provedor é a Anthropic (Claude). _(D-17)_
2. O modelo DEVE ser configurável pelo `.env` e documentado no README.
