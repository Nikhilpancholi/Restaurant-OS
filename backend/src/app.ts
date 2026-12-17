import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";

import routes from "./routes";
import { notFoundHandler } from "./middlewares/notFound.middleware";
import { errorHandler } from "./middlewares/error.middleware";
import { env } from "./config";

const app = express();

const configuredOrigins = env.CORS_ALLOWED_ORIGINS
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (env.NODE_ENV === "production" && configuredOrigins.length === 0) {
  throw new Error("CORS_ALLOWED_ORIGINS must be configured in production");
}

const isDevelopmentOrigin = (origin: string) =>
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || configuredOrigins.includes(origin) || (env.NODE_ENV !== "production" && isDevelopmentOrigin(origin))) {
      callback(null, true);
      return;
    }

    callback(new Error("Origin is not allowed by CORS"));
  },
  credentials: true,
}));

app.use(helmet());
app.use(compression());
app.use(cookieParser());

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API routes
app.use("/api/v1", routes);

// Must come AFTER routes
app.use(notFoundHandler);

// Must be LAST
app.use(errorHandler);

export default app;


/*
Request
   ↓
Global middleware
   ↓
/api/v1 routes
   ↓
Route doesn't exist?
   ↓
notFoundHandler
   ↓
errorHandler
   ↓
Response
*/