import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Prisma } from "../../src/generated/prisma/client";
import { orderService } from "../../src/modules/order/order.service";
import type { OrderActor } from "../../src/modules/order/order.types";
import {
  listOrdersSchema,
  updateOrderStatusSchema,
} from "../../src/modules/order/order.validation";

const prisma = vi.hoisted(() => ({
  $transaction: vi.fn(),
}));
const repository = vi.hoisted(() => ({
  lockOrderById: vi.fn(),
  findOrderById: vi.fn(),
  updateOrderStatus: vi.fn(),
  findOrders: vi.fn(),
  countOrders: vi.fn(),
  softDeleteOrder: vi.fn(),
}));
const diningTableRepository = vi.hoisted(() => ({
  findDiningTableById: vi.fn(),
  updateDiningTableStatus: vi.fn(),
}));

vi.mock("../../src/config/prisma", () => ({ prisma }));
vi.mock("../../src/modules/order/order.repository", () => ({
  orderRepository: repository,
}));
vi.mock("../../src/modules/dining-table/dining-table.repository", () => ({
  diningTableRepository,
}));
vi.mock("../../src/modules/menu/menu.repository", () => ({ menuRepository: {} }));
vi.mock("../../src/modules/kitchen/kitchen.repository", () => ({ kitchenRepository: {} }));

const tx = {} as Prisma.TransactionClient;
const admin: OrderActor = {
  id: "admin",
  name: "Order Admin",
  email: "admin@example.invalid",
  phone: null,
  isActive: true,
  role: { id: "role-admin", name: "ADMIN", description: null },
};
const pendingDineInOrder = {
  id: "order",
  deletedAt: null,
  status: "PENDING",
  orderType: "DINE_IN",
  tableId: "table",
};

beforeEach(() => {
  vi.resetAllMocks();
  prisma.$transaction.mockImplementation((operation: unknown) => {
    if (typeof operation === "function") {
      return operation(tx);
    }
    return Promise.all(operation as Promise<unknown>[]);
  });
  repository.lockOrderById.mockResolvedValue(undefined);
  repository.findOrderById.mockResolvedValue(pendingDineInOrder);
  repository.updateOrderStatus.mockResolvedValue({
    ...pendingDineInOrder,
    status: "CANCELLED",
  });
  repository.findOrders.mockResolvedValue([]);
  diningTableRepository.findDiningTableById.mockResolvedValue({
    id: "table",
    status: "OCCUPIED",
    deletedAt: null,
  });
  diningTableRepository.updateDiningTableStatus.mockResolvedValue(undefined);
});

describe("order lifecycle and table release", () => {
  it("accepts PAID as a list filter but not as a manual status update", async () => {
    const listInput = listOrdersSchema.parse({ query: { status: "PAID" } });
    expect(listInput.query.status).toBe("PAID");
    expect(
      updateOrderStatusSchema.safeParse({
        params: { id: "order" },
        body: { status: "PAID" },
      }).success
    ).toBe(false);

    repository.countOrders.mockResolvedValue(0);
    repository.findOrders.mockResolvedValue([]);
    await orderService.listOrders(admin, listInput.query);

    expect(repository.countOrders).toHaveBeenCalledWith(prisma, {
      deletedAt: null,
      status: "PAID",
    });
    expect(repository.findOrders).toHaveBeenCalledWith(prisma, {
      where: { deletedAt: null, status: "PAID" },
      skip: 0,
      take: 20,
    });
  });

  it("releases a dine-in table when only historical PAID and CANCELLED orders remain", async () => {
    await orderService.updateOrderStatus(admin, "order", "CANCELLED");

    expect(repository.findOrders).toHaveBeenCalledWith(tx, expect.objectContaining({
      where: expect.objectContaining({
        tableId: "table",
        deletedAt: null,
        status: { notIn: ["PAID", "CANCELLED"] },
        id: { not: "order" },
      }),
    }));
    expect(diningTableRepository.updateDiningTableStatus).toHaveBeenCalledWith(
      tx,
      "table",
      "AVAILABLE"
    );
  });

  it("keeps the table occupied when another active order remains", async () => {
    repository.findOrders.mockResolvedValue([{ id: "active-order" }]);

    await orderService.updateOrderStatus(admin, "order", "CANCELLED");

    expect(diningTableRepository.updateDiningTableStatus).not.toHaveBeenCalled();
  });

  it("ignores historical PAID and CANCELLED orders when deleting a cancelled dine-in order", async () => {
    repository.findOrderById.mockResolvedValue({
      ...pendingDineInOrder,
      status: "CANCELLED",
    });
    repository.softDeleteOrder.mockResolvedValue({
      ...pendingDineInOrder,
      status: "CANCELLED",
      deletedAt: new Date(),
    });

    await orderService.softDeleteOrder(admin, "order");

    expect(repository.findOrders).toHaveBeenCalledWith(tx, expect.objectContaining({
      where: expect.objectContaining({
        tableId: "table",
        deletedAt: null,
        status: { notIn: ["PAID", "CANCELLED"] },
        id: { not: "order" },
      }),
    }));
    expect(diningTableRepository.updateDiningTableStatus).toHaveBeenCalledWith(
      tx,
      "table",
      "AVAILABLE"
    );
  });
});
