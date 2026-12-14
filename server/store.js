import fs from "node:fs";
import path from "node:path";
import { emptyDb, seedDb } from "./seed.js";

export class Store {
  constructor(filePath) {
    this.filePath = filePath;
  }

  load() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    if (!fs.existsSync(this.filePath)) {
      this.data = seedDb();
      this.save();
      return this.data;
    }
    const raw = fs.readFileSync(this.filePath, "utf8");
    this.data = { ...emptyDb(), ...JSON.parse(raw) };
    return this.data;
  }

  save() {
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), "utf8");
    try {
      fs.renameSync(tmp, this.filePath);
    } catch {
      fs.copyFileSync(tmp, this.filePath);
      fs.unlinkSync(tmp);
    }
  }

  reset() {
    this.data = seedDb();
    this.save();
    return this.data;
  }
}

export function findById(list, id) {
  return list.find((item) => item.id === id) ?? null;
}

export function removeById(list, id) {
  const index = list.findIndex((item) => item.id === id);
  if (index === -1) return false;
  list.splice(index, 1);
  return true;
}
