import type { Request, Response } from "express";
import type { z } from "zod";

import { AppError } from "../../shared/errors/AppError";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { ApiResponse } from "../../shared/utils/ApiResponse";
import { getValidatedData } from "../../middlewares/validate.middleware";

import { orderService } from "./order.service";
import {
  createOrderSchema,
  listDeletedOrdersSchema,
  listOrdersSchema,
  orderIdParamSchema,
  updateOrderSchema,
  updateOrderStatusSchema,
} from "./order.validation";

const getAuthenticatedEmployee = (req: Request) => {
  if (!req.authenticatedEmployee) {
    throw new AppError("Unauthorized", 401);
  }

  return req.authenticatedEmployee;
};

export const listOrders = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { query } = getValidatedData<z.output<typeof listOrdersSchema>>(res, ["query"]);
  const result = await orderService.listOrders(actor, query);

  res.status(200).json(new ApiResponse("Orders fetched successfully", result));
});

export const listDeletedOrders = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { query } = getValidatedData<z.output<typeof listDeletedOrdersSchema>>(res, ["query"]);
  const result = await orderService.listDeletedOrders(actor, query);
  res.status(200).json(new ApiResponse("Deleted orders fetched successfully", result));
});

export const getOrderById = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { params } = getValidatedData<z.output<typeof orderIdParamSchema>>(res, ["params"]);
  const orderId = params.id;

  const order = await orderService.getOrderById(actor, orderId);

  res.status(200).json(
    new ApiResponse("Order fetched successfully", {
      order,
    })
  );
});

export const createOrder = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { body: payload } = getValidatedData<z.output<typeof createOrderSchema>>(res, ["body"]);

  const order = await orderService.createOrder(actor, payload);

  res.status(201).json(
    new ApiResponse("Order created successfully", {
      order,
    })
  );
});

export const updateOrder = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { params, body: payload } = getValidatedData<z.output<typeof updateOrderSchema>>(res, ["params", "body"]);
  const orderId = params.id;

  const order = await orderService.updateOrder(actor, orderId, payload);

  res.status(200).json(
    new ApiResponse("Order updated successfully", {
      order,
    })
  );
});

export const updateOrderStatus = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { params, body } = getValidatedData<z.output<typeof updateOrderStatusSchema>>(res, ["params", "body"]);
  const orderId = params.id;
  const { status } = body;

  const order = await orderService.updateOrderStatus(actor, orderId, status);

  res.status(200).json(
    new ApiResponse("Order status updated successfully", {
      order,
    })
  );
});

export const deleteOrder = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { params } = getValidatedData<z.output<typeof orderIdParamSchema>>(res, ["params"]);
  const orderId = params.id;

  await orderService.softDeleteOrder(actor, orderId);

  res.status(200).json(
    new ApiResponse("Order deleted successfully", {
      deleted: true,
    })
  );
});

export const restoreOrder = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { params } = getValidatedData<z.output<typeof orderIdParamSchema>>(res, ["params"]);
  const orderId = params.id;

  const order = await orderService.restoreOrder(actor, orderId);

  res.status(200).json(
    new ApiResponse("Order restored successfully", {
      order,
    })
  );
});
