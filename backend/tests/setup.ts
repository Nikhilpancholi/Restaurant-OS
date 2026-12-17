import { config } from "dotenv";
import path from "node:path";
import { beforeAll } from "vitest";

config({ path: path.resolve(process.cwd(), ".env.test") });

const TEST_DATABASE_NAME = "restaurant_os_test";

process.env.NODE_ENV = "test";
process.env.PORT = "5001";
process.env.DATABASE_URL = "mysql://root:my%40123@localhost:3306/restaurant_os_test";
process.env.SHADOW_DATABASE_URL = "mysql://root:my%40123@localhost:3306/restaurant_os_test_shadow";
process.env.DB_HOST = "localhost";
process.env.DB_PORT = "3306";
process.env.DB_USER = "root";
process.env.DB_PASSWORD = "my@123";
process.env.DB_NAME = TEST_DATABASE_NAME;
process.env.JWT_ACCESS_SECRET = "integrationsuiteaccesssecret1234567890";
process.env.JWT_REFRESH_SECRET = "integrationsuiterefreshsecret0987654321";
process.env.JWT_ACCESS_EXPIRES_IN = "15m";
process.env.JWT_REFRESH_EXPIRES_IN = "7d";
process.env.BCRYPT_SALT_ROUNDS = "10";

beforeAll(async () => {
  if (process.env.NODE_ENV !== "test" || process.env.DB_NAME !== TEST_DATABASE_NAME) {
    throw new Error("Integration tests require the isolated restaurant_os_test database");
  }

  const { prisma } = await import("../src/config/prisma");
  const [database] = await prisma.$queryRaw<{ databaseName: string }[]>`
    SELECT DATABASE() AS databaseName
  `;
  if (database?.databaseName !== TEST_DATABASE_NAME) {
    throw new Error("Refusing to run tests against a non-test database");
  }
});
