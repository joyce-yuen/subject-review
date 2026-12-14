import { randomUUID } from "node:crypto";

export function id() {
  return randomUUID();
}

export function now() {
  return new Date().toISOString();
}
