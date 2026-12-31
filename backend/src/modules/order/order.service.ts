import { Prisma } from "../../generated/prisma/client";
import type { OrderStatus as OrderStatusValue, OrderType as OrderTypeValue } from "../../generated/prisma/enums";

import { prisma } from "../../config/prisma";
import { AppError } from "../../shared/errors/AppError";
import { diningTableRepository } from "../dining-table/dining-table.repository";
import { menuRepository } from "../menu/menu.repository";
import { kitchenRepository } from "../kitchen/kitchen.repository";
import { orderRepository } from "./order.repository";
import type { CreateOrderInput, OrderActor, OrderStatus, OrderType, UpdateOrderInput } from "./order.types";

const ORDER_ROLES = {
  ADMIN: "ADMIN",
  MANAGER: "MANAGER",
  WAITER: "WAITER",
  CASHIER: "CASHIER",
  CHEF: "CHEF",
} as const;

const ORDER_ACCESS = {
  READ: [
    ORDER_ROLES.ADMIN,
    ORDER_ROLES.MANAGER,
    ORDER_ROLES.WAITER,
    ORDER_ROLES.CASHIER,
    ORDER_ROLES.CHEF,
  ],
  CREATE: [ORDER_ROLES.ADMIN, ORDER_ROLES.MANAGER, ORDER_ROLES.WAITER, ORDER_ROLES.CASHIER],
  UPDATE: [ORDER_ROLES.ADMIN, ORDER_ROLES.MANAGER, ORDER_ROLES.WAITER],
  DELETE: [ORDER_ROLES.ADMIN, ORDER_ROLES.MANAGER],
  RESTORE: [ORDER_ROLES.ADMIN, ORDER_ROLES.MANAGER],
  STATUS: {
    PENDING: [ORDER_ROLES.ADMIN, ORDER_ROLES.MANAGER],
    ACCEPTED: [ORDER_ROLES.ADMIN, ORDER_ROLES.MANAGER],
    PREPARING: [ORDER_ROLES.ADMIN, ORDER_ROLES.MANAGER, ORDER_ROLES.CHEF],
    READY: [ORDER_ROLES.ADMIN, ORDER_ROLES.MANAGER, ORDER_ROLES.CHEF],
    SERVED: [ORDER_ROLES.ADMIN, ORDER_ROLES.MANAGER, ORDER_ROLES.WAITER],
    COMPLETED: [ORDER_ROLES.ADMIN, ORDER_ROLES.MANAGER, ORDER_ROLES.WAITER],
    PAID: [],
    CANCELLED: [ORDER_ROLES.ADMIN, ORDER_ROLES.MANAGER, ORDER_ROLES.WAITER],
  } as const,
} as const;

const ORDER_TYPES = ["DINE_IN", "TAKEAWAY", "DELIVERY"] as const;
const ORDER_TERMINAL_STATUSES: ReadonlySet<OrderStatusValue> = new Set([
  "CANCELLED",
]);
const ORDER_STATUSES_EXCLUDED_FROM_TABLE_RELEASE: OrderStatusValue[] = [
  "PAID",
  "CANCELLED",
];

const ORDER_STATUS_TRANSITIONS: Record<OrderStatusValue, readonly OrderStatusValue[]> = {
  PENDING: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["PREPARING", "CANCELLED"],
  PREPARING: ["READY", "CANCELLED"],
  READY: ["SERVED", "CANCELLED"],
  SERVED: ["COMPLETED"],
  COMPLETED: [],
  PAID: [],
  CANCELLED: [],
};

const ZERO = new Prisma.Decimal("0");

const toDecimal = (value: Prisma.Decimal | number | string): Prisma.Decimal => {
  if (value instanceof Prisma.Decimal) {
    return value;
  }

  return new Prisma.Decimal(String(value));
};

const addDecimals = (...values: Array<Prisma.Decimal | number | string>): Prisma.Decimal =>
  values.reduce<Prisma.Decimal>(
    (total, value) => total.add(toDecimal(value)),
    new Prisma.Decimal("0")
  );

const isAllowedRole = (roleName: string, allowedRoles: readonly string[]) =>
  allowedRoles.includes(roleName);

const ensureAccess = (actor: OrderActor, allowedRoles: readonly string[]) => {
  if (!isAllowedRole(actor.role.name, allowedRoles)) {
    throw new AppError("Forbidden", 403);
  }
};

const ensureReadAccess = (actor: OrderActor) => {
  ensureAccess(actor, ORDER_ACCESS.READ);
};

const ensureCreateAccess = (actor: OrderActor) => {
  ensureAccess(actor, ORDER_ACCESS.CREATE);
};

const ensureUpdateAccess = (actor: OrderActor) => {
  ensureAccess(actor, ORDER_ACCESS.UPDATE);
};

const ensureDeleteAccess = (actor: OrderActor) => {
  ensureAccess(actor, ORDER_ACCESS.DELETE);
};

const ensureRestoreAccess = (actor: OrderActor) => {
  ensureAccess(actor, ORDER_ACCESS.RESTORE);
};

const ensureStatusTransitionAccess = (actor: OrderActor, status: OrderStatusValue) => {
  const allowedRoles = ORDER_ACCESS.STATUS[status];

  if (!allowedRoles) {
    throw new AppError(`Status ${status} is not allowed`, 400);
  }

  ensureAccess(actor, allowedRoles);
};

const normalizePage = (value?: number) => {
  const page = Number(value ?? 1);

  if (!Number.isFinite(page) || page < 1) {
    return 1;
  }

  return Math.floor(page);
};

const normalizeLimit = (value?: number) => {
  const limit = Number(value ?? 20);

  if (!Number.isFinite(limit) || limit < 1) {
    return 20;
  }

  return Math.min(Math.floor(limit), 100);
};

const hasStatusTransition = (currentStatus: OrderStatusValue, requestedStatus: OrderStatusValue) =>
  ORDER_STATUS_TRANSITIONS[currentStatus]?.includes(requestedStatus) ?? false;

const ensureValidStatusTransition = (
  currentStatus: OrderStatusValue,
  requestedStatus: OrderStatusValue
) => {
  if (!hasStatusTransition(currentStatus, requestedStatus)) {
    throw new AppError(
      `Invalid status transition from ${currentStatus} to ${requestedStatus}`,
      400
    );
  }
};

const ensureActiveOrder = (order: Awaited<ReturnType<typeof orderRepository.findOrderById>> | null) => {
  if (!order || order.deletedAt !== null) {
    throw new AppError("Order not found", 404);
  }

  return order;
};

const ensureDeletedOrder = (order: Awaited<ReturnType<typeof orderRepository.findOrderById>> | null) => {
  if (!order) {
    throw new AppError("Order not found", 404);
  }

  if (order.deletedAt === null) {
    throw new AppError("Order is already active", 409);
  }

  return order;
};

const ensureTableIsAvailableForDineIn = (
  table: { id: string; status: string; deletedAt: Date | null } | null
) => {
  if (!table || table.deletedAt !== null) {
    throw new AppError("Dining table not found", 404);
  }

  if (table.status !== "AVAILABLE") {
    throw new AppError("Dining table is not available", 409);
  }

  return table;
};

const ensureCustomerUsable = (customer: Awaited<ReturnType<typeof orderRepository.findCustomerById>> | null) => {
  if (!customer || customer.deletedAt !== null) {
    throw new AppError("Customer not found", 404);
  }

  return customer;
};

const ensureMenuVariantUsable = (
  variant: Awaited<ReturnType<typeof orderRepository.findMenuVariantById>> | null
) => {
  if (!variant || variant.deletedAt !== null) {
    throw new AppError("Menu variant not found", 404);
  }

  if (variant.menuItem.deletedAt !== null) {
    throw new AppError("Menu item not found", 404);
  }

  if (variant.menuItem.category.deletedAt !== null) {
    throw new AppError("Menu category not found", 404);
  }

  if (!variant.menuItem.category.isActive) {
    throw new AppError("Menu category is inactive", 409);
  }

  if (!variant.menuItem.isAvailable) {
    throw new AppError("Menu item is unavailable", 409);
  }

  return variant;
};

const ensureModifierUsable = (
  modifier: Awaited<ReturnType<typeof orderRepository.findModifierById>> | null
) => {
  if (!modifier || modifier.deletedAt !== null) {
    throw new AppError("Modifier not found", 404);
  }

  if (modifier.modifierGroup.deletedAt !== null) {
    throw new AppError("Modifier group not found", 404);
  }

  if (!modifier.isAvailable) {
    throw new AppError("Modifier is unavailable", 409);
  }

  return modifier;
};

type ModifierRecord = NonNullable<Awaited<ReturnType<typeof orderRepository.findModifierById>>>;
type VariantRecord = NonNullable<Awaited<ReturnType<typeof orderRepository.findMenuVariantById>>>;

type ModifierGroupRecord = NonNullable<
  Awaited<ReturnType<typeof menuRepository.findMenuModifierGroups>>[number]
>;

const validateModifierGroupSelection = (
  modifierGroups: ModifierGroupRecord[],
  selectedModifiers: ModifierRecord[]
) => {
  const selectedByGroup = new Map<string, ModifierRecord[]>();

  for (const modifier of selectedModifiers) {
    const groupId = modifier.modifierGroupId;
    const groupModifiers = selectedByGroup.get(groupId) ?? [];
    groupModifiers.push(modifier);
    selectedByGroup.set(groupId, groupModifiers);
  }

  for (const group of modifierGroups) {
    const groupSelected = selectedByGroup.get(group.id) ?? [];

    if (groupSelected.length > group.maxSelect) {
      throw new AppError("Modifier selection exceeds the allowed maximum for a group", 400);
    }

    if (group.isRequired) {
      if (groupSelected.length < group.minSelect || groupSelected.length > group.maxSelect) {
        throw new AppError("Required modifier group selection is invalid", 400);
      }
      continue;
    }

    if (groupSelected.length > 0 && groupSelected.length < group.minSelect) {
      throw new AppError("Modifier selection does not meet group minimum requirements", 400);
    }
  }
};

const calculateOrderTotal = (
  items: Array<{
    unitPrice: Prisma.Decimal;
    quantity: number;
  }>
) => {
  const total = items.reduce((sum, item) => {
    const itemTotal = item.unitPrice.mul(item.quantity);
    return sum.add(itemTotal);
  }, ZERO);

  return total;
};

const buildItemPriceSnapshot = async (
  item: CreateOrderInput["items"][number],
  variant: VariantRecord,
  db: Parameters<typeof orderRepository.findMenuVariantById>[0]
) => {
  const uniqueModifierIds = Array.from(new Set(item.modifierIds ?? []));
  const selectedModifiers: ModifierRecord[] = [];

  for (const modifierId of uniqueModifierIds) {
    const modifier = await orderRepository.findModifierById(db, modifierId);
    const usableModifier = ensureModifierUsable(modifier);

    if (usableModifier.modifierGroup.menuItemId !== variant.menuItemId) {
      throw new AppError("Modifier does not belong to the selected menu item", 400);
    }

    selectedModifiers.push(usableModifier);
  }

  const modifierGroups = await menuRepository.findMenuModifierGroups(db, {
    where: {
      menuItemId: variant.menuItemId,
      deletedAt: null,
    },
    skip: 0,
    take: 500,
  });

  validateModifierGroupSelection(modifierGroups, selectedModifiers);

  const unitPrice: Prisma.Decimal = addDecimals(
    variant.price,
    ...selectedModifiers.map((modifier) => modifier.priceAdjustment)
  );

  return {
    variantId: item.variantId,
    quantity: item.quantity,
    notes: item.notes ?? null,
    unitPrice,
    selectedModifiers: selectedModifiers.map((modifier) => ({
      modifierId: modifier.id,
      priceAdjustment: modifier.priceAdjustment,
    })),
  };
};

const buildOrderSourceData = async (
  items: CreateOrderInput["items"],
  db: Parameters<typeof orderRepository.findMenuVariantById>[0]
) => {
  const snapshots: Array<{
    variantId: string;
    quantity: number;
    notes: string | null;
    unitPrice: Prisma.Decimal;
    selectedModifiers: Array<{
      modifierId: string;
      priceAdjustment: Prisma.Decimal | number;
    }>;
  }> = [];

  for (const item of items) {
    const variant = await orderRepository.findMenuVariantById(db, item.variantId);
    const usableVariant = ensureMenuVariantUsable(variant);

    const snapshot = await buildItemPriceSnapshot(item, usableVariant, db);
    snapshots.push(snapshot);
  }

  return snapshots;
};

export const orderService = {
  async listOrders(
    actor: OrderActor,
    filters: {
      page?: number;
      limit?: number;
      status?: OrderStatusValue;
      orderType?: OrderTypeValue;
      tableId?: string;
      customerId?: string;
      employeeId?: string;
    } = {}
  ) {
    ensureReadAccess(actor);

    const page = normalizePage(filters.page);
    const limit = normalizeLimit(filters.limit);
    const skip = (page - 1) * limit;

    const where: Prisma.OrderWhereInput = {
      deletedAt: null,
    };

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.orderType) {
      where.orderType = filters.orderType;
    }

    if (filters.tableId) {
      where.tableId = filters.tableId;
    }

    if (filters.customerId) {
      where.customerId = filters.customerId;
    }

    if (filters.employeeId) {
      where.employeeId = filters.employeeId;
    }

    const [total, orders] = await prisma.$transaction([
      orderRepository.countOrders(prisma, where),
      orderRepository.findOrders(prisma, {
        where,
        skip,
        take: limit,
      }),
    ]);

    return {
      data: orders,
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  },

  async listDeletedOrders(
    actor: OrderActor,
    filters: {
      page?: number;
      limit?: number;
      search?: string;
      status?: OrderStatusValue;
      orderType?: OrderTypeValue;
      tableId?: string;
      customerId?: string;
      employeeId?: string;
    } = {}
  ) {
    ensureRestoreAccess(actor);

    const page = normalizePage(filters.page);
    const limit = normalizeLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where: Prisma.OrderWhereInput = {
      deletedAt: { not: null },
      ...(filters.search ? { id: { contains: filters.search } } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.orderType ? { orderType: filters.orderType } : {}),
      ...(filters.tableId ? { tableId: filters.tableId } : {}),
      ...(filters.customerId ? { customerId: filters.customerId } : {}),
      ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
    };

    const [total, orders] = await prisma.$transaction([
      orderRepository.countOrders(prisma, where),
      orderRepository.findDeletedOrders(prisma, { where, skip, take: limit }),
    ]);

    return {
      data: orders.map(({ id, orderType, status, createdAt, deletedAt }) => ({
        id,
        orderType,
        status,
        createdAt,
        deletedAt,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  },

  async getOrderById(actor: OrderActor, id: string) {
    ensureReadAccess(actor);

    const order = await orderRepository.findOrderById(prisma, id);
    return ensureActiveOrder(order);
  },

  async createOrder(actor: OrderActor, input: CreateOrderInput) {
    ensureCreateAccess(actor);

    if (!ORDER_TYPES.includes(input.orderType as (typeof ORDER_TYPES)[number])) {
      throw new AppError("Invalid order type", 400);
    }

    if (input.orderType === "DINE_IN") {
      if (!input.tableId || input.tableId.trim() === "") {
        throw new AppError("Table ID is required for dine-in orders", 400);
      }
    } else if (input.tableId && input.tableId.trim() !== "") {
      throw new AppError("Table ID must be absent for takeaway and delivery orders", 400);
    }

    if (input.customerId && input.customerId.trim() === "") {
      throw new AppError("Customer ID is invalid", 400);
    }

    const transactionResult = await prisma.$transaction(async (tx) => {
      if (input.customerId) {
        ensureCustomerUsable(await orderRepository.findCustomerById(tx, input.customerId));
      }

      if (input.orderType === "DINE_IN" && input.tableId) {
        const [table] = await diningTableRepository.lockDiningTableById(tx, input.tableId);
        ensureTableIsAvailableForDineIn(table);

        const activeOrderOnTable = await orderRepository.findActiveOrderOnTableForUpdate(
          tx,
          input.tableId
        );

        if (activeOrderOnTable) {
          throw new AppError("Dining table is already occupied", 409);
        }
      }

      const itemSnapshots = await buildOrderSourceData(input.items, tx);
      const totalAmount = calculateOrderTotal(
        itemSnapshots.map((item) => ({
          unitPrice: item.unitPrice,
          quantity: item.quantity,
        }))
      );

      const createdOrder = await orderRepository.createOrder(tx, {
        employeeId: actor.id,
        orderType: input.orderType,
        status: "PENDING",
        totalAmount,
        tableId: input.tableId ?? null,
        customerId: input.customerId ?? null,
        items: itemSnapshots.map((item) => ({
          variantId: item.variantId,
          quantity: item.quantity,
          price: item.unitPrice,
          notes: item.notes,
          modifiers: item.selectedModifiers,
        })),
      });

      await kitchenRepository.createTicket(
        tx,
        createdOrder.id,
        createdOrder.items.map((item) => item.id)
      );

      if (input.orderType === "DINE_IN" && input.tableId) {
        await diningTableRepository.updateDiningTableStatus(tx, input.tableId, "OCCUPIED");
      }

      return createdOrder;
    });

    return transactionResult;
  },

  async updateOrder(actor: OrderActor, id: string, input: UpdateOrderInput) {
    ensureUpdateAccess(actor);

    const updatedOrder = await prisma.$transaction(async (tx) => {
      await orderRepository.lockOrderById(tx, id);
      const currentOrder = await orderRepository.findOrderById(tx, id);
      const activeOrder = ensureActiveOrder(currentOrder);

      if (activeOrder.status !== "PENDING") {
        throw new AppError("Only pending orders can be updated", 409);
      }

      const itemSnapshots = await buildOrderSourceData(input.items ?? [], tx);
      const totalAmount = calculateOrderTotal(
        itemSnapshots.map((item) => ({
          unitPrice: item.unitPrice,
          quantity: item.quantity,
        }))
      );

      const replacementItems = itemSnapshots.map((item) => ({
        variantId: item.variantId,
        quantity: item.quantity,
        price: item.unitPrice,
        notes: item.notes,
        modifiers: item.selectedModifiers.map((modifier) => ({
          modifierId: modifier.modifierId,
          priceAdjustment: modifier.priceAdjustment,
        })),
      }));

      await kitchenRepository.replaceTicketItems(tx, activeOrder.id, []);

      const updatedOrder = await orderRepository.replaceOrderItemsAndTotal(
        tx,
        activeOrder.id,
        replacementItems,
        totalAmount
      );

      await kitchenRepository.replaceTicketItems(
        tx,
        activeOrder.id,
        updatedOrder.items.map((item) => item.id)
      );

      return updatedOrder;
    });

    return updatedOrder;
  },

  async updateOrderStatus(actor: OrderActor, id: string, status: OrderStatusValue) {
    ensureStatusTransitionAccess(actor, status);

    return prisma.$transaction(async (tx) => {
      await orderRepository.lockOrderById(tx, id);
      const order = await orderRepository.findOrderById(tx, id);
      const activeOrder = ensureActiveOrder(order);
      ensureValidStatusTransition(activeOrder.status as OrderStatusValue, status);

      const updatedOrder = await orderRepository.updateOrderStatus(tx, activeOrder.id, status);

      if (
        ORDER_TERMINAL_STATUSES.has(status) &&
        updatedOrder.orderType === "DINE_IN" &&
        updatedOrder.tableId
      ) {
        const table = await diningTableRepository.findDiningTableById(tx, updatedOrder.tableId);
        if (table && table.deletedAt === null && table.status === "OCCUPIED") {
          const activeOrdersOnTable = await orderRepository.findOrders(tx, {
            where: {
              tableId: updatedOrder.tableId,
              deletedAt: null,
              status: { notIn: ORDER_STATUSES_EXCLUDED_FROM_TABLE_RELEASE },
              id: { not: updatedOrder.id },
            },
            skip: 0,
            take: 1,
          });

          if (activeOrdersOnTable.length === 0) {
            await diningTableRepository.updateDiningTableStatus(tx, updatedOrder.tableId, "AVAILABLE");
          }
        }
      }

      return updatedOrder;
    });
  },

  async softDeleteOrder(actor: OrderActor, id: string) {
    ensureDeleteAccess(actor);

    const order = await orderRepository.findOrderById(prisma, id);
    const activeOrder = ensureActiveOrder(order);

    if (activeOrder.status !== "PENDING" && activeOrder.status !== "CANCELLED") {
      throw new AppError("Only pending or cancelled orders can be deleted", 409);
    }

    return prisma.$transaction(async (tx) => {
      const currentOrder = await orderRepository.findOrderById(tx, activeOrder.id);
      const deletableOrder = ensureActiveOrder(currentOrder);

      const softDeletedOrder = await orderRepository.softDeleteOrder(tx, deletableOrder.id);

      if (deletableOrder.orderType === "DINE_IN" && deletableOrder.tableId) {
        const table = await diningTableRepository.findDiningTableById(tx, deletableOrder.tableId);

        if (table && table.deletedAt === null && table.status === "OCCUPIED") {
          const activeOrdersOnTable = await orderRepository.findOrders(tx, {
            where: {
              tableId: deletableOrder.tableId,
              deletedAt: null,
              status: {
                notIn: ORDER_STATUSES_EXCLUDED_FROM_TABLE_RELEASE,
              },
              id: {
                not: deletableOrder.id,
              },
            },
            skip: 0,
            take: 1,
          });

          if (activeOrdersOnTable.length === 0) {
            await diningTableRepository.updateDiningTableStatus(tx, deletableOrder.tableId, "AVAILABLE");
          }
        }
      }

      return softDeletedOrder;
    });
  },

  async restoreOrder(actor: OrderActor, id: string) {
    ensureRestoreAccess(actor);

    const deletedOrder = await orderRepository.findOrderById(prisma, id, true);
    const recoverableOrder = ensureDeletedOrder(deletedOrder);

    return prisma.$transaction(async (tx) => {
      const currentDeletedOrder = await orderRepository.findOrderById(tx, recoverableOrder.id, true);
      const orderToRestore = ensureDeletedOrder(currentDeletedOrder);

      if (orderToRestore.orderType === "DINE_IN" && orderToRestore.tableId) {
        const [table] = await diningTableRepository.lockDiningTableById(tx, orderToRestore.tableId);
        ensureTableIsAvailableForDineIn(table);

        const occupied = await orderRepository.findActiveOrderOnTableForUpdate(
          tx,
          orderToRestore.tableId,
          orderToRestore.id
        );

        if (occupied) {
          throw new AppError("Cannot restore order because the table is occupied by another active order", 409);
        }

        const restoredOrder = await orderRepository.restoreOrder(tx, orderToRestore.id);
        await diningTableRepository.updateDiningTableStatus(tx, orderToRestore.tableId, "OCCUPIED");
        return restoredOrder;
      }

      const restoredOrder = await orderRepository.restoreOrder(tx, orderToRestore.id);
      return restoredOrder;
    });
  },
};

export type ListOrdersInput = {
  page?: number;
  limit?: number;
  status?: OrderStatus;
  orderType?: OrderType;
  tableId?: string;
  customerId?: string;
  employeeId?: string;
};

export type OrderService = typeof orderService;
