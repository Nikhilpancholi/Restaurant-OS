import type { Prisma } from "../../generated/prisma/client";

import { prisma } from "../../config/prisma";

const menuCategorySelect = {
  id: true,
  name: true,
  description: true,
  displayOrder: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
} satisfies Prisma.MenuCategorySelect;

const menuItemSelect = {
  id: true,
  categoryId: true,
  name: true,
  description: true,
  isAvailable: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  category: {
    select: {
      id: true,
      name: true,
      deletedAt: true,
      isActive: true,
    },
  },
} satisfies Prisma.MenuItemSelect;

const menuVariantSelect = {
  id: true,
  menuItemId: true,
  name: true,
  price: true,
  isDefault: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  menuItem: {
    select: {
      id: true,
      name: true,
      isAvailable: true,
      deletedAt: true,
    },
  },
} satisfies Prisma.MenuVariantSelect;

export type MenuCategoryRecord = Prisma.MenuCategoryGetPayload<{
  select: typeof menuCategorySelect;
}>;

export type MenuItemRecord = Prisma.MenuItemGetPayload<{
  select: typeof menuItemSelect;
}>;

export type MenuVariantRecord = Prisma.MenuVariantGetPayload<{
  select: typeof menuVariantSelect;
}>;

type PrismaClientLike = Prisma.TransactionClient | typeof prisma;

export const menuRepository = {
  findMenuCategories(
    client: PrismaClientLike,
    args: {
      where?: Prisma.MenuCategoryWhereInput;
      skip: number;
      take: number;
    }
  ) {
    return client.menuCategory.findMany({
      where: args.where,
      skip: args.skip,
      take: args.take,
      orderBy: [
        { displayOrder: "asc" },
        { createdAt: "asc" },
      ],
      select: menuCategorySelect,
    });
  },

  countMenuCategories(client: PrismaClientLike, where?: Prisma.MenuCategoryWhereInput) {
    return client.menuCategory.count({
      where,
    });
  },

  findMenuCategoryById(client: PrismaClientLike, id: string) {
    return client.menuCategory.findUnique({
      where: { id },
      select: menuCategorySelect,
    });
  },

  findMenuCategoryByName(client: PrismaClientLike, name: string) {
    return client.menuCategory.findUnique({
      where: { name },
      select: menuCategorySelect,
    });
  },

  createMenuCategory(
    client: PrismaClientLike,
    data: {
      name: string;
      description?: string | null;
      displayOrder?: number;
      isActive?: boolean;
    }
  ) {
    return client.menuCategory.create({
      data: {
        name: data.name,
        description: data.description ?? null,
        displayOrder: data.displayOrder ?? 0,
        isActive: data.isActive ?? true,
      },
      select: menuCategorySelect,
    });
  },

  updateMenuCategory(
    client: PrismaClientLike,
    id: string,
    data: {
      name?: string;
      description?: string | null;
      displayOrder?: number;
      isActive?: boolean;
    }
  ) {
    return client.menuCategory.update({
      where: { id },
      data,
      select: menuCategorySelect,
    });
  },

  softDeleteMenuCategory(client: PrismaClientLike, id: string) {
    return client.menuCategory.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
      select: menuCategorySelect,
    });
  },

  restoreMenuCategory(client: PrismaClientLike, id: string) {
    return client.menuCategory.update({
      where: { id },
      data: {
        deletedAt: null,
      },
      select: menuCategorySelect,
    });
  },

  findMenuItems(
    client: PrismaClientLike,
    args: {
      where?: Prisma.MenuItemWhereInput;
      skip: number;
      take: number;
    }
  ) {
    return client.menuItem.findMany({
      where: args.where,
      skip: args.skip,
      take: args.take,
      orderBy: {
        createdAt: "desc",
      },
      select: menuItemSelect,
    });
  },

  countMenuItems(client: PrismaClientLike, where?: Prisma.MenuItemWhereInput) {
    return client.menuItem.count({
      where,
    });
  },

  findMenuItemById(client: PrismaClientLike, id: string) {
    return client.menuItem.findUnique({
      where: { id },
      select: menuItemSelect,
    });
  },

  createMenuItem(
    client: PrismaClientLike,
    data: {
      categoryId: string;
      name: string;
      description?: string | null;
      isAvailable?: boolean;
    }
  ) {
    return client.menuItem.create({
      data: {
        categoryId: data.categoryId,
        name: data.name,
        description: data.description ?? null,
        isAvailable: data.isAvailable ?? true,
      },
      select: menuItemSelect,
    });
  },

  updateMenuItem(
    client: PrismaClientLike,
    id: string,
    data: {
      categoryId?: string;
      name?: string;
      description?: string | null;
    }
  ) {
    return client.menuItem.update({
      where: { id },
      data,
      select: menuItemSelect,
    });
  },

  updateMenuItemAvailability(
    client: PrismaClientLike,
    id: string,
    isAvailable: boolean
  ) {
    return client.menuItem.update({
      where: { id },
      data: {
        isAvailable,
      },
      select: menuItemSelect,
    });
  },

  softDeleteMenuItem(client: PrismaClientLike, id: string) {
    return client.menuItem.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
      select: menuItemSelect,
    });
  },

  restoreMenuItem(client: PrismaClientLike, id: string) {
    return client.menuItem.update({
      where: { id },
      data: {
        deletedAt: null,
      },
      select: menuItemSelect,
    });
  },

  findMenuVariants(
    client: PrismaClientLike,
    args: {
      where?: Prisma.MenuVariantWhereInput;
      skip: number;
      take: number;
    }
  ) {
    return client.menuVariant.findMany({
      where: args.where,
      skip: args.skip,
      take: args.take,
      orderBy: {
        createdAt: "desc",
      },
      select: menuVariantSelect,
    });
  },

  countMenuVariants(client: PrismaClientLike, where?: Prisma.MenuVariantWhereInput) {
    return client.menuVariant.count({
      where,
    });
  },

  findMenuVariantById(client: PrismaClientLike, id: string) {
    return client.menuVariant.findUnique({
      where: { id },
      select: menuVariantSelect,
    });
  },

  findMenuVariantByMenuItemIdAndName(
    client: PrismaClientLike,
    menuItemId: string,
    name: string
  ) {
    return client.menuVariant.findUnique({
      where: {
        menuItemId_name: {
          menuItemId,
          name,
        },
      },
      select: menuVariantSelect,
    });
  },

  createMenuVariant(
    client: PrismaClientLike,
    data: {
      menuItemId: string;
      name: string;
      price: number;
      isDefault?: boolean;
    }
  ) {
    return client.menuVariant.create({
      data: {
        menuItemId: data.menuItemId,
        name: data.name,
        price: data.price,
        isDefault: data.isDefault ?? false,
      },
      select: menuVariantSelect,
    });
  },

  updateMenuVariant(
    client: PrismaClientLike,
    id: string,
    data: {
      name?: string;
      price?: number;
      isDefault?: boolean;
    }
  ) {
    return client.menuVariant.update({
      where: { id },
      data,
      select: menuVariantSelect,
    });
  },

  unsetDefaultMenuVariants(
    client: PrismaClientLike,
    menuItemId: string,
    excludedVariantId?: string
  ) {
    return client.menuVariant.updateMany({
      where: {
        menuItemId,
        deletedAt: null,
        isDefault: true,
        ...(excludedVariantId ? { id: { not: excludedVariantId } } : {}),
      },
      data: {
        isDefault: false,
      },
    });
  },

  softDeleteMenuVariant(client: PrismaClientLike, id: string) {
    return client.menuVariant.update({
      where: { id },
      data: {
        deletedAt: new Date(),
      },
      select: menuVariantSelect,
    });
  },

  restoreMenuVariant(client: PrismaClientLike, id: string) {
    return client.menuVariant.update({
      where: { id },
      data: {
        deletedAt: null,
      },
      select: menuVariantSelect,
    });
  },
};
