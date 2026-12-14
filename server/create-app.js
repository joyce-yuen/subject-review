import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createApi } from "./api.js";

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

export function createApp(store) {
  const app = express();
  app.use(express.json({ limit: "1mb" }));
  app.use("/api", createApi(store));
  app.use(express.static(path.join(rootDir, "public")));
  return app;
}
