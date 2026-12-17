import type { Request, Response } from "express";

import { AppError } from "../../shared/errors/AppError";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { ApiResponse } from "../../shared/utils/ApiResponse";
import { kitchenService } from "./kitchen.service";
import type { KitchenTicketItemStatus, KitchenTicketStatus, ListKitchenTicketsInput } from "./kitchen.types";

const actor = (req: Request) => {
  if (!req.authenticatedEmployee) throw new AppError("Unauthorized", 401);
  return req.authenticatedEmployee;
};

const id = (value: string | string[] | undefined, name: string) => {
  const result = Array.isArray(value) ? value[0] : value;
  if (!result?.trim()) throw new AppError(`${name} is required`, 400);
  return result;
};

const first = (value: unknown) => Array.isArray(value) ? value[0] : value;

export const listKitchenTickets = asyncHandler(async (req: Request, res: Response) => {
  const result = await kitchenService.listTickets(actor(req), parseKitchenQuery(req.query));
  res.status(200).json(new ApiResponse("Kitchen tickets fetched successfully", result));
});

export const getKitchenTicketById = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await kitchenService.getTicket(actor(req), id(req.params.id, "Ticket ID"));
  res.status(200).json(new ApiResponse("Kitchen ticket fetched successfully", { ticket }));
});

export const updateKitchenTicketStatus = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await kitchenService.updateTicketStatus(
    actor(req), id(req.params.id, "Ticket ID"), (req.body as { status: KitchenTicketStatus }).status
  );
  res.status(200).json(new ApiResponse("Kitchen ticket status updated successfully", { ticket }));
});

export const updateKitchenTicketItemStatus = asyncHandler(async (req: Request, res: Response) => {
  const ticket = await kitchenService.updateItemStatus(
    actor(req), id(req.params.id, "Ticket ID"), id(req.params.itemId, "Item ID"),
    (req.body as { status: KitchenTicketItemStatus }).status
  );
  res.status(200).json(new ApiResponse("Kitchen ticket item status updated successfully", { ticket }));
});

export const parseKitchenQuery = (query: Request["query"]): ListKitchenTicketsInput => ({
  page: first(query.page) === undefined ? undefined : Number(first(query.page)),
  limit: first(query.limit) === undefined ? undefined : Number(first(query.limit)),
  status: first(query.status) as ListKitchenTicketsInput["status"],
  orderType: first(query.orderType) as ListKitchenTicketsInput["orderType"],
  tableId: first(query.tableId) as string | undefined,
  ticketId: first(query.ticketId) as string | undefined,
});
