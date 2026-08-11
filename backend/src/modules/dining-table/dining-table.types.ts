import type { RequestAuthenticatedEmployee } from "../auth/auth.types";

export type DiningTableStatus = (typeof import("./dining-table.constants").DINING_TABLE_STATUSES)[number];

export type SafeDiningTableResponse = {
  id: string;
  tableNumber: string;
  floor: string | null;
  capacity: number;
  status: DiningTableStatus;
  createdAt: Date;
  updatedAt: Date;
};

export type DiningTableListMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type DiningTableListResponse = {
  data: SafeDiningTableResponse[];
  pagination: DiningTableListMeta;
};

export type ListDiningTablesInput = {
  page: number;
  limit: number;
  search?: string;
  status?: DiningTableStatus;
  floor?: string;
};

export type CreateDiningTableInput = {
  tableNumber: string;
  floor?: string;
  capacity: number;
};

export type UpdateDiningTableInput = {
  tableNumber?: string;
  floor?: string;
  capacity?: number;
};

export type UpdateDiningTableStatusInput = {
  status: DiningTableStatus;
};

export type DiningTableActor = RequestAuthenticatedEmployee;
