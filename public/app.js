const app = document.getElementById("app");

const state = {
  subjects: [],
  labels: [],
  concepts: [],
  results: [],
  health: { aiGeneration: false },
  flash: "",
};

window.addEventListener("hashchange", render);
window.addEventListener("load", render);

async function render() {
  const route = parseRoute();
  try {
    if (route.parts[0] === "teacher") await renderTeacher(route);
    else if (route.parts[0] === "student") await renderStudent(route);
    else renderHome();
  } catch (err) {
    app.innerHTML = shell("Study Review", `<div class="card"><p class="flash">${escapeHtml(err.message)}</p></div>`);
  }
}

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, "");
  const [path, query] = raw.split("?");
  return {
    parts: path.split("/").filter(Boolean),
    params: new URLSearchParams(query || ""),
  };
}

function go(path) {
  location.hash = path.startsWith("#") ? path.slice(1) : path;
}

function shell(title, body, actions = "") {
  const flash = state.flash;
  state.flash = "";
  const flashClass = /saved|approved|generated|Students can/i.test(flash)
    ? "flash success-flash"
    : "flash";
  return `
    <header class="topbar">
      <div class="brand"><span class="logo">★</span> Study Review</div>
      <div class="toolbar">${actions}</div>
    </header>
    ${flash ? `<div class="${flashClass}">${escapeHtml(flash)}</div>` : ""}
    <div class="page-title"><h1>${title}</h1></div>
    ${body}
  `;
}

function renderHome() {
  state.flash = "";
  app.innerHTML = `
    <header class="topbar">
      <div class="brand"><span class="logo">★</span> Study Review</div>
    </header>
    <section class="hero">
      <h1>Let's practice together</h1>
      <p class="lede">Joyce can add subjects and concepts. Kids pick a subject and answer four-choice questions.</p>
    </section>
    <div class="choice-grid">
      <button class="choice sky" data-go="#/teacher">
        <span class="emoji">📚</span>
        <h2>I'm the teacher</h2>
        <p class="muted">Add subjects, label concepts, and review questions before kids see them.</p>
      </button>
      <button class="choice coral" data-go="#/student">
        <span class="emoji">🎒</span>
        <h2>I'm a student</h2>
        <p class="muted">Pick a subject, answer questions one at a time, and see your score.</p>
      </button>
    </div>
  `;
  bindGo();
}

async function renderTeacher(route) {
  await Promise.all([loadSubjects(), loadLabels(), loadHealth()]);
  if (route.parts[1] === "labels") return renderLabels();
  if (route.parts[1] === "results") return renderResults();
  if (route.parts[1] === "subjects" && route.parts[2]) {
    return renderSubject(route.parts[2], route.params.get("label") || "");
  }
  if (route.parts[1] === "concepts" && route.parts[2]) return renderConcept(route.parts[2]);
  return renderTeacherHome();
}

function teacherNav() {
  return `
    <button class="btn ghost" data-go="#/">Home</button>
    <button class="btn secondary" data-go="#/teacher">Subjects</button>
    <button class="btn secondary" data-go="#/teacher/labels">Labels</button>
    <button class="btn secondary" data-go="#/teacher/results">Results</button>
  `;
}

function renderTeacherHome() {
  const list = state.subjects.length
    ? `<div class="grid">${state.subjects
        .map(
          (subject) => `
        <a class="subject-card" href="#/teacher/subjects/${subject.id}">
          <span class="emoji">📘</span>
          <h2>${escapeHtml(subject.name)}</h2>
          <p class="muted">Open to add or review concepts</p>
        </a>`,
        )
        .join("")}</div>`
    : `<p class="empty">No subjects yet. Add Physics, Maths, or anything the kids are studying.</p>`;

  app.innerHTML = shell(
    "Teacher desk",
    `
      <p class="lede">Create a subject, then add concepts. Each concept gets a 4-option question you can edit before students see it.${
        state.health.aiGeneration
          ? " AI question drafting is on."
          : " Questions are drafted with the built-in generator until you add an Alibaba (DashScope) or OpenAI key."
      }</p>
      <div class="card">
        <form id="subject-form" class="stack">
          <label class="field" for="subject-name">New subject</label>
          <div class="toolbar">
            <input id="subject-name" name="name" type="text" maxlength="80" placeholder="Physics" required />
            <button class="btn" type="submit">Add subject</button>
          </div>
        </form>
      </div>
      ${list}
    `,
    teacherNav(),
  );
  bindGo();
  document.getElementById("subject-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    await api("/api/subjects", {
      method: "POST",
      body: JSON.stringify({ name: event.target.name.value }),
    });
    event.target.reset();
    await render();
  });
}

async function renderSubject(subjectId, labelId) {
  const subject = state.subjects.find((item) => item.id === subjectId);
  if (!subject) throw new Error("Subject not found");
  const query = labelId ? `?subjectId=${subjectId}&labelId=${labelId}` : `?subjectId=${subjectId}`;
  const concepts = await api(`/api/concepts${query}`);

  app.innerHTML = shell(
    escapeHtml(subject.name),
    `
      <p class="lede">Add a concept in everyday language. The app drafts a multiple-choice question; you check it, then approve it for students.</p>
      <div class="toolbar">
        <div class="chips">
          <button class="chip ${labelId ? "" : "active"}" data-go="#/teacher/subjects/${subject.id}">All labels</button>
          ${state.labels
            .map(
              (label) => `
            <button class="chip ${labelId === label.id ? "active" : ""}" data-go="#/teacher/subjects/${subject.id}?label=${label.id}">
              ${escapeHtml(label.name)}
            </button>`,
            )
            .join("")}
        </div>
        <button class="btn danger" id="delete-subject">Delete subject</button>
      </div>
      <div class="card">
        <form id="rename-form" class="toolbar">
          <input name="name" type="text" value="${escapeAttr(subject.name)}" required />
          <button class="btn secondary" type="submit">Rename</button>
        </form>
      </div>
      <div class="card">
        <form id="concept-form" class="stack">
          <label class="field" for="concept-text">New concept</label>
          <textarea id="concept-text" name="text" placeholder="Force is a vector quantity" required></textarea>
          <div class="chips">
            ${state.labels
              .map(
                (label) => `
              <label class="chip"><input type="checkbox" name="labelIds" value="${label.id}" /> ${escapeHtml(label.name)}</label>`,
              )
              .join("") || `<span class="muted">No labels yet. You can still save the concept.</span>`}
          </div>
          <button class="btn" type="submit">Save and draft question</button>
        </form>
      </div>
      <div class="concept-list">
        ${
          concepts.length
            ? concepts
                .map(
                  (concept) => `
            <a class="concept-row" href="#/teacher/concepts/${concept.id}">
              <strong>${escapeHtml(concept.text)}</strong>
              <div class="chips">
                ${concept.labels.map((label) => `<span class="pill">${escapeHtml(label.name)}</span>`).join("")}
                <span class="badge ${concept.question?.status || "draft"}">${concept.question?.status || "no question"}</span>
              </div>
            </a>`,
                )
                .join("")
            : `<p class="empty">No concepts in this view yet.</p>`
        }
      </div>
    `,
    teacherNav(),
  );
  bindGo();
  document.getElementById("rename-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    await api(`/api/subjects/${subject.id}`, {
      method: "PUT",
      body: JSON.stringify({ name: event.target.name.value }),
    });
    await render();
  });
  document.getElementById("delete-subject").addEventListener("click", async () => {
    if (!confirm(`Delete ${subject.name} and its concepts?`)) return;
    await api(`/api/subjects/${subject.id}`, { method: "DELETE" });
    go("/teacher");
  });
  document.getElementById("concept-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const labelIds = [...event.target.querySelectorAll('input[name="labelIds"]:checked')].map(
      (input) => input.value,
    );
    const created = await api("/api/concepts", {
      method: "POST",
      body: JSON.stringify({
        subjectId: subject.id,
        text: event.target.text.value,
        labelIds,
      }),
    });
    go(`/teacher/concepts/${created.concept.id}`);
  });
}

async function renderConcept(conceptId) {
  const concepts = await api("/api/concepts");
  const concept = concepts.find((item) => item.id === conceptId);
  if (!concept) throw new Error("Concept not found");
  const question = concept.question;
  const options = question?.options || [];

  app.innerHTML = shell(
    "Review question",
    `
      <p class="lede">Students only see this after you mark it approved.</p>
      <div class="card stack">
        <form id="concept-edit" class="stack">
          <label class="field">Concept</label>
          <textarea name="text" required>${escapeHtml(concept.text)}</textarea>
          <label class="field">Subject</label>
          <select name="subjectId">
            ${state.subjects
              .map(
                (subject) =>
                  `<option value="${subject.id}" ${subject.id === concept.subjectId ? "selected" : ""}>${escapeHtml(subject.name)}</option>`,
              )
              .join("")}
          </select>
          <div class="chips">
            ${state.labels
              .map(
                (label) => `
              <label class="chip"><input type="checkbox" name="labelIds" value="${label.id}" ${
                concept.labelIds.includes(label.id) ? "checked" : ""
              } /> ${escapeHtml(label.name)}</label>`,
              )
              .join("")}
          </div>
          <button class="btn secondary" type="submit">Save concept</button>
        </form>
      </div>
      <div class="card stack">
        <div class="toolbar">
          <span class="badge ${question?.status || "draft"}">${question?.status || "missing"}</span>
          <span class="muted">Drafted by ${question?.generatedBy || "n/a"}</span>
        </div>
        ${
          question
            ? `<form id="question-edit" class="stack">
                <label class="field">Question</label>
                <textarea name="prompt" required>${escapeHtml(question.prompt)}</textarea>
                ${options
                  .map(
                    (option, index) => `
                  <label class="field">Option ${index + 1}</label>
                  <div class="option-edit">
                    <input type="radio" name="correct" value="${option.id}" ${option.isCorrect ? "checked" : ""} />
                    <input type="text" name="option-${option.id}" value="${escapeAttr(option.text)}" required />
                  </div>`,
                  )
                  .join("")}
                <div class="toolbar">
                  <button class="btn" name="status" value="draft" type="submit">Save draft</button>
                  <button class="btn mint" name="status" value="approved" type="submit">Approve for students</button>
                </div>
              </form>`
            : `<p class="muted">No question yet.</p>`
        }
        <div class="toolbar">
          <button class="btn secondary" id="regen">Regenerate question</button>
          <button class="btn danger" id="delete-concept">Delete concept</button>
        </div>
      </div>
    `,
    `${teacherNav()}<button class="btn ghost" data-go="#/teacher/subjects/${concept.subjectId}">Back to subject</button>`,
  );
  bindGo();
  document.getElementById("concept-edit").addEventListener("submit", async (event) => {
    event.preventDefault();
    const labelIds = [...event.target.querySelectorAll('input[name="labelIds"]:checked')].map(
      (input) => input.value,
    );
    await api(`/api/concepts/${concept.id}`, {
      method: "PUT",
      body: JSON.stringify({
        text: event.target.text.value,
        subjectId: event.target.subjectId.value,
        labelIds,
      }),
    });
    state.flash = "Concept saved.";
    await render();
  });
  const questionForm = document.getElementById("question-edit");
  if (questionForm) {
    questionForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const status = event.submitter?.value || "draft";
      const nextOptions = options.map((option) => ({
        id: option.id,
        text: questionForm[`option-${option.id}`].value,
        isCorrect: questionForm.correct.value === option.id,
      }));
      await api(`/api/questions/${question.id}`, {
        method: "PUT",
        body: JSON.stringify({
          prompt: questionForm.prompt.value,
          options: nextOptions,
          status,
        }),
      });
      state.flash = status === "approved" ? "Students can now see this question." : "Draft saved.";
      await render();
    });
  }
  document.getElementById("regen").addEventListener("click", async () => {
    await api(`/api/concepts/${concept.id}/generate`, { method: "POST" });
    state.flash = "A new draft was generated. Check it before approving.";
    await render();
  });
  document.getElementById("delete-concept").addEventListener("click", async () => {
    if (!confirm("Delete this concept and its question?")) return;
    const subjectId = concept.subjectId;
    await api(`/api/concepts/${concept.id}`, { method: "DELETE" });
    go(`/teacher/subjects/${subjectId}`);
  });
}

function renderLabels() {
  app.innerHTML = shell(
    "Labels",
    `
      <p class="lede">Labels help you group concepts, like Mechanics or Vectors. Students can also filter a quiz by label.</p>
      <div class="card">
        <form id="label-form" class="toolbar">
          <input name="name" type="text" placeholder="Mechanics" required />
          <input name="color" type="color" value="#4F7CFF" title="Label color" />
          <button class="btn" type="submit">Add label</button>
        </form>
      </div>
      <div class="concept-list">
        ${
          state.labels.length
            ? state.labels
                .map(
                  (label) => `
            <form class="card toolbar label-edit" data-id="${label.id}">
              <input name="name" type="text" value="${escapeAttr(label.name)}" required />
              <input name="color" type="color" value="${escapeAttr(label.color)}" />
              <button class="btn secondary" type="submit">Save</button>
              <button class="btn danger" type="button" data-delete="${label.id}">Delete</button>
            </form>`,
                )
                .join("")
            : `<p class="empty">No labels yet.</p>`
        }
      </div>
    `,
    teacherNav(),
  );
  bindGo();
  document.getElementById("label-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    await api("/api/labels", {
      method: "POST",
      body: JSON.stringify({
        name: event.target.name.value,
        color: event.target.color.value,
      }),
    });
    await render();
  });
  for (const form of document.querySelectorAll(".label-edit")) {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      await api(`/api/labels/${form.dataset.id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: form.name.value,
          color: form.color.value,
        }),
      });
      await render();
    });
  }
  for (const button of document.querySelectorAll("[data-delete]")) {
    button.addEventListener("click", async () => {
      if (!confirm("Delete this label?")) return;
      await api(`/api/labels/${button.dataset.delete}`, { method: "DELETE" });
      await render();
    });
  }
}

async function renderResults() {
  const results = await api("/api/results");
  app.innerHTML = shell(
    "Student results",
    results.length
      ? `<div class="card table-wrap"><table>
          <thead><tr><th>Student</th><th>Subject</th><th>Label</th><th>Score</th><th>When</th></tr></thead>
          <tbody>
            ${results
              .map(
                (result) => `
              <tr>
                <td>${escapeHtml(result.studentName)}</td>
                <td>${escapeHtml(result.subjectName)}</td>
                <td>${escapeHtml(result.labelName || "All")}</td>
                <td>${result.score} / ${result.total}</td>
                <td>${escapeHtml(new Date(result.completedAt).toLocaleString())}</td>
              </tr>`,
              )
              .join("")}
          </tbody>
        </table></div>`
      : `<p class="empty">No quizzes finished yet.</p>`,
    teacherNav(),
  );
  bindGo();
}

async function renderStudent(route) {
  await Promise.all([loadSubjects(), loadLabels()]);
  if (route.parts[1] === "quiz" && route.parts[2]) {
    return renderQuiz(route.parts[2], route.parts[3]);
  }
  if (route.parts[1] === "done" && route.parts[2]) return renderDone(route.parts[2]);
  return renderStudentSetup();
}

function renderStudentSetup() {
  const saved = JSON.parse(sessionStorage.getItem("studentSetup") || "{}");
  app.innerHTML = shell(
    "Ready to practice?",
    `
      <p class="lede">Type your name, pick a subject, and optionally a label. You will see one question at a time.</p>
      <form id="start-form" class="card stack">
        <label class="field" for="student-name">Your name</label>
        <input id="student-name" name="studentName" type="text" value="${escapeAttr(saved.studentName || "")}" placeholder="Sam" required />
        <label class="field">Subject</label>
        <div class="grid">
          ${
            state.subjects.length
              ? state.subjects
                  .map(
                    (subject) => `
            <label class="subject-card">
              <input type="radio" name="subjectId" value="${subject.id}" ${
                saved.subjectId === subject.id ? "checked" : ""
              } required />
              <strong>${escapeHtml(subject.name)}</strong>
            </label>`,
                  )
                  .join("")
              : `<p class="empty">A teacher needs to add a subject first.</p>`
          }
        </div>
        <label class="field">Label (optional)</label>
        <div class="chips">
          <label class="chip"><input type="radio" name="labelId" value="" checked /> All concepts</label>
          ${state.labels
            .map(
              (label) =>
                `<label class="chip"><input type="radio" name="labelId" value="${label.id}" /> ${escapeHtml(label.name)}</label>`,
            )
            .join("")}
        </div>
        <button class="btn mint" type="submit" ${state.subjects.length ? "" : "disabled"}>Start quiz</button>
      </form>
    `,
    `<button class="btn ghost" data-go="#/">Home</button>`,
  );
  bindGo();
  document.getElementById("start-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.target;
    const payload = {
      studentName: form.studentName.value,
      subjectId: form.subjectId.value,
      labelId: form.labelId.value || null,
    };
    sessionStorage.setItem("studentSetup", JSON.stringify(payload));
    const quiz = await api("/api/quiz/start", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    go(`/student/quiz/${quiz.id}/0`);
  });
}

async function renderQuiz(quizId, indexRaw) {
  const quiz = await api(`/api/quiz/${quizId}`);
  const index = Math.max(0, Number(indexRaw) || 0);
  const question = quiz.questions[index];
  if (!question) {
    go(`/student/quiz/${quizId}/0`);
    return;
  }
  const progress = Math.round((index / quiz.questions.length) * 100);
  const selected = sessionStorage.getItem(`answer-${quiz.id}-${question.id}`);
  const feedback = JSON.parse(sessionStorage.getItem(`feedback-${quiz.id}-${question.id}`) || "null");

  app.innerHTML = shell(
    `Hi ${escapeHtml(quiz.studentName)}`,
    `
      <p class="muted">${escapeHtml(quiz.subjectName)} · Question ${index + 1} of ${quiz.questions.length}</p>
      <div class="progress" aria-hidden="true"><span style="width:${progress}%"></span></div>
      <div class="card question-card">
        <h2>${escapeHtml(question.prompt)}</h2>
        <div class="options">
          ${question.options
            .map((option) => {
              let klass = "option";
              if (feedback) {
                if (option.id === feedback.correctOptionId) klass += " correct";
                else if (option.id === feedback.selectedOptionId && !feedback.correct) klass += " wrong";
              } else if (selected === option.id) klass += " selected";
              return `<button class="${klass}" data-option="${option.id}" ${feedback ? "disabled" : ""}>${escapeHtml(option.text)}</button>`;
            })
            .join("")}
        </div>
        <div id="feedback" class="feedback ${
          feedback ? (feedback.correct ? "good" : "bad") : "hidden"
        }">${
          feedback
            ? feedback.correct
              ? "Yes! That is right."
              : "Not this time. The highlighted answer is the correct one."
            : ""
        }</div>
        <button class="btn mint ${feedback ? "" : "hidden"}" id="next">${
          index + 1 === quiz.questions.length ? "See my score" : "Next question"
        }</button>
      </div>
    `,
    `<button class="btn ghost" data-go="#/student">Back</button>`,
  );
  bindGo();
  for (const button of document.querySelectorAll("[data-option]")) {
    button.addEventListener("click", async () => {
      const result = await api(`/api/quiz/${quiz.id}/answer`, {
        method: "POST",
        body: JSON.stringify({ questionId: question.id, optionId: button.dataset.option }),
      });
      sessionStorage.setItem(`answer-${quiz.id}-${question.id}`, button.dataset.option);
      sessionStorage.setItem(`feedback-${quiz.id}-${question.id}`, JSON.stringify(result));
      await render();
    });
  }
  document.getElementById("next")?.addEventListener("click", async () => {
    if (index + 1 === quiz.questions.length) {
      const result = await api(`/api/quiz/${quiz.id}/finish`, { method: "POST" });
      go(`/student/done/${result.id}`);
      return;
    }
    go(`/student/quiz/${quiz.id}/${index + 1}`);
  });
}

async function renderDone(resultId) {
  const results = await api("/api/results");
  const result = results.find((item) => item.id === resultId);
  if (!result) throw new Error("Result not found");
  const ratio = result.total ? result.score / result.total : 0;
  const stars = ratio === 1 ? "★★★" : ratio >= 0.67 ? "★★☆" : ratio >= 0.34 ? "★☆☆" : "☆☆☆";
  app.innerHTML = shell(
    "Nice work",
    `
      <div class="score-card">
        <div class="stars">${stars}</div>
        <p class="lede">${escapeHtml(result.studentName)} · ${escapeHtml(result.subjectName)}</p>
        <div class="score-number">${result.score}/${result.total}</div>
        <p>${
          ratio === 1
            ? "Perfect score. You know this well!"
            : ratio >= 0.67
              ? "Great job. Review the ones you missed and try again."
              : "Good try. Ask Joyce to go over the missed concepts, then have another go."
        }</p>
        <div class="toolbar" style="justify-content:center">
          <button class="btn mint" data-go="#/student">Practice again</button>
          <button class="btn secondary" data-go="#/">Home</button>
        </div>
      </div>
    `,
  );
  bindGo();
}

function bindGo() {
  for (const node of document.querySelectorAll("[data-go]")) {
    node.addEventListener("click", () => go(node.dataset.go.replace(/^#/, "")));
  }
}

async function loadSubjects() {
  state.subjects = await api("/api/subjects");
}

async function loadLabels() {
  state.labels = await api("/api/labels");
}

async function loadHealth() {
  state.health = await api("/api/health");
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Something went wrong");
  }
  return data;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(value) {
  return escapeHtml(value);
}
