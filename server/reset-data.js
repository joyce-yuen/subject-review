import path from "node:path";
import { fileURLToPath } from "node:url";
import { Store } from "./store.js";

const rootDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataFile = process.env.DATA_FILE || path.join(rootDir, "data", "db.json");
const store = new Store(dataFile);
store.reset();
console.log(`Reset study data at ${dataFile}`);
