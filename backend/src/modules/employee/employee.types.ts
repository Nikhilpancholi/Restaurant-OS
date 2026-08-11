import type { RequestAuthenticatedEmployee } from "../auth/auth.types";

export type EmployeeRoleResponse = {
  id: string;
  name: string;
  description: string | null;
};

export type SafeEmployeeResponse = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  role: EmployeeRoleResponse;
};

export type EmployeeListMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type EmployeeListResponse = {
  data: SafeEmployeeResponse[];
  meta: EmployeeListMeta;
};

export type ListEmployeesInput = {
  page: number;
  limit: number;
  search?: string;
  roleId?: string;
  isActive?: boolean;
};

export type CreateEmployeeInput = {
  name: string;
  email: string;
  password: string;
  roleId: string;
  phone?: string | null;
  isActive?: boolean;
};

export type UpdateEmployeeInput = {
  name?: string;
  email?: string;
  roleId?: string;
  phone?: string | null;
};

export type StatusEmployeeInput = {
  isActive: boolean;
};

export type EmployeeActor = RequestAuthenticatedEmployee;
