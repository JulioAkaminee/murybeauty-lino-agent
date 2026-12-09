/** Status válidos para pedidos na MuryBeauty (RF-API-05.5, D-24). */
export type OrderStatus = 'pendente' | 'em separação' | 'enviado' | 'entregue';

/** Resumo de produto retornado na listagem (RF-API-01.1, D-22). */
export interface ProductSummary {
  id: number;
  name: string;
  priceCents: number;
  stock: number;
}

/** Produto completo retornado na consulta por ID (RF-API-02.1). */
export interface Product extends ProductSummary {
  category: string;
  description: string;
}

/** Item congelado no momento da compra dentro de um pedido (RF-API-04.8). */
export interface OrderItem {
  productId: number;
  productName: string;
  quantity: number;
  unitPriceCents: number;
  subtotalCents: number;
}

/** Pedido da loja com itens e total calculado em centavos (RF-API-03.1). */
export interface Order {
  id: number;
  status: OrderStatus;
  createdAt: string;
  items: OrderItem[];
  totalCents: number;
}

/** Códigos padronizados de erro da API (RF-API-06). */
export type ApiErrorCode =
  | 'INVALID_JSON'
  | 'INVALID_QUERY'
  | 'INVALID_ID'
  | 'INVALID_ORDER_PAYLOAD'
  | 'INVALID_ORDER_ITEM'
  | 'DUPLICATE_PRODUCT'
  | 'PRODUCT_NOT_FOUND'
  | 'ORDER_NOT_FOUND'
  | 'ROUTE_NOT_FOUND'
  | 'INSUFFICIENT_STOCK'
  | 'INTERNAL_ERROR';

/** Envelope único de resposta de erro da API (RF-API-06.1). */
export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    details?: Record<string, unknown>;
  };
}

/** Estado em memória da loja mockada (RF-API-05). */
export interface Store {
  products: Map<number, Product>;
  orders: Map<number, Order>;
  nextOrderId: number;
}
