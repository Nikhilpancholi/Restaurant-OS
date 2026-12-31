import bcrypt from "bcrypt";

import { env } from "../../config";
import { prisma } from "../../config/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { Prisma } from "../../generated/prisma/client";

import { EMPLOYEE_MESSAGES, EMPLOYEE_ROLES, EMPLOYEE_PAGINATION } from "./employee.constants";
import { employeeRepository, type EmployeeRecord } from "./employee.repository";
import type {
  CreateEmployeeInput,
  EmployeeActor,
  EmployeeListMeta,
  EmployeeListResponse,
  EmployeeRoleResponse,
  ListEmployeesInput,
  SafeEmployeeResponse,
  UpdateEmployeeInput,
} from "./employee.types";

const toSafeEmployee = (employee: EmployeeRecord): SafeEmployeeResponse => ({
  id: employee.id,
  name: employee.name,
  email: employee.email,
  phone: employee.phone,
  isActive: employee.isActive,
  createdAt: employee.createdAt,
  updatedAt: employee.updatedAt,
  role: {
    id: employee.role.id,
    name: employee.role.name,
    description: employee.role.description ?? null,
  },
});

const normalizeEmail = (email: string) => email.trim().toLowerCase();

const isPrivilegedRole = (roleName: string) =>
  roleName === EMPLOYEE_ROLES.ADMIN || roleName === EMPLOYEE_ROLES.MANAGER;

const canManageTargetEmployee = (
  actor: EmployeeActor,
  targetRoleName: string
) => {
  if (actor.role.name === EMPLOYEE_ROLES.ADMIN) {
    return;
  }

  if (actor.role.name === EMPLOYEE_ROLES.MANAGER && targetRoleName !== EMPLOYEE_ROLES.ADMIN) {
    return;
  }

  throw new AppError("Forbidden", 403);
};

const ensureManagementAccess = (actor: EmployeeActor) => {
  if (!isPrivilegedRole(actor.role.name)) {
    throw new AppError("Forbidden", 403);
  }
};

const translatePrismaConflict = (error: unknown): never => {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  ) {
    throw new AppError("Employee email already exists", 409);
  }

  throw error;
};

const buildEmployeeWhere = (filters: ListEmployeesInput) => {
  const where: Prisma.EmployeeWhereInput = {};

  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search } },
      { email: { contains: filters.search } },
      { phone: { contains: filters.search } },
    ];
  }

  if (filters.roleId) {
    where.roleId = filters.roleId;
  }

  if (filters.isActive !== undefined) {
    where.isActive = filters.isActive;
  }

  return where;
};

const ensureUniqueEmail = async (
  email: string,
  excludedEmployeeId?: string
) => {
  const existingEmployee = await employeeRepository.findEmployeeByEmail(prisma, email);

  if (existingEmployee && existingEmployee.id !== excludedEmployeeId) {
    throw new AppError("Employee email already exists", 409);
  }
};

const canAssignRole = (actor: EmployeeActor, roleName: string) =>
  actor.role.name === EMPLOYEE_ROLES.ADMIN ||
  (actor.role.name === EMPLOYEE_ROLES.MANAGER && roleName !== EMPLOYEE_ROLES.ADMIN);

const ensureAssignableRole = async (actor: EmployeeActor, roleId: string) => {
  const role = await employeeRepository.findRoleById(prisma, roleId);

  if (!role) {
    throw new AppError("Role not found", 404);
  }

  if (!canAssignRole(actor, role.name)) {
    throw new AppError("Forbidden", 403);
  }

  return role;
};

export const employeeService = {
  async listAssignableRoles(actor: EmployeeActor): Promise<EmployeeRoleResponse[]> {
    ensureManagementAccess(actor);

    const roles = await employeeRepository.findRoles(prisma);
    return roles.filter((role) => canAssignRole(actor, role.name));
  },

  async listEmployees(
    actor: EmployeeActor,
    filters: ListEmployeesInput
  ): Promise<EmployeeListResponse> {
    ensureManagementAccess(actor);

    const page = filters.page;
    const limit = Math.min(filters.limit, EMPLOYEE_PAGINATION.MAX_LIMIT);
    const skip = (page - 1) * limit;
    const where = buildEmployeeWhere({
      ...filters,
      limit,
    });

    const [total, employees] = await prisma.$transaction([
      employeeRepository.countEmployees(prisma, where),
      employeeRepository.findEmployees(prisma, {
        where,
        skip,
        take: limit,
      }),
    ]);

    return {
      data: employees.map(toSafeEmployee),
      meta: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  },

  async getEmployeeById(
    actor: EmployeeActor,
    id: string
  ): Promise<SafeEmployeeResponse> {
    ensureManagementAccess(actor);

    const employee = await employeeRepository.findEmployeeById(prisma, id);

    if (!employee) {
      throw new AppError("Employee not found", 404);
    }

    return toSafeEmployee(employee);
  },

  async createEmployee(
    actor: EmployeeActor,
    input: CreateEmployeeInput
  ): Promise<SafeEmployeeResponse> {
    ensureManagementAccess(actor);

    const role = await ensureAssignableRole(actor, input.roleId);

    await ensureUniqueEmail(normalizeEmail(input.email));

    const hashedPassword = await bcrypt.hash(input.password, env.BCRYPT_SALT_ROUNDS);

    try {
      const employee = await employeeRepository.createEmployee(prisma, {
        name: input.name.trim(),
        email: normalizeEmail(input.email),
        password: hashedPassword,
        roleId: role.id,
        phone: input.phone ?? null,
        isActive: input.isActive,
      });

      return toSafeEmployee(employee);
    } catch (error) {
      throw translatePrismaConflict(error);
    }
  },

  async updateEmployee(
    actor: EmployeeActor,
    id: string,
    input: UpdateEmployeeInput
  ): Promise<SafeEmployeeResponse> {
    ensureManagementAccess(actor);

    const employee = await employeeRepository.findEmployeeById(prisma, id);

    if (!employee) {
      throw new AppError("Employee not found", 404);
    }

    canManageTargetEmployee(actor, employee.role.name);

    if (actor.id === employee.id && input.roleId && input.roleId !== employee.role.id) {
      throw new AppError("Forbidden", 403);
    }

    const updateData: {
      name?: string;
      email?: string;
      roleId?: string;
      phone?: string | null;
    } = {};

    if (input.name !== undefined) {
      updateData.name = input.name.trim();
    }

    if (input.email !== undefined) {
      const normalizedEmail = normalizeEmail(input.email);
      await ensureUniqueEmail(normalizedEmail, employee.id);
      updateData.email = normalizedEmail;
    }

    if (input.roleId !== undefined) {
      const nextRole = await ensureAssignableRole(actor, input.roleId);
      updateData.roleId = nextRole.id;
    }

    if (input.phone !== undefined) {
      updateData.phone = input.phone;
    }

    try {
      const updatedEmployee = await employeeRepository.updateEmployee(
        prisma,
        employee.id,
        updateData
      );

      return toSafeEmployee(updatedEmployee);
    } catch (error) {
      throw translatePrismaConflict(error);
    }
  },

  async updateEmployeeStatus(
    actor: EmployeeActor,
    id: string,
    isActive: boolean
  ): Promise<SafeEmployeeResponse> {
    ensureManagementAccess(actor);

    const employee = await employeeRepository.findEmployeeById(prisma, id);

    if (!employee) {
      throw new AppError("Employee not found", 404);
    }

    if (actor.id === employee.id) {
      throw new AppError("Forbidden", 403);
    }

    canManageTargetEmployee(actor, employee.role.name);

    const updatedEmployee = await employeeRepository.updateEmployeeStatus(
      prisma,
      employee.id,
      isActive
    );

    return toSafeEmployee(updatedEmployee);
  },
};
