export const AUTH_COOKIE_NAME = "refresh_token";
export const AUTH_COOKIE_PATH = "/api/v1";

export const AUTH_FAILURE_MESSAGE = "Invalid email or password";
export const AUTH_TOKEN_MISSING_MESSAGE = "Refresh token is required";

export const AUTH_MESSAGES = {
  loginSuccess: "Login successful",
  refreshSuccess: "Token refreshed successfully",
  logoutSuccess: "Logout successful",
  meSuccess: "Authenticated employee fetched successfully",
} as const;
