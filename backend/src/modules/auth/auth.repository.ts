import type { Prisma } from "../../generated/prisma/client";

import { prisma } from "../../config/prisma";

type PrismaClientLike = Prisma.TransactionClient | typeof prisma;

export const authRepository = {
  findEmployeeByEmail(client: PrismaClientLike, email: string) {
    return client.employee.findUnique({
      where: { email },
      include: {
        role: true,
      },
    });
  },

  findEmployeeById(client: PrismaClientLike, employeeId: string) {
    return client.employee.findUnique({
      where: { id: employeeId },
      include: {
        role: true,
      },
    });
  },

  createRefreshToken(
    client: PrismaClientLike,
    data: {
      employeeId: string;
      tokenHash: string;
      expiresAt: Date;
    }
  ) {
    return client.refreshToken.create({
      data: {
        employeeId: data.employeeId,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
      },
    });
  },

  findRefreshTokenByHash(client: PrismaClientLike, tokenHash: string) {
    return client.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        employee: {
          include: {
            role: true,
          },
        },
      },
    });
  },

  revokeRefreshToken(client: PrismaClientLike, refreshTokenId: string) {
    return client.refreshToken.update({
      where: { id: refreshTokenId },
      data: {
        revokedAt: new Date(),
      },
    });
  },
};
