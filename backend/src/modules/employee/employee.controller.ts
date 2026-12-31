import type { Request, Response } from "express";
import type { z } from "zod";

import { AppError } from "../../shared/errors/AppError";
import { asyncHandler } from "../../shared/utils/asyncHandler";
import { ApiResponse } from "../../shared/utils/ApiResponse";
import { getValidatedData } from "../../middlewares/validate.middleware";

import { EMPLOYEE_MESSAGES } from "./employee.constants";
import { employeeService } from "./employee.service";
import {
  createEmployeeSchema,
  employeeIdParamSchema,
  listEmployeesSchema,
  statusEmployeeSchema,
  updateEmployeeSchema,
} from "./employee.validation";

const getAuthenticatedEmployee = (req: Request) => {
  if (!req.authenticatedEmployee) {
    throw new AppError("Unauthorized", 401);
  }

  return req.authenticatedEmployee;
};

export const listAssignableRoles = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const roles = await employeeService.listAssignableRoles(actor);

  res.status(200).json(new ApiResponse(EMPLOYEE_MESSAGES.assignableRolesSuccess, { roles }));
});

export const listEmployees = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { query } = getValidatedData<z.output<typeof listEmployeesSchema>>(res);
  const result = await employeeService.listEmployees(
    actor,
    query,
  );

  res.status(200).json(new ApiResponse(EMPLOYEE_MESSAGES.listSuccess, result));
});

export const getEmployeeById = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { params } =
    getValidatedData<z.output<typeof employeeIdParamSchema>>(res);
  const employeeId = params.id;

  const employee = await employeeService.getEmployeeById(actor, employeeId);

  res.status(200).json(
    new ApiResponse(EMPLOYEE_MESSAGES.getSuccess, {
      employee,
    })
  );
});

export const createEmployee = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { body: payload } =
    getValidatedData<z.output<typeof createEmployeeSchema>>(res);
  const employee = await employeeService.createEmployee(actor, payload);

  res.status(201).json(
    new ApiResponse(EMPLOYEE_MESSAGES.createSuccess, {
      employee,
    })
  );
});

export const updateEmployee = asyncHandler(async (req: Request, res: Response) => {
  const actor = getAuthenticatedEmployee(req);
  const { params, body: payload } =
    getValidatedData<z.output<typeof updateEmployeeSchema>>(res);
  const employeeId = params.id;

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
    const { params, body } =
      getValidatedData<z.output<typeof statusEmployeeSchema>>(res);
    const employeeId = params.id;
    const { isActive } = body;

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
