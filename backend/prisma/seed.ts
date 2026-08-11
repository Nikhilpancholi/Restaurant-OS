import { prisma } from "../src/config/prisma";
import bcrypt from "bcrypt";



async function main() {

  await prisma.$connect();
  console.log("✅ Prisma connected");

  console.log("🌱 Starting database seed...");

  const roles = [
    {
      name: "ADMIN",
      description: "Full system access",
    },
    {
      name: "MANAGER",
      description: "Restaurant management access",
    },
    {
      name: "WAITER",
      description: "Order and table management access",
    },
    {
      name: "CHEF",
      description: "Kitchen operations access",
    },
    {
      name: "CASHIER",
      description: "Billing and payment access",
    },
  ];

  for (const role of roles) {
    await prisma.role.upsert({
      where: { name: role.name },
      update: {
        description: role.description,
      },
      create: role,
    });
  }

  const adminRole = await prisma.role.findUniqueOrThrow({
    where: {
      name: "ADMIN",
    },
  });

  const password = await bcrypt.hash("Admin@123", 12);

  await prisma.employee.upsert({
    where: {
      email: "admin@restaurantos.com",
    },
    update: {},
    create: {
      name: "Restaurant Admin",
      email: "admin@restaurantos.com",
      password,
      roleId: adminRole.id,
      isActive: true,
    },
  });

  console.log("✅ Roles created");
  console.log("✅ Initial admin created");
}

main()
  .catch((error) => {
    console.error("❌ Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });


//   Email:    admin@restaurantos.com
//   Password: Admin@123