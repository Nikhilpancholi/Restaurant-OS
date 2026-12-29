import type { Request, Response } from "express";
import type { z } from "zod";

import { AppError } from "../../shared/errors/AppError";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { ApiResponse } from "../../shared/utils/ApiResponse";
import { getValidatedData } from "../../middlewares/validate.middleware";
import { kitchenService } from "./kitchen.service";
import {
  kitchenTicketIdSchema,
  listKitchenTicketsSchema,
  updateKitchenTicketItemStatusSchema,
  updateKitchenTicketStatusSchema,
} from "./kitchen.validation";

const actor = (req: Request) => {
  if (!req.authenticatedEmployee) throw new AppError("Unauthorized", 401);
  return req.authenticatedEmployee;
};

export const listKitchenTickets = asyncHandler(async (_req: Request, res: Response) => {
  const { query } = getValidatedData<z.output<typeof listKitchenTicketsSchema>>(res, ["query"]);
  const ticketResult = await kitchenService.listTickets(actor(_req), query);
  res.status(200).json(new ApiResponse("Kitchen tickets fetched successfully", ticketResult));
});

export const getKitchenTicketById = asyncHandler(async (_req: Request, res: Response) => {
  const { params } = getValidatedData<z.output<typeof kitchenTicketIdSchema>>(res, ["params"]);
  const ticket = await kitchenService.getTicket(actor(_req), params.id);
  res.status(200).json(new ApiResponse("Kitchen ticket fetched successfully", { ticket }));
});

export const updateKitchenTicketStatus = asyncHandler(async (_req: Request, res: Response) => {
  const { params, body } = getValidatedData<z.output<typeof updateKitchenTicketStatusSchema>>(res, ["params", "body"]);
  const ticket = await kitchenService.updateTicketStatus(actor(_req), params.id, body.status);
  res.status(200).json(new ApiResponse("Kitchen ticket status updated successfully", { ticket }));
});

export const updateKitchenTicketItemStatus = asyncHandler(async (_req: Request, res: Response) => {
  const { params, body } = getValidatedData<z.output<typeof updateKitchenTicketItemStatusSchema>>(res, ["params", "body"]);
  const ticket = await kitchenService.updateItemStatus(actor(_req), params.id, params.itemId, body.status);
  res.status(200).json(new ApiResponse("Kitchen ticket item status updated successfully", { ticket }));
});
