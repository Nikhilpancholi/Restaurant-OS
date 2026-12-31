import { prisma } from "../../config/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { Prisma } from "../../generated/prisma/client";

import {
  MENU_CATEGORY_ACCESS,
  MENU_ITEM_ACCESS,
  MENU_MODIFIER_ACCESS,
  MENU_PAGINATION,
  MENU_MODIFIER_GROUP_ACCESS,
  MENU_VARIANT_ACCESS,
} from "./menu.constants";
import {
  menuRepository,
  type MenuCategoryRecord,
  type MenuItemRecord,
  type MenuModifierGroupRecord,
  type MenuModifierRecord,
  type MenuVariantRecord,
} from "./menu.repository";
import type {
  CreateMenuCategoryInput,
  CreateMenuItemInput,
  CreateMenuModifierGroupInput,
  CreateMenuModifierInput,
  CreateMenuVariantInput,
  ListDeletedMenuChildInput,
  ListMenuCategoriesInput,
  ListMenuItemsInput,
  ListMenuModifierGroupsInput,
  ListMenuModifiersInput,
  ListMenuVariantsInput,
  MenuActor,
  MenuCategoryListResponse,
  MenuItemListResponse,
  MenuModifierGroupListResponse,
  MenuModifierListResponse,
  MenuVariantListResponse,
  SafeMenuCategoryResponse,
  SafeMenuItemResponse,
  SafeMenuModifierGroupResponse,
  SafeMenuModifierResponse,
  SafeMenuVariantResponse,
  UpdateMenuCategoryInput,
  UpdateMenuItemAvailabilityInput,
  UpdateMenuItemInput,
  UpdateMenuModifierAvailabilityInput,
  UpdateMenuModifierGroupInput,
  UpdateMenuModifierInput,
  UpdateMenuVariantInput,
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

const toSafeMenuVariant = (variant: MenuVariantRecord): SafeMenuVariantResponse => ({
  id: variant.id,
  menuItemId: variant.menuItemId,
  menuItem: {
    id: variant.menuItem.id,
    name: variant.menuItem.name,
    isAvailable: variant.menuItem.isAvailable,
    deletedAt: variant.menuItem.deletedAt,
  },
  name: variant.name,
  price: variant.price.toFixed(2),
  isDefault: variant.isDefault,
  createdAt: variant.createdAt,
  updatedAt: variant.updatedAt,
});

const toSafeMenuModifierGroup = (
  group: MenuModifierGroupRecord
): SafeMenuModifierGroupResponse => ({
  id: group.id,
  menuItemId: group.menuItemId,
  menuItem: {
    id: group.menuItem.id,
    name: group.menuItem.name,
    isAvailable: group.menuItem.isAvailable,
    deletedAt: group.menuItem.deletedAt,
  },
  name: group.name,
  isRequired: group.isRequired,
  minSelect: group.minSelect,
  maxSelect: group.maxSelect,
  createdAt: group.createdAt,
  updatedAt: group.updatedAt,
});

const toSafeMenuModifier = (modifier: MenuModifierRecord): SafeMenuModifierResponse => ({
  id: modifier.id,
  modifierGroupId: modifier.modifierGroupId,
  modifierGroup: {
    id: modifier.modifierGroup.id,
    name: modifier.modifierGroup.name,
    deletedAt: modifier.modifierGroup.deletedAt,
    menuItem: {
      id: modifier.modifierGroup.menuItem.id,
      name: modifier.modifierGroup.menuItem.name,
      isAvailable: modifier.modifierGroup.menuItem.isAvailable,
      deletedAt: modifier.modifierGroup.menuItem.deletedAt,
      category: {
        id: modifier.modifierGroup.menuItem.category.id,
        name: modifier.modifierGroup.menuItem.category.name,
        deletedAt: modifier.modifierGroup.menuItem.category.deletedAt,
        isActive: modifier.modifierGroup.menuItem.category.isActive,
      },
    },
  },
  name: modifier.name,
  priceAdjustment: modifier.priceAdjustment.toFixed(2),
  isAvailable: modifier.isAvailable,
  createdAt: modifier.createdAt,
  updatedAt: modifier.updatedAt,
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

const ensureVariantReadAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_VARIANT_ACCESS.READ);
};

const ensureVariantCreateAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_VARIANT_ACCESS.CREATE);
};

const ensureVariantUpdateAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_VARIANT_ACCESS.UPDATE);
};

const ensureVariantDeleteAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_VARIANT_ACCESS.DELETE);
};

const ensureVariantRestoreAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_VARIANT_ACCESS.RESTORE);
};

const ensureModifierGroupReadAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_MODIFIER_GROUP_ACCESS.READ);
};

const ensureModifierGroupCreateAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_MODIFIER_GROUP_ACCESS.CREATE);
};

const ensureModifierGroupUpdateAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_MODIFIER_GROUP_ACCESS.UPDATE);
};

const ensureModifierGroupDeleteAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_MODIFIER_GROUP_ACCESS.DELETE);
};

const ensureModifierGroupRestoreAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_MODIFIER_GROUP_ACCESS.RESTORE);
};

const ensureModifierReadAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_MODIFIER_ACCESS.READ);
};

const ensureModifierCreateAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_MODIFIER_ACCESS.CREATE);
};

const ensureModifierUpdateAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_MODIFIER_ACCESS.UPDATE);
};

const ensureModifierAvailabilityAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_MODIFIER_ACCESS.AVAILABILITY);
};

const ensureModifierDeleteAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_MODIFIER_ACCESS.DELETE);
};

const ensureModifierRestoreAccess = (actor: MenuActor) => {
  ensureAccess(actor, MENU_MODIFIER_ACCESS.RESTORE);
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

const translatePrismaVariantConflict = (error: unknown, fallbackMessage: string): never => {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  ) {
    const target = (error as { meta?: { target?: unknown } }).meta?.target;

    if (
      (Array.isArray(target) &&
        target.includes("menuItemId") &&
        target.includes("name")) ||
      (typeof target === "string" && target.includes("menuItemId_name"))
    ) {
      throw new AppError("Menu variant with this name already exists", 409);
    }

    throw new AppError(fallbackMessage, 409);
  }

  throw error;
};

const translatePrismaModifierGroupConflict = (
  error: unknown,
  fallbackMessage: string
): never => {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  ) {
    const target = (error as { meta?: { target?: unknown } }).meta?.target;

    if (
      (Array.isArray(target) &&
        target.includes("menuItemId") &&
        target.includes("name")) ||
      (typeof target === "string" && target.includes("menuItemId_name"))
    ) {
      throw new AppError("Menu modifier group with this name already exists", 409);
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

const ensureActiveMenuItemForVariant = (item: MenuItemRecord | null) => {
  if (!item || item.deletedAt !== null || item.category.deletedAt !== null) {
    throw new AppError("Menu item not found", 404);
  }

  return item;
};

const ensureActiveMenuItemForModifierGroup = (item: MenuItemRecord | null) => {
  if (!item || item.deletedAt !== null || item.category.deletedAt !== null) {
    throw new AppError("Menu item not found", 404);
  }

  return item;
};

const ensureRestorableMenuItemForVariant = (item: MenuItemRecord | null) => {
  if (!item) {
    throw new AppError("Menu item not found", 404);
  }

  if (item.deletedAt !== null || item.category.deletedAt !== null) {
    throw new AppError("Cannot restore menu variant because its menu item is deleted", 409);
  }

  return item;
};

const ensureRestorableMenuItemForModifierGroup = (item: MenuItemRecord | null) => {
  if (!item) {
    throw new AppError("Menu item not found", 404);
  }

  if (item.deletedAt !== null || item.category.deletedAt !== null) {
    throw new AppError(
      "Cannot restore menu modifier group because its menu item is deleted",
      409
    );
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

const deletedListResult = <T>(data: T[], total: number, page: number, limit: number) => ({
  data,
  pagination: {
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  },
});

const buildMenuVariantWhere = (menuItemId: string) => ({
  deletedAt: null,
  menuItemId,
});

const buildMenuModifierGroupWhere = (menuItemId: string) => ({
  deletedAt: null,
  menuItemId,
  menuItem: {
    deletedAt: null,
    category: {
      deletedAt: null,
    },
  },
});

const buildMenuModifierWhere = (modifierGroupId: string) => ({
  deletedAt: null,
  modifierGroupId,
  modifierGroup: {
    deletedAt: null,
    menuItem: {
      deletedAt: null,
      category: {
        deletedAt: null,
      },
    },
  },
});

const ensureValidModifierGroupSelection = (minSelect: number, maxSelect: number) => {
  if (maxSelect < minSelect) {
    throw new AppError("Max select must be greater than or equal to min select", 400);
  }
};

const parseModifierPriceAdjustment = (value: number | string | undefined): number => {
  if (value === undefined) {
    return 0;
  }

  const parsed = typeof value === "number" ? value : Number(value);

  if (!Number.isFinite(parsed)) {
    throw new AppError("Price adjustment must be a valid monetary value", 400);
  }

  return parsed;
};

const translatePrismaModifierConflict = (
  error: unknown,
  fallbackMessage: string
): never => {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  ) {
    const target = (error as { meta?: { target?: unknown } }).meta?.target;

    if (
      (Array.isArray(target) && target.includes("modifierGroupId") && target.includes("name")) ||
      (typeof target === "string" && target.includes("modifierGroupId_name"))
    ) {
      throw new AppError("Menu modifier with this name already exists", 409);
    }

    throw new AppError(fallbackMessage, 409);
  }

  throw error;
};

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

  async listDeletedMenuCategories(
    actor: MenuActor,
    filters: ListMenuCategoriesInput
  ) {
    ensureCategoryRestoreAccess(actor);
    const page = filters.page;
    const limit = clampLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where: Prisma.MenuCategoryWhereInput = {
      deletedAt: { not: null },
      ...(filters.search
        ? {
            OR: [
              { name: { contains: filters.search } },
              { description: { contains: filters.search } },
            ],
          }
        : {}),
      ...(filters.isActive !== undefined ? { isActive: filters.isActive } : {}),
    };
    const [total, categories] = await prisma.$transaction([
      menuRepository.countMenuCategories(prisma, where),
      menuRepository.findMenuCategories(prisma, { where, skip, take: limit }),
    ]);

    return deletedListResult(
      categories.map(({ id, name, deletedAt }) => ({ id, name, deletedAt })),
      total,
      page,
      limit
    );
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

  async listDeletedMenuItems(actor: MenuActor, filters: ListMenuItemsInput) {
    ensureItemRestoreAccess(actor);
    const page = filters.page;
    const limit = clampLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where: Prisma.MenuItemWhereInput = {
      deletedAt: { not: null },
      ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
      ...(filters.isAvailable !== undefined ? { isAvailable: filters.isAvailable } : {}),
      ...(filters.search
        ? {
            OR: [
              { name: { contains: filters.search } },
              { description: { contains: filters.search } },
              { category: { name: { contains: filters.search } } },
            ],
          }
        : {}),
    };
    const [total, items] = await prisma.$transaction([
      menuRepository.countMenuItems(prisma, where),
      menuRepository.findMenuItems(prisma, { where, skip, take: limit }),
    ]);

    return deletedListResult(
      items.map((item) => ({
        id: item.id,
        categoryId: item.categoryId,
        category: { id: item.category.id, name: item.category.name },
        name: item.name,
        isAvailable: item.isAvailable,
        deletedAt: item.deletedAt,
      })),
      total,
      page,
      limit
    );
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

  async listMenuVariants(
    actor: MenuActor,
    menuItemId: string,
    filters: ListMenuVariantsInput
  ): Promise<MenuVariantListResponse> {
    ensureVariantReadAccess(actor);

    const menuItem = await menuRepository.findMenuItemById(prisma, menuItemId);
    ensureActiveMenuItemForVariant(menuItem);

    const page = filters.page;
    const limit = clampLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where = buildMenuVariantWhere(menuItemId);

    const [total, variants] = await prisma.$transaction([
      menuRepository.countMenuVariants(prisma, where),
      menuRepository.findMenuVariants(prisma, {
        where,
        skip,
        take: limit,
      }),
    ]);

    return {
      data: variants.map(toSafeMenuVariant),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  },

  async listDeletedMenuVariants(
    actor: MenuActor,
    menuItemId: string,
    filters: ListDeletedMenuChildInput
  ) {
    ensureVariantRestoreAccess(actor);
    ensureRestorableMenuItemForVariant(
      await menuRepository.findMenuItemById(prisma, menuItemId)
    );
    const page = filters.page;
    const limit = clampLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where: Prisma.MenuVariantWhereInput = {
      deletedAt: { not: null },
      menuItemId,
      ...(filters.search ? { name: { contains: filters.search } } : {}),
    };
    const [total, variants] = await prisma.$transaction([
      menuRepository.countMenuVariants(prisma, where),
      menuRepository.findMenuVariants(prisma, { where, skip, take: limit }),
    ]);

    return deletedListResult(
      variants.map((variant) => ({
        id: variant.id,
        menuItemId: variant.menuItemId,
        name: variant.name,
        price: variant.price.toFixed(2),
        isDefault: variant.isDefault,
        deletedAt: variant.deletedAt,
      })),
      total,
      page,
      limit
    );
  },

  async listMenuModifierGroups(
    actor: MenuActor,
    menuItemId: string,
    filters: ListMenuModifierGroupsInput
  ): Promise<MenuModifierGroupListResponse> {
    ensureModifierGroupReadAccess(actor);

    const menuItem = await menuRepository.findMenuItemById(prisma, menuItemId);
    ensureActiveMenuItemForModifierGroup(menuItem);

    const page = filters.page;
    const limit = clampLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where = buildMenuModifierGroupWhere(menuItemId);

    const [total, groups] = await prisma.$transaction([
      menuRepository.countMenuModifierGroups(prisma, where),
      menuRepository.findMenuModifierGroups(prisma, {
        where,
        skip,
        take: limit,
      }),
    ]);

    return {
      data: groups.map(toSafeMenuModifierGroup),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  },

  async listDeletedMenuModifierGroups(
    actor: MenuActor,
    menuItemId: string,
    filters: ListDeletedMenuChildInput
  ) {
    ensureModifierGroupRestoreAccess(actor);
    ensureRestorableMenuItemForModifierGroup(
      await menuRepository.findMenuItemById(prisma, menuItemId)
    );
    const page = filters.page;
    const limit = clampLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where: Prisma.ModifierGroupWhereInput = {
      deletedAt: { not: null },
      menuItemId,
      ...(filters.search ? { name: { contains: filters.search } } : {}),
    };
    const [total, groups] = await prisma.$transaction([
      menuRepository.countMenuModifierGroups(prisma, where),
      menuRepository.findMenuModifierGroups(prisma, { where, skip, take: limit }),
    ]);

    return deletedListResult(
      groups.map((group) => ({
        id: group.id,
        menuItemId: group.menuItemId,
        name: group.name,
        isRequired: group.isRequired,
        minSelect: group.minSelect,
        maxSelect: group.maxSelect,
        deletedAt: group.deletedAt,
      })),
      total,
      page,
      limit
    );
  },

  async getMenuModifierGroupById(
    actor: MenuActor,
    id: string
  ): Promise<SafeMenuModifierGroupResponse> {
    ensureModifierGroupReadAccess(actor);

    const group = await menuRepository.findMenuModifierGroupById(prisma, id);

    if (!group || group.deletedAt !== null) {
      throw new AppError("Menu modifier group not found", 404);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, group.menuItemId);
    ensureActiveMenuItemForModifierGroup(menuItem);

    return toSafeMenuModifierGroup(group);
  },

  async createMenuModifierGroup(
    actor: MenuActor,
    menuItemId: string,
    input: CreateMenuModifierGroupInput
  ): Promise<SafeMenuModifierGroupResponse> {
    ensureModifierGroupCreateAccess(actor);

    const menuItem = await menuRepository.findMenuItemById(prisma, menuItemId);
    ensureActiveMenuItemForModifierGroup(menuItem);

    const name = normalizeName(input.name);
    const minSelect = input.minSelect ?? 0;
    const maxSelect = input.maxSelect ?? 1;

    ensureValidModifierGroupSelection(minSelect, maxSelect);

    const existingGroup = await menuRepository.findMenuModifierGroupByMenuItemIdAndName(
      prisma,
      menuItemId,
      name
    );

    if (existingGroup) {
      throw new AppError("Menu modifier group with this name already exists", 409);
    }

    try {
      const group = await menuRepository.createMenuModifierGroup(prisma, {
        menuItemId,
        name,
        isRequired: input.isRequired,
        minSelect,
        maxSelect,
      });

      return toSafeMenuModifierGroup(group);
    } catch (error) {
      return translatePrismaModifierGroupConflict(error, "Failed to create menu modifier group");
    }
  },

  async updateMenuModifierGroup(
    actor: MenuActor,
    id: string,
    input: UpdateMenuModifierGroupInput
  ): Promise<SafeMenuModifierGroupResponse> {
    ensureModifierGroupUpdateAccess(actor);

    const group = await menuRepository.findMenuModifierGroupById(prisma, id);

    if (!group || group.deletedAt !== null) {
      throw new AppError("Menu modifier group not found", 404);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, group.menuItemId);
    ensureActiveMenuItemForModifierGroup(menuItem);

    const updateData: {
      name?: string;
      isRequired?: boolean;
      minSelect?: number;
      maxSelect?: number;
    } = {};

    if (input.name !== undefined) {
      const normalizedName = normalizeName(input.name);
      const existingGroup = await menuRepository.findMenuModifierGroupByMenuItemIdAndName(
        prisma,
        group.menuItemId,
        normalizedName
      );

      if (existingGroup && existingGroup.id !== group.id) {
        throw new AppError("Menu modifier group with this name already exists", 409);
      }

      updateData.name = normalizedName;
    }

    if (input.isRequired !== undefined) {
      updateData.isRequired = input.isRequired;
    }

    const nextMinSelect = input.minSelect ?? group.minSelect;
    const nextMaxSelect = input.maxSelect ?? group.maxSelect;

    if (input.minSelect !== undefined || input.maxSelect !== undefined) {
      ensureValidModifierGroupSelection(nextMinSelect, nextMaxSelect);
      updateData.minSelect = nextMinSelect;
      updateData.maxSelect = nextMaxSelect;
    }

    try {
      const updatedGroup = await menuRepository.updateMenuModifierGroup(
        prisma,
        group.id,
        updateData
      );

      return toSafeMenuModifierGroup(updatedGroup);
    } catch (error) {
      return translatePrismaModifierGroupConflict(error, "Failed to update menu modifier group");
    }
  },

  async deleteMenuModifierGroup(actor: MenuActor, id: string) {
    ensureModifierGroupDeleteAccess(actor);

    const group = await menuRepository.findMenuModifierGroupById(prisma, id);

    if (!group || group.deletedAt !== null) {
      throw new AppError("Menu modifier group not found", 404);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, group.menuItemId);
    ensureActiveMenuItemForModifierGroup(menuItem);

    await menuRepository.softDeleteMenuModifierGroup(prisma, group.id);

    return {
      deleted: true,
    };
  },

  async restoreMenuModifierGroup(
    actor: MenuActor,
    id: string
  ): Promise<SafeMenuModifierGroupResponse> {
    ensureModifierGroupRestoreAccess(actor);

    const group = await menuRepository.findMenuModifierGroupById(prisma, id);

    if (!group) {
      throw new AppError("Menu modifier group not found", 404);
    }

    if (group.deletedAt === null) {
      throw new AppError("Menu modifier group is already active", 409);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, group.menuItemId);
    ensureRestorableMenuItemForModifierGroup(menuItem);

    const existingGroup = await menuRepository.findMenuModifierGroupByMenuItemIdAndName(
      prisma,
      group.menuItemId,
      group.name
    );

    if (existingGroup && existingGroup.id !== group.id) {
      throw new AppError("Menu modifier group with this name already exists", 409);
    }

    try {
      const restoredGroup = await menuRepository.restoreMenuModifierGroup(prisma, group.id);

      return toSafeMenuModifierGroup(restoredGroup);
    } catch (error) {
      return translatePrismaModifierGroupConflict(
        error,
        "Failed to restore menu modifier group"
      );
    }
  },

  async getMenuVariantById(
    actor: MenuActor,
    id: string
  ): Promise<SafeMenuVariantResponse> {
    ensureVariantReadAccess(actor);

    const variant = await menuRepository.findMenuVariantById(prisma, id);

    if (!variant || variant.deletedAt !== null) {
      throw new AppError("Menu variant not found", 404);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, variant.menuItemId);
    ensureActiveMenuItemForVariant(menuItem);

    return toSafeMenuVariant(variant);
  },

  async createMenuVariant(
    actor: MenuActor,
    menuItemId: string,
    input: CreateMenuVariantInput
  ): Promise<SafeMenuVariantResponse> {
    ensureVariantCreateAccess(actor);

    const menuItem = await menuRepository.findMenuItemById(prisma, menuItemId);
    ensureActiveMenuItemForVariant(menuItem);

    const name = normalizeName(input.name);
    const existingVariant = await menuRepository.findMenuVariantByMenuItemIdAndName(
      prisma,
      menuItemId,
      name
    );

    if (existingVariant) {
      throw new AppError("Menu variant with this name already exists", 409);
    }

    const executeCreate = async (client: Prisma.TransactionClient | typeof prisma) => {
      if (input.isDefault) {
        await menuRepository.unsetDefaultMenuVariants(client, menuItemId);
      }

      return menuRepository.createMenuVariant(client, {
        menuItemId,
        name,
        price: input.price,
        isDefault: input.isDefault,
      });
    };

    try {
      const variant = await prisma.$transaction(async (transaction) =>
        executeCreate(transaction)
      );

      return toSafeMenuVariant(variant);
    } catch (error) {
      return translatePrismaVariantConflict(error, "Failed to create menu variant");
    }
  },

  async updateMenuVariant(
    actor: MenuActor,
    id: string,
    input: UpdateMenuVariantInput
  ): Promise<SafeMenuVariantResponse> {
    ensureVariantUpdateAccess(actor);

    const variant = await menuRepository.findMenuVariantById(prisma, id);

    if (!variant || variant.deletedAt !== null) {
      throw new AppError("Menu variant not found", 404);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, variant.menuItemId);
    ensureActiveMenuItemForVariant(menuItem);

    const updateData: {
      name?: string;
      price?: number;
      isDefault?: boolean;
    } = {};

    if (input.name !== undefined) {
      const normalizedName = normalizeName(input.name);
      const existingVariant = await menuRepository.findMenuVariantByMenuItemIdAndName(
        prisma,
        variant.menuItemId,
        normalizedName
      );

      if (existingVariant && existingVariant.id !== variant.id) {
        throw new AppError("Menu variant with this name already exists", 409);
      }

      updateData.name = normalizedName;
    }

    if (input.price !== undefined) {
      updateData.price = input.price;
    }

    if (input.isDefault !== undefined) {
      updateData.isDefault = input.isDefault;
    }

    const executeUpdate = async (client: Prisma.TransactionClient | typeof prisma) => {
      if (input.isDefault) {
        await menuRepository.unsetDefaultMenuVariants(
          client,
          variant.menuItemId,
          variant.id
        );
      }

      return menuRepository.updateMenuVariant(client, variant.id, updateData);
    };

    try {
      const updatedVariant = await prisma.$transaction(async (transaction) =>
        executeUpdate(transaction)
      );

      return toSafeMenuVariant(updatedVariant);
    } catch (error) {
      return translatePrismaVariantConflict(error, "Failed to update menu variant");
    }
  },

  async deleteMenuVariant(actor: MenuActor, id: string) {
    ensureVariantDeleteAccess(actor);

    const variant = await menuRepository.findMenuVariantById(prisma, id);

    if (!variant || variant.deletedAt !== null) {
      throw new AppError("Menu variant not found", 404);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, variant.menuItemId);
    ensureActiveMenuItemForVariant(menuItem);

    await menuRepository.softDeleteMenuVariant(prisma, variant.id);

    return {
      deleted: true,
    };
  },

  async restoreMenuVariant(
    actor: MenuActor,
    id: string
  ): Promise<SafeMenuVariantResponse> {
    ensureVariantRestoreAccess(actor);

    const variant = await menuRepository.findMenuVariantById(prisma, id);

    if (!variant) {
      throw new AppError("Menu variant not found", 404);
    }

    if (variant.deletedAt === null) {
      throw new AppError("Menu variant is already active", 409);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, variant.menuItemId);
    ensureRestorableMenuItemForVariant(menuItem);

    const existingVariant = await menuRepository.findMenuVariantByMenuItemIdAndName(
      prisma,
      variant.menuItemId,
      variant.name
    );

    if (existingVariant && existingVariant.id !== variant.id) {
      throw new AppError("Menu variant with this name already exists", 409);
    }

    const executeRestore = async (client: Prisma.TransactionClient | typeof prisma) => {
      if (variant.isDefault) {
        await menuRepository.unsetDefaultMenuVariants(client, variant.menuItemId, variant.id);
      }

      return menuRepository.restoreMenuVariant(client, variant.id);
    };

    try {
      const restoredVariant = await prisma.$transaction(async (transaction) =>
        executeRestore(transaction)
      );

      return toSafeMenuVariant(restoredVariant);
    } catch (error) {
      return translatePrismaVariantConflict(error, "Failed to restore menu variant");
    }
  },

  async listMenuModifiers(
    actor: MenuActor,
    modifierGroupId: string,
    filters: ListMenuModifiersInput
  ): Promise<MenuModifierListResponse> {
    ensureModifierReadAccess(actor);

    const group = await menuRepository.findMenuModifierGroupById(prisma, modifierGroupId);
    if (!group || group.deletedAt !== null) {
      throw new AppError("Menu modifier group not found", 404);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, group.menuItemId);
    ensureActiveMenuItemForModifierGroup(menuItem);

    const page = filters.page;
    const limit = clampLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where = buildMenuModifierWhere(modifierGroupId);

    const [total, modifiers] = await prisma.$transaction([
      menuRepository.countMenuModifiers(prisma, where),
      menuRepository.findMenuModifiers(prisma, {
        where,
        skip,
        take: limit,
      }),
    ]);

    return {
      data: modifiers.map(toSafeMenuModifier),
      pagination: {
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      },
    };
  },

  async listDeletedMenuModifiers(
    actor: MenuActor,
    modifierGroupId: string,
    filters: ListDeletedMenuChildInput
  ) {
    ensureModifierRestoreAccess(actor);
    const group = await menuRepository.findMenuModifierGroupById(prisma, modifierGroupId);
    if (!group || group.deletedAt !== null) {
      throw new AppError("Menu modifier group not found", 404);
    }
    ensureRestorableMenuItemForModifierGroup(
      await menuRepository.findMenuItemById(prisma, group.menuItemId)
    );
    const page = filters.page;
    const limit = clampLimit(filters.limit);
    const skip = (page - 1) * limit;
    const where: Prisma.ModifierWhereInput = {
      deletedAt: { not: null },
      modifierGroupId,
      ...(filters.search ? { name: { contains: filters.search } } : {}),
    };
    const [total, modifiers] = await prisma.$transaction([
      menuRepository.countMenuModifiers(prisma, where),
      menuRepository.findMenuModifiers(prisma, { where, skip, take: limit }),
    ]);

    return deletedListResult(
      modifiers.map((modifier) => ({
        id: modifier.id,
        modifierGroupId: modifier.modifierGroupId,
        name: modifier.name,
        priceAdjustment: modifier.priceAdjustment.toFixed(2),
        isAvailable: modifier.isAvailable,
        deletedAt: modifier.deletedAt,
      })),
      total,
      page,
      limit
    );
  },

  async getMenuModifierById(
    actor: MenuActor,
    id: string
  ): Promise<SafeMenuModifierResponse> {
    ensureModifierReadAccess(actor);

    const modifier = await menuRepository.findMenuModifierById(prisma, id);
    if (!modifier || modifier.deletedAt !== null) {
      throw new AppError("Menu modifier not found", 404);
    }

    const group = await menuRepository.findMenuModifierGroupById(prisma, modifier.modifierGroupId);
    if (!group || group.deletedAt !== null) {
      throw new AppError("Menu modifier group not found", 404);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, group.menuItemId);
    ensureActiveMenuItemForModifierGroup(menuItem);

    return toSafeMenuModifier(modifier);
  },

  async createMenuModifier(
    actor: MenuActor,
    modifierGroupId: string,
    input: CreateMenuModifierInput
  ): Promise<SafeMenuModifierResponse> {
    ensureModifierCreateAccess(actor);

    const group = await menuRepository.findMenuModifierGroupById(prisma, modifierGroupId);
    if (!group || group.deletedAt !== null) {
      throw new AppError("Menu modifier group not found", 404);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, group.menuItemId);
    ensureActiveMenuItemForModifierGroup(menuItem);

    const name = normalizeName(input.name);
    const priceAdjustment = parseModifierPriceAdjustment(input.priceAdjustment ?? 0);

    const existingModifier = await menuRepository.findMenuModifierByModifierGroupIdAndName(
      prisma,
      group.id,
      name
    );

    if (existingModifier) {
      throw new AppError("Menu modifier with this name already exists", 409);
    }

    try {
      const modifier = await menuRepository.createMenuModifier(prisma, {
        modifierGroupId: group.id,
        name,
        priceAdjustment,
        isAvailable: input.isAvailable,
      });

      return toSafeMenuModifier(modifier);
    } catch (error) {
      return translatePrismaModifierConflict(error, "Failed to create menu modifier");
    }
  },

  async updateMenuModifier(
    actor: MenuActor,
    id: string,
    input: UpdateMenuModifierInput
  ): Promise<SafeMenuModifierResponse> {
    ensureModifierUpdateAccess(actor);

    const modifier = await menuRepository.findMenuModifierById(prisma, id);
    if (!modifier || modifier.deletedAt !== null) {
      throw new AppError("Menu modifier not found", 404);
    }

    const group = await menuRepository.findMenuModifierGroupById(prisma, modifier.modifierGroupId);
    if (!group || group.deletedAt !== null) {
      throw new AppError("Menu modifier group not found", 404);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, group.menuItemId);
    ensureActiveMenuItemForModifierGroup(menuItem);

    const updateData: {
      name?: string;
      priceAdjustment?: number;
      isAvailable?: boolean;
    } = {};

    if (input.name !== undefined) {
      const normalizedName = normalizeName(input.name);
      const existingModifier = await menuRepository.findMenuModifierByModifierGroupIdAndName(
        prisma,
        group.id,
        normalizedName
      );

      if (existingModifier && existingModifier.id !== modifier.id) {
        throw new AppError("Menu modifier with this name already exists", 409);
      }

      updateData.name = normalizedName;
    }

    if (input.priceAdjustment !== undefined) {
      updateData.priceAdjustment = parseModifierPriceAdjustment(input.priceAdjustment);
    }

    if (input.isAvailable !== undefined) {
      updateData.isAvailable = input.isAvailable;
    }

    try {
      const updatedModifier = await menuRepository.updateMenuModifier(prisma, modifier.id, updateData);
      return toSafeMenuModifier(updatedModifier);
    } catch (error) {
      return translatePrismaModifierConflict(error, "Failed to update menu modifier");
    }
  },

  async updateMenuModifierAvailability(
    actor: MenuActor,
    id: string,
    input: UpdateMenuModifierAvailabilityInput
  ): Promise<SafeMenuModifierResponse> {
    ensureModifierAvailabilityAccess(actor);

    const modifier = await menuRepository.findMenuModifierById(prisma, id);
    if (!modifier || modifier.deletedAt !== null) {
      throw new AppError("Menu modifier not found", 404);
    }

    const group = await menuRepository.findMenuModifierGroupById(prisma, modifier.modifierGroupId);
    if (!group || group.deletedAt !== null) {
      throw new AppError("Menu modifier group not found", 404);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, group.menuItemId);
    ensureActiveMenuItemForModifierGroup(menuItem);

    const updatedModifier = await menuRepository.updateMenuModifierAvailability(
      prisma,
      modifier.id,
      input.isAvailable
    );

    return toSafeMenuModifier(updatedModifier);
  },

  async deleteMenuModifier(actor: MenuActor, id: string) {
    ensureModifierDeleteAccess(actor);

    const modifier = await menuRepository.findMenuModifierById(prisma, id);
    if (!modifier || modifier.deletedAt !== null) {
      throw new AppError("Menu modifier not found", 404);
    }

    const group = await menuRepository.findMenuModifierGroupById(prisma, modifier.modifierGroupId);
    if (!group || group.deletedAt !== null) {
      throw new AppError("Menu modifier group not found", 404);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, group.menuItemId);
    ensureActiveMenuItemForModifierGroup(menuItem);

    await menuRepository.softDeleteMenuModifier(prisma, modifier.id);

    return {
      deleted: true,
    };
  },

  async restoreMenuModifier(
    actor: MenuActor,
    id: string
  ): Promise<SafeMenuModifierResponse> {
    ensureModifierRestoreAccess(actor);

    const modifier = await menuRepository.findMenuModifierById(prisma, id);
    if (!modifier) {
      throw new AppError("Menu modifier not found", 404);
    }

    if (modifier.deletedAt === null) {
      throw new AppError("Menu modifier is already active", 409);
    }

    const group = await menuRepository.findMenuModifierGroupById(prisma, modifier.modifierGroupId);
    if (!group || group.deletedAt !== null) {
      throw new AppError("Menu modifier group not found", 404);
    }

    const menuItem = await menuRepository.findMenuItemById(prisma, group.menuItemId);
    ensureRestorableMenuItemForModifierGroup(menuItem);

    const existingModifier = await menuRepository.findMenuModifierByModifierGroupIdAndName(
      prisma,
      group.id,
      modifier.name
    );

    if (existingModifier && existingModifier.id !== modifier.id) {
      throw new AppError("Menu modifier with this name already exists", 409);
    }

    try {
      const restoredModifier = await menuRepository.restoreMenuModifier(prisma, modifier.id);
      return toSafeMenuModifier(restoredModifier);
    } catch (error) {
      return translatePrismaModifierConflict(error, "Failed to restore menu modifier");
    }
  },
};
