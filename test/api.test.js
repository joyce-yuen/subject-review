import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { Store } from "../server/store.js";
import { createApp } from "../server/create-app.js";

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "study-review-"));
const dataFile = path.join(tmpDir, "db.json");
const store = new Store(dataFile);
store.load();
const server = createApp(store).listen(0);
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

before(() => {
  assert.equal(store.data.subjects[0].name, "Physics");
});

after(() => {
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function api(url, options = {}) {
  const response = await fetch(`${base}${url}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await response.json();
  return { status: response.status, data };
}

test("health reports whether AI drafting is configured", async () => {
  const { status, data } = await api("/api/health");
  assert.equal(status, 200);
  assert.equal(data.ok, true);
  assert.equal(typeof data.aiGeneration, "boolean");
});

test("seeded Physics concept is ready for students", async () => {
  const { data: subjects } = await api("/api/subjects");
  const physics = subjects.find((subject) => subject.name === "Physics");
  const { data: concepts } = await api(`/api/concepts?subjectId=${physics.id}`);
  const force = concepts.find((concept) =>
    /force is a vector quantity/i.test(concept.text),
  );
  assert.ok(force);
  assert.equal(force.question.status, "approved");
  assert.equal(force.question.options.length, 4);
  assert.equal(force.question.options.filter((option) => option.isCorrect).length, 1);
});

test("teacher can add a labelled concept and review the generated question", async () => {
  const { data: subjects } = await api("/api/subjects");
  const physics = subjects[0];
  const { data: label } = await api("/api/labels", {
    method: "POST",
    body: JSON.stringify({ name: "Energy", color: "#3CCB7F" }),
  });
  const { status, data } = await api("/api/concepts", {
    method: "POST",
    body: JSON.stringify({
      subjectId: physics.id,
      text: "Energy is a scalar quantity",
      labelIds: [label.id],
    }),
  });
  assert.equal(status, 201);
  assert.equal(data.question.status, "draft");
  assert.equal(data.question.options.length, 4);

  const { data: updated } = await api(`/api/questions/${data.question.id}`, {
    method: "PUT",
    body: JSON.stringify({
      prompt: "Which statement about energy is correct?",
      options: [
        { text: "Energy is a scalar quantity", isCorrect: true },
        { text: "Energy is a vector quantity", isCorrect: false },
        { text: "Energy always has a direction", isCorrect: false },
        { text: "Energy is the same as force", isCorrect: false },
      ],
      status: "approved",
    }),
  });
  assert.equal(updated.status, "approved");
  assert.equal(updated.prompt, "Which statement about energy is correct?");
});

test("student can take a Physics quiz and get a score", async () => {
  const { data: subjects } = await api("/api/subjects");
  const physics = subjects.find((subject) => subject.name === "Physics");
  const { status, data: quiz } = await api("/api/quiz/start", {
    method: "POST",
    body: JSON.stringify({ studentName: "Sam", subjectId: physics.id }),
  });
  assert.equal(status, 201);
  assert.ok(quiz.questions.length >= 3);
  assert.equal(quiz.questions[0].options.length, 4);
  assert.equal(quiz.questions[0].options[0].isCorrect, undefined);

  const { data: concepts } = await api(`/api/concepts?subjectId=${physics.id}`);
  const byQuestion = new Map(
    concepts
      .filter((concept) => concept.question?.status === "approved")
      .map((concept) => [concept.question.id, concept.question]),
  );

  let expected = 0;
  for (const question of quiz.questions) {
    const full = byQuestion.get(question.id);
    const correct = full.options.find((option) => option.isCorrect);
    const pick = question.id === quiz.questions[0].id
      ? question.options.find((option) => option.id !== correct.id)
      : correct;
    if (pick.id === correct.id) expected += 1;
    const answered = await api(`/api/quiz/${quiz.id}/answer`, {
      method: "POST",
      body: JSON.stringify({ questionId: question.id, optionId: pick.id }),
    });
    assert.equal(answered.data.correct, pick.id === correct.id);
  }

  const finished = await api(`/api/quiz/${quiz.id}/finish`, { method: "POST" });
  assert.equal(finished.data.studentName, "Sam");
  assert.equal(finished.data.score, expected);
  assert.equal(finished.data.total, quiz.questions.length);
});

test("labels can filter concepts", async () => {
  const { data: labels } = await api("/api/labels");
  const vectors = labels.find((label) => label.name === "Vectors");
  const { data: concepts } = await api(`/api/concepts?labelId=${vectors.id}`);
  assert.ok(concepts.length >= 1);
  assert.ok(concepts.every((concept) => concept.labelIds.includes(vectors.id)));
});
