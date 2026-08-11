import type { RequestAuthenticatedEmployee } from "../auth/auth.types";

export type SafeCustomerResponse = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  loyaltyPoints: number;
  lastVisit: Date | null;
  totalOrders: number;
  createdAt: Date;
  updatedAt: Date;
};

export type CustomerListMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type CustomerListResponse = {
  data: SafeCustomerResponse[];
  pagination: CustomerListMeta;
};

export type ListCustomersInput = {
  page: number;
  limit: number;
  search?: string;
};

export type CreateCustomerInput = {
  name: string;
  phone?: string;
  email?: string;
};

export type UpdateCustomerInput = {
  name?: string;
  phone?: string;
  email?: string;
};

export type CustomerActor = RequestAuthenticatedEmployee;
