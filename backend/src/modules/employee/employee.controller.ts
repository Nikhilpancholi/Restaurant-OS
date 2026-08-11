import type { Request, Response } from "express";

import { AppError } from "../../shared/errors/AppError";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { ApiResponse } from "../../shared/utils/ApiResponse";

import { EMPLOYEE_MESSAGES, EMPLOYEE_PAGINATION } from "./employee.constants";
import { employeeService } from "./employee.service";
import type {
  CreateEmployeeInput,
  ListEmployeesInput,
  UpdateEmployeeInput,
} from "./employee.types";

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

const parseBooleanQuery = (value: unknown): boolean | undefined => {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();

    if (normalized === "true" || normalized === "1") {
      return true;
    }

    if (normalized === "false" || normalized === "0") {
      return false;
    }
  }

  return undefined;
};

const parseListEmployeesQuery = (query: Request["query"]): ListEmployeesInput => {
  const pageValue = firstQueryValue(query.page);
  const limitValue = firstQueryValue(query.limit);

  return {
    page: pageValue ? Number(pageValue) : EMPLOYEE_PAGINATION.DEFAULT_PAGE,
    limit: limitValue ? Number(limitValue) : EMPLOYEE_PAGINATION.DEFAULT_LIMIT,
    search: firstQueryValue(query.search)?.trim(),
    roleId: firstQueryValue(query.roleId)?.trim(),
    isActive: parseBooleanQuery(query.isActive),
  };
};

export const listEmployees = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const result = await employeeService.listEmployees(
    actor,
    parseListEmployeesQuery(req.query)
  );

  res.status(200).json(new ApiResponse(EMPLOYEE_MESSAGES.listSuccess, result));
});

export const getEmployeeById = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const employeeId = firstQueryValue(req.params.id);

  if (!employeeId) {
    throw new AppError("Employee ID is required", 400);
  }

  const employee = await employeeService.getEmployeeById(actor, employeeId);

  res.status(200).json(
    new ApiResponse(EMPLOYEE_MESSAGES.getSuccess, {
      employee,
    })
  );
});

export const createEmployee = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const payload = req.body as CreateEmployeeInput;
  const employee = await employeeService.createEmployee(actor, payload);

  res.status(201).json(
    new ApiResponse(EMPLOYEE_MESSAGES.createSuccess, {
      employee,
    })
  );
});

export const updateEmployee = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const payload = req.body as UpdateEmployeeInput;
  const employeeId = firstQueryValue(req.params.id);

  if (!employeeId) {
    throw new AppError("Employee ID is required", 400);
  }

  const employee = await employeeService.updateEmployee(actor, employeeId, payload);

  res.status(200).json(
    new ApiResponse(EMPLOYEE_MESSAGES.updateSuccess, {
      employee,
    })
  );
});

export const updateEmployeeStatus = asyncHandler(
  async (req: Request, res: Response) => {
    const actor = getAuthenticatedEmployee(req);
    const employeeId = firstQueryValue(req.params.id);

    if (!employeeId) {
      throw new AppError("Employee ID is required", 400);
    }

    const { isActive } = req.body as {
      isActive: boolean;
    };

    const employee = await employeeService.updateEmployeeStatus(
      actor,
      employeeId,
      isActive
    );

    res.status(200).json(
      new ApiResponse(EMPLOYEE_MESSAGES.statusSuccess, {
        employee,
      })
    );
  }
);
