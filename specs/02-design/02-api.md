# Design da API da MuryBeauty

> Design · rodada 2 (fechada). Atende aos requisitos `RF-API-01` a `RF-API-06`, `RNF-04` e `RNF-07`. As decisões desta rodada (`D-22` a `D-25`) estão em [decisoes.md](../decisoes.md).

## Visão geral e mapa de rotas

A loja é um servidor Express separado em Node.js + TypeScript na porta `3001` (configurável por `API_PORT` no `.env`, `D-21`). Todo estado fica em memória e volta ao catálogo inicial quando o processo reinicia (`RNF-05`, `RF-API-05`).

Todas as rotas falam `application/json`, e um middleware de log registra método, rota, status HTTP e duração em ms de cada requisição (`RNF-07`).

| Ferramenta do Lino | Requisição à loja | Respostas HTTP | O que faz |
| --- | --- | --- | --- |
| `list_products` | `GET /products` | `200` | Lista os 8 produtos do catálogo, incluindo os sem estoque (`CA-01`). |
| `list_products` (em estoque) | `GET /products?inStock=true` | `200`, `400` | Filtra na loja os produtos com `stock > 0` (`D-06`, `CA-02`). |
| `get_product` | `GET /products/:id` | `200`, `400`, `404` | Devolve o produto completo, com categoria e descrição (`RF-API-02`). |
| `get_order_status` | `GET /orders/:id` | `200`, `400`, `404` | Devolve status, itens, valores e data de criação (`RF-API-03`). |
| `create_order` | `POST /orders` | `201`, `400`, `404`, `422` | Valida todos os itens, baixa o estoque e cria o pedido em tudo ou nada (`RF-API-04`). |
| — | qualquer outra rota | `404` | Responde no formato padrão de erro com `ROUTE_NOT_FOUND` (`RF-API-06.2`). |

## Modelos de dados

- **Dinheiro em centavos (`RNF-04`, Princípio 7, `D-22`):** todos os campos monetários usam inteiros em centavos com sufixo `Cents` (`12990` = R$ 129,90).
- **Status válidos de pedido (`RF-API-05.5`, `D-24`):** `"pendente" | "em separação" | "enviado" | "entregue"`.

| Tipo | Campos | Onde aparece |
| --- | --- | --- |
| `ProductSummary` | `id`, `name`, `priceCents`, `stock` | `GET /products` (`RF-API-01.1`) |
| `Product` | `id`, `name`, `category`, `description`, `priceCents`, `stock` | `GET /products/:id` (`RF-API-02.1`) |
| `OrderItem` | `productId`, `productName`, `quantity`, `unitPriceCents`, `subtotalCents` | dentro de `Order` (`RF-API-03.1`, `RF-API-04.8`) |
| `Order` | `id`, `status`, `createdAt` (ISO 8601), `items`, `totalCents` | `GET /orders/:id` e `POST /orders` |

## Contrato dos endpoints

### `GET /products`

- **Query opcional:** `inStock` aceita `"true"` ou `"false"` (se ausente, lista todos). Qualquer outro valor devolve `400 INVALID_QUERY`.
- **Resposta `200 OK` (`D-25`):**

```json
{
  "products": [
    {
      "id": 1,
      "name": "Sérum Facial Vitamina C",
      "priceCents": 12990,
      "stock": 15
    }
  ]
}
```

Se `inStock=true` e todos estiverem esgotados, devolve `{ "products": [] }`.

### `GET /products/:id`

- **Validação de `:id` (`RF-API-02.3`):** precisa ser inteiro positivo (`/^[1-9]\d*$/`). Valores como `0`, `-1`, `abc` ou `1.5` devolvem `400 INVALID_ID`.
- **Não encontrado (`RF-API-02.2`):** `404 PRODUCT_NOT_FOUND`.
- **Resposta `200 OK` (`RF-API-02.1`):**

```json
{
  "id": 3,
  "name": "Hidratante Facial Ácido Hialurônico",
  "category": "Skincare",
  "description": "Gel-creme leve com ácido hialurônico para hidratação diária sem pesar.",
  "priceCents": 9990,
  "stock": 8
}
```

### `GET /orders/:id`

- **Validação de `:id` (`RF-API-03.3`):** mesmo critério de inteiro positivo (`/^[1-9]\d*$/`), senão `400 INVALID_ID`.
- **Não encontrado (`RF-API-03.2`):** `404 ORDER_NOT_FOUND`.
- **Resposta `200 OK` (`RF-API-03.1`):**

```json
{
  "id": 1042,
  "status": "enviado",
  "createdAt": "2026-12-07T14:30:00.000Z",
  "items": [
    {
      "productId": 3,
      "productName": "Hidratante Facial Ácido Hialurônico",
      "quantity": 1,
      "unitPriceCents": 9990,
      "subtotalCents": 9990
    },
    {
      "productId": 6,
      "productName": "Perfume Floral Rosé 50ml",
      "quantity": 1,
      "unitPriceCents": 18990,
      "subtotalCents": 18990
    }
  ],
  "totalCents": 28980
}
```

### `POST /orders`

O corpo da requisição é uma lista JSON de itens.

```json
[
  { "productId": 1, "quantity": 2 },
  { "productId": 4, "quantity": 1 }
]
```

A API também aceita a lista dentro de `{ "items": [...] }` para chamadas que já usam esse formato.

- **Ordem estrita de validação (tudo ou nada, `RF-API-04.2` a `RF-API-04.8`):**
  1. **JSON malformado:** erro de sintaxe no body → `400 INVALID_JSON`.
  2. **Estrutura do payload**. Uma lista ausente, inválida ou vazia resulta em `400 INVALID_ORDER_PAYLOAD`.
  3. **Cada item:** `productId` e `quantity` devem ser inteiros positivos (`Number.isInteger(n) && n > 0`) → `400 INVALID_ORDER_ITEM`.
  4. **Produto repetido (`D-07`, `RF-API-04.3`):** se um mesmo `productId` aparecer mais de uma vez em `items` → `400 DUPLICATE_PRODUCT` com `details.duplicateProductIds`.
  5. **Existência de todos os produtos (`RF-API-04.4`):** verifica todos os `productId`s; se algum faltar → `404 PRODUCT_NOT_FOUND` com `details.missingProductIds`.
  6. **Estoque de todos os itens (`RF-API-04.5`, `D-08`, `D-23`):** verifica **todos** os itens antes de rejeitar; se um ou mais tiverem `stock < quantity` → `422 INSUFFICIENT_STOCK` listando cada item em `details.insufficientItems`.
  7. **Efetivação atômica (`RF-API-04.6` a `RF-API-04.8`):** só depois de passar pelos passos 1 a 6 a API baixa o estoque, congela `productName` e `unitPriceCents` no item, calcula `subtotalCents` e `totalCents` no servidor, gera `id` sequencial (`nextOrderId++`, a partir de `1044`) com `status: "pendente"` e responde `201 Created` com o pedido criado.

## Formato único de erro (`RF-API-06`)

Todo erro — inclusive JSON inválido no body ou rota inexistente — sai neste envelope (`details` é omitido quando não houver dados extras):

```json
{
  "error": {
    "code": "INSUFFICIENT_STOCK",
    "message": "Estoque insuficiente para um ou mais produtos.",
    "details": {
      "insufficientItems": [
        {
          "productId": 7,
          "productName": "Protetor Solar Facial FPS 50",
          "requested": 1,
          "available": 0
        }
      ]
    }
  }
}
```

| Código | HTTP | Quando ocorre | `details` |
| --- | --- | --- | --- |
| `INVALID_JSON` | `400` | Corpo da requisição não é JSON válido | — |
| `INVALID_QUERY` | `400` | Parâmetro `?inStock=` com valor diferente de `true` ou `false` | `{ param, value }` |
| `INVALID_ID` | `400` | `:id` não é número inteiro positivo | `{ id }` |
| `INVALID_ORDER_PAYLOAD` | `400` | Corpo inválido ou `items` ausente/vazio | — |
| `INVALID_ORDER_ITEM` | `400` | Item sem `productId` ou `quantity` inteiros positivos | `{ index }` |
| `DUPLICATE_PRODUCT` | `400` | Mesmo `productId` repetido em `items` (`D-07`) | `{ duplicateProductIds }` |
| `PRODUCT_NOT_FOUND` | `404` | Produto inexistente no catálogo | `{ productId }` ou `{ missingProductIds }` |
| `ORDER_NOT_FOUND` | `404` | Pedido inexistente | `{ orderId }` |
| `ROUTE_NOT_FOUND` | `404` | Endpoint não existe (`RF-API-06.2`) | `{ method, path }` |
| `INSUFFICIENT_STOCK` | `422` | Um ou mais itens sem estoque suficiente (`D-08`) | `{ insufficientItems }` |
| `INTERNAL_ERROR` | `500` | Falha inesperada no servidor | — |

## Dados iniciais da loja (`RF-API-05`)

### Catálogo (8 produtos, 5 categorias, 2 séruns, 2 esgotados)

| ID | Nome | Categoria | Descrição | Preço (`priceCents`) | Estoque |
| -- | ---- | --------- | --------- | -------------------- | ------- |
| `1` | Sérum Facial Vitamina C | Skincare | Sérum antioxidante com vitamina C pura a 10% para uniformizar o tom e dar luminosidade. | `12990` (R$ 129,90) | `15` |
| `2` | Base Líquida Matte Natural | Maquiagem | Base de cobertura média construível, acabamento matte confortável e longa duração. | `8990` (R$ 89,90) | `10` |
| `3` | Hidratante Facial Ácido Hialurônico | Skincare | Gel-creme leve com ácido hialurônico para hidratação diária sem pesar. | `9990` (R$ 99,90) | `8` |
| `4` | Máscara de Cílios Volume Intenso | Maquiagem | Máscara preta resistente à água com aplicador anatômico que alonga e dá volume. | `5990` (R$ 59,90) | `12` |
| `5` | Sérum Facial Niacinamida 10% | Skincare | Sérum oil-free com niacinamida e zinco para ajudar a equilibrar a oleosidade. | `11490` (R$ 114,90) | `6` |
| `6` | Perfume Floral Rosé 50ml | Perfumaria | Eau de parfum floral delicado com notas de rosas frescas, pera e almíscar branco. | `18990` (R$ 189,90) | `5` |
| `7` | Protetor Solar Facial FPS 50 | Proteção Solar | Protetor solar facial com toque seco e proteção UVA/UVB FPS 50. | `7490` (R$ 74,90) | `0` |
| `8` | Óleo Capilar Reparador | Cabelos | Óleo finalizador leve com argan e macadâmia para controle de frizz e brilho. | `6990` (R$ 69,90) | `0` |

### Pedidos de exemplo (`1040` a `1043`, todos os 4 status)

| ID | Status | Data (`createdAt`) | Itens | Total (`totalCents`) |
| -- | ------ | ------------------ | ----- | -------------------- |
| `1040` | `entregue` | `2026-12-01T10:15:00.000Z` | 1× Máscara de Cílios Volume Intenso (`5990`), 1× Base Líquida Matte Natural (`8990`) | `14980` (R$ 149,80) |
| `1041` | `em separação` | `2026-12-06T18:40:00.000Z` | 2× Sérum Facial Niacinamida 10% (`11490` cada, subtotal `22980`) | `22980` (R$ 229,80) |
| `1042` | `enviado` | `2026-12-07T14:30:00.000Z` | 1× Hidratante Facial Ácido Hialurônico (`9990`), 1× Perfume Floral Rosé 50ml (`18990`) | `28980` (R$ 289,80) |
| `1043` | `pendente` | `2026-12-09T09:05:00.000Z` | 1× Sérum Facial Vitamina C (`12990`) | `12990` (R$ 129,90) |

O contador interno de novos pedidos começa em `1044` (`RF-API-05.4`).

### Cobertura dos cenários de aceite

- `CA-01` / `CA-02`: 8 produtos no catálogo completo; 6 produtos com `?inStock=true` (`7` e `8` ficam de fora).
- `CA-03` / `CA-04` / `CA-06`: produto `3` e produto `2` existem com descrição, categoria e estoque (`10` unidades para `2`).
- `CA-05` / `CA-10`: produto `1` começa com `15` unidades e produto `4` com `12`. Após `CA-05` (2× do `1` e 1× do `4`), sobram `13` do produto `1` para o `CA-10` recusar `1000` unidades com `available: 13`.
- `CA-07` / `CA-08`: pedido `1042` existe com status `"enviado"` e 2 itens completos.
- `CA-09` / `CA-11`: `999` e `9999` não existem → `404`.
- `CA-15` a `CA-18`: existe um `"Perfume Floral Rosé 50ml"` (`6`), dois séruns (`1` e `5`), o `"Protetor Solar Facial FPS 50"` com estoque `0` (`7`) e a `"Máscara de Cílios Volume Intenso"` com estoque `12` (`4`).

## Estrutura de arquivos prevista em `src/api/`

- `src/api/types.ts` — interfaces `Product`, `ProductSummary`, `Order`, `OrderItem`, `OrderStatus` e `ApiErrorBody`.
- `src/api/data.ts` — fábrica da loja em memória (`createStore`) com os 8 produtos e os 4 pedidos iniciais.
- `src/api/app.ts` — aplicação Express com log (`RNF-07`), as 4 rotas, validações, error handler de JSON inválido e `404` padrão.
- `src/api/server.ts` — inicializa a store e sobe o servidor na porta `API_PORT` (`3001`).

## Decisões desta rodada

| ID | Em uma linha |
| -- | ------------ |
| D-22 | Campos monetários com sufixo `Cents` (`priceCents`, `totalCents`) |
| D-23 | Falta de estoque no `POST /orders` responde `422 Unprocessable Entity` |
| D-24 | `status` do pedido já em português no JSON |
| D-25 | `GET /products` envelopado em `{ products: [...] }` |
