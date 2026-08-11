import type { Request, Response } from "express";

import { AppError } from "../../shared/errors/AppError";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { ApiResponse } from "../../shared/utils/ApiResponse";

import { CUSTOMER_MESSAGES, CUSTOMER_PAGINATION } from "./customer.constants";
import { customerService } from "./customer.service";
import type {
  CreateCustomerInput,
  ListCustomersInput,
  UpdateCustomerInput,
} from "./customer.types";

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

const parseListCustomersQuery = (query: Request["query"]): ListCustomersInput => {
  const pageValue = firstQueryValue(query.page);
  const limitValue = firstQueryValue(query.limit);

  return {
    page: pageValue ? Number(pageValue) : CUSTOMER_PAGINATION.DEFAULT_PAGE,
    limit: limitValue ? Number(limitValue) : CUSTOMER_PAGINATION.DEFAULT_LIMIT,
    search: firstQueryValue(query.search)?.trim(),
  };
};

export const listCustomers = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const result = await customerService.listCustomers(
    actor,
    parseListCustomersQuery(req.query)
  );

  res.status(200).json(new ApiResponse(CUSTOMER_MESSAGES.listSuccess, result));
});

export const getCustomerById = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const customerId = firstQueryValue(req.params.id);

  if (!customerId) {
    throw new AppError("Customer ID is required", 400);
  }

  const customer = await customerService.getCustomerById(actor, customerId);

  res.status(200).json(
    new ApiResponse(CUSTOMER_MESSAGES.getSuccess, {
      customer,
    })
  );
});

export const createCustomer = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const payload = req.body as CreateCustomerInput;
  const customer = await customerService.createCustomer(actor, payload);

  res.status(201).json(
    new ApiResponse(CUSTOMER_MESSAGES.createSuccess, {
      customer,
    })
  );
});

export const updateCustomer = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const payload = req.body as UpdateCustomerInput;
  const customerId = firstQueryValue(req.params.id);

  if (!customerId) {
    throw new AppError("Customer ID is required", 400);
  }

  const customer = await customerService.updateCustomer(actor, customerId, payload);

  res.status(200).json(
    new ApiResponse(CUSTOMER_MESSAGES.updateSuccess, {
      customer,
    })
  );
});

export const deleteCustomer = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const customerId = firstQueryValue(req.params.id);

  if (!customerId) {
    throw new AppError("Customer ID is required", 400);
  }

  await customerService.deleteCustomer(actor, customerId);

  res.status(200).json(
    new ApiResponse(CUSTOMER_MESSAGES.deleteSuccess, {
      deleted: true,
    })
  );
});

export const restoreCustomer = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const customerId = firstQueryValue(req.params.id);

  if (!customerId) {
    throw new AppError("Customer ID is required", 400);
  }

  const customer = await customerService.restoreCustomer(actor, customerId);

  res.status(200).json(
    new ApiResponse(CUSTOMER_MESSAGES.restoreSuccess, {
      customer,
    })
  );
});
