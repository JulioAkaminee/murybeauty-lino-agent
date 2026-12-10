import express, { type NextFunction, type Request, type Response } from 'express';
import { createStore } from './data.js';
import type {
  ApiErrorBody,
  ApiErrorCode,
  Order,
  OrderItem,
  Product,
  ProductSummary,
  Store,
} from './types.js';

interface RequestedOrderItem {
  productId: number;
  quantity: number;
}

export interface ApiAppOptions {
  logger?: (line: string) => void;
}

function sendError(
  res: Response,
  status: number,
  code: ApiErrorCode,
  message: string,
  details?: Record<string, unknown>,
): void {
  const body: ApiErrorBody = {
    error: details ? { code, message, details } : { code, message },
  };
  res.status(status).json(body);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePositiveIntId(raw: unknown): number | null {
  if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function toProductSummary(product: Product): ProductSummary {
  return {
    id: product.id,
    name: product.name,
    priceCents: product.priceCents,
    stock: product.stock,
  };
}

function validateOrderPayload(
  body: unknown,
): { ok: true; items: RequestedOrderItem[] } | { ok: false; status: number; code: ApiErrorCode; message: string; details?: Record<string, unknown> } {
  const items = isPlainObject(body) ? body.items : body;
  if (!Array.isArray(items) || items.length === 0) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_ORDER_PAYLOAD',
      message: 'O pedido deve informar uma lista não vazia de itens.',
    };
  }

  const parsedItems: RequestedOrderItem[] = [];
  for (let index = 0; index < items.length; index++) {
    const rawItem = items[index];
    if (
      !isPlainObject(rawItem) ||
      typeof rawItem.productId !== 'number' ||
      !Number.isInteger(rawItem.productId) ||
      rawItem.productId < 1 ||
      typeof rawItem.quantity !== 'number' ||
      !Number.isInteger(rawItem.quantity) ||
      rawItem.quantity < 1
    ) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_ORDER_ITEM',
        message: 'Cada item deve ter "productId" e "quantity" inteiros positivos.',
        details: { index },
      };
    }
    parsedItems.push({ productId: rawItem.productId, quantity: rawItem.quantity });
  }

  // RF-API-04.3 / D-07: rejeita produto repetido no mesmo pedido.
  const seen = new Set<number>();
  const duplicates = new Set<number>();
  for (const item of parsedItems) {
    if (seen.has(item.productId)) {
      duplicates.add(item.productId);
    }
    seen.add(item.productId);
  }
  if (duplicates.size > 0) {
    return {
      ok: false,
      status: 400,
      code: 'DUPLICATE_PRODUCT',
      message: 'Produto repetido no mesmo pedido. Junte as quantidades em um único item.',
      details: { duplicateProductIds: [...duplicates] },
    };
  }

  return { ok: true, items: parsedItems };
}

function commitOrder(store: Store, requestedItems: RequestedOrderItem[]): Order {
  const orderItems: OrderItem[] = [];
  let totalCents = 0;

  for (const item of requestedItems) {
    const product = store.products.get(item.productId)!;
    product.stock -= item.quantity;
    const subtotalCents = product.priceCents * item.quantity;
    totalCents += subtotalCents;
    orderItems.push({
      productId: product.id,
      productName: product.name,
      quantity: item.quantity,
      unitPriceCents: product.priceCents,
      subtotalCents,
    });
  }

  const order: Order = {
    id: store.nextOrderId++,
    status: 'pendente',
    createdAt: new Date().toISOString(),
    items: orderItems,
    totalCents,
  };
  store.orders.set(order.id, order);
  return order;
}

/** Cria o servidor Express da API simulada da MuryBeauty (RF-API-01 a RF-API-06). */
export function createApiApp(store: Store = createStore(), options: ApiAppOptions = {}): express.Express {
  const app = express();
  const log = options.logger ?? ((line: string) => console.log(line));

  app.use((req, res, next) => {
    const startedAt = Date.now();
    res.on('finish', () => {
      const durationMs = Date.now() - startedAt;
      log(`[api] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${durationMs}ms)`);
    });
    next();
  });

  app.use(express.json());

  app.get('/products', (req, res) => {
    const rawInStock = req.query.inStock;
    if (
      rawInStock !== undefined &&
      rawInStock !== 'true' &&
      rawInStock !== 'false'
    ) {
      sendError(
        res,
        400,
        'INVALID_QUERY',
        'O parâmetro "inStock" aceita apenas "true" ou "false".',
        { param: 'inStock', value: rawInStock },
      );
      return;
    }

    const onlyInStock = rawInStock === 'true';
    const products: ProductSummary[] = [];
    for (const product of store.products.values()) {
      if (!onlyInStock || product.stock > 0) {
        products.push(toProductSummary(product));
      }
    }
    res.json({ products });
  });

  app.get('/products/:id', (req, res) => {
    const id = parsePositiveIntId(req.params.id);
    if (id === null) {
      sendError(res, 400, 'INVALID_ID', 'O ID do produto deve ser um número inteiro positivo.', {
        id: req.params.id,
      });
      return;
    }

    const product = store.products.get(id);
    if (!product) {
      sendError(res, 404, 'PRODUCT_NOT_FOUND', `Produto ${id} não encontrado.`, {
        productId: id,
      });
      return;
    }

    res.json({ ...product });
  });

  app.get('/orders/:id', (req, res) => {
    const id = parsePositiveIntId(req.params.id);
    if (id === null) {
      sendError(res, 400, 'INVALID_ID', 'O ID do pedido deve ser um número inteiro positivo.', {
        id: req.params.id,
      });
      return;
    }

    const order = store.orders.get(id);
    if (!order) {
      sendError(res, 404, 'ORDER_NOT_FOUND', `Pedido ${id} não encontrado.`, {
        orderId: id,
      });
      return;
    }

    res.json(order);
  });

  app.post('/orders', (req, res) => {
    const validation = validateOrderPayload(req.body);
    if (!validation.ok) {
      sendError(res, validation.status, validation.code, validation.message, validation.details);
      return;
    }

    // RF-API-04.4 / RF-API-04.6: verifica existência de todos os produtos antes de alterar estoque.
    const missingProductIds: number[] = [];
    for (const item of validation.items) {
      if (!store.products.has(item.productId)) {
        missingProductIds.push(item.productId);
      }
    }
    if (missingProductIds.length > 0) {
      sendError(
        res,
        404,
        'PRODUCT_NOT_FOUND',
        'Um ou mais produtos informados não existem.',
        { missingProductIds },
      );
      return;
    }

    // RF-API-04.5 / D-08 / D-23: lista todos os itens sem estoque suficiente antes de recusar.
    const insufficientItems = validation.items
      .map((item) => {
        const product = store.products.get(item.productId)!;
        return {
          productId: product.id,
          productName: product.name,
          requested: item.quantity,
          available: product.stock,
        };
      })
      .filter((entry) => entry.available < entry.requested);

    if (insufficientItems.length > 0) {
      sendError(
        res,
        422,
        'INSUFFICIENT_STOCK',
        'Estoque insuficiente para um ou mais produtos.',
        { insufficientItems },
      );
      return;
    }

    const order = commitOrder(store, validation.items);
    res.status(201).json(order);
  });

  // RF-API-06.2: fallback para rotas inexistentes no mesmo formato de erro.
  app.use((req, res) => {
    sendError(res, 404, 'ROUTE_NOT_FOUND', 'Rota não encontrada.', {
      method: req.method,
      path: req.originalUrl,
    });
  });

  // Captura JSON malformado (SyntaxError do express.json) e erros inesperados no mesmo envelope.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      sendError(res, 400, 'INVALID_JSON', 'JSON inválido no corpo da requisição.');
      return;
    }
    log(`[api] Erro inesperado: ${err instanceof Error ? err.message : String(err)}`);
    sendError(res, 500, 'INTERNAL_ERROR', 'Erro interno no servidor da loja.');
  });

  return app;
}
