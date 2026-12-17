import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError";
import { ApiResponse } from "../../shared/utils/ApiResponse";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { billingService } from "./billing.service";
import type { ListInvoicesFilters } from "./billing.types";

const firstQueryValue = (value: unknown): string | undefined => {
  if (Array.isArray(value)) {
    const firstValue = value[0];
    return typeof firstValue === "string" ? firstValue : undefined;
  }
  return typeof value === "string" ? value : undefined;
};

const listFilters = (query: Request["query"]): ListInvoicesFilters => {
  const status = firstQueryValue(query.status);
  const orderType = firstQueryValue(query.orderType);
  const from = firstQueryValue(query.from);
  const to = firstQueryValue(query.to);

  return {
    page: Number(firstQueryValue(query.page) ?? 1),
    limit: Number(firstQueryValue(query.limit) ?? 20),
    status: status as ListInvoicesFilters["status"],
    orderType: orderType as ListInvoicesFilters["orderType"],
    orderId: firstQueryValue(query.orderId),
    invoiceNumber: firstQueryValue(query.invoiceNumber),
    from: from ? new Date(from) : undefined,
    to: to ? new Date(to) : undefined,
  };
};

const actor = (req: Request) => {
  if (!req.authenticatedEmployee) throw new AppError("Unauthorized", 401);
  return req.authenticatedEmployee;
};
const id = (req: Request, key = "id", label = "Invoice ID") => {
  const value = req.params[key];
  if (!value || Array.isArray(value)) throw new AppError(`${label} is required`, 400);
  return value;
};

export const listInvoices = asyncHandler(async (req, res) =>
  res.status(200).json(new ApiResponse("Invoices fetched successfully", {
    ...await billingService.listInvoices(actor(req), listFilters(req.query)),
  }))
);
export const getInvoice = asyncHandler(async (req, res) =>
  res.status(200).json(new ApiResponse("Invoice fetched successfully", {
    invoice: await billingService.getInvoice(actor(req), id(req)),
  }))
);
export const getInvoiceByOrderId = asyncHandler(async (req, res) =>
  res.status(200).json(new ApiResponse("Invoice fetched successfully", {
    invoice: await billingService.getInvoiceByOrderId(actor(req), id(req, "orderId", "Order ID")),
  }))
);
export const getInvoiceSummary = asyncHandler(async (req, res) =>
  res.status(200).json(new ApiResponse("Invoice summary fetched successfully", {
    summary: await billingService.getInvoiceSummary(actor(req), id(req)),
  }))
);
export const getPaymentHistory = asyncHandler(async (req, res) =>
  res.status(200).json(new ApiResponse("Payment history fetched successfully", {
    payments: await billingService.getPaymentHistory(actor(req), id(req)),
  }))
);
export const createInvoice = asyncHandler(async (req: Request, res: Response) =>
  res.status(201).json(new ApiResponse("Invoice created successfully", {
    invoice: await billingService.createInvoice(actor(req), req.body),
  }))
);
export const updateInvoice = asyncHandler(async (req, res) =>
  res.status(200).json(new ApiResponse("Invoice updated successfully", {
    invoice: await billingService.updateInvoice(actor(req), id(req), req.body),
  }))
);
export const recordPayment = asyncHandler(async (req, res) =>
  res.status(201).json(new ApiResponse("Payment recorded successfully", {
    payment: await billingService.recordPayment(actor(req), id(req), req.body),
  }))
);
export const voidInvoice = asyncHandler(async (req, res) =>
  res.status(200).json(new ApiResponse("Invoice voided successfully", {
    invoice: await billingService.voidInvoice(actor(req), id(req), req.body),
  }))
);
