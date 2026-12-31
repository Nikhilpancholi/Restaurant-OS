import type { Request, Response } from "express";
import type { z } from "zod";
import { AppError } from "../../shared/errors/AppError";
import { ApiResponse } from "../../shared/utils/ApiResponse";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { getValidatedData } from "../../middlewares/validate.middleware";
import { INVENTORY_MESSAGES } from "./inventory.constants";
import { inventoryService } from "./inventory.service";
import type { ListInput } from "./inventory.types";
import * as v from "./inventory.validation";

const actor = (req: Request) => { if (!req.authenticatedEmployee) throw new AppError("Unauthorized", 401); return req.authenticatedEmployee; };
const response = (res: Response, status: number, message: string, data: unknown) => res.status(status).json(new ApiResponse(message, data));

const id = <TSchema extends z.ZodType>(res: Response, _schema: TSchema) =>
  getValidatedData<{ params: { id: string } }>(res, ["params"]).params.id;
const listInput = <TSchema extends z.ZodType>(res: Response, _schema: TSchema) =>
  getValidatedData<{ query: ListInput }>(res, ["query"]).query;
type ValidatedBody<TOutput> =
  TOutput extends { body: infer TBody } ? TBody : never;

const body = <TSchema extends z.ZodType>(
  res: Response,
  _schema: TSchema,
) =>
  getValidatedData<{ body: ValidatedBody<z.output<TSchema>> }>(
    res,
    ["body"],
  ).body;

export const listUnits = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listUnits(actor(req), listInput(res, v.unitListSchema))));
export const getUnit = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.fetched, { unit: await inventoryService.getUnit(actor(req), id(res, v.unitIdSchema)) }));
export const createUnit = asyncHandler(async (req, res) => response(res, 201, INVENTORY_MESSAGES.created, { unit: await inventoryService.createUnit(actor(req), body(res, v.createUnitSchema)) }));
export const updateUnit = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.updated, { unit: await inventoryService.updateUnit(actor(req), id(res, v.updateUnitSchema), body(res, v.updateUnitSchema)) }));
export const deleteUnit = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.deleted, await inventoryService.deleteUnit(actor(req), id(res, v.unitIdSchema))));

export const listIngredients = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listIngredients(actor(req), listInput(res, v.ingredientListSchema))));
export const listDeletedIngredients = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listDeletedIngredients(actor(req), listInput(res, v.deletedIngredientListSchema))));
export const getIngredient = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.fetched, { ingredient: await inventoryService.getIngredient(actor(req), id(res, v.ingredientIdSchema)) }));
export const createIngredient = asyncHandler(async (req, res) => response(res, 201, INVENTORY_MESSAGES.created, { ingredient: await inventoryService.createIngredient(actor(req), body(res, v.createIngredientSchema)) }));
export const updateIngredient = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.updated, { ingredient: await inventoryService.updateIngredient(actor(req), id(res, v.updateIngredientSchema), body(res, v.updateIngredientSchema)) }));
export const deleteIngredient = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.deleted, await inventoryService.deleteIngredient(actor(req), id(res, v.ingredientIdSchema))));
export const restoreIngredient = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.restored, { ingredient: await inventoryService.restoreIngredient(actor(req), id(res, v.ingredientIdSchema)) }));

export const listSuppliers = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listSuppliers(actor(req), listInput(res, v.supplierListSchema))));
export const listDeletedSuppliers = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listDeletedSuppliers(actor(req), listInput(res, v.deletedSupplierListSchema))));
export const getSupplier = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.fetched, { supplier: await inventoryService.getSupplier(actor(req), id(res, v.supplierIdSchema)) }));
export const createSupplier = asyncHandler(async (req, res) => response(res, 201, INVENTORY_MESSAGES.created, { supplier: await inventoryService.createSupplier(actor(req), body(res, v.createSupplierSchema)) }));
export const updateSupplier = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.updated, { supplier: await inventoryService.updateSupplier(actor(req), id(res, v.updateSupplierSchema), body(res, v.updateSupplierSchema)) }));
export const deleteSupplier = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.deleted, await inventoryService.deleteSupplier(actor(req), id(res, v.supplierIdSchema))));
export const restoreSupplier = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.restored, { supplier: await inventoryService.restoreSupplier(actor(req), id(res, v.supplierIdSchema)) }));

export const listRecipes = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listRecipes(actor(req), listInput(res, v.recipeListSchema))));
export const listDeletedRecipes = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listDeletedRecipes(actor(req), listInput(res, v.deletedRecipeListSchema))));
export const getRecipe = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.fetched, { recipe: await inventoryService.getRecipe(actor(req), id(res, v.recipeIdSchema)) }));
export const createRecipe = asyncHandler(async (req, res) => response(res, 201, INVENTORY_MESSAGES.created, { recipe: await inventoryService.createRecipe(actor(req), body(res, v.createRecipeSchema)) }));
export const updateRecipe = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.updated, { recipe: await inventoryService.updateRecipe(actor(req), id(res, v.updateRecipeSchema), body(res, v.updateRecipeSchema)) }));
export const deleteRecipe = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.deleted, { recipe: await inventoryService.deleteRecipe(actor(req), id(res, v.recipeIdSchema)) }));
export const restoreRecipe = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.restored, { recipe: await inventoryService.restoreRecipe(actor(req), id(res, v.recipeIdSchema)) }));

export const listStock = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listStock(actor(req), listInput(res, v.stockListSchema))));
export const getStock = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.fetched, { stock: await inventoryService.getStock(actor(req), id(res, v.ingredientIdSchema)) }));
export const listTransactions = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listTransactions(actor(req), listInput(res, v.transactionListSchema))));
export const adjustStock = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.stockAdjusted, await inventoryService.mutateStock(actor(req), id(res, v.stockMutationSchema), body(res, v.stockMutationSchema), "ADJUSTMENT", "ADJUSTMENT")));
export const recordWastage = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.stockWasted, await inventoryService.mutateStock(actor(req), id(res, v.wastageSchema), body(res, v.wastageSchema), "WASTAGE", "WASTAGE")));
export const recordUsage = asyncHandler(async (req, res) => response(res, 200, "Stock usage recorded successfully", await inventoryService.mutateStock(actor(req), id(res, v.usageSchema), body(res, v.usageSchema), "USAGE", "ORDER")));

export const listPurchaseOrders = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.listed, await inventoryService.listPurchaseOrders(actor(req), listInput(res, v.purchaseListSchema))));
export const getPurchaseOrder = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.fetched, { purchaseOrder: await inventoryService.getPurchaseOrder(actor(req), id(res, v.purchaseIdSchema)) }));
export const createPurchaseOrder = asyncHandler(async (req, res) => response(res, 201, INVENTORY_MESSAGES.created, { purchaseOrder: await inventoryService.createPurchaseOrder(actor(req), body(res, v.createPurchaseSchema)) }));
export const updatePurchaseOrder = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.updated, { purchaseOrder: await inventoryService.updatePurchaseOrder(actor(req), id(res, v.updatePurchaseSchema), body(res, v.updatePurchaseSchema)) }));
export const changePurchaseStatus = asyncHandler(async (req, res) => { const validatedBody = body(res, v.purchaseStatusSchema); response(res, 200, validatedBody.status === "RECEIVED" ? INVENTORY_MESSAGES.purchaseReceived : INVENTORY_MESSAGES.updated, { purchaseOrder: await inventoryService.changePurchaseStatus(actor(req), id(res, v.purchaseStatusSchema), validatedBody.status) }); });
export const receivePurchaseOrder = asyncHandler(async (req, res) => response(res, 200, INVENTORY_MESSAGES.purchaseReceived, { purchaseOrder: await inventoryService.receivePurchaseOrder(actor(req), id(res, v.receivePurchaseSchema)) }));
