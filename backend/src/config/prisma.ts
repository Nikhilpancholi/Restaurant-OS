// const { PrismaClient } = require("@prisma/client");

// const prisma = new PrismaClient();

// module.exports = prisma;


import { PrismaClient } from "@prisma/client";
// import { PrismaClient } from "../generated/prisma";

declare global {
  // Prevent multiple Prisma clients during development (Hot Reload)
  var prisma: PrismaClient | undefined;
}

export const prisma =
  global.prisma ??
  new PrismaClient({
    log: ["query", "warn", "error"],
  });

if (process.env.NODE_ENV !== "production") {
  global.prisma = prisma;
}


/*
Why this pattern?

Without it, every hot reload creates a new database connection.

Eventually you'll see errors like:

Too many connections

This singleton pattern is the recommended approach for development.
*/

