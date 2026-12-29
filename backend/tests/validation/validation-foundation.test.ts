import express, { type Request, type Response } from "express";
import request from "supertest";
import { z } from "zod";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  employeeList: vi.fn(),
  employeeGet: vi.fn(),
  employeeCreate: vi.fn(),
  employeeUpdate: vi.fn(),
  employeeStatus: vi.fn(),
  customerList: vi.fn(),
  customerGet: vi.fn(),
  customerCreate: vi.fn(),
  customerUpdate: vi.fn(),
  customerDelete: vi.fn(),
  customerRestore: vi.fn(),
  tableList: vi.fn(),
  tableGet: vi.fn(),
  tableCreate: vi.fn(),
  tableUpdate: vi.fn(),
  tableStatus: vi.fn(),
  tableDelete: vi.fn(),
  tableRestore: vi.fn(),
}));

vi.mock("../../src/modules/auth/auth.service", () => ({
  authService: {
    login: mocks.login,
    getCookieOptions: () => ({ httpOnly: true, path: "/api/v1" }),
    getClearCookieOptions: () => ({ httpOnly: true, path: "/api/v1" }),
  },
}));

vi.mock("../../src/modules/employee/employee.service", () => ({
  employeeService: {
    listEmployees: mocks.employeeList,
    getEmployeeById: mocks.employeeGet,
    createEmployee: mocks.employeeCreate,
    updateEmployee: mocks.employeeUpdate,
    updateEmployeeStatus: mocks.employeeStatus,
  },
}));

vi.mock("../../src/modules/customer/customer.service", () => ({
  customerService: {
    listCustomers: mocks.customerList,
    getCustomerById: mocks.customerGet,
    createCustomer: mocks.customerCreate,
    updateCustomer: mocks.customerUpdate,
    deleteCustomer: mocks.customerDelete,
    restoreCustomer: mocks.customerRestore,
  },
}));

vi.mock("../../src/modules/dining-table/dining-table.service", () => ({
  diningTableService: {
    listDiningTables: mocks.tableList,
    getDiningTableById: mocks.tableGet,
    createDiningTable: mocks.tableCreate,
    updateDiningTable: mocks.tableUpdate,
    updateDiningTableStatus: mocks.tableStatus,
    deleteDiningTable: mocks.tableDelete,
    restoreDiningTable: mocks.tableRestore,
  },
}));

import { validate, getValidatedData } from "../../src/middlewares/validate.middleware";
import { errorHandler } from "../../src/middlewares/error.middleware";
import { login } from "../../src/modules/auth/auth.controller";
import { loginSchema } from "../../src/modules/auth/auth.validation";
import {
  listEmployees,
  createEmployee,
  updateEmployeeStatus,
} from "../../src/modules/employee/employee.controller";
import {
  listEmployeesSchema,
  createEmployeeSchema,
  statusEmployeeSchema,
} from "../../src/modules/employee/employee.validation";
import {
  createCustomer,
  updateCustomer,
  listCustomers,
} from "../../src/modules/customer/customer.controller";
import {
  createCustomerSchema,
  updateCustomerSchema,
  listCustomersSchema,
} from "../../src/modules/customer/customer.validation";
import {
  createDiningTable,
  listDiningTables,
  updateDiningTableStatus,
} from "../../src/modules/dining-table/dining-table.controller";
import {
  createDiningTableSchema,
  listDiningTablesSchema,
  updateDiningTableStatusSchema,
} from "../../src/modules/dining-table/dining-table.validation";
import { invoiceListSchema } from "../../src/modules/billing/billing.validation";
import {
  DurationParseError,
  durationSecondsToMilliseconds,
  parseDurationSeconds,
} from "../../src/shared/utils/duration";

const actor = {
  id: "employee-1",
  name: "Test Employee",
  email: "test@example.com",
  phone: null,
  isActive: true,
  role: {
    id: "role-1",
    name: "ADMIN",
    description: null,
  },
};

const installActor = (req: Request, _res: Response, next: express.NextFunction) => {
  req.authenticatedEmployee = actor;
  next();
};

beforeEach(() => {
  vi.clearAllMocks();

  mocks.login.mockResolvedValue({
    employee: actor,
    tokens: {
      accessToken: "access-token",
      refreshToken: "refresh-token",
    },
  });
  mocks.employeeList.mockResolvedValue({
    data: [],
    meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
  });
  mocks.employeeCreate.mockResolvedValue(actor);
  mocks.employeeStatus.mockResolvedValue(actor);
  mocks.customerList.mockResolvedValue({
    data: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
  });
  mocks.customerCreate.mockResolvedValue({ id: "customer-1" });
  mocks.customerUpdate.mockResolvedValue({ id: "customer-1" });
  mocks.tableList.mockResolvedValue({
    data: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
  });
  mocks.tableCreate.mockResolvedValue({ id: "table-1" });
  mocks.tableStatus.mockResolvedValue({ id: "table-1", status: "AVAILABLE" });
});

describe("JWT duration parsing", () => {
  it("normalizes documented durations to positive whole seconds", () => {
    expect(parseDurationSeconds("15m")).toBe(900);
    expect(parseDurationSeconds("1h")).toBe(3600);
    expect(parseDurationSeconds("7d")).toBe(604800);
    expect(parseDurationSeconds("1000ms")).toBe(1);
    expect(durationSecondsToMilliseconds(900)).toBe(900000);
  });

  it("rejects empty, unitless, sub-second and malformed durations", () => {
    for (const value of ["", " ", "120", "500ms", "0m", "-5m", "1.5h", "abc", "1y"]) {
      expect(() => parseDurationSeconds(value)).toThrow(DurationParseError);
    }
  });

  it("rejects durations beyond safe date calculation limits", () => {
    expect(() =>
      parseDurationSeconds(`${Number.MAX_SAFE_INTEGER}d`),
    ).toThrow(DurationParseError);
  });
});

describe("shared validation middleware", () => {
  it("preserves defaults and coercions in res.locals.validated", async () => {
    const app = express();
    app.use(express.json());
    app.get("/tables", validate(listDiningTablesSchema), (req, res) => {
      const validated = getValidatedData<z.output<typeof listDiningTablesSchema>>(res);
      res.json(validated);
    });

    const response = await request(app).get(
      "/tables?page=3&limit=7&search=%20Patio%20&floor=%20Main%20",
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      params: {},
      query: {
        page: 3,
        limit: 7,
        search: "Patio",
        floor: "Main",
      },
    });
  });

  it("preserves false boolean query values", async () => {
    const app = express();
    app.get("/employees", validate(listEmployeesSchema), (req, res) => {
      const validated = getValidatedData<z.output<typeof listEmployeesSchema>>(res);
      res.json(validated.query);
    });

    const response = await request(app).get(
      "/employees?isActive=false&page=2&limit=5&search=%20Nikhil%20",
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      page: 2,
      limit: 5,
      search: "Nikhil",
      isActive: false,
    });
  });

  it("strips unknown fields for default-zod objects and rejects strict customer fields", async () => {
    const strippedApp = express();
    strippedApp.use(express.json());
    strippedApp.post("/employee", validate(createEmployeeSchema), (_req, res) => {
      const validated = getValidatedData<z.output<typeof createEmployeeSchema>>(res);
      res.json(validated.body);
    });

    const stripped = await request(strippedApp)
      .post("/employee")
      .send({
        name: "  Test  ",
        email: "test@example.com",
        password: "password1",
        roleId: "role-1",
        unexpected: "ignored",
      });
    expect(stripped.status).toBe(200);
    expect(stripped.body).not.toHaveProperty("unexpected");

    const strictApp = express();
    strictApp.use(express.json());
    strictApp.post("/customer", validate(createCustomerSchema), (_req, res) => {
      res.json({ ok: true });
    });
    strictApp.use(errorHandler);

    const rejected = await request(strictApp)
      .post("/customer")
      .send({ name: "Customer", unexpected: "rejected" });
    expect(rejected.status).toBe(400);
    expect(rejected.body.success).toBe(false);
    expect(rejected.body.message).toBe("Validation failed");
  });

  it("rejects repeated query parameters and invalid enums", async () => {
    const app = express();
    app.get("/employees", validate(listEmployeesSchema), (_req, res) => {
      res.json({ ok: true });
    });
    app.use(errorHandler);

    const repeated = await request(app).get("/employees?page=1&page=2");
    expect(repeated.status).toBe(400);

    const invalidBoolean = await request(app).get("/employees?isActive=maybe");
    expect(invalidBoolean.status).toBe(400);
  });

  it("composes multiple validation middlewares without replacing prior data", async () => {
    const first = z.object({
      params: z.object({ id: z.string().trim().min(1) }).strict(),
    });
    const second = z.object({
      body: z.object({ count: z.coerce.number().int().min(1).default(1) }).strict(),
    });

    const app = express();
    app.use(express.json());
    app.post("/items/:id", validate(first), validate(second), (req, res) => {
      res.json(res.locals.validated);
    });

    const response = await request(app).post("/items/  item-1  ").send({});

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      params: { id: "item-1" },
      body: { count: 1 },
    });
  });

  it("returns 500 instead of falling back to raw data when validation is missing", () => {
    const app = express();
    app.get("/missing", (_req, res) => {
      try {
        getValidatedData(res);
        res.status(200).json({ ok: true });
      } catch (error) {
        errorHandler(error as never, _req, res, () => undefined);
      }
    });

    return request(app).get("/missing").then((response) => {
      expect(response.status).toBe(500);
      expect(response.body).toEqual({
        success: false,
        message: "Validated request data is missing",
      });
    });
  });

  it("does not mutate the Express 5 read-only query getter", async () => {
    const app = express();
    app.get("/employees", validate(listEmployeesSchema), (req, res) => {
      let assignmentBlocked = false;
      try {
        (req as unknown as { query: unknown }).query = { injected: "value" };
      } catch {
        assignmentBlocked = true;
      }
      res.json({
        assignmentBlocked,
        page: getValidatedData<z.output<typeof listEmployeesSchema>>(res).query.page,
      });
    });

    const response = await request(app).get("/employees");
    expect(response.status).toBe(200);
    expect(response.body.assignmentBlocked).toBe(true);
  });

  it("leaves an unmigrated operational module compatible with the shared middleware", async () => {
    const app = express();
    app.get("/invoices", validate(invoiceListSchema), (_req, res) => {
      res.json(getValidatedData(res));
    });

    const response = await request(app).get(
      "/invoices?page=2&limit=10&status=OPEN&from=2026-01-01&to=2026-01-31",
    );

    expect(response.status).toBe(200);
    expect(response.body.query.page).toBe(2);
    expect(response.body.query.limit).toBe(10);
    expect(response.body.query.status).toBe("OPEN");
  });
});

describe("migrated foundational controllers", () => {
  it("passes a trimmed login email while leaving the password unchanged", async () => {
    const app = express();
    app.use(express.json());
    app.post("/login", validate(loginSchema), login);

    const response = await request(app)
      .post("/login")
      .send({
        email: "  test@example.com  ",
        password: "  password is unchanged  ",
      });

    expect(response.status).toBe(200);
    expect(mocks.login).toHaveBeenCalledWith(
      "test@example.com",
      "  password is unchanged  ",
    );
  });

  it("passes employee false filtering and numeric pagination to the service", async () => {
    const app = express();
    app.use(installActor);
    app.get("/employees", validate(listEmployeesSchema), listEmployees);

    const response = await request(app).get(
      "/employees?page=2&limit=5&isActive=false&search=%20Nikhil%20",
    );

    expect(response.status).toBe(200);
    expect(mocks.employeeList).toHaveBeenCalledWith(actor, {
      page: 2,
      limit: 5,
      search: "Nikhil",
      isActive: false,
      roleId: undefined,
    });
  });

  it("passes normalized customer phone and preserves optional/null behavior", async () => {
    const app = express();
    app.use(express.json());
    app.use(installActor);
    app.post("/customers", validate(createCustomerSchema), createCustomer);
    app.patch("/customers/:id", validate(updateCustomerSchema), updateCustomer);

    const createResponse = await request(app)
      .post("/customers")
      .send({
        name: "  Café Customer  ",
        phone: "+1 (234) 567-890",
        email: "  customer@example.com  ",
      });

    expect(createResponse.status).toBe(201);
    expect(mocks.customerCreate).toHaveBeenCalledWith(actor, {
      name: "Café Customer",
      phone: "+1234567890",
      email: "customer@example.com",
    });

    const nullableResponse = await request(app)
      .patch("/customers/customer-1")
      .send({ phone: null, name: "  Updated  " });
    expect(nullableResponse.status).toBe(400);

    const updateResponse = await request(app)
      .patch("/customers/customer-1")
      .send({ name: "  Updated  " });
    expect(updateResponse.status).toBe(200);
    expect(mocks.customerUpdate).toHaveBeenCalledWith(
      actor,
      "customer-1",
      { name: "Updated" },
    );
  });

  it("passes coerced dining table capacity as a number", async () => {
    const app = express();
    app.use(express.json());
    app.use(installActor);
    app.post("/tables", validate(createDiningTableSchema), createDiningTable);
    app.use(errorHandler);

    const valid = await request(app).post("/tables").send({
      tableNumber: "  T1  ",
      floor: "  Main  ",
      capacity: "4",
    });
    expect(valid.status).toBe(201);
    expect(mocks.tableCreate).toHaveBeenCalledWith(actor, {
      tableNumber: "T1",
      floor: "Main",
      capacity: 4,
    });

    mocks.tableCreate.mockClear();
    const invalid = await request(app).post("/tables").send({
      tableNumber: "T2",
      capacity: "many",
    });
    expect(invalid.status).toBe(400);
    expect(mocks.tableCreate).not.toHaveBeenCalled();
  });

  it("preserves dining table status and filtering output", async () => {
    const app = express();
    app.use(express.json());
    app.use(installActor);
    app.get("/tables", validate(listDiningTablesSchema), listDiningTables);
    app.patch(
      "/tables/:id/status",
      validate(updateDiningTableStatusSchema),
      updateDiningTableStatus,
    );

    const list = await request(app).get(
      "/tables?page=3&limit=8&status=OCCUPIED&floor=%20Main%20",
    );
    expect(list.status).toBe(200);
    expect(mocks.tableList).toHaveBeenCalledWith(actor, {
      page: 3,
      limit: 8,
      search: undefined,
      status: "OCCUPIED",
      floor: "Main",
    });

    const status = await request(app)
      .patch("/tables/table-1/status")
      .send({ status: "AVAILABLE" });
    expect(status.status).toBe(200);
    expect(mocks.tableStatus).toHaveBeenCalledWith(
      actor,
      "table-1",
      { status: "AVAILABLE" },
    );
  });

  it("preserves employee status boolean and update body validation", async () => {
    const app = express();
    app.use(express.json());
    app.use(installActor);
    app.patch(
      "/employees/:id/status",
      validate(statusEmployeeSchema),
      updateEmployeeStatus,
    );

    const response = await request(app)
      .patch("/employees/employee-1/status")
      .send({ isActive: false });

    expect(response.status).toBe(200);
    expect(mocks.employeeStatus).toHaveBeenCalledWith(
      actor,
      "employee-1",
      false,
    );
  });
});
