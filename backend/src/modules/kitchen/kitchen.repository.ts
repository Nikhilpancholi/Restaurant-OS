import type { Prisma } from "../../generated/prisma/client";

import { prisma } from "../../config/prisma";

const kitchenTicketSelect = {
  id: true,
  orderId: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  order: {
    select: {
      id: true,
      orderType: true,
      status: true,
      tableId: true,
      createdAt: true,
    },
  },
  items: {
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      orderItemId: true,
      status: true,
      notes: true,
      createdAt: true,
      updatedAt: true,
      orderItem: {
        select: {
          id: true,
          quantity: true,
          notes: true,
          modifiers: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              modifierId: true,
              priceAdjustment: true,
              modifier: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
          variant: {
            select: {
              id: true,
              name: true,
              menuItem: { select: { id: true, name: true } },
            },
          },
        },
      },
    },
  },
} satisfies Prisma.KitchenTicketSelect;

type PrismaClientLike = Prisma.TransactionClient | typeof prisma;

export type KitchenTicketRecord = Prisma.KitchenTicketGetPayload<{
  select: typeof kitchenTicketSelect;
}>;

export const kitchenRepository = {
  findTickets(client: PrismaClientLike, args: {
    where: Prisma.KitchenTicketWhereInput;
    skip: number;
    take: number;
  }) {
    return client.kitchenTicket.findMany({
      where: args.where,
      skip: args.skip,
      take: args.take,
      orderBy: { createdAt: "asc" },
      select: kitchenTicketSelect,
    });
  },

  countTickets(client: PrismaClientLike, where: Prisma.KitchenTicketWhereInput) {
    return client.kitchenTicket.count({ where });
  },

  findTicketById(client: PrismaClientLike, id: string) {
    return client.kitchenTicket.findUnique({
      where: { id },
      select: kitchenTicketSelect,
    });
  },

  createTicket(client: PrismaClientLike, orderId: string, orderItemIds: string[]) {
    return client.kitchenTicket.create({
      data: {
        orderId,
        items: { create: orderItemIds.map((orderItemId) => ({ orderItemId })) },
      },
      select: kitchenTicketSelect,
    });
  },

  async replaceTicketItems(client: PrismaClientLike, orderId: string, orderItemIds: string[]) {
    const ticket = await client.kitchenTicket.findUnique({
      where: { orderId },
      select: { id: true },
    });

    if (!ticket) return;

    await client.kitchenTicketItem.deleteMany({ where: { kitchenTicketId: ticket.id } });
    await client.kitchenTicketItem.createMany({
      data: orderItemIds.map((orderItemId) => ({
        kitchenTicketId: ticket.id,
        orderItemId,
      })),
    });
  },

  updateTicketAndItems(
    client: PrismaClientLike,
    id: string,
    status: KitchenTicketRecord["status"],
    itemStatus: KitchenTicketRecord["items"][number]["status"]
  ) {
    return client.kitchenTicket.update({
      where: { id },
      data: {
        status,
        items: { updateMany: { where: {}, data: { status: itemStatus } } },
      },
      select: kitchenTicketSelect,
    });
  },

  updateTicketStatus(client: PrismaClientLike, id: string, status: KitchenTicketRecord["status"]) {
    return client.kitchenTicket.update({
      where: { id },
      data: { status },
      select: kitchenTicketSelect,
    });
  },

  updateItemStatus(client: PrismaClientLike, id: string, status: KitchenTicketRecord["items"][number]["status"]) {
    return client.kitchenTicketItem.update({
      where: { id },
      data: { status },
      select: { id: true, kitchenTicketId: true, status: true },
    });
  },
};
