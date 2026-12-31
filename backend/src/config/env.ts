import dotenv from "dotenv";
import { z } from "zod";
import { parseDurationSeconds } from "../shared/utils/duration";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]),
  PORT: z.coerce.number().default(5000),
  CORS_ALLOWED_ORIGINS: z.string().default(""),
  AUTH_COOKIE_SAME_SITE: z.enum(["lax", "strict", "none"]).optional(),
  TRUSTED_PROXY_CIDRS: z.string().default(""),
  BILLING_INVOICE_REISSUE_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),

  DATABASE_URL: z.string().min(1),

  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),

  JWT_ACCESS_EXPIRES_IN: z.string().superRefine((value, ctx) => {
    try {
      parseDurationSeconds(value);
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        message:
          error instanceof Error
            ? `JWT_ACCESS_EXPIRES_IN: ${error.message}`
            : "JWT_ACCESS_EXPIRES_IN is invalid",
      });
    }
  }),
  JWT_REFRESH_EXPIRES_IN: z.string().superRefine((value, ctx) => {
    try {
      parseDurationSeconds(value);
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        message:
          error instanceof Error
            ? `JWT_REFRESH_EXPIRES_IN: ${error.message}`
            : "JWT_REFRESH_EXPIRES_IN is invalid",
      });
    }
  }),

  BCRYPT_SALT_ROUNDS: z.coerce.number().min(8).max(15),

  DB_HOST: z.string(),
  DB_PORT: z.coerce.number().default(3306),
  DB_USER: z.string(),
  DB_PASSWORD: z.string(),
  DB_NAME: z.string(),
  DB_SSL_CA: z.string().optional(),
});

const parsed = envSchema
  .transform((data) => ({
    ...data,
    JWT_ACCESS_EXPIRES_SECONDS: parseDurationSeconds(
      data.JWT_ACCESS_EXPIRES_IN,
    ),
    JWT_REFRESH_EXPIRES_SECONDS: parseDurationSeconds(
      data.JWT_REFRESH_EXPIRES_IN,
    ),
  }))
  .safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment variables");
  console.error(parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;

/*

Why this is better
Instead of doing this everywhere: process.env.PORT

you'll simply use: 
    import { env } from "@/config/env";

    env.PORT
    env.DATABASE_URL
    env.JWT_ACCESS_SECRET

*/
