import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";

import routes from "./routes";
import { notFoundHandler } from "./middlewares/notFound.middleware";
import { errorHandler } from "./middlewares/error.middleware";

const app = express();

app.use(cors({
  origin: true,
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