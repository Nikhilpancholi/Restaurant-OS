import { beforeEach, describe, expect, it, vi } from "vitest";

const prisma = vi.hoisted(() => ({
  kitchenTicket: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
  },
}));

vi.mock("../../src/config/prisma", () => ({ prisma }));

import { kitchenRepository } from "../../src/modules/kitchen/kitchen.repository";

beforeEach(() => {
  vi.resetAllMocks();
  prisma.kitchenTicket.findMany.mockResolvedValue([]);
  prisma.kitchenTicket.findUnique.mockResolvedValue(null);
});

const expectTicketItemsIncludeOrderItemModifiers = (query: unknown) => {
  expect(query).toEqual(expect.objectContaining({
    select: expect.objectContaining({
      items: expect.objectContaining({
        select: expect.objectContaining({
          orderItem: expect.objectContaining({
            select: expect.objectContaining({
              id: true,
              quantity: true,
              notes: true,
              variant: expect.any(Object),
              modifiers: {
                orderBy: { createdAt: "asc" },
                select: {
                  id: true,
                  modifierId: true,
                  priceAdjustment: true,
                  modifier: { select: { id: true, name: true } },
                },
              },
            }),
          }),
        }),
      }),
    }),
  }));
};

describe("kitchen ticket response selection", () => {
  it("loads selected modifiers with list tickets in the existing item query", async () => {
    await kitchenRepository.findTickets(prisma, {
      where: {},
      skip: 0,
      take: 20,
    });

    expect(prisma.kitchenTicket.findMany).toHaveBeenCalledTimes(1);
    expectTicketItemsIncludeOrderItemModifiers(
      prisma.kitchenTicket.findMany.mock.calls[0]?.[0]
    );
  });

  it("loads selected modifiers with ticket detail without separate item lookups", async () => {
    await kitchenRepository.findTicketById(prisma, "ticket-1");

    expect(prisma.kitchenTicket.findUnique).toHaveBeenCalledTimes(1);
    expectTicketItemsIncludeOrderItemModifiers(
      prisma.kitchenTicket.findUnique.mock.calls[0]?.[0]
    );
  });
});
