import type { Prisma } from "../../generated/prisma/client";

import { prisma } from "../../config/prisma";

const diningTableSelect = {
  id: true,
  tableNumber: true,
  floor: true,
  capacity: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
} satisfies Prisma.DiningTableSelect;

export type DiningTableRecord = Prisma.DiningTableGetPayload<{
  select: typeof diningTableSelect;
}>;

type PrismaClientLike = Prisma.TransactionClient | typeof prisma;

export const diningTableRepository = {
  lockDiningTableById(client: PrismaClientLike, id: string) {
    return client.$queryRaw<{
      id: string;
      status: string;
      deletedAt: Date | null;
    }[]>`SELECT id, status, deletedAt FROM diningtable WHERE id = ${id} FOR UPDATE`;
  },

  findDiningTables(
    client: PrismaClientLike,
    args: {
      where?: Prisma.DiningTableWhereInput;
      skip: number;
      take: number;
    }
  ) {
    return client.diningTable.findMany({
      where: args.where,
      skip: args.skip,
      take: args.take,
      orderBy: {
        createdAt: "desc",
      },
      select: diningTableSelect,
    });
  },

  countDiningTables(client: PrismaClientLike, where?: Prisma.DiningTableWhereInput) {
    return client.diningTable.count({
      where,
    });
  },

  findDiningTableById(client: PrismaClientLike, id: string) {
    return client.diningTable.findUnique({
      where: { id },
      select: diningTableSelect,
    });
  },

  findDiningTableByTableNumber(client: PrismaClientLike, tableNumber: string) {
    return client.diningTable.findUnique({
      where: { tableNumber },
      select: diningTableSelect,
    });
  },

  createDiningTable(
    client: PrismaClientLike,
    data: {
      tableNumber: string;
      floor?: string | null;
      capacity: number;
    }
  ) {
    return client.diningTable.create({
      data: {
        tableNumber: data.tableNumber,
        floor: data.floor ?? null,
        capacity: data.capacity,
      },
      select: diningTableSelect,
    });
  },

  updateDiningTable(
    client: PrismaClientLike,
    id: string,
    data: {
      tableNumber?: string;
      floor?: string | null;
      capacity?: number;
    }
  ) {
    return client.diningTable.update({
      where: { id },
      data,
      select: diningTableSelect,
    });
  },

  updateDiningTableStatus(
    client: PrismaClientLike,
    id: string,
    status: Prisma.DiningTableUpdateInput["status"]
  ) {
    return client.diningTable.update({
      where: { id },
      data: {
        status,
      },
      select: diningTableSelect,
    });
  },

  softDeleteDiningTable(client: PrismaClientLike, id: string) {
    return client.diningTable.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
      select: diningTableSelect,
    });
  },

  restoreDiningTable(client: PrismaClientLike, id: string) {
    return client.diningTable.update({
      where: { id },
      data: {
        deletedAt: null,
      },
      select: diningTableSelect,
    });
  },
};
