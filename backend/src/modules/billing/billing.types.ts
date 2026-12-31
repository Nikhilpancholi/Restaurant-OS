import type { Prisma } from "../../generated/prisma/client";
import type { RequestAuthenticatedEmployee } from "../auth/auth.types";

export type BillingActor = RequestAuthenticatedEmployee;
export type CreateInvoiceInput = {
  orderId: string;
  discountId?: string;
  discountReason?: string;
};
export type ReissueInvoiceInput = {
  recoveryReason: string;
  discountId?: string | null;
  discountReason?: string | null;
};
export type UpdateInvoiceInput = {
  discountId?: string | null;
  discountReason?: string | null;
};
export type RecordPaymentInput = {
  amount: string;
  method: "CASH" | "CARD" | "UPI" | "WALLET";
  idempotencyKey: string;
  reference?: string | null;
};
export type VoidInvoiceInput = {
  reason: string;
};
export type ListInvoicesFilters = {
  page: number;
  limit: number;
  status?: "OPEN" | "PARTIALLY_PAID" | "PAID" | "VOID";
  orderType?: "DINE_IN" | "TAKEAWAY" | "DELIVERY";
  orderId?: string;
  invoiceNumber?: string;
  from?: Date;
  to?: Date;
};
