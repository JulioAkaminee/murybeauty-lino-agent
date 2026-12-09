import type { Order, Product, Store } from './types.js';

const INITIAL_PRODUCTS: readonly Product[] = [
  {
    id: 1,
    name: 'Sérum Facial Vitamina C',
    category: 'Skincare',
    description: 'Sérum antioxidante com vitamina C pura a 10% para uniformizar o tom e dar luminosidade.',
    priceCents: 12990,
    stock: 15,
  },
  {
    id: 2,
    name: 'Base Líquida Matte Natural',
    category: 'Maquiagem',
    description: 'Base de cobertura média construível, acabamento matte confortável e longa duração.',
    priceCents: 8990,
    stock: 10,
  },
  {
    id: 3,
    name: 'Hidratante Facial Ácido Hialurônico',
    category: 'Skincare',
    description: 'Gel-creme leve com ácido hialurônico para hidratação diária sem pesar.',
    priceCents: 9990,
    stock: 8,
  },
  {
    id: 4,
    name: 'Máscara de Cílios Volume Intenso',
    category: 'Maquiagem',
    description: 'Máscara preta resistente à água com aplicador anatômico que alonga e dá volume.',
    priceCents: 5990,
    stock: 12,
  },
  {
    id: 5,
    name: 'Sérum Facial Niacinamida 10%',
    category: 'Skincare',
    description: 'Sérum oil-free com niacinamida e zinco para ajudar a equilibrar a oleosidade.',
    priceCents: 11490,
    stock: 6,
  },
  {
    id: 6,
    name: 'Perfume Floral Rosé 50ml',
    category: 'Perfumaria',
    description: 'Eau de parfum floral delicado com notas de rosas frescas, pera e almíscar branco.',
    priceCents: 18990,
    stock: 5,
  },
  {
    id: 7,
    name: 'Protetor Solar Facial FPS 50',
    category: 'Proteção Solar',
    description: 'Protetor solar facial com toque seco e proteção UVA/UVB FPS 50.',
    priceCents: 7490,
    stock: 0,
  },
  {
    id: 8,
    name: 'Óleo Capilar Reparador',
    category: 'Cabelos',
    description: 'Óleo finalizador leve com argan e macadâmia para controle de frizz e brilho.',
    priceCents: 6990,
    stock: 0,
  },
];

const INITIAL_ORDERS: readonly Order[] = [
  {
    id: 1040,
    status: 'entregue',
    createdAt: '2026-12-01T10:15:00.000Z',
    items: [
      {
        productId: 4,
        productName: 'Máscara de Cílios Volume Intenso',
        quantity: 1,
        unitPriceCents: 5990,
        subtotalCents: 5990,
      },
      {
        productId: 2,
        productName: 'Base Líquida Matte Natural',
        quantity: 1,
        unitPriceCents: 8990,
        subtotalCents: 8990,
      },
    ],
    totalCents: 14980,
  },
  {
    id: 1041,
    status: 'em separação',
    createdAt: '2026-12-06T18:40:00.000Z',
    items: [
      {
        productId: 5,
        productName: 'Sérum Facial Niacinamida 10%',
        quantity: 2,
        unitPriceCents: 11490,
        subtotalCents: 22980,
      },
    ],
    totalCents: 22980,
  },
  {
    id: 1042,
    status: 'enviado',
    createdAt: '2026-12-07T14:30:00.000Z',
    items: [
      {
        productId: 3,
        productName: 'Hidratante Facial Ácido Hialurônico',
        quantity: 1,
        unitPriceCents: 9990,
        subtotalCents: 9990,
      },
      {
        productId: 6,
        productName: 'Perfume Floral Rosé 50ml',
        quantity: 1,
        unitPriceCents: 18990,
        subtotalCents: 18990,
      },
    ],
    totalCents: 28980,
  },
  {
    id: 1043,
    status: 'pendente',
    createdAt: '2026-12-09T09:05:00.000Z',
    items: [
      {
        productId: 1,
        productName: 'Sérum Facial Vitamina C',
        quantity: 1,
        unitPriceCents: 12990,
        subtotalCents: 12990,
      },
    ],
    totalCents: 12990,
  },
];

/** Cria uma nova instância da loja em memória com catálogo e pedidos iniciais (RF-API-05). */
export function createStore(): Store {
  const products = new Map<number, Product>();
  for (const product of INITIAL_PRODUCTS) {
    products.set(product.id, { ...product });
  }

  const orders = new Map<number, Order>();
  for (const order of INITIAL_ORDERS) {
    orders.set(order.id, {
      ...order,
      items: order.items.map((item) => ({ ...item })),
    });
  }

  return {
    products,
    orders,
    nextOrderId: 1044,
  };
}
