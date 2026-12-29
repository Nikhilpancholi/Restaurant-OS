import { Buffer } from "node:buffer";
import { z } from "zod";

export class SeedConfigurationError extends Error {}

const seedAdminSchema = z.object({
  SEED_ADMIN_NAME: z.string().trim().min(1),
  SEED_ADMIN_EMAIL: z.string().trim().email(),
  SEED_ADMIN_PASSWORD: z
    .string()
    .min(12)
    .refine((password) => Buffer.byteLength(password, "utf8") <= 72, {
      message: "must not exceed bcrypt's 72-byte input limit",
    }),
});

export const parseSeedAdminConfig = (candidate: Record<string, unknown>) => {
  const result = seedAdminSchema.safeParse(candidate);

  if (!result.success) {
    const invalidVariables = [
      ...new Set(result.error.issues.map((issue) => String(issue.path[0]))),
    ];

    throw new SeedConfigurationError(
      `Set valid seed bootstrap variables: ${invalidVariables.join(", ")}.`,
    );
  }

  return {
    name: result.data.SEED_ADMIN_NAME,
    email: result.data.SEED_ADMIN_EMAIL.toLowerCase(),
    password: result.data.SEED_ADMIN_PASSWORD,
  };
};
