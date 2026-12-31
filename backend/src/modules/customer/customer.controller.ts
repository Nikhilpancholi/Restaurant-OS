import type { Request, Response } from "express";
import type { z } from "zod";

import { AppError } from "../../shared/errors/AppError";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { ApiResponse } from "../../shared/utils/ApiResponse";
import { getValidatedData } from "../../middlewares/validate.middleware";

import { CUSTOMER_MESSAGES } from "./customer.constants";
import { customerService } from "./customer.service";
import {
  createCustomerSchema,
  customerIdParamSchema,
  deletedCustomersSchema,
  listCustomersSchema,
  updateCustomerSchema,
} from "./customer.validation";

const getAuthenticatedEmployee = (req: Request) => {
  if (!req.authenticatedEmployee) {
    throw new AppError("Unauthorized", 401);
  }

  return req.authenticatedEmployee;
};

export const listCustomers = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { query } = getValidatedData<z.output<typeof listCustomersSchema>>(res);
  const result = await customerService.listCustomers(
    actor,
    query,
  );

  res.status(200).json(new ApiResponse(CUSTOMER_MESSAGES.listSuccess, result));
});

export const listDeletedCustomers = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { query } = getValidatedData<z.output<typeof deletedCustomersSchema>>(res);
  const result = await customerService.listDeletedCustomers(actor, query);
  res.status(200).json(new ApiResponse(CUSTOMER_MESSAGES.listSuccess, result));
});

export const getCustomerById = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { params } =
    getValidatedData<z.output<typeof customerIdParamSchema>>(res);
  const customerId = params.id;

  const customer = await customerService.getCustomerById(actor, customerId);

  res.status(200).json(
    new ApiResponse(CUSTOMER_MESSAGES.getSuccess, {
      customer,
    })
  );
});

export const createCustomer = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { body: payload } =
    getValidatedData<z.output<typeof createCustomerSchema>>(res);
  const customer = await customerService.createCustomer(actor, payload);

  res.status(201).json(
    new ApiResponse(CUSTOMER_MESSAGES.createSuccess, {
      customer,
    })
  );
});

export const updateCustomer = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { params, body: payload } =
    getValidatedData<z.output<typeof updateCustomerSchema>>(res);
  const customerId = params.id;

  const customer = await customerService.updateCustomer(actor, customerId, payload);

  res.status(200).json(
    new ApiResponse(CUSTOMER_MESSAGES.updateSuccess, {
      customer,
    })
  );
});

export const deleteCustomer = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { params } =
    getValidatedData<z.output<typeof customerIdParamSchema>>(res);
  const customerId = params.id;

  await customerService.deleteCustomer(actor, customerId);

  res.status(200).json(
    new ApiResponse(CUSTOMER_MESSAGES.deleteSuccess, {
      deleted: true,
    })
  );
});

export const restoreCustomer = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { params } =
    getValidatedData<z.output<typeof customerIdParamSchema>>(res);
  const customerId = params.id;

  const customer = await customerService.restoreCustomer(actor, customerId);

  res.status(200).json(
    new ApiResponse(CUSTOMER_MESSAGES.restoreSuccess, {
      customer,
    })
  );
});
