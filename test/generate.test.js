import assert from "node:assert/strict";
import { test } from "node:test";
import {
  generateFallbackQuestion,
  normalizeOptions,
} from "../server/generate.js";

test("fallback question has one correct option and three unique distractors", () => {
  const question = generateFallbackQuestion(
    "force is a vector quantity",
    "Physics",
  );
  assert.ok(question.prompt.length > 0);
  assert.equal(question.options.length, 4);
  assert.equal(question.generatedBy, "fallback");
  const correct = question.options.filter((option) => option.isCorrect);
  assert.equal(correct.length, 1);
  assert.match(correct[0].text, /force is a vector quantity/i);
  const texts = question.options.map((option) => option.text.toLowerCase());
  assert.equal(new Set(texts).size, 4);
  assert.ok(texts.some((text) => text.includes("scalar")));
});

test("normalizeOptions rejects the wrong number of answers", () => {
  assert.throws(() =>
    normalizeOptions([
      { text: "a", isCorrect: true },
      { text: "b", isCorrect: false },
    ]),
  );
});
