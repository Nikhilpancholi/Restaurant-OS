import "dotenv/config";
import { defineConfig } from "prisma/config";

const databaseUrl = process.env.DATABASE_URL?.trim();

if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL is required for Prisma CLI commands. Configure it with a MySQL connection URL."
  );
}

const shadowDatabaseUrl = process.env.SHADOW_DATABASE_URL?.trim();

const getDatabaseTarget = (urlValue: string, variableName: string) => {
  try {
    const url = new URL(urlValue);
    const databaseName = decodeURIComponent(url.pathname.replace(/^\/+/, ""));

    if (url.protocol !== "mysql:" || !url.hostname || !databaseName) {
      throw new Error();
    }

    return `${url.hostname.toLowerCase()}:${url.port || "3306"}/${databaseName}`;
  } catch {
    throw new Error(
      `${variableName} must be a valid MySQL URL with a database name.`
    );
  }
};

if (shadowDatabaseUrl) {
  const databaseTarget = getDatabaseTarget(databaseUrl, "DATABASE_URL");
  const shadowDatabaseTarget = getDatabaseTarget(
    shadowDatabaseUrl,
    "SHADOW_DATABASE_URL"
  );

  if (databaseTarget === shadowDatabaseTarget) {
    throw new Error(
      "SHADOW_DATABASE_URL must target a different MySQL database than DATABASE_URL."
    );
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",

  migrations: {
    path: "prisma/migrations",
  },

  datasource: {
    url: databaseUrl,
    ...(shadowDatabaseUrl ? { shadowDatabaseUrl } : {}),
  },
});