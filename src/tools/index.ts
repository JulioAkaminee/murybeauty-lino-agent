import type Anthropic from '@anthropic-ai/sdk';
import { requestStoreApi, type StoreClientOptions, type StoreHttpResult } from './client.js';

export type ToolName = 'list_products' | 'get_product' | 'get_order_status' | 'create_order';

export interface ToolCallRecord {
  name: ToolName;
  input: Record<string, unknown>;
  display: string;
  ok: boolean;
}

export interface CreatedOrderSummary {
  id: number;
  totalCents: number;
}

export interface ToolExecutionResult {
  ok: boolean;
  content: string;
  record: ToolCallRecord;
  createdOrder?: CreatedOrderSummary;
}

export interface ExecuteToolOptions extends StoreClientOptions {
  logger?: (line: string) => void;
}

/** Definições das 4 ferramentas entregues à Anthropic API (RF-AGT-01, D-20). */
export const TOOL_DEFINITIONS: Anthropic.Tool[] = [
  {
    name: 'list_products',
    description:
      'Lista os produtos da loja MuryBeauty com id, nome, preço em centavos (priceCents) e estoque. Use sempre que o cliente pedir o catálogo ou citar um produto pelo nome. Defina inStock=true quando o cliente pedir apenas produtos disponíveis em estoque.',
    input_schema: {
      type: 'object',
      properties: {
        inStock: {
          type: 'boolean',
          description: 'Quando true, retorna apenas produtos com estoque maior que zero.',
        },
      },
      required: [],
      additionalProperties: false,
    },
  },
  {
    name: 'get_product',
    description:
      'Consulta os detalhes completos de um produto específico pelo productId (inclui categoria, descrição, preço em centavos e estoque).',
    input_schema: {
      type: 'object',
      properties: {
        productId: {
          type: 'integer',
          minimum: 1,
          description: 'ID numérico positivo do produto.',
        },
      },
      required: ['productId'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_order_status',
    description:
      'Consulta o status atual, data de criação, itens e total (em centavos) de um pedido pelo orderId.',
    input_schema: {
      type: 'object',
      properties: {
        orderId: {
          type: 'integer',
          minimum: 1,
          description: 'Número identificador positivo do pedido.',
        },
      },
      required: ['orderId'],
      additionalProperties: false,
    },
  },
  {
    name: 'create_order',
    description:
      'Cria um novo pedido na MuryBeauty com uma lista de itens (productId e quantity). Cada productId deve aparecer apenas uma vez (some as quantidades antes se necessário). Chame somente quando produto(s) e quantidade(s) estiverem claros.',
    input_schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'object',
            properties: {
              productId: {
                type: 'integer',
                minimum: 1,
                description: 'ID numérico positivo do produto.',
              },
              quantity: {
                type: 'integer',
                minimum: 1,
                description: 'Quantidade inteira positiva.',
              },
            },
            required: ['productId', 'quantity'],
            additionalProperties: false,
          },
          description: 'Lista não vazia de produtos e quantidades sem productId repetido.',
        },
      },
      required: ['items'],
      additionalProperties: false,
    },
  },
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

/** Formata a chamada de ferramenta para exibição na web, terminal e logs (D-28). */
export function formatToolCall(name: ToolName, input: Record<string, unknown>, ok: boolean): string {
  let base: string;
  switch (name) {
    case 'list_products':
      base = input.inStock === true ? 'list_products(inStock=true)' : 'list_products()';
      break;
    case 'get_product':
      base = isPositiveInt(input.productId) ? `get_product(${input.productId})` : 'get_product(...)';
      break;
    case 'get_order_status':
      base = isPositiveInt(input.orderId) ? `get_order_status(${input.orderId})` : 'get_order_status(...)';
      break;
    case 'create_order': {
      const count = Array.isArray(input.items) ? input.items.length : null;
      base =
        count !== null
          ? `create_order(${count} ${count === 1 ? 'item' : 'itens'})`
          : 'create_order(...)';
      break;
    }
  }
  return ok ? base : `${base} [erro]`;
}

function validateAndDispatch(
  name: ToolName,
  input: Record<string, unknown>,
  options: StoreClientOptions,
): Promise<StoreHttpResult> | { validationError: string } {
  switch (name) {
    case 'list_products': {
      if (input.inStock !== undefined && typeof input.inStock !== 'boolean') {
        return { validationError: 'O parâmetro "inStock" deve ser booleano (true ou false).' };
      }
      const query = input.inStock === true ? '?inStock=true' : '';
      return requestStoreApi(`/products${query}`, { method: 'GET' }, options);
    }

    case 'get_product': {
      if (!isPositiveInt(input.productId)) {
        return { validationError: 'O parâmetro "productId" deve ser um número inteiro positivo.' };
      }
      return requestStoreApi(`/products/${input.productId}`, { method: 'GET' }, options);
    }

    case 'get_order_status': {
      if (!isPositiveInt(input.orderId)) {
        return { validationError: 'O parâmetro "orderId" deve ser um número inteiro positivo.' };
      }
      return requestStoreApi(`/orders/${input.orderId}`, { method: 'GET' }, options);
    }

    case 'create_order': {
      if (!Array.isArray(input.items) || input.items.length === 0) {
        return { validationError: 'O parâmetro "items" deve ser uma lista não vazia.' };
      }
      const normalizedItems: Array<{ productId: number; quantity: number }> = [];
      for (const rawItem of input.items) {
        if (
          !isPlainObject(rawItem) ||
          !isPositiveInt(rawItem.productId) ||
          !isPositiveInt(rawItem.quantity)
        ) {
          return {
            validationError: 'Cada item de "items" deve conter "productId" e "quantity" inteiros positivos.',
          };
        }
        normalizedItems.push({ productId: rawItem.productId, quantity: rawItem.quantity });
      }
      return requestStoreApi(
        '/orders',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: normalizedItems }),
        },
        options,
      );
    }
  }
}

function isToolName(value: string): value is ToolName {
  return (
    value === 'list_products' ||
    value === 'get_product' ||
    value === 'get_order_status' ||
    value === 'create_order'
  );
}

function extractCreatedOrder(data: unknown): CreatedOrderSummary | undefined {
  if (!isPlainObject(data)) return undefined;
  if (typeof data.id === 'number' && typeof data.totalCents === 'number') {
    return { id: data.id, totalCents: data.totalCents };
  }
  return undefined;
}

/** Valida, executa por HTTP e registra uma chamada de ferramenta do Lino (RF-AGT-01, RF-AGT-09, RNF-07). */
export async function executeTool(
  rawName: string,
  rawInput: unknown,
  options: ExecuteToolOptions = {},
): Promise<ToolExecutionResult> {
  const startedAt = Date.now();
  const log = options.logger ?? ((line: string) => console.log(line));
  const input = isPlainObject(rawInput) ? rawInput : {};

  if (!isToolName(rawName)) {
    const content = `Ferramenta desconhecida: "${rawName}".`;
    log(`[tool] ${rawName} -> erro (${Date.now() - startedAt}ms)`);
    return {
      ok: false,
      content,
      record: { name: 'list_products', input, display: `${rawName} [erro]`, ok: false },
    };
  }

  if (rawInput !== undefined && rawInput !== null && !isPlainObject(rawInput)) {
    const display = formatToolCall(rawName, {}, false);
    log(`[tool] ${display} (${Date.now() - startedAt}ms)`);
    return {
      ok: false,
      content: 'Os argumentos da ferramenta devem formar um objeto JSON.',
      record: { name: rawName, input: {}, display, ok: false },
    };
  }

  const dispatched = validateAndDispatch(rawName, input, options);
  if ('validationError' in dispatched) {
    const display = formatToolCall(rawName, input, false);
    log(`[tool] ${display} (${Date.now() - startedAt}ms)`);
    return {
      ok: false,
      content: dispatched.validationError,
      record: { name: rawName, input, display, ok: false },
    };
  }

  const httpResult = await dispatched;
  const display = formatToolCall(rawName, input, httpResult.ok);
  log(`[tool] ${display} (${Date.now() - startedAt}ms)`);

  if (!httpResult.ok) {
    return {
      ok: false,
      content: httpResult.errorText ?? 'Erro ao consultar o sistema da loja.',
      record: { name: rawName, input, display, ok: false },
    };
  }

  return {
    ok: true,
    content: JSON.stringify(httpResult.data),
    record: { name: rawName, input, display, ok: true },
    createdOrder: rawName === 'create_order' ? extractCreatedOrder(httpResult.data) : undefined,
  };
}
