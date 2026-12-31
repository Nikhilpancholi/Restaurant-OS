import type { Prisma } from "../../generated/prisma/client";
import type { OrderStatus as OrderStatusValue } from "../../generated/prisma/enums";

import { prisma } from "../../config/prisma";

const orderItemModifierSelect = {
  id: true,
  orderItemId: true,
  modifierId: true,
  priceAdjustment: true,
  createdAt: true,
  modifier: {
    select: {
      id: true,
      name: true,
      priceAdjustment: true,
      isAvailable: true,
      deletedAt: true,
      modifierGroup: {
        select: {
          id: true,
          name: true,
          deletedAt: true,
          menuItemId: true,
        },
      },
    },
  },
} satisfies Prisma.OrderItemModifierSelect;

const orderItemSelect = {
  id: true,
  orderId: true,
  variantId: true,
  quantity: true,
  price: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  variant: {
    select: {
      id: true,
      name: true,
      price: true,
      isDefault: true,
      deletedAt: true,
      menuItem: {
        select: {
          id: true,
          name: true,
          isAvailable: true,
          deletedAt: true,
        },
      },
    },
  },
  modifiers: {
    select: orderItemModifierSelect,
  },
} satisfies Prisma.OrderItemSelect;

const orderSelect = {
  id: true,
  tableId: true,
  customerId: true,
  employeeId: true,
  orderType: true,
  status: true,
  totalAmount: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  employee: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      isActive: true,
      role: {
        select: {
          id: true,
          name: true,
          description: true,
        },
      },
    },
  },
  customer: {
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      loyaltyPoints: true,
      lastVisit: true,
      totalOrders: true,
      deletedAt: true,
    },
  },
  table: {
    select: {
      id: true,
      tableNumber: true,
      floor: true,
      capacity: true,
      status: true,
      deletedAt: true,
    },
  },
  items: {
    select: orderItemSelect,
  },
} satisfies Prisma.OrderSelect;

const deletedOrderSelect = {
  id: true,
  orderType: true,
  status: true,
  createdAt: true,
  deletedAt: true,
} satisfies Prisma.OrderSelect;

export type OrderRecord = Prisma.OrderGetPayload<{
  select: typeof orderSelect;
}>;

export type OrderItemInputData = {
  variantId: string;
  quantity: number;
  price: Prisma.Decimal | number;
  notes?: string | null;
  modifiers?: Array<{
    modifierId: string;
    priceAdjustment: Prisma.Decimal | number;
  }>;
};

type PrismaClientLike = Prisma.TransactionClient | typeof prisma;

export const orderRepository = {
  async lockOrderById(client: PrismaClientLike, id: string) {
    await client.$queryRaw<{ id: string }[]>`SELECT id FROM \`order\` WHERE id = ${id} FOR UPDATE`;
  },

  async findActiveOrderOnTableForUpdate(
    client: PrismaClientLike,
    tableId: string,
    excludeOrderId?: string
  ) {
    const activeOrders = await client.$queryRaw<{ id: string }[]>`
      SELECT id
      FROM \`order\`
      WHERE tableId = ${tableId}
        AND deletedAt IS NULL
        AND status NOT IN ('PAID', 'CANCELLED')
        AND id <> ${excludeOrderId ?? ""}
      LIMIT 1
      FOR UPDATE
    `;
    return activeOrders[0] ?? null;
  },

  findOrders(
    client: PrismaClientLike,
    args: {
      where?: Prisma.OrderWhereInput;
      skip: number;
      take: number;
    }
  ) {
    return client.order.findMany({
      where: args.where,
      skip: args.skip,
      take: args.take,
      orderBy: {
        createdAt: "desc",
      },
      select: orderSelect,
    });
  },

  findDeletedOrders(
    client: PrismaClientLike,
    args: {
      where: Prisma.OrderWhereInput;
      skip: number;
      take: number;
    }
  ) {
    return client.order.findMany({
      where: args.where,
      skip: args.skip,
      take: args.take,
      orderBy: { createdAt: "desc" },
      select: deletedOrderSelect,
    });
  },

  countOrders(client: PrismaClientLike, where?: Prisma.OrderWhereInput) {
    return client.order.count({
      where,
    });
  },

  findOrderById(client: PrismaClientLike, id: string, includeDeleted = false) {
    return client.order.findUnique({
      where: {
        id,
        ...(includeDeleted ? {} : { deletedAt: null }),
      },
      select: orderSelect,
    });
  },

  createOrder(
    client: PrismaClientLike,
    data: {
      employeeId: string;
      orderType: Prisma.OrderCreateInput["orderType"];
      status?: OrderStatusValue;
      totalAmount?: Prisma.Decimal | number;
      tableId?: string | null;
      customerId?: string | null;
      items: OrderItemInputData[];
    }
  ) {
    return client.order.create({
      data: {
        employeeId: data.employeeId,
        orderType: data.orderType,
        status: data.status ?? "PENDING",
        totalAmount: data.totalAmount ?? 0,
        tableId: data.tableId ?? null,
        customerId: data.customerId ?? null,
        items: {
          create: data.items.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
            price: item.price,
            notes: item.notes ?? null,
            modifiers: {
              create:
                item.modifiers?.map((modifier) => ({
                  modifierId: modifier.modifierId,
                  priceAdjustment: modifier.priceAdjustment,
                })) ?? [],
            },
          })),
        },
      },
      select: orderSelect,
    });
  },

  async replaceOrderItems(
    client: PrismaClientLike,
    orderId: string,
    items: OrderItemInputData[]
  ) {
    const existingItemIds = await client.orderItem
      .findMany({
        where: { orderId },
        select: { id: true },
      })
      .then((rows) => rows.map((row) => row.id));

    if (existingItemIds.length > 0) {
      await client.orderItemModifier.deleteMany({
        where: { orderItemId: { in: existingItemIds } },
      });

      await client.orderItem.deleteMany({
        where: { id: { in: existingItemIds } },
      });
    }

    return client.order.update({
      where: { id: orderId },
      data: {
        items: {
          create: items.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
            price: item.price,
            notes: item.notes ?? null,
            modifiers: {
              create:
                item.modifiers?.map((modifier) => ({
                  modifierId: modifier.modifierId,
                  priceAdjustment: modifier.priceAdjustment,
                })) ?? [],
            },
          })),
        },
      },
      select: orderSelect,
    });
  },

  async replaceOrderItemsAndTotal(
    client: PrismaClientLike,
    orderId: string,
    items: OrderItemInputData[],
    totalAmount: Prisma.Decimal | number
  ) {
    const existingItemIds = await client.orderItem
      .findMany({
        where: { orderId },
        select: { id: true },
      })
      .then((rows) => rows.map((row) => row.id));

    if (existingItemIds.length > 0) {
      await client.orderItemModifier.deleteMany({
        where: { orderItemId: { in: existingItemIds } },
      });

      await client.orderItem.deleteMany({
        where: { id: { in: existingItemIds } },
      });
    }

    return client.order.update({
      where: { id: orderId },
      data: {
        items: {
          create: items.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
            price: item.price,
            notes: item.notes ?? null,
            modifiers: {
              create:
                item.modifiers?.map((modifier) => ({
                  modifierId: modifier.modifierId,
                  priceAdjustment: modifier.priceAdjustment,
                })) ?? [],
            },
          })),
        },
        totalAmount,
      },
      select: orderSelect,
    });
  },

  updateOrderStatus(client: PrismaClientLike, id: string, status: OrderStatusValue) {
    return client.order.update({
      where: { id },
      data: {
        status,
      },
      select: orderSelect,
    });
  },

  softDeleteOrder(client: PrismaClientLike, id: string) {
    return client.order.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
      select: orderSelect,
    });
  },

  restoreOrder(client: PrismaClientLike, id: string) {
    return client.order.update({
      where: { id },
      data: {
        deletedAt: null,
      },
      select: orderSelect,
    });
  },

  findCustomerById(client: PrismaClientLike, id: string) {
    return client.customer.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        loyaltyPoints: true,
        lastVisit: true,
        totalOrders: true,
        deletedAt: true,
      },
    });
  },

  findDiningTableById(client: PrismaClientLike, id: string) {
    return client.diningTable.findUnique({
      where: { id },
      select: {
        id: true,
        tableNumber: true,
        floor: true,
        capacity: true,
        status: true,
        deletedAt: true,
      },
    });
  },

  findMenuVariantById(client: PrismaClientLike, id: string) {
    return client.menuVariant.findUnique({
      where: { id },
      select: {
        id: true,
        menuItemId: true,
        name: true,
        price: true,
        isDefault: true,
        deletedAt: true,
        menuItem: {
          select: {
            id: true,
            name: true,
            isAvailable: true,
            deletedAt: true,
            category: {
              select: {
                id: true,
                name: true,
                isActive: true,
                deletedAt: true,
              },
            },
          },
        },
      },
    });
  },

  findModifierById(client: PrismaClientLike, id: string) {
    return client.modifier.findUnique({
      where: { id },
      select: {
        id: true,
        modifierGroupId: true,
        name: true,
        priceAdjustment: true,
        isAvailable: true,
        deletedAt: true,
        modifierGroup: {
          select: {
            id: true,
            name: true,
            menuItemId: true,
            isRequired: true,
            minSelect: true,
            maxSelect: true,
            deletedAt: true,
          },
        },
      },
    });
  },
};
