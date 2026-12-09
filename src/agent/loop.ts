import Anthropic from '@anthropic-ai/sdk';
import { getAgentConfig, type EffortLevel } from '../config.js';
import {
  executeTool,
  TOOL_DEFINITIONS,
  type CreatedOrderSummary,
  type ToolCallRecord,
} from '../tools/index.js';
import { LINO_SYSTEM_PROMPT } from './prompt.js';

const MAX_STEPS = 8;

export interface AgentReply {
  reply: string;
  toolsCalled: ToolCallRecord[];
}

export type CreateMessageFn = (
  params: Anthropic.MessageCreateParamsNonStreaming,
) => Promise<Anthropic.Message>;

export interface AgentDependencies {
  createMessage?: CreateMessageFn;
  executeToolFn?: typeof executeTool;
  model?: string;
  effort?: EffortLevel;
}

function formatCentsToBrl(cents: number): string {
  return `R$ ${(cents / 100).toFixed(2).replace('.', ',')}`;
}

function formatCreatedOrderFallback(order: CreatedOrderSummary): string {
  return (
    `Seu pedido #${order.id} já foi criado com sucesso (total ${formatCentsToBrl(order.totalCents)}), ` +
    'mas houve uma instabilidade ao redigir os detalhes completos. ' +
    `Você pode consultá-lo informando o número ${order.id}.`
  );
}

function buildStopFallback(
  stopReason: Anthropic.StopReason | null,
  createdOrder: CreatedOrderSummary | null,
): string {
  if (createdOrder) {
    return formatCreatedOrderFallback(createdOrder);
  }
  if (stopReason === 'refusal') {
    return 'Não consegui responder a essa solicitação por segurança. Posso ajudar com produtos ou pedidos da MuryBeauty.';
  }
  return 'Não consegui concluir a resposta completa agora. Pode tentar perguntar de forma mais curta?';
}

function extractTextFromContent(blocks: Anthropic.ContentBlock[]): string {
  return blocks
    .filter((block): block is Anthropic.TextBlock => block.type === 'text')
    .map((block) => block.text)
    .join('\n')
    .trim();
}

/** Cria uma instância isolada do agente Lino (permite injeção nos testes unitários). */
export function createAgent(deps: AgentDependencies = {}) {
  const histories = new Map<string, Anthropic.MessageParam[]>();
  const locks = new Map<string, Promise<void>>();
  let lazyClient: Anthropic | null = null;

  function resolveConfigAndCall(): {
    callClaude: CreateMessageFn;
    model: string;
    effort: EffortLevel;
  } {
    if (deps.createMessage) {
      return {
        callClaude: deps.createMessage,
        model: deps.model ?? 'claude-sonnet-5-5',
        effort: deps.effort ?? 'low',
      };
    }
    const config = getAgentConfig();
    if (!lazyClient) {
      lazyClient = new Anthropic({ apiKey: config.apiKey });
    }
    const client = lazyClient;
    return {
      callClaude: (params) => client.messages.create(params),
      model: deps.model ?? config.model,
      effort: deps.effort ?? config.effort,
    };
  }

  async function withConversationLock<T>(conversationId: string, fn: () => Promise<T>): Promise<T> {
    const previous = locks.get(conversationId) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = previous.then(() => current);
    locks.set(conversationId, chained);
    await previous;
    try {
      return await fn();
    } finally {
      release();
      if (locks.get(conversationId) === chained) {
        locks.delete(conversationId);
      }
    }
  }

  const runTool = deps.executeToolFn ?? executeTool;

  /** Processa um turno de conversa do usuário até uma resposta final ou limite de passos (D-18). */
  async function sendMessage(conversationId: string, userMessage: string): Promise<AgentReply> {
    return withConversationLock(conversationId, async () => {
      const { callClaude, model, effort } = resolveConfigAndCall();
      let history = histories.get(conversationId);
      if (!history) {
        history = [];
        histories.set(conversationId, history);
      }

      const historyCheckpoint = history.length;
      const toolsCalled: ToolCallRecord[] = [];
      let createdOrderInTurn: CreatedOrderSummary | null = null;

      history.push({ role: 'user', content: userMessage });

      for (let step = 1; step <= MAX_STEPS; step++) {
        let response: Anthropic.Message;
        try {
          response = await callClaude({
            model,
            max_tokens: 4096,
            output_config: { effort },
            system: LINO_SYSTEM_PROMPT,
            tools: TOOL_DEFINITIONS,
            messages: history,
          });
        } catch (err) {
          if (createdOrderInTurn) {
            history.length = historyCheckpoint + 1;
            const fallback = formatCreatedOrderFallback(createdOrderInTurn);
            history.push({ role: 'assistant', content: fallback });
            return { reply: fallback, toolsCalled };
          }
          // Restaura o histórico para antes da mensagem atual para não deixar "user" sem resposta.
          history.length = historyCheckpoint;
          throw err;
        }

        if (response.stop_reason === 'end_turn') {
          history.push({
            role: 'assistant',
            content: response.content as Anthropic.ContentBlockParam[],
          });
          const text = extractTextFromContent(response.content);
          const reply =
            text ||
            (createdOrderInTurn
              ? formatCreatedOrderFallback(createdOrderInTurn)
              : 'Desculpe, não consegui gerar uma resposta em texto agora.');
          return { reply, toolsCalled };
        }

        if (response.stop_reason === 'tool_use') {
          const toolUseBlocks = response.content.filter(
            (block): block is Anthropic.ToolUseBlock => block.type === 'tool_use',
          );
          if (toolUseBlocks.length === 0) {
            history.length = historyCheckpoint + 1;
            const fallback = buildStopFallback(response.stop_reason, createdOrderInTurn);
            history.push({ role: 'assistant', content: fallback });
            return { reply: fallback, toolsCalled };
          }

          // Preserva thinking + text + tool_use intactos no histórico, como exigido pelos modelos Claude 5.5.
          history.push({
            role: 'assistant',
            content: response.content as Anthropic.ContentBlockParam[],
          });

          const toolResults: Anthropic.ToolResultBlockParam[] = [];
          for (const block of toolUseBlocks) {
            const result = await runTool(block.name, block.input);
            toolsCalled.push(result.record);
            if (result.createdOrder) {
              createdOrderInTurn = result.createdOrder;
            }
            toolResults.push({
              type: 'tool_result',
              tool_use_id: block.id,
              content: result.content,
              ...(result.ok ? {} : { is_error: true }),
            });
          }

          history.push({ role: 'user', content: toolResults });
          continue;
        }

        // D-19: refusal, max_tokens ou outro stop_reason inesperado encerra o turno com explicação curta.
        history.length = historyCheckpoint + 1;
        const fallback = buildStopFallback(response.stop_reason, createdOrderInTurn);
        history.push({ role: 'assistant', content: fallback });
        return { reply: fallback, toolsCalled };
      }

      // RF-AGT-02.2: limite de passos atingido.
      history.length = historyCheckpoint + 1;
      const limitFallback = createdOrderInTurn
        ? formatCreatedOrderFallback(createdOrderInTurn)
        : 'Desculpe, precisei fazer muitas consultas seguidas e não consegui concluir. Pode tentar pedir de forma mais direta?';
      history.push({ role: 'assistant', content: limitFallback });
      return { reply: limitFallback, toolsCalled };
    });
  }

  /** Limpa a memória da conversa informada (D-12, CA-20). */
  function resetConversation(conversationId: string): void {
    histories.delete(conversationId);
  }

  return { sendMessage, resetConversation };
}

const defaultAgent = createAgent();

export const sendMessage = defaultAgent.sendMessage;
export const resetConversation = defaultAgent.resetConversation;
