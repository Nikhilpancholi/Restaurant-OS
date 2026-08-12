import { prisma } from "../../config/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { Prisma } from "../../generated/prisma/client";

import {
  MENU_CATEGORY_ACCESS,
  MENU_ITEM_ACCESS,
  MENU_PAGINATION,
} from "./menu.constants";
import {
  menuRepository,
  type MenuCategoryRecord,
  type MenuItemRecord,
} from "./menu.repository";
import type {
  CreateMenuCategoryInput,
  CreateMenuItemInput,
  ListMenuCategoriesInput,
  ListMenuItemsInput,
  MenuActor,
  MenuCategoryListResponse,
  MenuItemListResponse,
  MenuItemStatus,
  SafeMenuCategoryResponse,
  SafeMenuItemResponse,
  UpdateMenuCategoryInput,
  UpdateMenuItemAvailabilityInput,
  UpdateMenuItemInput,
} from "./menu.types";

const toSafeMenuCategory = (
  category: MenuCategoryRecord
): SafeMenuCategoryResponse => ({
  id: category.id,
  name: category.name,
  description: category.description,
  displayOrder: category.displayOrder,
  isActive: category.isActive,
  createdAt: category.createdAt,
  updatedAt: category.updatedAt,
});

const toSafeMenuItem = (item: MenuItemRecord): SafeMenuItemResponse => ({
  id: item.id,
  categoryId: item.categoryId,
  category: {
    id: item.category.id,
    name: item.category.name,
  },
  name: item.name,
  description: item.description,
  isAvailable: item.isAvailable,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});

const normalizeName = (name: string) => name.trim();

const normalizeDescription = (description: string) => description.trim();

const normalizeSearch = (search: string) => search.trim();

const isAllowedRole = (roleName: string, allowedRoles: readonly string[]) =>
  allowedRoles.includes(roleName);

const ensureAccess = (actor: MenuActor, allowedRoles: readonly string[]) => {
  if (!isAllowedRole(actor.role.name, allowedRoles)) {
    throw new AppError("Forbidden", 403);
  }
};

const ensureCategoryReadAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_CATEGORY_ACCESS.READ);
};

const ensureCategoryWriteAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_CATEGORY_ACCESS.CREATE);
};

const ensureCategoryUpdateAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_CATEGORY_ACCESS.UPDATE);
};

const ensureCategoryDeleteAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_CATEGORY_ACCESS.DELETE);
};

const ensureCategoryRestoreAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_CATEGORY_ACCESS.RESTORE);
};

const ensureItemReadAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_ITEM_ACCESS.READ);
};

const ensureItemWriteAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_ITEM_ACCESS.CREATE);
};

const ensureItemUpdateAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_ITEM_ACCESS.UPDATE);
};

const ensureItemAvailabilityAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_ITEM_ACCESS.AVAILABILITY);
};

const ensureItemDeleteAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_ITEM_ACCESS.DELETE);
};

const ensureItemRestoreAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_ITEM_ACCESS.RESTORE);
};

const translatePrismaConflict = (error: unknown, fallbackMessage: string): never => {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  ) {
    const target = (error as { meta?: { target?: unknown } }).meta?.target;

    if (Array.isArray(target) && target.includes("name")) {
      throw new AppError("Menu category with this name already exists", 409);
    }

    throw new AppError(fallbackMessage, 409);
  }

  throw error;
};

const buildMenuCategoryWhere = (filters: ListMenuCategoriesInput) => {
  const where: Prisma.MenuCategoryWhereInput = {
    deletedAt: null,
  };

  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search } },
      { description: { contains: filters.search } },
    ];
  }

  if (filters.isActive !== undefined) {
    where.isActive = filters.isActive;
  }

  return where;
};

const buildMenuItemWhere = (filters: ListMenuItemsInput) => {
  const where: Prisma.MenuItemWhereInput = {
    deletedAt: null,
    category: {
      deletedAt: null,
    },
  };

  if (filters.search) {
    where.OR = [
      { name: { contains: filters.search } },
      { description: { contains: filters.search } },
      {
        category: {
          deletedAt: null,
          name: { contains: filters.search },
        },
      },
    ];
  }

  if (filters.categoryId) {
    where.categoryId = filters.categoryId;
  }

  if (filters.isAvailable !== undefined) {
    where.isAvailable = filters.isAvailable;
  }

  return where;
};

const ensureActiveMenuCategory = (category: MenuCategoryRecord | null) => {
  if (!category || category.deletedAt !== null) {
    throw new AppError("Menu category not found", 404);
  }

  return category;
};

const ensureDeletedMenuCategory = (category: MenuCategoryRecord | null) => {
  if (!category) {
    throw new AppError("Menu category not found", 404);
  }

  if (category.deletedAt === null) {
    throw new AppError("Menu category is already active", 409);
  }

  return category;
};

const ensureMenuCategoryForItem = (category: MenuCategoryRecord | null): MenuCategoryRecord => {
  if (!category || category.deletedAt !== null) {
    throw new AppError("Menu category not found", 404);
  }

  return category;
};

const ensureActiveMenuItem = (item: MenuItemRecord | null) => {
  if (!item || item.deletedAt !== null || item.category.deletedAt !== null) {
    throw new AppError("Menu item not found", 404);
  }

  return item;
};

const ensureDeletedMenuItem = (item: MenuItemRecord | null) => {
  if (!item) {
    throw new AppError("Menu item not found", 404);
  }

  if (item.deletedAt === null) {
    throw new AppError("Menu item is already active", 409);
  }

  return item;
};

const ensureUniqueCategoryName = async (name: string, excludedCategoryId?: string) => {
  const existingCategory = await menuRepository.findMenuCategoryByName(prisma, name);

  if (existingCategory && existingCategory.id !== excludedCategoryId) {
    throw new AppError("Menu category with this name already exists", 409);
  }
};

const clampLimit = (limit: number) =>
  Math.min(limit, MENU_PAGINATION.MAX_LIMIT);

export const menuService = {
  async listMenuCategories(
    actor: MenuActor,
    filters: ListMenuCategoriesInput
  ): Promise<MenuCategoryListResponse> {
    ensureCategoryReadAccess(actor);

    const page = filters.page;
    const limit = clampLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where = buildMenuCategoryWhere({
      ...filters,
      limit,
    });

    const [total, categories] = await prisma.$transaction([
      menuRepository.countMenuCategories(prisma, where),
      menuRepository.findMenuCategories(prisma, {
        where,
        skip,
        take: limit,
      }),
    ]);

    return {
      data: categories.map(toSafeMenuCategory),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  },

  async getMenuCategoryById(
    actor: MenuActor,
    id: string
  ): Promise<SafeMenuCategoryResponse> {
    ensureCategoryReadAccess(actor);

    const category = await menuRepository.findMenuCategoryById(prisma, id);
    const activeCategory = ensureActiveMenuCategory(category);

    return toSafeMenuCategory(activeCategory);
  },

  async createMenuCategory(
    actor: MenuActor,
    input: CreateMenuCategoryInput
  ): Promise<SafeMenuCategoryResponse> {
    ensureCategoryWriteAccess(actor);

    const name = normalizeName(input.name);
    const description =
      input.description !== undefined ? normalizeDescription(input.description) : undefined;

    await ensureUniqueCategoryName(name);

    try {
      const category = await menuRepository.createMenuCategory(prisma, {
        name,
        description,
        displayOrder: input.displayOrder,
        isActive: input.isActive,
      });

      return toSafeMenuCategory(category);
    } catch (error) {
      return translatePrismaConflict(error, "Failed to create menu category");
    }
  },

  async updateMenuCategory(
    actor: MenuActor,
    id: string,
    input: UpdateMenuCategoryInput
  ): Promise<SafeMenuCategoryResponse> {
    ensureCategoryUpdateAccess(actor);

    const category = await menuRepository.findMenuCategoryById(prisma, id);
    const activeCategory = ensureActiveMenuCategory(category);

    const updateData: {
      name?: string;
      description?: string | null;
      displayOrder?: number;
      isActive?: boolean;
    } = {};

    if (input.name !== undefined) {
      const normalizedName = normalizeName(input.name);
      await ensureUniqueCategoryName(normalizedName, activeCategory.id);
      updateData.name = normalizedName;
    }

    if (input.description !== undefined) {
      updateData.description = normalizeDescription(input.description);
    }

    if (input.displayOrder !== undefined) {
      updateData.displayOrder = input.displayOrder;
    }

    if (input.isActive !== undefined) {
      updateData.isActive = input.isActive;
    }

    try {
      const updatedCategory = await menuRepository.updateMenuCategory(
        prisma,
        activeCategory.id,
        updateData
      );

      return toSafeMenuCategory(updatedCategory);
    } catch (error) {
      return translatePrismaConflict(error, "Failed to update menu category");
    }
  },

  async deleteMenuCategory(actor: MenuActor, id: string) {
    ensureCategoryDeleteAccess(actor);

    const category = await menuRepository.findMenuCategoryById(prisma, id);
    const activeCategory = ensureActiveMenuCategory(category);

    await menuRepository.softDeleteMenuCategory(prisma, activeCategory.id);

    return {
      deleted: true,
    };
  },

  async restoreMenuCategory(
    actor: MenuActor,
    id: string
  ): Promise<SafeMenuCategoryResponse> {
    ensureCategoryRestoreAccess(actor);

    const category = await menuRepository.findMenuCategoryById(prisma, id);
    const deletedCategory = ensureDeletedMenuCategory(category);

    await ensureUniqueCategoryName(deletedCategory.name, deletedCategory.id);

    try {
      const restoredCategory = await menuRepository.restoreMenuCategory(
        prisma,
        deletedCategory.id
      );

      return toSafeMenuCategory(restoredCategory);
    } catch (error) {
      return translatePrismaConflict(error, "Failed to restore menu category");
    }
  },

  async listMenuItems(
    actor: MenuActor,
    filters: ListMenuItemsInput
  ): Promise<MenuItemListResponse> {
    ensureItemReadAccess(actor);

    const page = filters.page;
    const limit = clampLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where = buildMenuItemWhere({
      ...filters,
      limit,
    });

    const [total, items] = await prisma.$transaction([
      menuRepository.countMenuItems(prisma, where),
      menuRepository.findMenuItems(prisma, {
        where,
        skip,
        take: limit,
      }),
    ]);

    return {
      data: items.map(toSafeMenuItem),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  },

  async getMenuItemById(
    actor: MenuActor,
    id: string
  ): Promise<SafeMenuItemResponse> {
    ensureItemReadAccess(actor);

    const item = await menuRepository.findMenuItemById(prisma, id);
    const activeItem = ensureActiveMenuItem(item);

    return toSafeMenuItem(activeItem);
  },

  async createMenuItem(
    actor: MenuActor,
    input: CreateMenuItemInput
  ): Promise<SafeMenuItemResponse> {
    ensureItemWriteAccess(actor);

    const category = ensureMenuCategoryForItem(
      await menuRepository.findMenuCategoryById(prisma, input.categoryId)
    );

    const name = normalizeName(input.name);
    const description =
      input.description !== undefined ? normalizeDescription(input.description) : undefined;

    try {
      const item = await menuRepository.createMenuItem(prisma, {
        categoryId: category.id,
        name,
        description,
        isAvailable: input.isAvailable,
      });

      return toSafeMenuItem(item);
    } catch (error) {
      return translatePrismaConflict(error, "Failed to create menu item");
    }
  },

  async updateMenuItem(
    actor: MenuActor,
    id: string,
    input: UpdateMenuItemInput
  ): Promise<SafeMenuItemResponse> {
    ensureItemUpdateAccess(actor);

    const item = await menuRepository.findMenuItemById(prisma, id);
    const activeItem = ensureActiveMenuItem(item);

    const updateData: {
      categoryId?: string;
      name?: string;
      description?: string | null;
    } = {};

    if (input.categoryId !== undefined) {
      const category = ensureMenuCategoryForItem(
        await menuRepository.findMenuCategoryById(prisma, input.categoryId)
      );
      updateData.categoryId = category.id;
    }

    if (input.name !== undefined) {
      updateData.name = normalizeName(input.name);
    }

    if (input.description !== undefined) {
      updateData.description = normalizeDescription(input.description);
    }

    try {
      const updatedItem = await menuRepository.updateMenuItem(
        prisma,
        activeItem.id,
        updateData
      );

      return toSafeMenuItem(updatedItem);
    } catch (error) {
      return translatePrismaConflict(error, "Failed to update menu item");
    }
  },

  async updateMenuItemAvailability(
    actor: MenuActor,
    id: string,
    input: UpdateMenuItemAvailabilityInput
  ): Promise<SafeMenuItemResponse> {
    ensureItemAvailabilityAccess(actor);

    const item = await menuRepository.findMenuItemById(prisma, id);
    const activeItem = ensureActiveMenuItem(item);

    const updatedItem = await menuRepository.updateMenuItemAvailability(
      prisma,
      activeItem.id,
      input.isAvailable
    );

    return toSafeMenuItem(updatedItem);
  },

  async deleteMenuItem(actor: MenuActor, id: string) {
    ensureItemDeleteAccess(actor);

    const item = await menuRepository.findMenuItemById(prisma, id);
    const activeItem = ensureActiveMenuItem(item);

    await menuRepository.softDeleteMenuItem(prisma, activeItem.id);

    return {
      deleted: true,
    };
  },

  async restoreMenuItem(
    actor: MenuActor,
    id: string
  ): Promise<SafeMenuItemResponse> {
    ensureItemRestoreAccess(actor);

    const item = await menuRepository.findMenuItemById(prisma, id);
    const deletedItem = ensureDeletedMenuItem(item);

    const category = await menuRepository.findMenuCategoryById(
      prisma,
      deletedItem.categoryId
    );

    if (!category || category.deletedAt !== null) {
      throw new AppError("Cannot restore menu item because its category is deleted", 409);
    }

    try {
      const restoredItem = await menuRepository.restoreMenuItem(prisma, deletedItem.id);

      return toSafeMenuItem(restoredItem);
    } catch (error) {
      return translatePrismaConflict(error, "Failed to restore menu item");
    }
  },
};
