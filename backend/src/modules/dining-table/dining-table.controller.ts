import type { Request, Response } from "express";
import type { z } from "zod";

import { AppError } from "../../shared/errors/AppError";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { ApiResponse } from "../../shared/utils/ApiResponse";
import { getValidatedData } from "../../middlewares/validate.middleware";

import { DINING_TABLE_MESSAGES } from "./dining-table.constants";
import { diningTableService } from "./dining-table.service";
import {
  createDiningTableSchema,
  diningTableIdParamSchema,
  listDiningTablesSchema,
  updateDiningTableSchema,
  updateDiningTableStatusSchema,
} from "./dining-table.validation";

const getAuthenticatedEmployee = (req: Request) => {
  if (!req.authenticatedEmployee) {
    throw new AppError("Unauthorized", 401);
  }

  return req.authenticatedEmployee;
};

export const listDiningTables = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { query } =
    getValidatedData<z.output<typeof listDiningTablesSchema>>(res);
  const result = await diningTableService.listDiningTables(
    actor,
    query,
  );

  res.status(200).json(new ApiResponse(DINING_TABLE_MESSAGES.listSuccess, result));
});

export const listDeletedDiningTables = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { query } = getValidatedData<z.output<typeof listDiningTablesSchema>>(res);
  const result = await diningTableService.listDeletedDiningTables(actor, query);
  res.status(200).json(new ApiResponse(DINING_TABLE_MESSAGES.listSuccess, result));
});

export const getDiningTableById = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { params } =
    getValidatedData<z.output<typeof diningTableIdParamSchema>>(res);
  const tableId = params.id;

  const table = await diningTableService.getDiningTableById(actor, tableId);

  res.status(200).json(
    new ApiResponse(DINING_TABLE_MESSAGES.getSuccess, {
      table,
    })
  );
});

export const createDiningTable = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { body: payload } =
    getValidatedData<z.output<typeof createDiningTableSchema>>(res);
  const table = await diningTableService.createDiningTable(actor, payload);

  res.status(201).json(
    new ApiResponse(DINING_TABLE_MESSAGES.createSuccess, {
      table,
    })
  );
});

export const updateDiningTable = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { params, body: payload } =
    getValidatedData<z.output<typeof updateDiningTableSchema>>(res);
  const tableId = params.id;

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
    const { params, body: payload } =
      getValidatedData<z.output<typeof updateDiningTableStatusSchema>>(res);
    const tableId = params.id;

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
  const { params } =
    getValidatedData<z.output<typeof diningTableIdParamSchema>>(res);
  const tableId = params.id;

  await diningTableService.deleteDiningTable(actor, tableId);

  res.status(200).json(
    new ApiResponse(DINING_TABLE_MESSAGES.deleteSuccess, {
      deleted: true,
    })
  );
});

export const restoreDiningTable = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { params } =
    getValidatedData<z.output<typeof diningTableIdParamSchema>>(res);
  const tableId = params.id;

  const table = await diningTableService.restoreDiningTable(actor, tableId);

  res.status(200).json(
    new ApiResponse(DINING_TABLE_MESSAGES.restoreSuccess, {
      table,
    })
  );
});
