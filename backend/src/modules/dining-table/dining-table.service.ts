import { prisma } from "../../config/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { Prisma } from "../../generated/prisma/client";

import {
  DINING_TABLE_ACCESS,
  DINING_TABLE_PAGINATION,
} from "./dining-table.constants";
import { diningTableRepository, type DiningTableRecord } from "./dining-table.repository";
import type {
  CreateDiningTableInput,
  DiningTableActor,
  DiningTableListResponse,
  DiningTableStatus,
  ListDiningTablesInput,
  SafeDiningTableResponse,
  UpdateDiningTableInput,
  UpdateDiningTableStatusInput,
} from "./dining-table.types";

const toSafeDiningTable = (table: DiningTableRecord): SafeDiningTableResponse => ({
  id: table.id,
  tableNumber: table.tableNumber,
  floor: table.floor,
  capacity: table.capacity,
  status: table.status as DiningTableStatus,
  createdAt: table.createdAt,
  updatedAt: table.updatedAt,
});

const normalizeTableNumber = (tableNumber: string) => tableNumber.trim();

const normalizeFloor = (floor: string) => floor.trim();

const isAllowedRole = (roleName: string, allowedRoles: readonly string[]) =>
  allowedRoles.includes(roleName);

const ensureAccess = (actor: DiningTableActor, allowedRoles: readonly string[]) => {
  if (!isAllowedRole(actor.role.name, allowedRoles)) {
    throw new AppError("Forbidden", 403);
  }
};

const ensureReadAccess = (actor: DiningTableActor) => {
  ensureAccess(actor, DINING_TABLE_ACCESS.READ);
};

const ensureCreateAccess = (actor: DiningTableActor) => {
  ensureAccess(actor, DINING_TABLE_ACCESS.CREATE);
};

const ensureUpdateAccess = (actor: DiningTableActor) => {
  ensureAccess(actor, DINING_TABLE_ACCESS.UPDATE);
};

const ensureStatusAccess = (actor: DiningTableActor) => {
  ensureAccess(actor, DINING_TABLE_ACCESS.STATUS);
};

const ensureDeleteAccess = (actor: DiningTableActor) => {
  ensureAccess(actor, DINING_TABLE_ACCESS.DELETE);
};

const ensureRestoreAccess = (actor: DiningTableActor) => {
  ensureAccess(actor, DINING_TABLE_ACCESS.RESTORE);
};

const translatePrismaConflict = (error: unknown, fallbackMessage: string): never => {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  ) {
    const target = (error as { meta?: { target?: unknown } }).meta?.target;

    if (Array.isArray(target) && target.includes("tableNumber")) {
      throw new AppError("Dining table with this table number already exists", 409);
    }

    throw new AppError(fallbackMessage, 409);
  }

  throw error;
};

const buildDiningTableWhere = (filters: ListDiningTablesInput) => {
  const where: Prisma.DiningTableWhereInput = {
    deletedAt: null,
  };

  if (filters.search) {
    where.OR = [
      { tableNumber: { contains: filters.search } },
      { floor: { contains: filters.search } },
    ];
  }

  if (filters.status) {
    where.status = filters.status;
  }

  if (filters.floor) {
    where.floor = filters.floor;
  }

  return where;
};

const buildDeletedDiningTableWhere = (
  filters: ListDiningTablesInput
): Prisma.DiningTableWhereInput => ({
  deletedAt: { not: null },
  ...(filters.search
    ? {
        OR: [
          { tableNumber: { contains: filters.search } },
          { floor: { contains: filters.search } },
        ],
      }
    : {}),
  ...(filters.status ? { status: filters.status } : {}),
  ...(filters.floor ? { floor: filters.floor } : {}),
});

const ensureActiveDiningTable = (table: DiningTableRecord | null) => {
  if (!table || table.deletedAt !== null) {
    throw new AppError("Dining table not found", 404);
  }

  return table;
};

const ensureDeletedDiningTable = (table: DiningTableRecord | null) => {
  if (!table) {
    throw new AppError("Dining table not found", 404);
  }

  if (table.deletedAt === null) {
    throw new AppError("Dining table is already active", 409);
  }

  return table;
};

const ensureUniqueTableNumber = async (
  tableNumber: string,
  excludedId?: string
) => {
  const existingTable = await diningTableRepository.findDiningTableByTableNumber(
    prisma,
    tableNumber
  );

  if (existingTable && existingTable.id !== excludedId) {
    throw new AppError("Dining table with this table number already exists", 409);
  }
};

const clampLimit = (limit: number) =>
  Math.min(limit, DINING_TABLE_PAGINATION.MAX_LIMIT);

export const diningTableService = {
  async listDiningTables(
    actor: DiningTableActor,
    filters: ListDiningTablesInput
  ): Promise<DiningTableListResponse> {
    ensureReadAccess(actor);

    const page = filters.page;
    const limit = clampLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where = buildDiningTableWhere({
      ...filters,
      limit,
    });

    const [total, tables] = await prisma.$transaction([
      diningTableRepository.countDiningTables(prisma, where),
      diningTableRepository.findDiningTables(prisma, {
        where,
        skip,
        take: limit,
      }),
    ]);

    return {
      data: tables.map(toSafeDiningTable),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  },

  async listDeletedDiningTables(
    actor: DiningTableActor,
    filters: ListDiningTablesInput
  ) {
    ensureRestoreAccess(actor);

    const page = filters.page;
    const limit = clampLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where = buildDeletedDiningTableWhere(filters);

    const [total, tables] = await prisma.$transaction([
      diningTableRepository.countDiningTables(prisma, where),
      diningTableRepository.findDiningTables(prisma, { where, skip, take: limit }),
    ]);

    return {
      data: tables.map((table) => ({
        ...toSafeDiningTable(table),
        deletedAt: table.deletedAt,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  },

  async getDiningTableById(
    actor: DiningTableActor,
    id: string
  ): Promise<SafeDiningTableResponse> {
    ensureReadAccess(actor);

    const table = await diningTableRepository.findDiningTableById(prisma, id);
    const activeTable = ensureActiveDiningTable(table);

    return toSafeDiningTable(activeTable);
  },

  async createDiningTable(
    actor: DiningTableActor,
    input: CreateDiningTableInput
  ): Promise<SafeDiningTableResponse> {
    ensureCreateAccess(actor);

    const tableNumber = normalizeTableNumber(input.tableNumber);
    const floor = input.floor ? normalizeFloor(input.floor) : undefined;

    await ensureUniqueTableNumber(tableNumber);

    try {
      const table = await diningTableRepository.createDiningTable(prisma, {
        tableNumber,
        floor,
        capacity: input.capacity,
      });

      return toSafeDiningTable(table);
    } catch (error) {
      return translatePrismaConflict(error, "Failed to create dining table");
    }
  },

  async updateDiningTable(
    actor: DiningTableActor,
    id: string,
    input: UpdateDiningTableInput
  ): Promise<SafeDiningTableResponse> {
    ensureUpdateAccess(actor);

    const table = await diningTableRepository.findDiningTableById(prisma, id);
    const activeTable = ensureActiveDiningTable(table);

    const updateData: {
      tableNumber?: string;
      floor?: string | null;
      capacity?: number;
    } = {};

    if (input.tableNumber !== undefined) {
      const normalizedTableNumber = normalizeTableNumber(input.tableNumber);
      await ensureUniqueTableNumber(normalizedTableNumber, activeTable.id);
      updateData.tableNumber = normalizedTableNumber;
    }

    if (input.floor !== undefined) {
      updateData.floor = normalizeFloor(input.floor);
    }

    if (input.capacity !== undefined) {
      updateData.capacity = input.capacity;
    }

    try {
      const updatedTable = await diningTableRepository.updateDiningTable(
        prisma,
        activeTable.id,
        updateData
      );

      return toSafeDiningTable(updatedTable);
    } catch (error) {
      return translatePrismaConflict(error, "Failed to update dining table");
    }
  },

  async updateDiningTableStatus(
    actor: DiningTableActor,
    id: string,
    input: UpdateDiningTableStatusInput
  ): Promise<SafeDiningTableResponse> {
    ensureStatusAccess(actor);

    const table = await diningTableRepository.findDiningTableById(prisma, id);
    const activeTable = ensureActiveDiningTable(table);

    const updatedTable = await diningTableRepository.updateDiningTableStatus(
      prisma,
      activeTable.id,
      input.status
    );

    return toSafeDiningTable(updatedTable);
  },

  async deleteDiningTable(actor: DiningTableActor, id: string) {
    ensureDeleteAccess(actor);

    const table = await diningTableRepository.findDiningTableById(prisma, id);
    const activeTable = ensureActiveDiningTable(table);

    await diningTableRepository.softDeleteDiningTable(prisma, activeTable.id);

    return {
      deleted: true,
    };
  },

  async restoreDiningTable(
    actor: DiningTableActor,
    id: string
  ): Promise<SafeDiningTableResponse> {
    ensureRestoreAccess(actor);

    const table = await diningTableRepository.findDiningTableById(prisma, id);
    const deletedTable = ensureDeletedDiningTable(table);

    await ensureUniqueTableNumber(deletedTable.tableNumber, deletedTable.id);

    try {
      const restoredTable = await diningTableRepository.restoreDiningTable(
        prisma,
        deletedTable.id
      );

      return toSafeDiningTable(restoredTable);
    } catch (error) {
      return translatePrismaConflict(error, "Failed to restore dining table");
    }
  },
};
