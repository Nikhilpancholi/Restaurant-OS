import type { RequestAuthenticatedEmployee } from "../auth/auth.types";

import { MENU_ITEM_STATUSES } from "./menu.constants";

export type MenuItemStatus = (typeof MENU_ITEM_STATUSES)[number];

export type SafeMenuCategoryResponse = {
  id: string;
  name: string;
  description: string | null;
  displayOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type SafeMenuItemCategoryResponse = {
  id: string;
  name: string;
};

export type SafeMenuItemResponse = {
  id: string;
  categoryId: string;
  category: SafeMenuItemCategoryResponse;
  name: string;
  description: string | null;
  isAvailable: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type MenuCategoryListMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

export type MenuCategoryListResponse = {
  data: SafeMenuCategoryResponse[];
  pagination: MenuCategoryListMeta;
};

export type MenuItemListResponse = {
  data: SafeMenuItemResponse[];
  pagination: MenuCategoryListMeta;
};

export type ListMenuCategoriesInput = {
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
};

export type ListMenuItemsInput = {
  page: number;
  limit: number;
  search?: string;
  categoryId?: string;
  isAvailable?: boolean;
};

export type CreateMenuCategoryInput = {
  name: string;
  description?: string;
  displayOrder?: number;
  isActive?: boolean;
};

export type UpdateMenuCategoryInput = {
  name?: string;
  description?: string;
  displayOrder?: number;
  isActive?: boolean;
};

export type CreateMenuItemInput = {
  categoryId: string;
  name: string;
  description?: string;
  isAvailable?: boolean;
};

export type UpdateMenuItemInput = {
  categoryId?: string;
  name?: string;
  description?: string;
};

export type UpdateMenuItemAvailabilityInput = {
  isAvailable: boolean;
};

export type MenuActor = RequestAuthenticatedEmployee;
