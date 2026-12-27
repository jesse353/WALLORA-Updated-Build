import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS, rankFor, cleanQuestion, getReadiness, IQAllocator, shouldApplyFirestoreSnapshot } from "./worker.js";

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


class MemoryAllocatorSql {
  constructor() { this.seen = new Map(); this.reservations = new Map(); }
  exec(statement, ...args) {
    const sql = statement.replace(/\s+/g, " ").trim();
    let rows = [];
    if (sql.startsWith("CREATE TABLE")) return { toArray: () => [] };
    if (sql === "DELETE FROM reservations WHERE expires<?") {
      for (const [id, value] of this.reservations) if (value.expires < args[0]) this.reservations.delete(id);
    } else if (sql === "SELECT * FROM reservations WHERE reservationId=?") {
      const value = this.reservations.get(args[0]); if (value) rows.push({ ...value, reservationId: args[0] });
    } else if (sql === "SELECT qid FROM global_seen WHERE level=?") {
      for (const value of this.seen.values()) if (value.level === args[0]) rows.push({ qid: value.qid });
    } else if (sql === "SELECT ids FROM reservations WHERE level=?") {
      for (const value of this.reservations.values()) if (value.level === args[0]) rows.push({ ids: value.ids });
    } else if (sql === "DELETE FROM global_seen WHERE level=?") {
      for (const [key, value] of this.seen) if (value.level === args[0]) this.seen.delete(key);
    } else if (sql.startsWith("INSERT INTO reservations(")) {
      this.reservations.set(args[0], { level: args[1], ids: args[2], expires: args[3] });
    } else if (sql.startsWith("INSERT OR IGNORE INTO global_seen(")) {
      const key = args[0] + ":" + args[1]; if (!this.seen.has(key)) this.seen.set(key, { level: args[0], qid: args[1], allocatedAt: args[2] });
    } else if (sql === "DELETE FROM reservations WHERE reservationId=?") {
      this.reservations.delete(args[0]);
    } else {
      throw new Error("Unexpected allocator SQL: " + sql);
    }
    return { toArray: () => rows };
  }
}

test("global IQ allocator reserves concurrently, commits started rounds, and releases abandoned rounds", async () => {
  const bank = Array.from({ length: 200 }, (_, i) => ({
    ...candidate,
    id: "allocator_" + String(i).padStart(3, "0"),
  }));
  const sql = new MemoryAllocatorSql();
  const allocator = new IQAllocator({ storage: { sql } }, {
    IQ_BANK: { get: async () => ({ json: async () => ({ schemaVersion: 1, items: bank }) }) },
    IQ_BANK_VERSION: "test-bank-v1",
  });
  const call = (path, body) => allocator.fetch(new Request("https://iq-allocator" + path, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
  const firstId = "a".repeat(32), abandonedId = "b".repeat(32), thirdId = "c".repeat(32);
  const firstResponse = await call("/allocate", { level: "advanced", reservationId: firstId });
  const abandonedResponse = await call("/allocate", { level: "advanced", reservationId: abandonedId });
  assert.equal(firstResponse.status, 200);
  assert.equal(abandonedResponse.status, 200);
  const first = await firstResponse.json(), abandoned = await abandonedResponse.json();
  assert.equal(first.ids.length, 20);
  assert.equal(abandoned.ids.length, 20);
  assert.equal(new Set([...first.ids, ...abandoned.ids]).size, 40);
  const committed = await call("/commit", { reservationId: firstId });
  assert.equal(committed.status, 200);
  const released = await call("/release", { reservationId: abandonedId });
  assert.equal(released.status, 200);
  assert.equal(sql.seen.size, 20);
  assert.equal(sql.reservations.size, 0);
  const thirdResponse = await call("/allocate", { level: "advanced", reservationId: thirdId });
  assert.equal(thirdResponse.status, 200);
  const third = await thirdResponse.json();
  assert.equal(third.ids.length, 20);
  assert.equal(third.ids.some(id => first.ids.includes(id)), false);
});


test("delayed Firestore retries cannot overwrite newer IQ profile or weekly snapshots", () => {
  const older = "2026-12-27T18:00:00.000Z";
  const newer = "2026-12-27T18:01:00.000Z";
  const existing = { updatedAt: { stringValue: newer }, lifetimeXp: { integerValue: "100" }, attempts: { integerValue: "4" } };
  assert.equal(shouldApplyFirestoreSnapshot(existing, { updatedAt: older, lifetimeXp: 90, attempts: 3 }), false);
  assert.equal(shouldApplyFirestoreSnapshot(existing, { updatedAt: newer, lifetimeXp: 110, attempts: 5 }), true);
  assert.equal(shouldApplyFirestoreSnapshot(existing, { updatedAt: "2026-12-27T18:02:00.000Z", lifetimeXp: 90, attempts: 5 }), false);
  assert.equal(shouldApplyFirestoreSnapshot({}, { updatedAt: older, lifetimeXp: 10, attempts: 1 }), true);
  assert.equal(shouldApplyFirestoreSnapshot({ updatedAt: { stringValue: "invalid" } }, { updatedAt: older }), true);
});


test("synthetic fixture bank is isolated and can support a complete preview round", async () => {
  const { readFile } = await import("node:fs/promises");
  const fixture = JSON.parse(await readFile(new URL("./test-fixtures/synthetic-bank.json", import.meta.url), "utf8"));
  assert.equal(fixture.version, "synthetic-test-only");
  assert.match(fixture.notice, /FAKE TEST DATA ONLY/);
  assert.equal(fixture.items.length, 80);
  const counts = Object.fromEntries(Object.keys(LEVELS).map(level => [level, fixture.items.filter(q => q.level === level).length]));
  assert.deepEqual(counts, { advanced: 20, expert: 20, master: 20, insane: 20 });
  assert.ok(fixture.items.every(q => q.synthetic === true && q.approved === true));
  const readiness = await getReadiness({
    IQ_TEST_MODE: "true",
    IQ_BANK: { get: async () => ({ json: async () => fixture }) },
  });
  assert.equal(readiness.ready, true);
  assert.equal(readiness.testMode, true);
  assert.equal(readiness.requiredPerLevel, 20);
});

test("ranked API exposes server-owned resume and retry-safe submission routes", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("./worker.js", import.meta.url), "utf8");
  assert.match(source, /url\.pathname === "\/api\/iq\/resume"/);
  assert.match(source, /clientQuestions: ordered/);
  assert.match(source, /async resume\(uid, url\)/);
  assert.match(source, /deadlineAt: row\.issued \+ payload\.duration/);
  assert.match(source, /row\.status === "complete" && row\.result/);
  assert.match(source, /alreadySubmitted: true/);
  assert.match(source, /row.status === "complete" && row.result/);
  assert.match(source, /raced\?\.status === "open"/);
  assert.match(source, /completed: true, result: JSON.parse\(row.result\)/);
  assert.match(source, /this\.env\.IQ_TEST_MODE === "true"\) return "test_only"/);
  assert.match(source, /error\.message === "token_expired"/);
  assert.match(source, /api\/iq\/diagnostics\/firestore/);
  assert.match(source, /readOnly: true/);
  assert.match(source, /firestore_disabled_in_test_mode/);
});

test("ranked browser preview delegates all questions and scoring to the server", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../discovery/index.html", import.meta.url), "utf8");
  assert.match(source, /getIdToken\(force\)/);
  assert.match(source, /\/api\/iq\/challenge/);
  assert.match(source, /\/api\/iq\/start/);
  assert.match(source, /\/api\/iq\/submit/);
  assert.match(source, /\/api\/iq\/resume/);
  assert.match(source, /\/api\/iq\/leaderboard\?scope=/);
  assert.match(source, /\/api\/iq\/diagnostics\/firestore/);
  assert.match(source, /checkFirestore\(\)/);
  assert.match(source, /runSyntheticChecks\(\)/);
  assert.match(source, /Synthetic offline interruption/);
  assert.match(source, /Expired-token rejection/);
  assert.match(source, /Double-submit idempotency/);
  assert.match(source, /data-scope="global"/);
  assert.match(source, /data-scope="weekly"/);
  assert.match(source, /data-scope="friends"/);
  assert.doesNotMatch(source, /const bank\s*=\s*\[/);
  assert.doesNotMatch(source, /const questionBank\s*=/);
  assert.doesNotMatch(source, /correctIndex/);
  assert.doesNotMatch(source, /localStorage\.setItem\([^)]*score/i);
});
