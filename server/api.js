import { Router } from "express";
import { findById, removeById } from "./store.js";
import { generateQuestion, hasAiGeneration, normalizeOptions, shuffle } from "./generate.js";
import { id, now } from "./ids.js";

export function createApi(store) {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({
      ok: true,
      node: process.version,
      aiGeneration: hasAiGeneration(),
    });
  });

  router.get("/subjects", (_req, res) => {
    res.json(store.data.subjects);
  });

  router.post("/subjects", (req, res) => {
    const name = cleanText(req.body?.name);
    if (!name) return error(res, 400, "Subject name is required");
    if (store.data.subjects.some((subject) => same(subject.name, name))) {
      return error(res, 409, "A subject with that name already exists");
    }
    const subject = { id: id(), name, createdAt: now(), updatedAt: now() };
    store.data.subjects.push(subject);
    store.save();
    res.status(201).json(subject);
  });

  router.put("/subjects/:id", (req, res) => {
    const subject = findById(store.data.subjects, req.params.id);
    if (!subject) return error(res, 404, "Subject not found");
    const name = cleanText(req.body?.name);
    if (!name) return error(res, 400, "Subject name is required");
    if (
      store.data.subjects.some(
        (other) => other.id !== subject.id && same(other.name, name),
      )
    ) {
      return error(res, 409, "A subject with that name already exists");
    }
    subject.name = name;
    subject.updatedAt = now();
    store.save();
    res.json(subject);
  });

  router.delete("/subjects/:id", (req, res) => {
    const subject = findById(store.data.subjects, req.params.id);
    if (!subject) return error(res, 404, "Subject not found");
    const conceptIds = store.data.concepts
      .filter((concept) => concept.subjectId === subject.id)
      .map((concept) => concept.id);
    store.data.concepts = store.data.concepts.filter(
      (concept) => concept.subjectId !== subject.id,
    );
    store.data.questions = store.data.questions.filter(
      (question) => !conceptIds.includes(question.conceptId),
    );
    removeById(store.data.subjects, subject.id);
    store.save();
    res.json({ ok: true });
  });

  router.get("/labels", (_req, res) => {
    res.json(store.data.labels);
  });

  router.post("/labels", (req, res) => {
    const name = cleanText(req.body?.name);
    if (!name) return error(res, 400, "Label name is required");
    if (store.data.labels.some((label) => same(label.name, name))) {
      return error(res, 409, "A label with that name already exists");
    }
    const label = {
      id: id(),
      name,
      color: cleanColor(req.body?.color),
      createdAt: now(),
    };
    store.data.labels.push(label);
    store.save();
    res.status(201).json(label);
  });

  router.put("/labels/:id", (req, res) => {
    const label = findById(store.data.labels, req.params.id);
    if (!label) return error(res, 404, "Label not found");
    const name = cleanText(req.body?.name);
    if (!name) return error(res, 400, "Label name is required");
    if (
      store.data.labels.some((other) => other.id !== label.id && same(other.name, name))
    ) {
      return error(res, 409, "A label with that name already exists");
    }
    label.name = name;
    if (req.body?.color) label.color = cleanColor(req.body.color);
    store.save();
    res.json(label);
  });

  router.delete("/labels/:id", (req, res) => {
    const label = findById(store.data.labels, req.params.id);
    if (!label) return error(res, 404, "Label not found");
    for (const concept of store.data.concepts) {
      concept.labelIds = concept.labelIds.filter((labelId) => labelId !== label.id);
    }
    removeById(store.data.labels, label.id);
    store.save();
    res.json({ ok: true });
  });

  router.get("/concepts", (req, res) => {
    const { subjectId, labelId } = req.query;
    let concepts = store.data.concepts;
    if (subjectId) concepts = concepts.filter((concept) => concept.subjectId === subjectId);
    if (labelId) {
      concepts = concepts.filter((concept) => concept.labelIds.includes(labelId));
    }
    res.json(concepts.map((concept) => decorateConcept(store, concept)));
  });

  router.post("/concepts", async (req, res) => {
    try {
      const subject = findById(store.data.subjects, req.body?.subjectId);
      if (!subject) return error(res, 400, "Choose a subject for this concept");
      const text = cleanText(req.body?.text);
      if (!text) return error(res, 400, "Concept text is required");
      const labelIds = cleanLabelIds(store, req.body?.labelIds);
      const concept = {
        id: id(),
        subjectId: subject.id,
        text,
        labelIds,
        createdAt: now(),
        updatedAt: now(),
      };
      const generated = await generateQuestion(text, subject.name);
      const question = makeQuestion(concept.id, generated);
      store.data.concepts.push(concept);
      store.data.questions.push(question);
      store.save();
      res.status(201).json({
        concept: decorateConcept(store, concept),
        question,
      });
    } catch (err) {
      error(res, 400, err.message);
    }
  });

  router.put("/concepts/:id", (req, res) => {
    const concept = findById(store.data.concepts, req.params.id);
    if (!concept) return error(res, 404, "Concept not found");
    if (req.body?.subjectId) {
      const subject = findById(store.data.subjects, req.body.subjectId);
      if (!subject) return error(res, 400, "Subject not found");
      concept.subjectId = subject.id;
    }
    if (req.body?.text !== undefined) {
      const text = cleanText(req.body.text);
      if (!text) return error(res, 400, "Concept text is required");
      concept.text = text;
    }
    if (req.body?.labelIds) {
      concept.labelIds = cleanLabelIds(store, req.body.labelIds);
    }
    concept.updatedAt = now();
    store.save();
    res.json(decorateConcept(store, concept));
  });

  router.delete("/concepts/:id", (req, res) => {
    const concept = findById(store.data.concepts, req.params.id);
    if (!concept) return error(res, 404, "Concept not found");
    store.data.questions = store.data.questions.filter(
      (question) => question.conceptId !== concept.id,
    );
    removeById(store.data.concepts, concept.id);
    store.save();
    res.json({ ok: true });
  });

  router.post("/concepts/:id/generate", async (req, res) => {
    const concept = findById(store.data.concepts, req.params.id);
    if (!concept) return error(res, 404, "Concept not found");
    const subject = findById(store.data.subjects, concept.subjectId);
    try {
      const generated = await generateQuestion(concept.text, subject?.name || "this topic");
      let question = store.data.questions.find((item) => item.conceptId === concept.id);
      if (!question) {
        question = makeQuestion(concept.id, generated);
        store.data.questions.push(question);
      } else {
        question.prompt = generated.prompt;
        question.options = generated.options;
        question.status = "draft";
        question.generatedBy = generated.generatedBy;
        question.updatedAt = now();
      }
      store.save();
      res.json(question);
    } catch (err) {
      error(res, 400, err.message);
    }
  });

  router.get("/questions/:id", (req, res) => {
    const question = findById(store.data.questions, req.params.id);
    if (!question) return error(res, 404, "Question not found");
    res.json(question);
  });

  router.put("/questions/:id", (req, res) => {
    const question = findById(store.data.questions, req.params.id);
    if (!question) return error(res, 404, "Question not found");
    try {
      const prompt = cleanText(req.body?.prompt);
      if (!prompt) return error(res, 400, "Question prompt is required");
      const options = normalizeOptions(req.body.options);
      question.prompt = prompt;
      question.options = options;
      if (req.body?.status) {
        if (!["draft", "approved"].includes(req.body.status)) {
          return error(res, 400, "Status must be draft or approved");
        }
        question.status = req.body.status;
      }
      question.updatedAt = now();
      store.save();
      res.json(question);
    } catch (err) {
      error(res, 400, err.message);
    }
  });

  router.post("/quiz/start", (req, res) => {
    const studentName = cleanText(req.body?.studentName);
    if (!studentName) return error(res, 400, "Please enter a name");
    const subject = findById(store.data.subjects, req.body?.subjectId);
    if (!subject) return error(res, 400, "Choose a subject");
    const labelId = req.body?.labelId || null;
    if (labelId && !findById(store.data.labels, labelId)) {
      return error(res, 400, "Label not found");
    }

    const concepts = store.data.concepts.filter((concept) => {
      if (concept.subjectId !== subject.id) return false;
      if (labelId && !concept.labelIds.includes(labelId)) return false;
      return true;
    });
    const questions = concepts
      .map((concept) =>
        store.data.questions.find(
          (question) =>
            question.conceptId === concept.id && question.status === "approved",
        ),
      )
      .filter(Boolean);

    if (questions.length === 0) {
      return error(
        res,
        400,
        "No approved questions yet for that subject. Ask a teacher to review and approve some first.",
      );
    }

    const quiz = {
      id: id(),
      studentName,
      subjectId: subject.id,
      labelId,
      questionIds: shuffle(questions.map((question) => question.id)),
      answers: {},
      createdAt: now(),
      completedAt: null,
    };
    store.data.quizzes.push(quiz);
    store.save();
    res.status(201).json(publicQuiz(store, quiz));
  });

  router.get("/quiz/:id", (req, res) => {
    const quiz = findById(store.data.quizzes, req.params.id);
    if (!quiz) return error(res, 404, "Quiz not found");
    res.json(publicQuiz(store, quiz));
  });

  router.post("/quiz/:id/answer", (req, res) => {
    const quiz = findById(store.data.quizzes, req.params.id);
    if (!quiz) return error(res, 404, "Quiz not found");
    if (quiz.completedAt) return error(res, 400, "This quiz is already finished");
    const question = findById(store.data.questions, req.body?.questionId);
    if (!question || !quiz.questionIds.includes(question.id)) {
      return error(res, 400, "That question is not in this quiz");
    }
    const option = question.options.find((item) => item.id === req.body?.optionId);
    if (!option) return error(res, 400, "Choose one of the four options");
    const correctOption = question.options.find((item) => item.isCorrect);
    quiz.answers[question.id] = {
      optionId: option.id,
      correct: option.isCorrect,
    };
    store.save();
    res.json({
      correct: option.isCorrect,
      correctOptionId: correctOption.id,
      selectedOptionId: option.id,
    });
  });

  router.post("/quiz/:id/finish", (req, res) => {
    const quiz = findById(store.data.quizzes, req.params.id);
    if (!quiz) return error(res, 404, "Quiz not found");
    const existing = store.data.results.find((result) => result.quizId === quiz.id);
    if (existing) return res.json(decorateResult(store, existing));
    const total = quiz.questionIds.length;
    const score = quiz.questionIds.filter(
      (questionId) => quiz.answers[questionId]?.correct,
    ).length;
    quiz.completedAt = now();
    const result = {
      id: id(),
      quizId: quiz.id,
      studentName: quiz.studentName,
      subjectId: quiz.subjectId,
      labelId: quiz.labelId,
      score,
      total,
      answers: quiz.questionIds.map((questionId) => ({
        questionId,
        optionId: quiz.answers[questionId]?.optionId || null,
        correct: Boolean(quiz.answers[questionId]?.correct),
      })),
      completedAt: quiz.completedAt,
    };
    store.data.results.push(result);
    store.save();
    res.json(decorateResult(store, result));
  });

  router.get("/results", (_req, res) => {
    const results = [...store.data.results].sort((a, b) =>
      b.completedAt.localeCompare(a.completedAt),
    );
    res.json(results.map((result) => decorateResult(store, result)));
  });

  return router;
}

function makeQuestion(conceptId, generated) {
  const createdAt = now();
  return {
    id: id(),
    conceptId,
    prompt: generated.prompt,
    options: generated.options,
    status: "draft",
    generatedBy: generated.generatedBy,
    createdAt,
    updatedAt: createdAt,
  };
}

function decorateConcept(store, concept) {
  const question =
    store.data.questions.find((item) => item.conceptId === concept.id) || null;
  const labels = concept.labelIds
    .map((labelId) => findById(store.data.labels, labelId))
    .filter(Boolean);
  const subject = findById(store.data.subjects, concept.subjectId);
  return {
    ...concept,
    subjectName: subject?.name || "",
    labels,
    question,
  };
}

function decorateResult(store, result) {
  const subject = findById(store.data.subjects, result.subjectId);
  const label = result.labelId ? findById(store.data.labels, result.labelId) : null;
  return {
    ...result,
    subjectName: subject?.name || "Unknown subject",
    labelName: label?.name || null,
  };
}

function publicQuiz(store, quiz) {
  const subject = findById(store.data.subjects, quiz.subjectId);
  const questions = quiz.questionIds.map((questionId) => {
    const question = findById(store.data.questions, questionId);
    return {
      id: question.id,
      prompt: question.prompt,
      options: question.options.map((option) => ({
        id: option.id,
        text: option.text,
      })),
      answered: Boolean(quiz.answers[question.id]),
    };
  });
  return {
    id: quiz.id,
    studentName: quiz.studentName,
    subjectName: subject?.name || "",
    completed: Boolean(quiz.completedAt),
    questions,
  };
}

function cleanText(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function same(a, b) {
  return a.toLowerCase() === b.toLowerCase();
}

function cleanColor(value) {
  const color = String(value || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#4F7CFF";
}

function cleanLabelIds(store, labelIds) {
  if (!labelIds) return [];
  if (!Array.isArray(labelIds)) throw new Error("Labels must be a list");
  const unique = [...new Set(labelIds)];
  for (const labelId of unique) {
    if (!findById(store.data.labels, labelId)) {
      throw new Error("One of the labels was not found");
    }
  }
  return unique;
}

function error(res, status, message) {
  res.status(status).json({ error: message });
}
