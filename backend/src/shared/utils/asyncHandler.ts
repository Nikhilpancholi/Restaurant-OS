import {
  Request,
  Response,
  NextFunction,
  RequestHandler,
} from "express";

export const asyncHandler = (
  fn: (
    req: Request,
    res: Response,
    next: NextFunction
  ) => Promise<unknown>
): RequestHandler => {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/*
Now instead of:

router.get("/employees", async (req, res, next) => {
  try {
    const employees = await prisma.employee.findMany();

    res.json({
      success: true,
      data: employees,
    });
  } catch (error) {
    next(error);
  }
});

we can write:

router.get(
  "/employees",
  asyncHandler(async (_req, res) => {
    const employees = await prisma.employee.findMany();

    res.json({
      success: true,
      data: employees,
    });
  })
);
*/