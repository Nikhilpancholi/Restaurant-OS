import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { prisma as db } from "../../src/config/prisma";
import { billingRepository as repo } from "../../src/modules/billing/billing.repository";
import { api, ids, order, table, tag } from "./fixtures";

const reason = { recoveryReason: "Synthetic correction" };
const discount = (discountId: string) => ({ discountId, discountReason: "E2" });
const offer = (value: number, type: "PERCENTAGE" | "FLAT" = "FLAT") =>
  db.discount.create({ data: { name: tag, value, type } });
const reissue = (id: string, fields = {}, role = "MANAGER") =>
  api("billing/" + id + "/reissue", role, "post").send({ ...reason, ...fields });
const pay = (id: string, amount: string, idempotencyKey = randomUUID(), method = "CASH") =>
  api("billing/" + id + "/payments", "CASHIER", "post").send({ amount, method, idempotencyKey });
async function issue(orderId: string, fields = {}): Promise<string> {
  const response = await api("billing", "ADMIN", "post").send({ orderId, ...fields }).expect(201);
  return response.body.data.invoice.id;
}
async function voided(orderId: string, fields = {}) {
  const id = await issue(orderId, fields);
  await api("billing/" + id + "/void", "ADMIN", "post").send({ reason: "E2" }).expect(200);
  return id;
}
const invoice = (id: string) => db.invoice.findUniqueOrThrow({ where: { id }, include: { items: true, payments: true } });
async function replacement(tableId?: string) {
  const row = await order("COMPLETED", tableId);
  const id = await voided(row.id);
  const response = await reissue(id).expect(201);
  return response.body.data.invoice.id as string;
}

// For ordered races, hold the first real order lock until the second request
// reaches the same lock. Unordered races start both lock attempts together.
async function overlap(a: ReturnType<typeof pay>, b: ReturnType<typeof pay>, ordered = false) {
  const lock = repo.lockOrderById;
  let arrivals = 0;
  let startSecond!: () => void;
  const firstLocked = new Promise<void>(resolve => { startSecond = resolve; });
  let open!: () => void;
  const gate = new Promise<void>(resolve => { open = resolve; });
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; startSecond(); open(); }, 3000);
  const spy = vi.spyOn(repo, "lockOrderById").mockImplementation(async (tx, id) => {
    if (ordered && arrivals === 0) {
      arrivals++;
      await lock(tx, id);
      startSecond();
      return gate;
    }
    if (++arrivals === 2) open();
    await gate;
    return lock(tx, id);
  });
  try {
    const results = await Promise.all([a, ordered ? firstLocked.then(() => b) : b]);
    expect(timedOut).toBe(false);
    expect(arrivals).toBe(2);
    return results;
  } finally {
    clearTimeout(timer);
    spy.mockRestore();
  }
}

describe("Billing with MySQL transactions", () => {
  it("filters discounts by dates, deletion, activity and numeric bounds", async () => {
    const rows = [
      { value: 0 }, { value: 100 }, { value: 101 }, { value: -1 },
      { isActive: false }, { deletedAt: new Date() }, { validTo: new Date(2000, 1) },
      { validFrom: new Date(2100, 1) }, { type: "FLAT" as const, value: -1 },
      { type: "FLAT" as const, value: 101 },
    ];
    const created = await Promise.all(rows.map(fields =>
      db.discount.create({ data: { name: tag, type: "PERCENTAGE", value: 12, ...fields } })));
    for (const role of ["ADMIN", "MANAGER"]) {
      const r = await api("billing/discounts", role).expect(200);
      const found = new Set(r.body.data.discounts.map((d: {id: string}) => d.id));
      expect(created.map(d => found.has(d.id))).toEqual(rows.map((_, i) => [0, 1, 9].includes(i)));
    }
    await api("billing/discounts", "CASHIER").expect(403);
  });

  it.each(["create", "edit", "reissue"])("settles a zero-total %s without a payment and releases the table", async mode => {
    const t = await table();
    const o = await order("COMPLETED", t.id);
    const free = discount((await offer(100, mode === "create" ? "PERCENTAGE" : "FLAT")).id);
    let id: string;
    if (mode === "reissue") {
      id = (await reissue(await voided(o.id), free).expect(201)).body.data.invoice.id;
    } else if (mode === "edit") {
      id = await issue(o.id, discount((await offer(99.99)).id));
      expect((await invoice(id)).amountDue.toString()).toBe("0.01");
      await api("billing/" + id, "MANAGER", "patch").send(free).expect(200);
    } else id = await issue(o.id, free);
    const saved = await invoice(id);
    expect(saved.status).toBe("PAID");
    expect([saved.amountPaid, saved.amountDue, saved.totalAmount].map(Number)).toEqual([0, 0, 0]);
    expect(saved.payments).toHaveLength(0);
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("PAID");
    expect((await db.diningTable.findUniqueOrThrow({ where: { id: t.id } })).status).toBe("AVAILABLE");
    await pay(id, "0.01").expect(409);
  });

  it("preserves history, audit, lookup and tax through two generations and a discount edit", async () => {
    const tax = await db.tax.create({ data: { name: tag, rate: 5 } });
    try {
      const o = await order();
      const promo = await offer(10);
      const id = await voided(o.id, discount(promo.id));
      const before = await invoice(id);
      await db.tax.update({ where: { id: tax.id }, data: { rate: 18 } });
      const lookup = async () => (await api("billing/order/" + o.id).expect(200)).body.data.invoice.id;
      expect(await lookup()).toBe(id);
      for (const role of ["CASHIER", "WAITER", "CHEF"]) await reissue(id, {}, role).expect(403);
      await reissue(id, { taxRate: 0 }).expect(400);
      const next = (await reissue(id, {}, "ADMIN").expect(201)).body.data.invoice;
      expect(next).toMatchObject({ replacesInvoiceId: id, replacementInvoiceId: null,
        taxId: tax.id, taxRate: "5", taxAmount: "5", discountId: null, discountReason: null,
        discountAmount: "0", totalAmount: "105" });
      expect(next.invoiceNumber).not.toBe(before.invoiceNumber);
      expect(await invoice(id)).toEqual(before);
      expect((await invoice(next.id)).items[0].orderItemId).toBe(o.items[0].id);
      expect((await api("billing/" + id).expect(200)).body.data.invoice.replacementInvoiceId).toBe(next.id);
      expect(await lookup()).toBe(next.id);
      const logs = await db.auditLog.findMany({ where: { entityId: next.id } });
      expect(logs).toMatchObject([{ employeeId: ids.admin, action: "INVOICE_REISSUED",
        oldValue: { id, status: "VOID" }, newValue: { id: next.id, ...reason } }]);
      await api("billing/" + next.id, "ADMIN", "patch").send(discount((await offer(20)).id)).expect(200);
      const edited = await invoice(next.id);
      expect([edited.taxRate, edited.taxAmount, edited.totalAmount].map(Number)).toEqual([5, 4, 84]);
      await api("billing/" + next.id + "/void", "ADMIN", "post").send({ reason: tag }).expect(200);
      await reissue(id).expect(409);
      await api("billing", "ADMIN", "post").send({ orderId: o.id }).expect(409);
      expect(await lookup()).toBe(next.id);
      const last = (await reissue(next.id).expect(201)).body.data.invoice;
      expect(last).toMatchObject({ replacesInvoiceId: next.id, taxRate: "5", totalAmount: "105", discountId: null });
      expect(await lookup()).toBe(last.id);
    } finally {
      await db.tax.update({ where: { id: tax.id }, data: { isActive: false } });
    }
  });

  it("rejects explicit expired, excessive, inactive and deleted discounts but allows omission", async () => {
    const o = await order();
    const promo = await offer(5);
    const id = await voided(o.id, discount(promo.id));
    await db.discount.update({ where: { id: promo.id }, data: { validTo: new Date(2000, 1) } });
    const before = await invoice(id);
    await reissue(id, discount(promo.id)).expect(409);
    await reissue(id, discount((await offer(101)).id)).expect(409);
    await db.discount.update({ where: { id: promo.id }, data: { isActive: false } });
    await reissue(id, discount(promo.id)).expect(404);
    await db.discount.update({ where: { id: promo.id }, data: { isActive: true, validTo: null, deletedAt: new Date() } });
    await reissue(id, discount(promo.id)).expect(404);
    expect(await db.invoice.count({ where: { orderId: o.id } })).toBe(1);
    const r = await reissue(id).expect(201);
    const saved = await invoice(r.body.data.invoice.id);
    expect(saved).toMatchObject({ discountId: null, discountReason: null, replacesInvoiceId: id });
    expect([saved.discountAmount, saved.totalAmount].map(Number)).toEqual([0, 100]);
    expect(await invoice(id)).toEqual(before);
  });

  it("rejects non-void, paid-activity, wrong-order ancestry and ineligible order states", async () => {
    const a = await order();
    const id = await voided(a.id);
    const b = await order();
    const other = await voided(b.id);
    await db.invoice.update({ where: { id }, data: { replacesInvoiceId: other } });
    try { await reissue(id).expect(409); }
    finally { await db.invoice.update({ where: { id }, data: { replacesInvoiceId: null } }); }
    await db.order.update({ where: { id: a.id }, data: { status: "CANCELLED" } });
    await reissue(id).expect(409);
    const paid = await issue((await order()).id);
    await reissue(paid).expect(409);
    await pay(paid, "5").expect(201);
    await api("billing/" + paid + "/void", "ADMIN", "post").send({ reason: tag }).expect(409);
    await db.invoice.update({ where: { id: paid }, data: { status: "VOID" } });
    try { await reissue(paid).expect(409); }
    finally { await db.invoice.update({ where: { id: paid }, data: { status: "PARTIALLY_PAID" } }); }
  });

  it("rolls back invoice, items, audit and settlement after a late failure", async () => {
    const t = await table();
    const o = await order("COMPLETED", t.id);
    const id = await voided(o.id);
    const before = await invoice(id);
    const counts = async () => Promise.all([db.invoice.count(), db.invoiceItem.count(), db.auditLog.count()]);
    const baseline = await counts();
    const stop = vi.spyOn(repo, "updateTableStatus").mockImplementationOnce(() => { throw Error("Injected release failure"); });
    try {
      await reissue(id, discount((await offer(100)).id)).expect(500);
      expect(stop).toHaveBeenCalledOnce();
    } finally { stop.mockRestore(); }
    expect(await counts()).toEqual(baseline);
    expect(await invoice(id)).toEqual(before);
    expect((await db.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("COMPLETED");
    expect((await db.diningTable.findUniqueOrThrow({ where: { id: t.id } })).status).toBe("OCCUPIED");
    await reissue(id).expect(201);
  });

  it("permits one concurrent successor with one audit entry", async () => {
    const o = await order();
    const id = await voided(o.id);
    const results = await overlap(reissue(id), reissue(id));
    expect(results.map(r => r.status).sort()).toEqual([201, 409]);
    const rows = await db.invoice.findMany({ where: { orderId: o.id, replacesInvoiceId: id } });
    expect(rows).toHaveLength(1);
    expect(await db.auditLog.count({ where: { entityId: rows[0].id } })).toBe(1);
  });

  it("replays identical concurrent and settled payments, rejecting key reuse with changed details", async () => {
    const id = await replacement();
    const key = randomUUID();
    const results = await overlap(pay(id, "100", key), pay(id, "100", key));
    expect(results.map(r => r.status)).toEqual([201, 201]);
    expect(results[0].body.data.payment.id).toBe(results[1].body.data.payment.id);
    await pay(id, "100", key).expect(201);
    await pay(id, "99", key).expect(409);
    await pay(id, "100", key, "CARD").expect(409);
    await pay(await replacement(), "100", key).expect(409);
    const saved = await invoice(id);
    expect(saved.payments).toHaveLength(1);
    expect(saved.status).toBe("PAID");
  });

  it("rejects the second simultaneous 15.00 payment on an original 25.00 invoice", async () => {
    // Replay the legacy race without its database-wide reset or timing hooks.
    const o = await order();
    await db.order.update({ where: { id: o.id }, data: {
      totalAmount: 25, items: { update: { where: { id: o.items[0].id }, data: { price: 25 } } },
    } });
    const id = await issue(o.id);
    const results = await Promise.all([pay(id, "15.00"), pay(id, "15.00")]);
    expect(results.map(r => r.status).sort()).toEqual([201, 409]);
    const saved = await invoice(id);
    expect(saved.payments.map(p => p.amount.toFixed(2))).toEqual(["15.00"]);
    expect([saved.totalAmount, saved.amountPaid, saved.amountDue].map(Number)).toEqual([25, 15, 10]);
    expect(saved.status).toBe("PARTIALLY_PAID");
  });

  it("cannot overcollect from two independent replacement payments", async () => {
    const id = await replacement();
    const results = await overlap(pay(id, "60"), pay(id, "60"));
    const saved = await invoice(id);
    expect({
      statuses: results.map(r => r.status).sort(), rows: saved.payments.length,
      received: saved.payments.reduce((sum, p) => sum + Number(p.amount), 0),
      paid: Number(saved.amountPaid), due: Number(saved.amountDue), status: saved.status,
    }).toEqual({ statuses: [201, 409], rows: 1, received: 60, paid: 60, due: 40, status: "PARTIALLY_PAID" });
  });

  it("uses the current value and new reason only when the previous discount is explicitly selected", async () => {
    const o = await order();
    const promo = await offer(10);
    const id = await voided(o.id, discount(promo.id));
    const tax = await db.tax.create({ data: { name: tag, rate: 18 } });
    try {
      await db.discount.update({ where: { id: promo.id }, data: { value: 30 } });
      const r = await reissue(id, { discountId: promo.id, discountReason: "Approved again" }).expect(201);
      expect(r.body.data.invoice).toMatchObject({
        discountId: promo.id, discountReason: "Approved again",
        taxId: null, taxRate: "0", taxAmount: "0", discountAmount: "30", totalAmount: "70",
      });
      expect(Number((await invoice(id)).discountAmount)).toBe(10);
    } finally {
      await db.tax.update({ where: { id: tax.id }, data: { isActive: false } });
    }
  });

  it("rejects older unreplaced voids, conflicting current invoices and cyclic ancestry", async () => {
    const o = await order();
    const id = await voided(o.id);
    const { items, payments, id: original, ...fields } = await invoice(id);
    const other = await db.invoice.create({ data: {
      ...fields, invoiceNumber: randomUUID(), createdAt: new Date(Date.now() + 10000),
    } });
    await reissue(original).expect(409);
    const current = (await reissue(other.id).expect(201)).body.data.invoice;
    await reissue(original).expect(409);
    await api("billing/" + current.id + "/void", "MANAGER", "post").send({ reason: tag }).expect(200);
    const where = { id: other.id };
    await db.invoice.update({ where, data: { replacesInvoiceId: current.id } });
    try { await reissue(current.id).expect(409); }
    finally { await db.invoice.update({ where, data: { replacesInvoiceId: null } }); }
  });

  it("reconciles concurrent split payments with order settlement", async () => {
    const t = await table();
    const id = await replacement(t.id);
    const results = await overlap(pay(id, "39.99"), pay(id, "60.01"));
    const saved = await invoice(id);
    const o = await db.order.findUniqueOrThrow({ where: { id: saved.orderId } });
    expect(saved.payments).toHaveLength(2);
    expect({
      statuses: results.map(r => r.status), received: saved.payments[0].amount.plus(saved.payments[1].amount).toFixed(2),
      paid: Number(saved.amountPaid), due: Number(saved.amountDue), invoice: saved.status, order: o.status,
    }).toEqual({ statuses: [201, 201], received: "100.00", paid: 100, due: 0, invoice: "PAID", order: "PAID" });
    expect((await db.diningTable.findUniqueOrThrow({ where: { id: t.id } })).status).toBe("AVAILABLE");
  });

  it.each(["payment", "void"])("serializes void and payment with %s first", async first => {
    const id = await replacement();
    const payment = pay(id, "100");
    const cancel = api("billing/" + id + "/void", "ADMIN", "post").send({ reason: tag });
    const paid = first === "payment";
    const results = paid ? await overlap(payment, cancel, true) : await overlap(cancel, payment, true);
    const saved = await invoice(id);
    const o = await db.order.findUniqueOrThrow({ where: { id: saved.orderId } });
    expect(results.map(r => r.status)).toEqual([paid ? 201 : 200, 409]);
    expect(saved.payments).toHaveLength(paid ? 1 : 0);
    expect(Boolean(saved.voidedAt)).toBe(!paid);
    expect(saved.status).toBe(paid ? "PAID" : "VOID");
    expect(o.status).toBe(paid ? "PAID" : "COMPLETED");
    expect(Number(saved.amountPaid)).toBe(paid ? 100 : 0);
    expect(Number(saved.amountDue)).toBe(paid ? 0 : 100);
  });

  it.each(["payment", "discount"])("serializes discount and payment with %s first", async first => {
    const id = await replacement();
    const promo = await offer(25);
    const edit = api("billing/" + id, "MANAGER", "patch").send(discount(promo.id));
    const payment = pay(id, "80");
    const paid = first === "payment";
    const results = paid ? await overlap(payment, edit, true) : await overlap(edit, payment, true);
    expect(results.map(r => r.status)).toEqual([paid ? 201 : 200, 409]);
    const saved = await invoice(id);
    expect(saved.payments.map(p => p.amount.toFixed(2))).toEqual(paid ? ["80.00"] : []);
    expect(saved.discountId).toBe(paid ? null : promo.id);
    expect(saved.status).toBe(paid ? "PARTIALLY_PAID" : "OPEN");
    expect([saved.totalAmount, saved.amountPaid, saved.amountDue].map(Number))
      .toEqual(paid ? [100, 80, 20] : [75, 0, 75]);
  });

  it("blocks ordinary creation after void for all billing roles", async () => {
    const o = await order();
    const id = await voided(o.id);
    await reissue(id, {}, "CASHIER").expect(403);
    for (const role of ["CASHIER", "MANAGER", "ADMIN"]) {
      await api("billing", role, "post").send({ orderId: o.id }).expect(409);
    }
    expect(await db.invoice.findMany({ where: { orderId: o.id } })).toMatchObject([{ id, status: "VOID" }]);
  });

  it.each(["creation", "reissue"])("allows only audited recovery when %s locks the order first", async first => {
    const o = await order();
    const id = await voided(o.id);
    const before = await invoice(id);
    const create = api("billing", "CASHIER", "post").send({ orderId: o.id });
    const recover = reissue(id, {}, "ADMIN");
    const results = first === "creation"
      ? await overlap(create, recover, true)
      : await overlap(recover, create, true);
    expect(results.map(r => r.status)).toEqual(first === "creation" ? [409, 201] : [201, 409]);
    const rows = await db.invoice.findMany({ where: { orderId: o.id, id: { not: id } } });
    expect(rows).toMatchObject([{ replacesInvoiceId: id, createdById: ids.admin, status: "OPEN" }]);
    expect(await invoice(id)).toEqual(before);
    expect(await db.auditLog.findMany({ where: { entityId: rows[0].id } })).toMatchObject([{
      action: "INVOICE_REISSUED", employeeId: ids.admin, oldValue: { id }, newValue: { id: rows[0].id, ...reason },
    }]);
  });
});
