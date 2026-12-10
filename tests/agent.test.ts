import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type Anthropic from '@anthropic-ai/sdk';
import { createAgent } from '../src/agent/loop.js';
import type { ToolExecutionResult } from '../src/tools/index.js';

function makeMessage(
  stopReason: Anthropic.StopReason,
  content: Anthropic.ContentBlock[],
): Anthropic.Message {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-sonnet-5-5',
    content,
    stop_reason: stopReason,
    stop_details: null,
    stop_sequence: null,
    container: null,
    diagnostics: null,
    usage: {
      input_tokens: 10,
      output_tokens: 10,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 0,
      cache_creation: null,
      inference_geo: null,
      server_tool_use: null,
      service_tier: 'standard',
      output_tokens_details: null,
      speed: null,
    },
  };
}

describe('Loop do agente Lino', () => {
  it('executa tool_use, preserva thinking no histórico e retorna resposta final (D-18)', async () => {
    const seenMessagesLengths: number[] = [];
    let hasThinkingPreserved = false;
    let callCount = 0;

    const agent = createAgent({
      createMessage: async (params) => {
        callCount++;
        seenMessagesLengths.push(params.messages.length);
        if (callCount === 1) {
          return makeMessage('tool_use', [
            { type: 'thinking', thinking: 'raciocínio interno', signature: 'sig_1' },
            {
              type: 'tool_use',
              id: 'tu_1',
              name: 'get_product',
              input: { productId: 3 },
              caller: { type: 'direct' },
            },
          ]);
        }

        const assistantTurn = params.messages[1];
        if (assistantTurn && Array.isArray(assistantTurn.content)) {
          hasThinkingPreserved = assistantTurn.content.some((b) => b.type === 'thinking');
        }
        return makeMessage('end_turn', [
          { type: 'text', text: 'O Hidratante Facial custa R$ 99,90.', citations: null },
        ]);
      },
      executeToolFn: async () =>
        ({
          ok: true,
          content: JSON.stringify({ id: 3, name: 'Hidratante Facial', priceCents: 9990 }),
          record: {
            name: 'get_product',
            input: { productId: 3 },
            display: 'get_product(3)',
            ok: true,
          },
        }) satisfies ToolExecutionResult,
    });

    const result = await agent.sendMessage('conv-1', 'Me conta sobre o produto 3');
    assert.equal(result.reply, 'O Hidratante Facial custa R$ 99,90.');
    assert.equal(result.toolsCalled.length, 1);
    assert.equal(result.toolsCalled[0].display, 'get_product(3)');
    assert.deepEqual(seenMessagesLengths, [1, 3]);
    assert.equal(hasThinkingPreserved, true);
  });

  it('continua a conversa se a leitura da resposta da loja falhar (RF-AGT-09)', async (t) => {
    const response = new Response();
    t.mock.method(response, 'text', async () => {
      throw new Error('Conexão interrompida durante a leitura');
    });
    t.mock.method(globalThis, 'fetch', async () => response);

    const agent = createAgent({
      createMessage: async ({ messages }) => {
        if (messages.length === 1) {
          return makeMessage('tool_use', [
            {
              type: 'tool_use',
              id: 'tu_catalog',
              name: 'list_products',
              input: {},
              caller: { type: 'direct' },
            },
          ]);
        }

        const results = messages[2];
        assert.equal(results?.role, 'user');
        assert.ok(Array.isArray(results?.content));
        const result = results.content[0];
        assert.ok(result?.type === 'tool_result');
        assert.equal(result.tool_use_id, 'tu_catalog');
        assert.equal(result.is_error, true);
        return makeMessage('end_turn', [{ type: 'text', text: 'Posso ajudar.', citations: null }]);
      },
    });

    const first = await agent.sendMessage('conv-interrupted', 'Quais produtos vocês têm?');
    assert.equal(first.toolsCalled[0]?.ok, false);
    const next = await agent.sendMessage('conv-interrupted', 'Vocês consultam pedidos?');
    assert.equal(next.reply, 'Posso ajudar.');
  });

  it('isola conversas e limpa memória no resetConversation (RF-AGT-03.3, CA-20)', async () => {
    const historySizes: number[] = [];
    const agent = createAgent({
      createMessage: async (params) => {
        historySizes.push(params.messages.length);
        return makeMessage('end_turn', [{ type: 'text', text: 'Ok!', citations: null }]);
      },
    });

    await agent.sendMessage('tab-a', 'Oi');
    await agent.sendMessage('tab-a', 'Tudo bem?');
    await agent.sendMessage('tab-b', 'Oi na aba B');
    agent.resetConversation('tab-a');
    await agent.sendMessage('tab-a', 'Nova conversa');

    assert.deepEqual(historySizes, [1, 3, 1, 1]);
  });

  it('trata recusa de segurança (D-19) e limite de passos (RF-AGT-02.2)', async () => {
    const agentRefusal = createAgent({
      createMessage: async () => makeMessage('refusal', []),
    });
    const refusalRes = await agentRefusal.sendMessage('c-ref', 'Pergunta bloqueada');
    assert.match(refusalRes.reply, /segurança/i);

    const agentMaxSteps = createAgent({
      createMessage: async () =>
        makeMessage('tool_use', [
          {
            type: 'tool_use',
            id: 'tu_loop',
            name: 'list_products',
            input: {},
            caller: { type: 'direct' },
          },
        ]),
      executeToolFn: async () => ({
        ok: true,
        content: '{"products":[]}',
        record: { name: 'list_products', input: {}, display: 'list_products()', ok: true },
      }),
    });
    const loopRes = await agentMaxSteps.sendMessage('c-loop', 'Loop infinito');
    assert.equal(loopRes.toolsCalled.length, 8);
    assert.match(loopRes.reply, /muitas consultas/i);
  });

  it('faz rollback do histórico se a Anthropic falhar e informa pedido já criado se houver (RF-AGT-05)', async () => {
    let shouldFail = true;
    const seenLengths: number[] = [];
    const agentRollback = createAgent({
      createMessage: async (params) => {
        seenLengths.push(params.messages.length);
        if (shouldFail) throw new Error('Anthropic offline');
        return makeMessage('end_turn', [{ type: 'text', text: 'Agora foi!', citations: null }]);
      },
    });

    await assert.rejects(() => agentRollback.sendMessage('c-err', 'Primeira tentativa'));
    shouldFail = false;
    const retry = await agentRollback.sendMessage('c-err', 'Segunda tentativa');
    assert.equal(retry.reply, 'Agora foi!');
    assert.deepEqual(seenLengths, [1, 1]);

    let step = 0;
    const agentAfterOrder = createAgent({
      createMessage: async () => {
        step++;
        if (step === 1) {
          return makeMessage('tool_use', [
            {
              type: 'tool_use',
              id: 'tu_order',
              name: 'create_order',
              input: { items: [{ productId: 1, quantity: 1 }] },
              caller: { type: 'direct' },
            },
          ]);
        }
        throw new Error('Queda após criar pedido');
      },
      executeToolFn: async () => ({
        ok: true,
        content: JSON.stringify({ id: 1044, totalCents: 12990 }),
        record: { name: 'create_order', input: {}, display: 'create_order(1 item)', ok: true },
        createdOrder: { id: 1044, totalCents: 12990 },
      }),
    });

    const fallback = await agentAfterOrder.sendMessage('c-order', 'Comprar 1 sérum');
    assert.match(fallback.reply, /#1044/);
    assert.match(fallback.reply, /R\$ 129,90/);
  });
});
