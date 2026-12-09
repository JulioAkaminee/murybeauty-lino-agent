import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type http from 'node:http';
import { createApiApp } from '../src/api/app.js';
import { createStore } from '../src/api/data.js';
import type { ApiErrorBody, Order, Product, ProductSummary, Store } from '../src/api/types.js';

async function startTestServer(store: Store): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const app = createApiApp(store, { logger: () => {} });
  const server: http.Server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

describe('API da MuryBeauty', () => {
  let store: Store;
  let baseUrl: string;
  let closeServer: () => Promise<void>;

  beforeEach(async () => {
    store = createStore();
    const started = await startTestServer(store);
    baseUrl = started.baseUrl;
    closeServer = started.close;
  });

  afterEach(async () => {
    if (closeServer) await closeServer();
  });

  it('lista todos os 8 produtos e filtra por ?inStock=true (RF-API-01, D-06, D-25)', async () => {
    const resAll = await fetch(`${baseUrl}/products`);
    assert.equal(resAll.status, 200);
    const bodyAll = (await resAll.json()) as { products: ProductSummary[] };
    assert.equal(bodyAll.products.length, 8);
    assert.equal(bodyAll.products.filter((p) => p.stock === 0).length, 2);
    assert.equal('description' in bodyAll.products[0], false);

    const resInStock = await fetch(`${baseUrl}/products?inStock=true`);
    assert.equal(resInStock.status, 200);
    const bodyInStock = (await resInStock.json()) as { products: ProductSummary[] };
    assert.equal(bodyInStock.products.length, 6);
    assert.ok(bodyInStock.products.every((p) => p.stock > 0));

    const resInvalid = await fetch(`${baseUrl}/products?inStock=talvez`);
    assert.equal(resInvalid.status, 400);
    const errBody = (await resInvalid.json()) as ApiErrorBody;
    assert.equal(errBody.error.code, 'INVALID_QUERY');
  });

  it('detalha produto existente e valida ID inválido ou inexistente (RF-API-02)', async () => {
    const resOk = await fetch(`${baseUrl}/products/3`);
    assert.equal(resOk.status, 200);
    const prod = (await resOk.json()) as Product;
    assert.equal(prod.id, 3);
    assert.equal(prod.category, 'Skincare');
    assert.ok(prod.description.length > 0);
    assert.equal(prod.priceCents, 9990);

    const resInvalid = await fetch(`${baseUrl}/products/abc`);
    assert.equal(resInvalid.status, 400);
    assert.equal(((await resInvalid.json()) as ApiErrorBody).error.code, 'INVALID_ID');

    const resZero = await fetch(`${baseUrl}/products/0`);
    assert.equal(resZero.status, 400);
    assert.equal(((await resZero.json()) as ApiErrorBody).error.code, 'INVALID_ID');

    const resMissing = await fetch(`${baseUrl}/products/999`);
    assert.equal(resMissing.status, 404);
    assert.equal(((await resMissing.json()) as ApiErrorBody).error.code, 'PRODUCT_NOT_FOUND');
  });

  it('consulta pedido 1042 e trata pedido inválido ou inexistente (RF-API-03)', async () => {
    const resOk = await fetch(`${baseUrl}/orders/1042`);
    assert.equal(resOk.status, 200);
    const order = (await resOk.json()) as Order;
    assert.equal(order.id, 1042);
    assert.equal(order.status, 'enviado');
    assert.equal(order.items.length, 2);
    assert.equal(order.totalCents, 28980);

    const resInvalid = await fetch(`${baseUrl}/orders/-5`);
    assert.equal(resInvalid.status, 400);
    assert.equal(((await resInvalid.json()) as ApiErrorBody).error.code, 'INVALID_ID');

    const resMissing = await fetch(`${baseUrl}/orders/9999`);
    assert.equal(resMissing.status, 404);
    assert.equal(((await resMissing.json()) as ApiErrorBody).error.code, 'ORDER_NOT_FOUND');
  });

  it('cria pedido válido, baixa estoque e congela nome e preço no item (RF-API-04)', async () => {
    const resCreate = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          { productId: 1, quantity: 2 },
          { productId: 4, quantity: 1 },
        ],
      }),
    });
    assert.equal(resCreate.status, 201);
    const created = (await resCreate.json()) as Order;
    assert.equal(created.id, 1044);
    assert.equal(created.status, 'pendente');
    assert.equal(created.totalCents, 12990 * 2 + 5990);
    assert.equal(store.products.get(1)?.stock, 13);
    assert.equal(store.products.get(4)?.stock, 11);

    // Simula reajuste posterior no catálogo e verifica snapshot no pedido (RF-API-04.8).
    const prod1 = store.products.get(1)!;
    prod1.priceCents = 19990;
    prod1.name = 'Outro Nome';

    const resGet = await fetch(`${baseUrl}/orders/1044`);
    const fetched = (await resGet.json()) as Order;
    assert.equal(fetched.items[0].productName, 'Sérum Facial Vitamina C');
    assert.equal(fetched.items[0].unitPriceCents, 12990);
    assert.equal(fetched.totalCents, 12990 * 2 + 5990);
  });

  it('recusa pedido tudo-ou-nada listando todos os itens sem estoque e sem alterar estoque (D-08, D-23)', async () => {
    const res = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          { productId: 1, quantity: 2 },
          { productId: 7, quantity: 1 },
          { productId: 8, quantity: 3 },
        ],
      }),
    });
    assert.equal(res.status, 422);
    const err = (await res.json()) as ApiErrorBody;
    assert.equal(err.error.code, 'INSUFFICIENT_STOCK');
    const insufficient = err.error.details?.insufficientItems as Array<{
      productId: number;
      available: number;
    }>;
    assert.equal(insufficient.length, 2);
    assert.deepEqual(
      insufficient.map((i) => i.productId),
      [7, 8],
    );
    // Produto 1 não pode ter tido o estoque descontado!
    assert.equal(store.products.get(1)?.stock, 15);
  });

  it('recusa produto duplicado, produto inexistente, payload inválido, JSON quebrado e rota 404 (RF-API-04, RF-API-06)', async () => {
    const resDup = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          { productId: 4, quantity: 2 },
          { productId: 4, quantity: 1 },
        ],
      }),
    });
    assert.equal(resDup.status, 400);
    assert.equal(((await resDup.json()) as ApiErrorBody).error.code, 'DUPLICATE_PRODUCT');

    const resMissingProd = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          { productId: 1, quantity: 1 },
          { productId: 999, quantity: 1 },
        ],
      }),
    });
    assert.equal(resMissingProd.status, 404);
    assert.equal(((await resMissingProd.json()) as ApiErrorBody).error.code, 'PRODUCT_NOT_FOUND');
    assert.equal(store.products.get(1)?.stock, 15);

    const resEmpty = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [] }),
    });
    assert.equal(resEmpty.status, 400);
    assert.equal(((await resEmpty.json()) as ApiErrorBody).error.code, 'INVALID_ORDER_PAYLOAD');

    const resBadJson = await fetch(`${baseUrl}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert.equal(resBadJson.status, 400);
    assert.equal(((await resBadJson.json()) as ApiErrorBody).error.code, 'INVALID_JSON');

    const resNotFound = await fetch(`${baseUrl}/nao-existe`);
    assert.equal(resNotFound.status, 404);
    assert.equal(((await resNotFound.json()) as ApiErrorBody).error.code, 'ROUTE_NOT_FOUND');
  });
});
