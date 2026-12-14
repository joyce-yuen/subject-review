import { id, now } from "./ids.js";

export function emptyDb() {
  return {
    subjects: [],
    labels: [],
    concepts: [],
    questions: [],
    quizzes: [],
    results: [],
  };
}

export function seedDb() {
  const createdAt = now();
  const physicsId = id();
  const mechanicsId = id();
  const vectorsId = id();
  const motionId = id();

  const forceConceptId = id();
  const massConceptId = id();
  const accelConceptId = id();

  const forceQuestionId = id();
  const massQuestionId = id();
  const accelQuestionId = id();

  return {
    subjects: [
      { id: physicsId, name: "Physics", createdAt, updatedAt: createdAt },
    ],
    labels: [
      { id: mechanicsId, name: "Mechanics", color: "#4F7CFF", createdAt },
      { id: vectorsId, name: "Vectors", color: "#FF8A5B", createdAt },
      { id: motionId, name: "Motion", color: "#3CCB7F", createdAt },
    ],
    concepts: [
      {
        id: forceConceptId,
        subjectId: physicsId,
        text: "Force is a vector quantity",
        labelIds: [mechanicsId, vectorsId],
        createdAt,
        updatedAt: createdAt,
      },
      {
        id: massConceptId,
        subjectId: physicsId,
        text: "Mass is a scalar quantity",
        labelIds: [mechanicsId],
        createdAt,
        updatedAt: createdAt,
      },
      {
        id: accelConceptId,
        subjectId: physicsId,
        text: "Acceleration is the rate of change of velocity",
        labelIds: [mechanicsId, motionId],
        createdAt,
        updatedAt: createdAt,
      },
    ],
    questions: [
      {
        id: forceQuestionId,
        conceptId: forceConceptId,
        prompt: "Which of the following statements about force is correct?",
        options: [
          option("Force is a scalar quantity", false),
          option("Force is a vector quantity", true),
          option("Force is the same as mass", false),
          option("Force has magnitude but no direction", false),
        ],
        status: "approved",
        generatedBy: "seed",
        createdAt,
        updatedAt: createdAt,
      },
      {
        id: massQuestionId,
        conceptId: massConceptId,
        prompt: "Which statement about mass is correct?",
        options: [
          option("Mass is a scalar quantity", true),
          option("Mass is a vector quantity", false),
          option("Mass has both magnitude and direction", false),
          option("Mass is the same as weight", false),
        ],
        status: "approved",
        generatedBy: "seed",
        createdAt,
        updatedAt: createdAt,
      },
      {
        id: accelQuestionId,
        conceptId: accelConceptId,
        prompt: "What is acceleration?",
        options: [
          option("Acceleration is the rate of change of velocity", true),
          option("Acceleration is the rate of change of mass", false),
          option("Acceleration is a force that always points upward", false),
          option("Acceleration is the same as speed", false),
        ],
        status: "approved",
        generatedBy: "seed",
        createdAt,
        updatedAt: createdAt,
      },
    ],
    quizzes: [],
    results: [],
  };
}

function option(text, isCorrect) {
  return { id: id(), text, isCorrect };
}
