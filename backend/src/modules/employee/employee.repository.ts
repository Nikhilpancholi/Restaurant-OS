import type { Prisma } from "../../generated/prisma/client";

import { prisma } from "../../config/prisma";

const employeeSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  role: {
    select: {
      id: true,
      name: true,
      description: true,
    },
  },
} satisfies Prisma.EmployeeSelect;

const roleSelect = {
  id: true,
  name: true,
  description: true,
} satisfies Prisma.RoleSelect;

export type EmployeeRecord = Prisma.EmployeeGetPayload<{
  select: typeof employeeSelect;
}>;

export type RoleRecord = Prisma.RoleGetPayload<{
  select: typeof roleSelect;
}>;

type PrismaClientLike = Prisma.TransactionClient | typeof prisma;

export const employeeRepository = {
  findEmployees(
    client: PrismaClientLike,
    args: {
      where?: Prisma.EmployeeWhereInput;
      skip: number;
      take: number;
    }
  ) {
    return client.employee.findMany({
      where: args.where,
      skip: args.skip,
      take: args.take,
      orderBy: {
        createdAt: "desc",
      },
      select: employeeSelect,
    });
  },

  countEmployees(client: PrismaClientLike, where?: Prisma.EmployeeWhereInput) {
    return client.employee.count({
      where,
    });
  },

  findEmployeeById(client: PrismaClientLike, id: string) {
    return client.employee.findUnique({
      where: { id },
      select: employeeSelect,
    });
  },

  findEmployeeByEmail(client: PrismaClientLike, email: string) {
    return client.employee.findUnique({
      where: { email },
      select: employeeSelect,
    });
  },

  findRoles(client: PrismaClientLike) {
    return client.role.findMany({
      where: { deletedAt: null },
      orderBy: { name: "asc" },
      select: roleSelect,
    });
  },

  findRoleById(client: PrismaClientLike, id: string) {
    return client.role.findUnique({
      where: { id, deletedAt: null },
      select: roleSelect,
    });
  },

  createEmployee(
    client: PrismaClientLike,
    data: {
      name: string;
      email: string;
      password: string;
      roleId: string;
      phone?: string | null;
      isActive?: boolean;
    }
  ) {
    return client.employee.create({
      data: {
        name: data.name,
        email: data.email,
        password: data.password,
        roleId: data.roleId,
        phone: data.phone,
        isActive: data.isActive ?? true,
      },
      select: employeeSelect,
    });
  },

  updateEmployee(
    client: PrismaClientLike,
    id: string,
    data: {
      name?: string;
      email?: string;
      roleId?: string;
      phone?: string | null;
    }
  ) {
    return client.employee.update({
      where: { id },
      data,
      select: employeeSelect,
    });
  },

  updateEmployeeStatus(
    client: PrismaClientLike,
    id: string,
    isActive: boolean
  ) {
    return client.employee.update({
      where: { id },
      data: {
        isActive,
      },
      select: employeeSelect,
    });
  },
};
