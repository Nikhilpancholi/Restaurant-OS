import type { Prisma } from "../../generated/prisma/client";

import { prisma } from "../../config/prisma";

const customerSelect = {
  id: true,
  name: true,
  phone: true,
  email: true,
  loyaltyPoints: true,
  lastVisit: true,
  totalOrders: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
} satisfies Prisma.CustomerSelect;

export type CustomerRecord = Prisma.CustomerGetPayload<{
  select: typeof customerSelect;
}>;

type PrismaClientLike = Prisma.TransactionClient | typeof prisma;

export const customerRepository = {
  findCustomers(
    client: PrismaClientLike,
    args: {
      where?: Prisma.CustomerWhereInput;
      skip: number;
      take: number;
    }
  ) {
    return client.customer.findMany({
      where: args.where,
      skip: args.skip,
      take: args.take,
      orderBy: {
        createdAt: "desc",
      },
      select: customerSelect,
    });
  },

  findDeletedCustomers(
    client: PrismaClientLike,
    args: {
      where: Prisma.CustomerWhereInput;
      skip: number;
      take: number;
    }
  ) {
    return client.customer.findMany({
      where: args.where,
      skip: args.skip,
      take: args.take,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        deletedAt: true,
      },
    });
  },

  countCustomers(client: PrismaClientLike, where?: Prisma.CustomerWhereInput) {
    return client.customer.count({
      where,
    });
  },

  findCustomerById(client: PrismaClientLike, id: string) {
    return client.customer.findUnique({
      where: { id },
      select: customerSelect,
    });
  },

  findCustomerByEmail(client: PrismaClientLike, email: string) {
    return client.customer.findUnique({
      where: { email },
      select: customerSelect,
    });
  },

  findCustomerByPhone(client: PrismaClientLike, phone: string) {
    return client.customer.findUnique({
      where: { phone },
      select: customerSelect,
    });
  },

  createCustomer(
    client: PrismaClientLike,
    data: {
      name: string;
      phone?: string | null;
      email?: string | null;
    }
  ) {
    return client.customer.create({
      data: {
        name: data.name,
        phone: data.phone ?? null,
        email: data.email ?? null,
      },
      select: customerSelect,
    });
  },

  updateCustomer(
    client: PrismaClientLike,
    id: string,
    data: {
      name?: string;
      phone?: string | null;
      email?: string | null;
    }
  ) {
    return client.customer.update({
      where: { id },
      data,
      select: customerSelect,
    });
  },

  softDeleteCustomer(client: PrismaClientLike, id: string) {
    return client.customer.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
      select: customerSelect,
    });
  },

  restoreCustomer(client: PrismaClientLike, id: string) {
    return client.customer.update({
      where: { id },
      data: {
        deletedAt: null,
      },
      select: customerSelect,
    });
  },
};
