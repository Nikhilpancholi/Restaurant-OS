import { prisma } from "../../config/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { Prisma } from "../../generated/prisma/client";

import {
  CUSTOMER_ACCESS,
  CUSTOMER_PAGINATION,
} from "./customer.constants";
import { customerRepository, type CustomerRecord } from "./customer.repository";
import type {
  CreateCustomerInput,
  CustomerActor,
  CustomerListResponse,
  ListCustomersInput,
  SafeCustomerResponse,
  UpdateCustomerInput,
} from "./customer.types";

const toSafeCustomer = (customer: CustomerRecord): SafeCustomerResponse => ({
  id: customer.id,
  name: customer.name,
  phone: customer.phone,
  email: customer.email,
  loyaltyPoints: customer.loyaltyPoints,
  lastVisit: customer.lastVisit,
  totalOrders: customer.totalOrders,
  createdAt: customer.createdAt,
  updatedAt: customer.updatedAt,
});

const normalizeName = (name: string) => name.trim();

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const normalizePhone = (phone: string) =>
  phone.trim().replace(/[\s()-]/g, "");

const isAllowedRole = (roleName: string, allowedRoles: readonly string[]) =>
  allowedRoles.includes(roleName);

const ensureCustomerAccess = (actor: CustomerActor, allowedRoles: readonly string[]) => {
  if (!isAllowedRole(actor.role.name, allowedRoles)) {
    throw new AppError("Forbidden", 403);
  }
};

const ensureReadAccess = (actor: CustomerActor) => {
  ensureCustomerAccess(actor, CUSTOMER_ACCESS.READ);
};

const ensureWriteAccess = (actor: CustomerActor) => {
  ensureCustomerAccess(actor, CUSTOMER_ACCESS.WRITE);
};

const ensureDeleteAccess = (actor: CustomerActor) => {
  ensureCustomerAccess(actor, CUSTOMER_ACCESS.DELETE);
};

const ensureRestoreAccess = (actor: CustomerActor) => {
  ensureCustomerAccess(actor, CUSTOMER_ACCESS.RESTORE);
};

const translatePrismaConflict = (error: unknown, fallbackMessage: string): never => {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  ) {
    const target = (error as { meta?: { target?: unknown } }).meta?.target;

    if (Array.isArray(target)) {
      if (target.includes("phone")) {
        throw new AppError("Customer with this phone already exists", 409);
      }

      if (target.includes("email")) {
        throw new AppError("Customer with this email already exists", 409);
      }
    }

    throw new AppError(fallbackMessage, 409);
  }

  throw error;
};

const buildCustomerWhere = (filters: ListCustomersInput) => {
  const where: Prisma.CustomerWhereInput = {
    deletedAt: null,
  };

  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search } },
      { phone: { contains: filters.search } },
      { email: { contains: filters.search } },
    ];
  }

  return where;
};

const buildDeletedCustomerWhere = (filters: ListCustomersInput): Prisma.CustomerWhereInput => ({
  deletedAt: { not: null },
  ...(filters.search ? { name: { contains: filters.search } } : {}),
});

const ensureCustomerExists = (customer: CustomerRecord | null) => {
  if (!customer || customer.deletedAt !== null) {
    throw new AppError("Customer not found", 404);
  }

  return customer;
};

const ensureCustomerDeleted = (customer: CustomerRecord | null) => {
  if (!customer) {
    throw new AppError("Customer not found", 404);
  }

  if (customer.deletedAt === null) {
    throw new AppError("Customer is already active", 409);
  }

  return customer;
};

const ensureUniquePhone = async (phone: string, excludedCustomerId?: string) => {
  const existingCustomer = await customerRepository.findCustomerByPhone(prisma, phone);

  if (existingCustomer && existingCustomer.id !== excludedCustomerId) {
    throw new AppError("Customer with this phone already exists", 409);
  }
};

const ensureUniqueEmail = async (email: string, excludedCustomerId?: string) => {
  const existingCustomer = await customerRepository.findCustomerByEmail(prisma, email);

  if (existingCustomer && existingCustomer.id !== excludedCustomerId) {
    throw new AppError("Customer with this email already exists", 409);
  }
};

const clampLimit = (limit: number) =>
  Math.min(limit, CUSTOMER_PAGINATION.MAX_LIMIT);

export const customerService = {
  async listCustomers(
    actor: CustomerActor,
    filters: ListCustomersInput
  ): Promise<CustomerListResponse> {
    ensureReadAccess(actor);

    const page = filters.page;
    const limit = clampLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where = buildCustomerWhere({
      ...filters,
      limit,
    });

    const [total, customers] = await prisma.$transaction([
      customerRepository.countCustomers(prisma, where),
      customerRepository.findCustomers(prisma, {
        where,
        skip,
        take: limit,
      }),
    ]);

    return {
      data: customers.map(toSafeCustomer),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  },

  async listDeletedCustomers(
    actor: CustomerActor,
    filters: ListCustomersInput
  ) {
    ensureRestoreAccess(actor);

    const page = filters.page;
    const limit = clampLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where = buildDeletedCustomerWhere(filters);

    const [total, customers] = await prisma.$transaction([
      customerRepository.countCustomers(prisma, where),
      customerRepository.findDeletedCustomers(prisma, { where, skip, take: limit }),
    ]);

    return {
      data: customers.map(({ id, name, deletedAt }) => ({ id, name, deletedAt })),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  },

  async getCustomerById(
    actor: CustomerActor,
    id: string
  ): Promise<SafeCustomerResponse> {
    ensureReadAccess(actor);

    const customer = await customerRepository.findCustomerById(prisma, id);
    const activeCustomer = ensureCustomerExists(customer);

    return toSafeCustomer(activeCustomer);
  },

  async createCustomer(
    actor: CustomerActor,
    input: CreateCustomerInput
  ): Promise<SafeCustomerResponse> {
    ensureWriteAccess(actor);

    const name = normalizeName(input.name);
    const phone = input.phone ? normalizePhone(input.phone) : undefined;
    const email = input.email ? normalizeEmail(input.email) : undefined;

    if (phone) {
      await ensureUniquePhone(phone);
    }

    if (email) {
      await ensureUniqueEmail(email);
    }

    try {
      const customer = await customerRepository.createCustomer(prisma, {
        name,
        phone,
        email,
      });

      return toSafeCustomer(customer);
    } catch (error) {
      return translatePrismaConflict(error, "Failed to create customer");
    }
  },

  async updateCustomer(
    actor: CustomerActor,
    id: string,
    input: UpdateCustomerInput
  ): Promise<SafeCustomerResponse> {
    ensureWriteAccess(actor);

    const customer = await customerRepository.findCustomerById(prisma, id);
    const activeCustomer = ensureCustomerExists(customer);

    const updateData: {
      name?: string;
      phone?: string | null;
      email?: string | null;
    } = {};

    if (input.name !== undefined) {
      updateData.name = normalizeName(input.name);
    }

    if (input.phone !== undefined) {
      const normalizedPhone = normalizePhone(input.phone);
      await ensureUniquePhone(normalizedPhone, activeCustomer.id);
      updateData.phone = normalizedPhone;
    }

    if (input.email !== undefined) {
      const normalizedEmail = normalizeEmail(input.email);
      await ensureUniqueEmail(normalizedEmail, activeCustomer.id);
      updateData.email = normalizedEmail;
    }

    try {
      const updatedCustomer = await customerRepository.updateCustomer(
        prisma,
        activeCustomer.id,
        updateData
      );

      return toSafeCustomer(updatedCustomer);
    } catch (error) {
      return translatePrismaConflict(error, "Failed to update customer");
    }
  },

  async deleteCustomer(actor: CustomerActor, id: string) {
    ensureDeleteAccess(actor);

    const customer = await customerRepository.findCustomerById(prisma, id);
    const activeCustomer = ensureCustomerExists(customer);

    await customerRepository.softDeleteCustomer(prisma, activeCustomer.id);

    return {
      deleted: true,
    };
  },

  async restoreCustomer(
    actor: CustomerActor,
    id: string
  ): Promise<SafeCustomerResponse> {
    ensureRestoreAccess(actor);

    const customer = await customerRepository.findCustomerById(prisma, id);
    const deletedCustomer = ensureCustomerDeleted(customer);

    if (deletedCustomer.phone) {
      const existingPhoneCustomer = await customerRepository.findCustomerByPhone(
        prisma,
        deletedCustomer.phone
      );

      if (existingPhoneCustomer && existingPhoneCustomer.id !== deletedCustomer.id) {
        throw new AppError("Customer with this phone already exists", 409);
      }
    }

    if (deletedCustomer.email) {
      const existingEmailCustomer = await customerRepository.findCustomerByEmail(
        prisma,
        deletedCustomer.email
      );

      if (existingEmailCustomer && existingEmailCustomer.id !== deletedCustomer.id) {
        throw new AppError("Customer with this email already exists", 409);
      }
    }

    try {
      const restoredCustomer = await customerRepository.restoreCustomer(
        prisma,
        deletedCustomer.id
      );

      return toSafeCustomer(restoredCustomer);
    } catch (error) {
      return translatePrismaConflict(error, "Failed to restore customer");
    }
  },
};
