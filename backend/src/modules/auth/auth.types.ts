import type { Prisma } from "../../generated/prisma/client";

export type AuthTokenPayload = {
  employeeId: string;
  role: string;
};

export type LoginInput = {
  email: string;
  password: string;
};

export type SafeRole = {
  id: string;
  name: string;
  description: string | null;
};

export type SafeEmployee = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  role: SafeRole;
};

export type EmployeeWithRole = Prisma.EmployeeGetPayload<{
  include: {
    role: true;
  };
}>;

export type RefreshTokenWithEmployee = Prisma.RefreshTokenGetPayload<{
  include: {
    employee: {
      include: {
        role: true;
      };
    };
  };
}>;

export type SessionTokens = {
  accessToken: string;
  refreshToken: string;
};

export type AuthSession = {
  employee: SafeEmployee;
  tokens: SessionTokens;
};

export type RequestAuthenticatedEmployee = SafeEmployee;
