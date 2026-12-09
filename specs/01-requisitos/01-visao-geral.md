# Visão geral

> Requisitos · parte 1 de 6. **O quê** o sistema faz e **por quê**. Os IDs `D-xx` estão em [decisoes.md](../decisoes.md).

## Contexto

A **MuryBeauty**, uma loja online de produtos de beleza (cliente fictício), contratou a Runflow para automatizar parte do atendimento. O cliente final deve conseguir resolver sozinho, conversando em linguagem natural, as dúvidas mais comuns sobre produtos e pedidos, e também fazer uma compra.

## Objetivo

O **Lino**, um agente conversacional em português, que permite ao cliente final:

- consultar produtos (lista e detalhes);
- consultar pedidos (status e itens);
- criar pedidos novos.

O agente se integra à API da loja. Ele **nunca inventa informação** e **nunca finge executar** uma ação que não fez.

**Critério de sucesso:** os 13 cenários de aceite do enunciado ([06-cenarios-de-aceite.md](06-cenarios-de-aceite.md)) funcionam numa conversa real com o agente.

## Escopo

### Dentro do escopo

- Listar produtos (todos, ou só os que têm estoque)
- Mostrar os detalhes de um produto
- Consultar o status e os itens de um pedido
- Criar um pedido com um ou mais produtos
- Entender produtos citados pelo nome ("o sérum de vitamina C"), não só pelo número
- Conversar em vários turnos, lembrando o que já foi dito
- Conversar por uma página web simples ou pelo terminal
- Recusar com educação o que está fora do escopo (incluindo pedidos de recomendação) e trazer a conversa de volta

### Fora do escopo (de propósito)

| Item | Por quê |
| ---- | ------- |
| Cancelar ou alterar pedido | A API da loja não oferece essa operação |
| Pagamento, frete e endereço | Não fazem parte do desafio |
| Identificar o cliente (login) | O desafio não pede. **Limitação registrada:** quem souber o número de um pedido consegue consultá-lo |
| Guardar dados entre execuções | Dados em memória bastam para simular a loja |
| Recomendar produtos ("qual é bom para pele oleosa?") | D-02: o Lino não tem base técnica para aconselhar sobre cuidados com a pele. Ele recusa e oferece mostrar o catálogo |

## Atores

| Ator | Papel |
| ---- | ----- |
| Cliente final | Conversa com o agente para consultar e comprar |
| API da loja | Sistema externo do cliente, simulado por um mock, que guarda produtos e pedidos |
| Pessoa avaliadora | Instala e roda o projeto seguindo o README |

## Como os requisitos estão escritos

Os critérios seguem o formato **QUANDO** _situação_, o sistema **DEVE** _comportamento_ (também **SE**, **NÃO DEVE**). Cada critério vira um teste.

Exemplo de ID: `RF-API-04.3` é o critério 3 do requisito funcional 04 da API.
