import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError";
import { ApiResponse } from "../../shared/utils/ApiResponse";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { INVENTORY_MESSAGES } from "./inventory.constants";
import { inventoryService } from "./inventory.service";

const actor = (req: Request) => { if (!req.authenticatedEmployee) throw new AppError("Unauthorized", 401); return req.authenticatedEmployee; };
const id = (req: Request) => { const value = req.params.id; if (!value || Array.isArray(value)) throw new AppError("ID is required", 400); return value; };
const listInput = (req: Request) => ({ ...(req.query as Record<string, unknown>), page: Number(req.query.page ?? 1), limit: Number(req.query.limit ?? 20) }) as any;
const response = (res: Response, status: number, message: string, data: unknown) => res.status(status).json(new ApiResponse(message, data));

export const listUnits = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listUnits(actor(req), listInput(req))));
export const getUnit = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.fetched, { unit: await inventoryService.getUnit(actor(req), id(req)) }));
export const createUnit = asyncHandler(async (req, res) => response(res, 201, INVENTORY_MESSAGES.created, { unit: await inventoryService.createUnit(actor(req), req.body) }));
export const updateUnit = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.updated, { unit: await inventoryService.updateUnit(actor(req), id(req), req.body) }));
export const deleteUnit = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.deleted, await inventoryService.deleteUnit(actor(req), id(req))));

export const listIngredients = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listIngredients(actor(req), listInput(req))));
export const getIngredient = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.fetched, { ingredient: await inventoryService.getIngredient(actor(req), id(req)) }));
export const createIngredient = asyncHandler(async (req, res) => response(res, 201, INVENTORY_MESSAGES.created, { ingredient: await inventoryService.createIngredient(actor(req), req.body) }));
export const updateIngredient = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.updated, { ingredient: await inventoryService.updateIngredient(actor(req), id(req), req.body) }));
export const deleteIngredient = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.deleted, await inventoryService.deleteIngredient(actor(req), id(req))));
export const restoreIngredient = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.restored, { ingredient: await inventoryService.restoreIngredient(actor(req), id(req)) }));

export const listSuppliers = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listSuppliers(actor(req), listInput(req))));
export const getSupplier = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.fetched, { supplier: await inventoryService.getSupplier(actor(req), id(req)) }));
export const createSupplier = asyncHandler(async (req, res) => response(res, 201, INVENTORY_MESSAGES.created, { supplier: await inventoryService.createSupplier(actor(req), req.body) }));
export const updateSupplier = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.updated, { supplier: await inventoryService.updateSupplier(actor(req), id(req), req.body) }));
export const deleteSupplier = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.deleted, await inventoryService.deleteSupplier(actor(req), id(req))));
export const restoreSupplier = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.restored, { supplier: await inventoryService.restoreSupplier(actor(req), id(req)) }));

export const listRecipes = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listRecipes(actor(req), listInput(req))));
export const getRecipe = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.fetched, { recipe: await inventoryService.getRecipe(actor(req), id(req)) }));
export const createRecipe = asyncHandler(async (req, res) => response(res, 201, INVENTORY_MESSAGES.created, { recipe: await inventoryService.createRecipe(actor(req), req.body) }));
export const updateRecipe = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.updated, { recipe: await inventoryService.updateRecipe(actor(req), id(req), req.body) }));
export const deleteRecipe = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.deleted, { recipe: await inventoryService.deleteRecipe(actor(req), id(req)) }));

export const listStock = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listStock(actor(req), listInput(req))));
export const getStock = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.fetched, { stock: await inventoryService.getStock(actor(req), id(req)) }));
export const listTransactions = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listTransactions(actor(req), listInput(req))));
export const adjustStock = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.stockAdjusted, await inventoryService.mutateStock(actor(req), id(req), req.body, "ADJUSTMENT", "ADJUSTMENT")));
export const recordWastage = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.stockWasted, await inventoryService.mutateStock(actor(req), id(req), req.body, "WASTAGE", "WASTAGE")));
export const recordUsage = asyncHandler(async (req, res) => response(res, 200, "Stock usage recorded successfully", await inventoryService.mutateStock(actor(req), id(req), req.body, "USAGE", "ORDER")));

export const listPurchaseOrders = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listPurchaseOrders(actor(req), listInput(req))));
export const getPurchaseOrder = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.fetched, { purchaseOrder: await inventoryService.getPurchaseOrder(actor(req), id(req)) }));
export const createPurchaseOrder = asyncHandler(async (req, res) => response(res, 201, INVENTORY_MESSAGES.created, { purchaseOrder: await inventoryService.createPurchaseOrder(actor(req), req.body) }));
export const updatePurchaseOrder = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.updated, { purchaseOrder: await inventoryService.updatePurchaseOrder(actor(req), id(req), req.body) }));
export const changePurchaseStatus = asyncHandler(async (req, res) => response(res, 200, req.body.status === "RECEIVED" ? INVENTORY_MESSAGES.purchaseReceived : INVENTORY_MESSAGES.updated, { purchaseOrder: await inventoryService.changePurchaseStatus(actor(req), id(req), req.body.status) }));
export const receivePurchaseOrder = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.purchaseReceived, { purchaseOrder: await inventoryService.receivePurchaseOrder(actor(req), id(req)) }));
