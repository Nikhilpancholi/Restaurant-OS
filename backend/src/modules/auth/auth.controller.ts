import type { Request, Response } from "express";
import type { z } from "zod";

import { asyncHandler } from "../../shared/utils/asyncHandler";
import { ApiResponse } from "../../shared/utils/ApiResponse";
import { AppError } from "../../shared/errors/AppError";
import { getValidatedData } from "../../middlewares/validate.middleware";

import { AUTH_COOKIE_NAME, AUTH_MESSAGES } from "./auth.constants";
import { authService } from "./auth.service";
import { loginSchema } from "./auth.validation";

export const login = asyncHandler(async (req: Request, res: Response) => {
  const { body } = getValidatedData<z.output<typeof loginSchema>>(res);
  const { email, password } = body;

  const session = await authService.login(email, password);

  res.cookie(
    AUTH_COOKIE_NAME,
    session.tokens.refreshToken,
    authService.getCookieOptions(session.tokens.refreshToken),
  );

  res.status(200).json(
    new ApiResponse(AUTH_MESSAGES.loginSuccess, {
      employee: session.employee,
      accessToken: session.tokens.accessToken,
    })
  );
});

export const refresh = asyncHandler(async (req: Request, res: Response) => {
  const refreshToken = req.cookies?.[AUTH_COOKIE_NAME] as string | undefined;

  const session = await authService.refresh(refreshToken ?? "");

  res.cookie(
    AUTH_COOKIE_NAME,
    session.tokens.refreshToken,
    authService.getCookieOptions(session.tokens.refreshToken),
  );

  res.status(200).json(
    new ApiResponse(AUTH_MESSAGES.refreshSuccess, {
      accessToken: session.tokens.accessToken,
    })
  );
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  const refreshToken = req.cookies?.[AUTH_COOKIE_NAME] as string | undefined;

  await authService.logout(refreshToken ?? "");

  res.clearCookie(AUTH_COOKIE_NAME, authService.getClearCookieOptions());

  res.status(200).json(
    new ApiResponse(AUTH_MESSAGES.logoutSuccess, {
      loggedOut: true,
    })
  );
});

export const me = asyncHandler(async (req: Request, res: Response) => {
  const employee = req.authenticatedEmployee;

  if (!employee) {
    throw new AppError("Unauthorized", 401);
  }

  res.status(200).json(
    new ApiResponse(AUTH_MESSAGES.meSuccess, {
      employee,
    })
  );
});
