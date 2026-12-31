import type { Request, Response } from "express";
import type { z } from "zod";
import { AppError } from "../../shared/errors/AppError";
import { ApiResponse } from "../../shared/utils/ApiResponse";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { getValidatedData } from "../../middlewares/validate.middleware";
import { billingService } from "./billing.service";
import * as v from "./billing.validation";

const actor = (req: Request) => {
  if (!req.authenticatedEmployee) throw new AppError("Unauthorized", 401);
  return req.authenticatedEmployee;
};
export const listDiscounts = asyncHandler(async (req, res) => {
  res.status(200).json(new ApiResponse("Discounts fetched successfully", {
    discounts: await billingService.listDiscounts(actor(req)),
  }));
});
export const listInvoices = asyncHandler(async (req, res) => {
  const { query } = getValidatedData<z.output<typeof v.invoiceListSchema>>(res, ["query"]);
  res.status(200).json(new ApiResponse("Invoices fetched successfully", {
    ...await billingService.listInvoices(actor(req), query),
  }));
});
export const getInvoice = asyncHandler(async (req, res) => {
  const { params } = getValidatedData<z.output<typeof v.invoiceIdSchema>>(res, ["params"]);
  res.status(200).json(new ApiResponse("Invoice fetched successfully", {
    invoice: await billingService.getInvoice(actor(req), params.id),
  }));
});
export const getInvoiceByOrderId = asyncHandler(async (req, res) => {
  const { params } = getValidatedData<z.output<typeof v.invoiceByOrderIdSchema>>(res, ["params"]);
  res.status(200).json(new ApiResponse("Invoice fetched successfully", {
    invoice: await billingService.getInvoiceByOrderId(actor(req), params.orderId),
  }));
});
export const getInvoiceSummary = asyncHandler(async (req, res) => {
  const { params } = getValidatedData<z.output<typeof v.invoiceIdSchema>>(res, ["params"]);
  res.status(200).json(new ApiResponse("Invoice summary fetched successfully", {
    summary: await billingService.getInvoiceSummary(actor(req), params.id),
  }));
});
export const getPaymentHistory = asyncHandler(async (req, res) => {
  const { params } = getValidatedData<z.output<typeof v.invoiceIdSchema>>(res, ["params"]);
  res.status(200).json(new ApiResponse("Payment history fetched successfully", {
    payments: await billingService.getPaymentHistory(actor(req), params.id),
  }));
});
export const createInvoice = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidatedData<z.output<typeof v.createInvoiceSchema>>(res, ["body"]);
  res.status(201).json(new ApiResponse("Invoice created successfully", {
    invoice: await billingService.createInvoice(actor(req), body),
  }));
});
export const updateInvoice = asyncHandler(async (req, res) => {
  const { params, body } = getValidatedData<z.output<typeof v.updateInvoiceSchema>>(res, ["params", "body"]);
  res.status(200).json(new ApiResponse("Invoice updated successfully", {
    invoice: await billingService.updateInvoice(actor(req), params.id, body),
  }));
});
export const recordPayment = asyncHandler(async (req, res) => {
  const { params, body } = getValidatedData<z.output<typeof v.recordPaymentSchema>>(res, ["params", "body"]);
  res.status(201).json(new ApiResponse("Payment recorded successfully", {
    payment: await billingService.recordPayment(actor(req), params.id, body),
  }));
});
export const voidInvoice = asyncHandler(async (req, res) => {
  const { params, body } = getValidatedData<z.output<typeof v.voidInvoiceSchema>>(res, ["params", "body"]);
  res.status(200).json(new ApiResponse("Invoice voided successfully", {
    invoice: await billingService.voidInvoice(actor(req), params.id, body),
  }));
});
export const reissueInvoice = asyncHandler(async (req, res) => {
  const { params, body } = getValidatedData<z.output<typeof v.reissueInvoiceSchema>>(res, ["params", "body"]);
  res.status(201).json(new ApiResponse("Invoice reissued successfully", {
    invoice: await billingService.reissueInvoice(actor(req), params.id, body),
  }));
});
