import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
  generateFallbackQuestion,
  generateQuestion,
  hasAiGeneration,
  hasAlibabaKey,
  hasOpenAiKey,
  normalizeOptions,
  parseAiJson,
  resolveAlibabaBaseUrl,
  resolveAlibabaModel,
} from "../server/generate.js";

const ENV_KEYS = [
  "DASHSCOPE_API_KEY",
  "DASHSCOPE_REGION",
  "DASHSCOPE_BASE_URL",
  "DASHSCOPE_MODEL",
  "OPENAI_API_KEY",
];

const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
});

function sampleAiJson(overrides = {}) {
  return {
    prompt: "Which statement about force is correct?",
    correct: "Force is a vector quantity",
    distractors: [
      "Force is a scalar quantity",
      "Force has magnitude but no direction",
      "Force is the same as mass",
    ],
    ...overrides,
  };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function chatPayload(content) {
  return { choices: [{ message: { content } }] };
}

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

test("parseAiJson reads raw JSON, markdown fences, and surrounding prose", () => {
  const payload = sampleAiJson();
  assert.deepEqual(parseAiJson(JSON.stringify(payload)), payload);
  assert.deepEqual(
    parseAiJson(`Here is the question:\n\`\`\`json\n${JSON.stringify(payload)}\n\`\`\`\nThanks.`),
    payload,
  );
  assert.deepEqual(
    parseAiJson(`\`\`\`\n${JSON.stringify(payload)}\n\`\`\``),
    payload,
  );
});

test("resolveAlibabaBaseUrl defaults to Hong Kong and maps shared regions", () => {
  delete process.env.DASHSCOPE_BASE_URL;
  delete process.env.DASHSCOPE_REGION;
  assert.equal(
    resolveAlibabaBaseUrl(),
    "https://cn-hongkong.dashscope.aliyuncs.com/compatible-mode/v1",
  );

  process.env.DASHSCOPE_REGION = "singapore";
  assert.equal(
    resolveAlibabaBaseUrl(),
    "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
  );

  process.env.DASHSCOPE_REGION = "Beijing";
  assert.equal(
    resolveAlibabaBaseUrl(),
    "https://dashscope.aliyuncs.com/compatible-mode/v1",
  );

  process.env.DASHSCOPE_REGION = "us";
  assert.equal(
    resolveAlibabaBaseUrl(),
    "https://dashscope-us.aliyuncs.com/compatible-mode/v1",
  );

  process.env.DASHSCOPE_REGION = "Hong Kong";
  assert.equal(
    resolveAlibabaBaseUrl(),
    "https://cn-hongkong.dashscope.aliyuncs.com/compatible-mode/v1",
  );
});

test("DASHSCOPE_BASE_URL overrides region, including a workspace domain", () => {
  process.env.DASHSCOPE_REGION = "singapore";
  process.env.DASHSCOPE_BASE_URL =
    "https://workspace-123.cn-hongkong.maas.aliyuncs.com/compatible-mode/v1/";
  assert.equal(
    resolveAlibabaBaseUrl(),
    "https://workspace-123.cn-hongkong.maas.aliyuncs.com/compatible-mode/v1",
  );
});

test("resolveAlibabaModel defaults to qwen-plus", () => {
  delete process.env.DASHSCOPE_MODEL;
  assert.equal(resolveAlibabaModel(), "qwen-plus");
  process.env.DASHSCOPE_MODEL = "qwen-turbo";
  assert.equal(resolveAlibabaModel(), "qwen-turbo");
});

test("hasAiGeneration is true for Alibaba or OpenAI keys, and Alibaba is detected", () => {
  delete process.env.DASHSCOPE_API_KEY;
  delete process.env.OPENAI_API_KEY;
  assert.equal(hasAlibabaKey(), false);
  assert.equal(hasOpenAiKey(), false);
  assert.equal(hasAiGeneration(), false);

  process.env.OPENAI_API_KEY = "sk-openai";
  assert.equal(hasAiGeneration(), true);

  delete process.env.OPENAI_API_KEY;
  process.env.DASHSCOPE_API_KEY = "sk-dashscope";
  assert.equal(hasAlibabaKey(), true);
  assert.equal(hasAiGeneration(), true);
});

test("generateQuestion uses DashScope Hong Kong when an Alibaba key is set", async () => {
  process.env.DASHSCOPE_API_KEY = "sk-dashscope-test";
  delete process.env.DASHSCOPE_REGION;
  delete process.env.DASHSCOPE_BASE_URL;
  delete process.env.OPENAI_API_KEY;

  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url: String(url), options };
    return jsonResponse(chatPayload(`\`\`\`json\n${JSON.stringify(sampleAiJson())}\n\`\`\``));
  };

  const question = await generateQuestion("Force is a vector quantity", "Physics");
  assert.equal(question.generatedBy, "ai");
  assert.equal(question.options.length, 4);
  assert.equal(question.options.filter((option) => option.isCorrect).length, 1);
  assert.equal(
    captured.url,
    "https://cn-hongkong.dashscope.aliyuncs.com/compatible-mode/v1/chat/completions",
  );
  assert.equal(captured.options.headers.Authorization, "Bearer sk-dashscope-test");
  assert.equal(captured.options.headers["Content-Type"], "application/json");
  const body = JSON.parse(captured.options.body);
  assert.equal(body.model, "qwen-plus");
});

test("generateQuestion prefers Alibaba when both keys are set", async () => {
  process.env.DASHSCOPE_API_KEY = "sk-dashscope-test";
  process.env.OPENAI_API_KEY = "sk-openai-test";
  process.env.DASHSCOPE_REGION = "singapore";

  let capturedUrl;
  globalThis.fetch = async (url) => {
    capturedUrl = String(url);
    return jsonResponse(chatPayload(JSON.stringify(sampleAiJson())));
  };

  const question = await generateQuestion("Force is a vector quantity", "Physics");
  assert.equal(question.generatedBy, "ai");
  assert.equal(
    capturedUrl,
    "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions",
  );
  assert.ok(!capturedUrl.includes("api.openai.com"));
});

test("generateQuestion still uses OpenAI when only OPENAI_API_KEY is set", async () => {
  delete process.env.DASHSCOPE_API_KEY;
  process.env.OPENAI_API_KEY = "sk-openai-test";

  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url: String(url), options };
    return jsonResponse(chatPayload(JSON.stringify(sampleAiJson())));
  };

  const question = await generateQuestion("Force is a vector quantity", "Physics");
  assert.equal(question.generatedBy, "ai");
  assert.equal(captured.url, "https://api.openai.com/v1/chat/completions");
  assert.equal(captured.options.headers.Authorization, "Bearer sk-openai-test");
  const body = JSON.parse(captured.options.body);
  assert.equal(body.model, "gpt-4o-mini");
});

test("generateQuestion retries without response_format when json_object is rejected", async () => {
  process.env.DASHSCOPE_API_KEY = "sk-dashscope-test";
  const calls = [];

  globalThis.fetch = async (url, options) => {
    const body = JSON.parse(options.body);
    calls.push(body);
    if (body.response_format) {
      return new Response("json_object is not supported", { status: 400 });
    }
    return jsonResponse(chatPayload(JSON.stringify(sampleAiJson())));
  };

  const question = await generateQuestion("Force is a vector quantity", "Physics");
  assert.equal(question.generatedBy, "ai");
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].response_format, { type: "json_object" });
  assert.equal(calls[1].response_format, undefined);
});

test("generateQuestion uses the fallback generator when the AI call fails", async () => {
  process.env.DASHSCOPE_API_KEY = "sk-dashscope-test";
  globalThis.fetch = async () => {
    throw new Error("network down");
  };

  const question = await generateQuestion("Force is a vector quantity", "Physics");
  assert.equal(question.generatedBy, "fallback");
  assert.equal(question.options.length, 4);
  assert.equal(question.options.filter((option) => option.isCorrect).length, 1);
});

test("generateQuestion falls back when AI JSON cannot be parsed", async () => {
  process.env.DASHSCOPE_API_KEY = "sk-dashscope-test";
  globalThis.fetch = async () => jsonResponse(chatPayload("not json at all"));

  const question = await generateQuestion("Force is a vector quantity", "Physics");
  assert.equal(question.generatedBy, "fallback");
});
