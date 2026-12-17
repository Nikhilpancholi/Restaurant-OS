import type { Request, Response } from "express";

import { AppError } from "../../shared/errors/AppError";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { ApiResponse } from "../../shared/utils/ApiResponse";

import { orderService } from "./order.service";
import type {
  CreateOrderInput,
  OrderStatus,
  OrderType,
  UpdateOrderInput,
} from "./order.types";

const getAuthenticatedEmployee = (req: Request) => {
  if (!req.authenticatedEmployee) {
    throw new AppError("Unauthorized", 401);
  }

  return req.authenticatedEmployee;
};

const firstQueryValue = (value: unknown): string | undefined => {
  if (Array.isArray(value)) {
    const firstValue = value[0];

    return typeof firstValue === "string" ? firstValue : undefined;
  }

  return typeof value === "string" ? value : undefined;
};

const parseListOrdersQuery = (query: Request["query"]) => {
  const pageValue = firstQueryValue(query.page);
  const limitValue = firstQueryValue(query.limit);
  const statusValue = firstQueryValue(query.status);
  const orderTypeValue = firstQueryValue(query.orderType);

  return {
    page: pageValue ? Number(pageValue) : undefined,
    limit: limitValue ? Number(limitValue) : undefined,
    status: statusValue as OrderStatus | undefined,
    orderType: orderTypeValue as OrderType | undefined,
    tableId: firstQueryValue(query.tableId)?.trim(),
    customerId: firstQueryValue(query.customerId)?.trim(),
    employeeId: firstQueryValue(query.employeeId)?.trim(),
  };
};

const parseIdParam = (value: unknown, message: string) => {
  if (Array.isArray(value)) {
    const firstValue = value[0];

    if (typeof firstValue !== "string" || firstValue.trim() === "") {
      throw new AppError(message, 400);
    }

    return firstValue;
  }

  if (typeof value !== "string" || value.trim() === "") {
    throw new AppError(message, 400);
  }

  return value;
};

export const listOrders = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const result = await orderService.listOrders(actor, parseListOrdersQuery(req.query));

  res.status(200).json(new ApiResponse("Orders fetched successfully", result));
});

export const getOrderById = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const orderId = parseIdParam(req.params.id, "Order ID is required");

  const order = await orderService.getOrderById(actor, orderId);

  res.status(200).json(
    new ApiResponse("Order fetched successfully", {
      order,
    })
  );
});

export const createOrder = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const payload = req.body as CreateOrderInput;

  const order = await orderService.createOrder(actor, payload);

  res.status(201).json(
    new ApiResponse("Order created successfully", {
      order,
    })
  );
});

export const updateOrder = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const payload = req.body as UpdateOrderInput;
  const orderId = parseIdParam(req.params.id, "Order ID is required");

  const order = await orderService.updateOrder(actor, orderId, payload);

  res.status(200).json(
    new ApiResponse("Order updated successfully", {
      order,
    })
  );
});

export const updateOrderStatus = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const orderId = parseIdParam(req.params.id, "Order ID is required");

  const { status } = req.body as {
    status: OrderStatus;
  };

  const order = await orderService.updateOrderStatus(actor, orderId, status);

  res.status(200).json(
    new ApiResponse("Order status updated successfully", {
      order,
    })
  );
});

export const deleteOrder = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const orderId = parseIdParam(req.params.id, "Order ID is required");

  await orderService.softDeleteOrder(actor, orderId);

  res.status(200).json(
    new ApiResponse("Order deleted successfully", {
      deleted: true,
    })
  );
});

export const restoreOrder = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const orderId = parseIdParam(req.params.id, "Order ID is required");

  const order = await orderService.restoreOrder(actor, orderId);

  res.status(200).json(
    new ApiResponse("Order restored successfully", {
      order,
    })
  );
});
