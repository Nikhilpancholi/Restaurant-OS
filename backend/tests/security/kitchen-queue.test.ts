import { beforeEach, describe, expect, it, vi } from "vitest";

import { kitchenService } from "../../src/modules/kitchen/kitchen.service";
import type { KitchenActor } from "../../src/modules/kitchen/kitchen.types";

const prisma = vi.hoisted(() => ({
  $transaction: vi.fn(),
}));
const repository = vi.hoisted(() => ({
  countTickets: vi.fn(),
  findTickets: vi.fn(),
  findTicketById: vi.fn(),
}));

vi.mock("../../src/config/prisma", () => ({ prisma }));
vi.mock("../../src/modules/kitchen/kitchen.repository", () => ({
  kitchenRepository: repository,
}));
vi.mock("../../src/modules/order/order.repository", () => ({
  orderRepository: {},
}));

const chef: KitchenActor = {
  id: "chef",
  name: "Kitchen Chef",
  email: "chef@example.invalid",
  phone: null,
  isActive: true,
  role: { id: "role-chef", name: "CHEF", description: null },
};

beforeEach(() => {
  vi.resetAllMocks();
  prisma.$transaction.mockResolvedValue([0, []]);
  repository.countTickets.mockResolvedValue(0);
  repository.findTickets.mockResolvedValue([]);
});

describe("active kitchen ticket queue", () => {
  it("keeps READY tickets visible while excluding served/closed and deleted orders", async () => {
    await kitchenService.listTickets(chef, {
      orderType: "DINE_IN",
      tableId: "table-1",
    });

    expect(repository.findTickets).toHaveBeenCalledWith(prisma, {
      where: {
        status: { not: "SERVED" },
        order: {
          orderType: "DINE_IN",
          tableId: "table-1",
          deletedAt: null,
          status: { notIn: ["SERVED", "COMPLETED", "PAID", "CANCELLED"] },
        },
      },
      skip: 0,
      take: 20,
    });
  });

  it("preserves explicit ticket-status filtering and historical detail retrieval", async () => {
    await kitchenService.listTickets(chef, { status: "READY" });
    expect(repository.findTickets).toHaveBeenCalledWith(prisma, {
      where: {
        status: "READY",
        order: {
          deletedAt: null,
          status: { notIn: ["SERVED", "COMPLETED", "PAID", "CANCELLED"] },
        },
      },
      skip: 0,
      take: 20,
    });

    const historicalTicket = { id: "served-ticket", status: "SERVED" };
    repository.findTicketById.mockResolvedValue(historicalTicket);
    await expect(kitchenService.getTicket(chef, "served-ticket")).resolves.toBe(historicalTicket);
    expect(repository.findTicketById).toHaveBeenCalledWith(prisma, "served-ticket");
  });
});
