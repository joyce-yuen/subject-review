import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Store } from "./store.js";
import { createApp } from "./create-app.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, "..");
const dataFile = process.env.DATA_FILE || path.join(rootDir, "data", "db.json");

loadDotEnv(path.join(rootDir, ".env"));

const store = new Store(dataFile);
store.load();

const app = createApp(store);
const port = Number(process.env.PORT) || 3000;

const server = app.listen(port, () => {
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  if (nodeMajor !== 20) {
    console.warn(
      `This app is meant for Node.js 20. You are on ${process.version}. It may still run, but Node 20 is the supported version.`,
    );
  }
  console.log(`Study Review is running at http://localhost:${port}`);
});

function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  const text = fs.readFileSync(filePath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const index = trimmed.indexOf("=");
    if (index === -1) continue;
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

export { app, server, store };
