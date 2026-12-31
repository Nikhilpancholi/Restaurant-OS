import type { NextFunction, Request, RequestHandler, Response } from "express";
import { Router } from "express";

import { AppError } from "../../shared/errors/AppError";
import { validate } from "../../middlewares/validate.middleware";
import { requireAuth } from "../../middlewares/auth.middleware";

import { EMPLOYEE_ROLES } from "./employee.constants";
import {
  createEmployee,
  getEmployeeById,
  listAssignableRoles,
  listEmployees,
  updateEmployee,
  updateEmployeeStatus,
} from "./employee.controller";
import {
  createEmployeeSchema,
  employeeIdParamSchema,
  listEmployeesSchema,
  statusEmployeeSchema,
  updateEmployeeSchema,
} from "./employee.validation";

const router = Router();

const requireEmployeeManagementAccess: RequestHandler = (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  const roleName = req.authenticatedEmployee?.role.name;

  if (
    roleName !== EMPLOYEE_ROLES.ADMIN &&
    roleName !== EMPLOYEE_ROLES.MANAGER
  ) {
    return next(new AppError("Forbidden", 403));
  }

  return next();
};

router.use(requireAuth, requireEmployeeManagementAccess);

router.get("/", validate(listEmployeesSchema), listEmployees);
router.get("/assignable-roles", listAssignableRoles);
router.get("/:id", validate(employeeIdParamSchema), getEmployeeById);
router.post("/", validate(createEmployeeSchema), createEmployee);
router.patch("/:id", validate(updateEmployeeSchema), updateEmployee);
router.patch("/:id/status", validate(statusEmployeeSchema), updateEmployeeStatus);

export default router;
