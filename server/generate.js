import { id } from "./ids.js";

const ANTONYM_PAIRS = [
  ["vector", "scalar"],
  ["scalar", "vector"],
  ["speed", "velocity"],
  ["velocity", "speed"],
  ["mass", "weight"],
  ["weight", "mass"],
  ["kinetic", "potential"],
  ["potential", "kinetic"],
  ["increase", "decrease"],
  ["decrease", "increase"],
  ["positive", "negative"],
  ["negative", "positive"],
  ["conductor", "insulator"],
  ["insulator", "conductor"],
  ["metal", "non-metal"],
  ["acid", "base"],
  ["solid", "liquid"],
  ["liquid", "gas"],
  ["series", "parallel"],
  ["parallel", "series"],
  ["proton", "electron"],
  ["always", "never"],
  ["never", "always"],
  ["more", "less"],
  ["less", "more"],
  ["greater", "smaller"],
  ["true", "false"],
  ["false", "true"],
];

const COPULA = /\b(is|are|was|were)\b/i;

export function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function normalizeOptions(options) {
  if (!Array.isArray(options) || options.length !== 4) {
    throw new Error("A question must have exactly 4 options");
  }
  const correctCount = options.filter((option) => option.isCorrect).length;
  if (correctCount !== 1) {
    throw new Error("A question must have exactly 1 correct option");
  }
  const texts = options.map((option) => String(option.text || "").trim());
  if (texts.some((text) => !text)) {
    throw new Error("Every option needs some text");
  }
  const unique = new Set(texts.map((text) => text.toLowerCase()));
  if (unique.size !== 4) {
    throw new Error("Options must be unique");
  }
  return options.map((option) => ({
    id: option.id || id(),
    text: String(option.text).trim(),
    isCorrect: Boolean(option.isCorrect),
  }));
}

export function generateFallbackQuestion(conceptText, subjectName = "this topic") {
  const statement = cleanStatement(conceptText);
  const prompt = pickPrompt(statement, subjectName);
  const distractors = uniqueDistractors(statement, subjectName, 3);
  const options = shuffle([
    { id: id(), text: statement, isCorrect: true },
    ...distractors.map((text) => ({ id: id(), text, isCorrect: false })),
  ]);
  return {
    prompt,
    options: normalizeOptions(options),
    generatedBy: "fallback",
  };
}

export async function generateQuestion(conceptText, subjectName) {
  const ai = await generateWithOpenAI(conceptText, subjectName);
  if (ai) return ai;
  return generateFallbackQuestion(conceptText, subjectName);
}

export function hasOpenAiKey() {
  return Boolean(process.env.OPENAI_API_KEY);
}

function cleanStatement(text) {
  const trimmed = String(text || "").trim().replace(/\s+/g, " ");
  if (!trimmed) throw new Error("Concept text is required");
  const withPeriod = /[.?!]$/.test(trimmed) ? trimmed.slice(0, -1) : trimmed;
  return capitalize(withPeriod);
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function pickPrompt(statement, subjectName) {
  const topic = topicFromStatement(statement) || subjectName;
  const prompts = [
    `Which of the following statements about ${topic} is correct?`,
    `Choose the correct statement.`,
    `Which statement is true?`,
    `Select the correct idea about ${subjectName}.`,
  ];
  return prompts[Math.floor(Math.random() * prompts.length)];
}

function topicFromStatement(statement) {
  const match = statement.match(/^(.+?)\s+(is|are|was|were|has|have|means|equals)\b/i);
  if (!match) return null;
  const topic = match[1].replace(/^(the|a|an)\s+/i, "").trim();
  return topic.length > 1 && topic.length < 40 ? topic.toLowerCase() : null;
}

function uniqueDistractors(statement, subjectName, count) {
  const used = new Set([statement.toLowerCase()]);
  const candidates = [
    negateStatement(statement),
    swapAntonyms(statement),
    magnitudeOnly(statement),
    categoryMixup(statement, subjectName),
    overgeneralize(statement),
    `The opposite of this is true for ${subjectName}.`,
    `${statement} only in rare special cases.`,
    `This idea does not apply to ${subjectName}.`,
  ].filter(Boolean);

  const picked = [];
  for (const candidate of candidates) {
    const key = candidate.toLowerCase();
    if (used.has(key)) continue;
    used.add(key);
    picked.push(candidate);
    if (picked.length === count) return picked;
  }

  let extra = 1;
  while (picked.length < count) {
    const filler = `This is not a correct description of ${subjectName} (example ${extra}).`;
    const key = filler.toLowerCase();
    extra += 1;
    if (used.has(key)) continue;
    used.add(key);
    picked.push(filler);
  }
  return picked;
}

function negateStatement(statement) {
  if (/\bnot\b/i.test(statement)) {
    return statement.replace(/\bnot\s+/i, "");
  }
  if (COPULA.test(statement)) {
    return statement.replace(COPULA, (word) => `${word} not`);
  }
  return `It is not true that ${statement.charAt(0).toLowerCase()}${statement.slice(1)}`;
}

function swapAntonyms(statement) {
  const lower = statement.toLowerCase();
  for (const [from, to] of ANTONYM_PAIRS) {
    const pattern = new RegExp(`\\b${escapeRegExp(from)}\\b`, "i");
    if (!pattern.test(lower)) continue;
    return statement.replace(pattern, (match) => keepCase(match, to));
  }
  return null;
}

function magnitudeOnly(statement) {
  if (/\bvector\b/i.test(statement)) {
    const topic = topicFromStatement(statement) || "This quantity";
    return `${capitalize(topic)} has magnitude but no direction`;
  }
  if (/\bscalar\b/i.test(statement)) {
    const topic = topicFromStatement(statement) || "This quantity";
    return `${capitalize(topic)} has both magnitude and direction`;
  }
  return null;
}

function categoryMixup(statement, subjectName) {
  const topic = topicFromStatement(statement);
  if (topic) {
    return `${capitalize(topic)} is not a concept in ${subjectName}`;
  }
  return null;
}

function overgeneralize(statement) {
  if (/\bis a\b/i.test(statement)) {
    return statement.replace(/\bis a\b/i, "is always the only kind of");
  }
  return null;
}

function keepCase(source, replacement) {
  if (source === source.toUpperCase()) return replacement.toUpperCase();
  if (source[0] === source[0].toUpperCase()) return capitalize(replacement);
  return replacement;
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function generateWithOpenAI(conceptText, subjectName) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.6,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You write short multiple-choice questions for school students. Return JSON with keys prompt, correct, distractors. distractors must be an array of exactly 3 plausible wrong answers. Do not number the options. Keep language simple.",
          },
          {
            role: "user",
            content: `Subject: ${subjectName}\nConcept to test: ${conceptText}\nWrite one question with 4 options (1 correct, 3 wrong).`,
          },
        ],
      }),
    });
    if (!response.ok) return null;
    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content);
    const options = normalizeOptions(
      shuffle([
        { text: String(parsed.correct), isCorrect: true },
        ...parsed.distractors.slice(0, 3).map((text) => ({
          text: String(text),
          isCorrect: false,
        })),
      ]),
    );
    return {
      prompt: String(parsed.prompt || "").trim() || "Which statement is correct?",
      options,
      generatedBy: "ai",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
