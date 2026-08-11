import type { Request, Response } from "express";

import { AppError } from "../../shared/errors/AppError";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { ApiResponse } from "../../shared/utils/ApiResponse";

import { DINING_TABLE_MESSAGES, DINING_TABLE_PAGINATION } from "./dining-table.constants";
import { diningTableService } from "./dining-table.service";
import type {
  CreateDiningTableInput,
  ListDiningTablesInput,
  UpdateDiningTableInput,
  UpdateDiningTableStatusInput,
} from "./dining-table.types";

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

const parseListDiningTablesQuery = (
  query: Request["query"]
): ListDiningTablesInput => {
  const pageValue = firstQueryValue(query.page);
  const limitValue = firstQueryValue(query.limit);

  return {
    page: pageValue ? Number(pageValue) : DINING_TABLE_PAGINATION.DEFAULT_PAGE,
    limit: limitValue ? Number(limitValue) : DINING_TABLE_PAGINATION.DEFAULT_LIMIT,
    search: firstQueryValue(query.search)?.trim(),
    status: firstQueryValue(query.status) as ListDiningTablesInput["status"],
    floor: firstQueryValue(query.floor)?.trim(),
  };
};

export const listDiningTables = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const result = await diningTableService.listDiningTables(
    actor,
    parseListDiningTablesQuery(req.query)
  );

  res.status(200).json(new ApiResponse(DINING_TABLE_MESSAGES.listSuccess, result));
});

export const getDiningTableById = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const tableId = firstQueryValue(req.params.id);

  if (!tableId) {
    throw new AppError("Dining table ID is required", 400);
  }

  const table = await diningTableService.getDiningTableById(actor, tableId);

  res.status(200).json(
    new ApiResponse(DINING_TABLE_MESSAGES.getSuccess, {
      table,
    })
  );
});

export const createDiningTable = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const payload = req.body as CreateDiningTableInput;
  const table = await diningTableService.createDiningTable(actor, payload);

  res.status(201).json(
    new ApiResponse(DINING_TABLE_MESSAGES.createSuccess, {
      table,
    })
  );
});

export const updateDiningTable = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const payload = req.body as UpdateDiningTableInput;
  const tableId = firstQueryValue(req.params.id);

  if (!tableId) {
    throw new AppError("Dining table ID is required", 400);
  }

  const table = await diningTableService.updateDiningTable(actor, tableId, payload);

  res.status(200).json(
    new ApiResponse(DINING_TABLE_MESSAGES.updateSuccess, {
      table,
    })
  );
});

export const updateDiningTableStatus = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = getAuthenticatedEmployee(req);
    const payload = req.body as UpdateDiningTableStatusInput;
    const tableId = firstQueryValue(req.params.id);

    if (!tableId) {
      throw new AppError("Dining table ID is required", 400);
    }

    const table = await diningTableService.updateDiningTableStatus(
      actor,
      tableId,
      payload
    );

    res.status(200).json(
      new ApiResponse(DINING_TABLE_MESSAGES.statusSuccess, {
        table,
      })
    );
  }
);

export const deleteDiningTable = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const tableId = firstQueryValue(req.params.id);

  if (!tableId) {
    throw new AppError("Dining table ID is required", 400);
  }

  await diningTableService.deleteDiningTable(actor, tableId);

  res.status(200).json(
    new ApiResponse(DINING_TABLE_MESSAGES.deleteSuccess, {
      deleted: true,
    })
  );
});

export const restoreDiningTable = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const tableId = firstQueryValue(req.params.id);

  if (!tableId) {
    throw new AppError("Dining table ID is required", 400);
  }

  const table = await diningTableService.restoreDiningTable(actor, tableId);

  res.status(200).json(
    new ApiResponse(DINING_TABLE_MESSAGES.restoreSuccess, {
      table,
    })
  );
});
