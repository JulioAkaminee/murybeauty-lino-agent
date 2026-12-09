import assert from 'node:assert/strict';
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { createApiApp } from '../src/api/app.js';
import { createStore } from '../src/api/data.js';
import { executeTool, formatToolCall } from '../src/tools/index.js';

describe('Ferramentas HTTP do Lino', () => {
  let baseUrl: string;
  let closeServer: () => Promise<void>;

  beforeEach(async () => {
    const app = createApiApp(createStore(), { logger: () => {} });
    const server: http.Server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
    closeServer = () => {
      if (!server.listening) return Promise.resolve();
      return new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    };
  });

  afterEach(async () => {
    if (closeServer) await closeServer();
  });

  it('formata o resumo de exibição das ferramentas (D-28)', () => {
    assert.equal(formatToolCall('list_products', {}, true), 'list_products()');
    assert.equal(formatToolCall('list_products', { inStock: true }, true), 'list_products(inStock=true)');
    assert.equal(formatToolCall('get_product', { productId: 3 }, true), 'get_product(3)');
    assert.equal(formatToolCall('get_order_status', { orderId: 1042 }, true), 'get_order_status(1042)');
    assert.equal(
      formatToolCall('create_order', { items: [{ productId: 1, quantity: 2 }] }, true),
      'create_order(1 item)',
    );
    assert.equal(
      formatToolCall('create_order', { items: [{ productId: 1, quantity: 2 }, { productId: 4, quantity: 1 }] }, false),
      'create_order(2 itens) [erro]',
    );
  });

  it('valida argumentos localmente antes de chamar a loja (RF-AGT-09)', async () => {
    const res = await executeTool(
      'get_product',
      { productId: -2 },
      { baseUrl, logger: () => {} },
    );
    assert.equal(res.ok, false);
    assert.equal(res.record.display, 'get_product(...) [erro]');
    assert.match(res.content, /inteiro positivo/);
  });

  it('repassa erro 422 de estoque insuficiente e extrai resumo ao criar pedido (D-08)', async () => {
    const failRes = await executeTool(
      'create_order',
      { items: [{ productId: 7, quantity: 1 }] },
      { baseUrl, logger: () => {} },
    );
    assert.equal(failRes.ok, false);
    assert.equal(failRes.record.ok, false);
    assert.match(failRes.content, /INSUFFICIENT_STOCK/);
    assert.match(failRes.content, /"available":0/);

    const okRes = await executeTool(
      'create_order',
      {
        items: [
          { productId: 1, quantity: 2 },
          { productId: 4, quantity: 1 },
        ],
      },
      { baseUrl, logger: () => {} },
    );
    assert.equal(okRes.ok, true);
    assert.deepEqual(okRes.createdOrder, { id: 1044, totalCents: 31970 });
    assert.equal(okRes.record.display, 'create_order(2 itens)');
  });

  it('retorna erro amigável sem lançar exceção quando a API da loja está fora do ar (CA-19)', async () => {
    await closeServer();
    const res = await executeTool(
      'list_products',
      {},
      { baseUrl, timeoutMs: 1000, logger: () => {} },
    );
    assert.equal(res.ok, false);
    assert.equal(res.record.display, 'list_products() [erro]');
    assert.match(res.content, /indisponível/i);
  });
});
