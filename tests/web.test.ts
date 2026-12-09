import assert from 'node:assert/strict';
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, it } from 'node:test';
import { createWebApp } from '../src/interfaces/web.js';

describe('Servidor web do Lino', () => {
  let closeServer: (() => Promise<void>) | undefined;

  async function startWeb(handlers: Parameters<typeof createWebApp>[0]) {
    const app = createWebApp(handlers);
    const server: http.Server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const { port } = server.address() as AddressInfo;
    closeServer = () => {
      if (!server.listening) return Promise.resolve();
      return new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    };
    return `http://127.0.0.1:${port}`;
  }

  afterEach(async () => {
    if (closeServer) await closeServer();
  });

  it('serve index.html, encaminha POST /chat, trata falha e limpa no POST /chat/reset', async () => {
    const resetIds: string[] = [];
    let shouldFail = false;

    const baseUrl = await startWeb({
      sendMessage: async (conversationId, message) => {
        if (shouldFail) throw new Error('Falha simulada');
        return {
          reply: `Echo(${conversationId}): ${message}`,
          toolsCalled: [
            { name: 'get_product', input: { productId: 3 }, display: 'get_product(3)', ok: true },
          ],
        };
      },
      resetConversation: (conversationId) => {
        resetIds.push(conversationId);
      },
    });

    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    assert.match(await htmlRes.text(), /Lino · MuryBeauty/);

    const badRes = await fetch(`${baseUrl}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: 'aba-1', message: '   ' }),
    });
    assert.equal(badRes.status, 400);

    const chatRes = await fetch(`${baseUrl}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: 'aba-1', message: 'Oi' }),
    });
    assert.equal(chatRes.status, 200);
    const chatBody = (await chatRes.json()) as { reply: string; toolsCalled: Array<{ display: string }> };
    assert.equal(chatBody.reply, 'Echo(aba-1): Oi');
    assert.equal(chatBody.toolsCalled[0].display, 'get_product(3)');

    shouldFail = true;
    const errRes = await fetch(`${baseUrl}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: 'aba-1', message: 'Oi' }),
    });
    assert.equal(errRes.status, 503);
    assert.match(((await errRes.json()) as { error: string }).error, /tente novamente/i);

    const resetRes = await fetch(`${baseUrl}/chat/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: 'aba-1' }),
    });
    assert.equal(resetRes.status, 200);
    assert.deepEqual(resetIds, ['aba-1']);
  });
});
