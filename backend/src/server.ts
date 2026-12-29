import app from "./app";
import { env } from "./config";
import { getSafeErrorMetadata, logger } from "./config/logger";
import { prisma } from "./config/prisma";

const PORT = env.PORT;

const server = app.listen(PORT, "0.0.0.0", () => {
  logger.info(
    {
      environment: env.NODE_ENV,
      port: PORT,
    },
    "Restaurant OS API started",
  );
});

const shutdown = async (signal: string) => {
  logger.info(`${signal} received. Starting graceful shutdown...`);

  server.close(async (error) => {
    if (error) {
      logger.error(
        { error: getSafeErrorMetadata(error) },
        "Error while closing HTTP server",
      );
      process.exit(1);
    }

    try {
      await prisma.$disconnect();

      logger.info("Database connection closed");
      logger.info("Restaurant OS API stopped");

      process.exit(0);
    } catch (error) {
      logger.error(
        { error: getSafeErrorMetadata(error) },
        "Error during graceful shutdown",
      );
      process.exit(1);
    }
  });
};

// Handle termination signals for graceful shutdown, ctrl+c, docker stop, etc.
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

/* 
Graceful Shutdown

Right now your server probably starts like:

app.listen(PORT, () => {
  logger.info(`Restaurant OS API started on port ${PORT}`);
});

The problem is that when the application stops or restarts, we want to close:

HTTP server connections
Prisma/MySQL connection
other resources we add later
*/
