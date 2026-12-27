import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS, rankFor, cleanQuestion, getReadiness } from "./worker.js";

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

test("server security and isolation invariants remain in place", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("./worker.js", import.meta.url), "utf8");
  assert.match(source, /env\.IQ_CORE\.getByName\(identity\.uid\)/);
  assert.match(source, /this\.env\.IQ_ALLOCATOR\.getByName\(level\)/);
  assert.match(source, /env\.IQ_BANK\.get\(/);
  assert.match(source, /id: randomId\(\)/);
  assert.match(source, /global_seen/);
  assert.match(source, /CREATE TABLE IF NOT EXISTS reservations/);
  assert.match(source, /\/commit/);
  assert.match(source, /\/release/);
  assert.match(source, /reservationId: id/);
  assert.match(source, /question_reservation_expired/);
  assert.match(source, /option_not_in_attempt/);
  assert.match(source, /attempt_in_progress/);
  assert.match(source, /correct > 0/);
  assert.match(source, /publicProfiles\/" \+ uid \+ \"\/following/);
  assert.match(source, /publicProfiles\/" \+ uid \+ \"\/followers/);
  assert.match(source, /slice\(0,31\)/);
  assert.match(source, /IQ_BANK_OBJECT_KEY/);
  assert.match(source, /request\.method === "GET" && url\.pathname === "\/health"/);
  assert.match(source, /getReadiness\(env\)/);
  assert.match(source, /ranked_persistence_unavailable/);
  assert.match(source, /hasFirebaseServiceAccount\(this\.env\)/);
  assert.doesNotMatch(source, /id: "o" \+ i/);
  assert.doesNotMatch(source, /https:\/\/wallorawall\.com/);
});

import { parseFirebaseServiceAccount } from "./worker.js";

test("parses Firebase service-account JSON with escaped or literal PEM line breaks", () => {
  const escaped = JSON.stringify({ client_email: "iq@example.iam.gserviceaccount.com", private_key: "-----BEGIN PRIVATE KEY-----\nABC\n-----END PRIVATE KEY-----" });
  const literal = escaped.replace(/\\n/g, "\n");
  for (const source of [escaped, "\uFEFF" + escaped, literal]) {
    const parsed = parseFirebaseServiceAccount(source);
    assert.equal(parsed.client_email, "iq@example.iam.gserviceaccount.com");
    assert.match(parsed.private_key, /BEGIN PRIVATE KEY/);
    assert.match(parsed.private_key, /END PRIVATE KEY/);
  }
});

test("readiness rejects duplicate approved question IDs across difficulty levels", async () => {
  const levels = Object.keys(LEVELS);
  const bank = [];
  for (const level of levels) {
    for (let i = 0; i < 200; i++) {
      bank.push({
        ...candidate,
        id: level === "expert" && i === 0 ? "advanced_000" : level + "_" + String(i).padStart(3, "0"),
        level,
      });
    }
  }
  const env = {
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
      client_email: "iq@example.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----",
    }),
    IQ_BANK: { get: async () => ({ json: async () => bank }) },
  };
  const readiness = await getReadiness(env);
  assert.equal(readiness.ready, false);
  assert.ok(readiness.blockers.includes("question_bank_duplicate_ids"));
  assert.ok(readiness.blockers.includes("reviewed_question_bank_incomplete"));
  assert.equal(readiness.approvedPerLevel.expert, 199);
});

test("readiness distinguishes an unavailable R2 bank from an empty approved bank", async () => {
  const env = {
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
      client_email: "iq@example.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----",
    }),
    IQ_BANK: { get: async () => null },
  };
  const readiness = await getReadiness(env);
  assert.equal(readiness.ready, false);
  assert.ok(readiness.blockers.includes("question_bank_unavailable"));
  assert.ok(readiness.blockers.includes("reviewed_question_bank_incomplete"));
});

test("loads the canonical editorial bank object with an items array", async () => {
  const bank = Array.from({ length: 200 }, (_, i) => ({
    ...candidate,
    id: "approved_" + String(i).padStart(3, "0"),
  }));
  const { getReadiness } = await import("./worker.js");
  const env = {
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({
      client_email: "iq@example.iam.gserviceaccount.com",
      private_key: "-----BEGIN PRIVATE KEY-----\\nABC\\n-----END PRIVATE KEY-----",
    }),
    IQ_BANK: { get: async () => ({ json: async () => ({ schemaVersion: 1, bankId: "wallora-iq-editorial-bank", items: bank }) }) },
  };
  const readiness = await getReadiness(env);
  assert.equal(readiness.approvedPerLevel.advanced, 200);
  assert.equal(readiness.ready, false);
  assert.ok(readiness.blockers.includes("reviewed_question_bank_incomplete"));
});

test("rejects an unsupported question-bank envelope", async () => {
  const { getReadiness } = await import("./worker.js");
  const env = {
    FIREBASE_SERVICE_ACCOUNT_JSON: "",
    IQ_BANK: { get: async () => ({ json: async () => ({ questions: [candidate] }) }) },
  };
  const readiness = await getReadiness(env);
  assert.ok(readiness.blockers.includes("question_bank_unavailable"));
});
