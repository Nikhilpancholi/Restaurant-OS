import { prisma } from "../../config/prisma";
import { AppError } from "../../shared/errors/AppError";
import { orderRepository } from "../order/order.repository";
import {
  KITCHEN_ITEM_STATUSES,
  KITCHEN_PAGINATION,
  KITCHEN_ROLES,
  KITCHEN_TICKET_STATUSES,
} from "./kitchen.constants";
import { kitchenRepository } from "./kitchen.repository";
import type {
  KitchenActor,
  KitchenTicketItemStatus,
  KitchenTicketStatus,
  ListKitchenTicketsInput,
} from "./kitchen.types";

const ensureKitchenAccess = (actor: KitchenActor) => {
  if (!KITCHEN_ROLES.includes(actor.role.name as (typeof KITCHEN_ROLES)[number])) {
    throw new AppError("Forbidden", 403);
  }
};

type KitchenWorkflowStatus = "PENDING" | "PREPARING" | "READY";
const KITCHEN_QUEUE_EXCLUDED_ORDER_STATUSES = [
  "SERVED",
  "COMPLETED",
  "PAID",
  "CANCELLED",
] as const;

const ensureStatus = (status: string): KitchenWorkflowStatus => {
  if (!KITCHEN_TICKET_STATUSES.includes(status as KitchenTicketStatus)) {
    throw new AppError(`Status ${status} is not allowed`, 400);
  }
  return status as KitchenWorkflowStatus;
};

const ensureItemStatus = (status: string): KitchenWorkflowStatus => {
  if (!KITCHEN_ITEM_STATUSES.includes(status as KitchenTicketItemStatus)) {
    throw new AppError(`Status ${status} is not allowed`, 400);
  }
  return status as KitchenWorkflowStatus;
};

const ensureTicket = async (id: string) => {
  const ticket = await kitchenRepository.findTicketById(prisma, id);
  if (!ticket) {
    throw new AppError("Kitchen ticket not found", 404);
  }
  return ticket;
};

const ensureTicketTransition = (current: string, requested: KitchenWorkflowStatus) => {
  const valid = (current === "PENDING" && requested === "PREPARING") ||
    (current === "PREPARING" && requested === "READY");
  if (!valid) {
    throw new AppError(`Invalid kitchen ticket transition from ${current} to ${requested}`, 400);
  }
};

const ensureItemTransition = (current: string, requested: KitchenWorkflowStatus) => {
  const valid = (current === "PENDING" && requested === "PREPARING") ||
    (current === "PREPARING" && requested === "READY");
  if (!valid) {
    throw new AppError(`Invalid kitchen item transition from ${current} to ${requested}`, 400);
  }
};

const updateOrderForKitchenStatus = async (
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  orderId: string,
  kitchenStatus: KitchenTicketStatus
) => {
  const order = await orderRepository.findOrderById(tx, orderId);
  if (!order || order.deletedAt !== null) {
    throw new AppError("Order not found", 404);
  }

  if (kitchenStatus === "PREPARING") {
    if (order.status === "PENDING") {
      await orderRepository.updateOrderStatus(tx, order.id, "ACCEPTED");
      return orderRepository.updateOrderStatus(tx, order.id, "PREPARING");
    }
    if (order.status === "ACCEPTED") {
      return orderRepository.updateOrderStatus(tx, order.id, "PREPARING");
    }
    if (order.status === "PREPARING") return order;
  }

  if (kitchenStatus === "READY") {
    if (order.status === "PREPARING") {
      return orderRepository.updateOrderStatus(tx, order.id, "READY");
    }
    if (order.status === "READY") return order;
  }

  throw new AppError(`Order status is inconsistent with kitchen status ${kitchenStatus}`, 409);
};

export const kitchenService = {
  async listTickets(actor: KitchenActor, filters: ListKitchenTicketsInput) {
    ensureKitchenAccess(actor);
    const page = filters.page ?? KITCHEN_PAGINATION.DEFAULT_PAGE;
    const limit = Math.min(filters.limit ?? KITCHEN_PAGINATION.DEFAULT_LIMIT, KITCHEN_PAGINATION.MAX_LIMIT);
    const orderWhere = {
      ...(filters.orderType ? { orderType: filters.orderType } : {}),
      ...(filters.tableId ? { tableId: filters.tableId } : {}),
      deletedAt: null,
      status: { notIn: [...KITCHEN_QUEUE_EXCLUDED_ORDER_STATUSES] },
    };
    const where = {
      status: filters.status ?? { not: "SERVED" as const },
      ...(filters.ticketId ? { id: filters.ticketId } : {}),
      ...(Object.keys(orderWhere).length > 0 ? { order: orderWhere } : {}),
    };
    const [total, data] = await prisma.$transaction([
      kitchenRepository.countTickets(prisma, where),
      kitchenRepository.findTickets(prisma, { where, skip: (page - 1) * limit, take: limit }),
    ]);
    return { data, pagination: { page, limit, total, totalPages: total === 0 ? 0 : Math.ceil(total / limit) } };
  },

  async getTicket(actor: KitchenActor, id: string) {
    ensureKitchenAccess(actor);
    return ensureTicket(id);
  },

  async updateTicketStatus(actor: KitchenActor, id: string, status: KitchenTicketStatus) {
    ensureKitchenAccess(actor);
    const workflowStatus = ensureStatus(status);

    return prisma.$transaction(async (tx) => {
      const ticket = await kitchenRepository.findTicketById(tx, id);
      if (!ticket) throw new AppError("Kitchen ticket not found", 404);
      ensureTicketTransition(ticket.status, workflowStatus);

      if (workflowStatus === "READY" && ticket.items.some((item) => item.status !== "READY")) {
        throw new AppError("All kitchen ticket items must be READY before the ticket can be marked READY", 409);
      }

      await updateOrderForKitchenStatus(tx, ticket.orderId, workflowStatus);
      if (workflowStatus === "PREPARING") {
        return kitchenRepository.updateTicketAndItems(tx, ticket.id, workflowStatus, workflowStatus);
      }

      return kitchenRepository.updateTicketStatus(tx, ticket.id, workflowStatus);
    });
  },

  async updateItemStatus(actor: KitchenActor, ticketId: string, itemId: string, status: KitchenTicketItemStatus) {
    ensureKitchenAccess(actor);
    const workflowStatus = ensureItemStatus(status);

    return prisma.$transaction(async (tx) => {
      const ticket = await kitchenRepository.findTicketById(tx, ticketId);
      if (!ticket) throw new AppError("Kitchen ticket not found", 404);
      const item = ticket.items.find((candidate) => candidate.id === itemId);
      if (!item) throw new AppError("Kitchen ticket item not found", 404);
      ensureItemTransition(item.status, workflowStatus);

      if (workflowStatus === "PREPARING") {
        await updateOrderForKitchenStatus(tx, ticket.orderId, "PREPARING");
      }
      await kitchenRepository.updateItemStatus(tx, item.id, workflowStatus);
      const refreshed = await kitchenRepository.findTicketById(tx, ticket.id);
      if (!refreshed) throw new AppError("Kitchen ticket not found", 404);
      const allReady = refreshed.items.every((candidate) => candidate.status === "READY");
      const nextTicketStatus = allReady ? "READY" : "PREPARING";
      if (allReady) await updateOrderForKitchenStatus(tx, ticket.orderId, "READY");
      return kitchenRepository.updateTicketStatus(tx, ticket.id, nextTicketStatus);
    });
  },
};
