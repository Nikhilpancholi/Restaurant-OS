import { Router } from "express";
import { prisma } from "../config/prisma";

const router = Router();

router.get("/health", async (_, res) => {
  await prisma.$queryRaw`SELECT 1`;

  res.json({
    success: true,
    message: "Restaurant OS API is running 🚀",
    database: "Connected",
    timestamp: new Date().toISOString(),
  });
});

export default router;