import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS, rankFor, cleanQuestion } from "./worker.js";

const candidate = {
  id: "a_test_001",
  level: "advanced",
  topic: "ART HISTORY",
  prompt: "Which movement is associated with bold non-naturalistic colour?",
  options: ["Fauvism", "Neoclassicism", "Minimalism", "Precisionism"],
  correctIndex: 0,
  explanation: "Fauvist painters are associated with bold, often non-naturalistic colour.",
  source: { title: "Example museum source", url: "https://museum.example.org/fauvism" },
  license: "Original question wording.",
  reviewedAt: "2026-12-25T12:00:00.000Z",
  approved: true,
};

test("continuous timer contract is preserved", () => {
  assert.deepEqual(LEVELS, {
    advanced: { seconds: 80, baseXp: 35 },
    expert: { seconds: 120, baseXp: 50 },
    master: { seconds: 160, baseXp: 70 },
    insane: { seconds: 200, baseXp: 100 },
  });
});

test("rank thresholds are stable", () => {
  assert.equal(rankFor(0), "Observer");
  assert.equal(rankFor(250), "Seeker");
  assert.equal(rankFor(650), "Visionary");
  assert.equal(rankFor(1200), "Strategist");
  assert.equal(rankFor(2000), "Architect");
  assert.equal(rankFor(3200), "Luminary");
  assert.equal(rankFor(5000), "Grandmaster");
});

test("accepts a complete independently reviewed question", () => {
  assert.deepEqual(cleanQuestion(candidate, "advanced"), candidate);
});

test("rejects unapproved or wrong-level questions", () => {
  assert.equal(cleanQuestion({ ...candidate, approved: false }, "advanced"), null);
  assert.equal(cleanQuestion(candidate, "expert"), null);
});

test("rejects duplicate, empty or incomplete answer options", () => {
  assert.equal(cleanQuestion({ ...candidate, options: ["Same", "Same", "Third", "Fourth"] }, "advanced"), null);
  assert.equal(cleanQuestion({ ...candidate, options: ["One", "", "Three", "Four"] }, "advanced"), null);
  assert.equal(cleanQuestion({ ...candidate, options: ["One", "Two", "Three"] }, "advanced"), null);
});

test("rejects non-HTTPS sources and missing review metadata", () => {
  assert.equal(cleanQuestion({ ...candidate, source: { ...candidate.source, url: "http://museum.example.org" } }, "advanced"), null);
  assert.equal(cleanQuestion({ ...candidate, reviewedAt: null }, "advanced"), null);
  assert.equal(cleanQuestion({ ...candidate, source: { title: "No URL" } }, "advanced"), null);
});

test("rejects invalid correct-answer indexes", () => {
  assert.equal(cleanQuestion({ ...candidate, correctIndex: 4 }, "advanced"), null);
  assert.equal(cleanQuestion({ ...candidate, correctIndex: -1 }, "advanced"), null);
});
