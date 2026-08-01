import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";

const app = express();

// ============================
// Global Middlewares
// ============================

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);

app.use(helmet());

app.use(compression());

app.use(cookieParser());

app.use(express.json());

app.use(
  express.urlencoded({
    extended: true,
  })
);

// ============================
// Health Check
// ============================

app.get("/health", (_, res) => {
  res.status(200).json({
    success: true,
    message: "Restaurant OS API is running 🚀",
    timestamp: new Date().toISOString(),
  });
});

export default app;