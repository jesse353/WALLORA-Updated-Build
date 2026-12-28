import { beforeAll, describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { cleanQuestion, getReadiness, dynamicBankObjectKey } from "../worker.js";

const LEVELS = ["advanced", "expert", "master", "insane"];
const TOPICS = ["Art", "Architecture", "Science", "History"];
const PREFIX = { advanced: "a", expert: "e", master: "m", insane: "i" };
const BANK_KEY = "rotation-test-bank.json";

function makeBank() {
  return LEVELS.flatMap((level) =>
    Array.from({ length: 80 }, (_, index) => ({
      id: PREFIX[level] + String(index + 1).padStart(3, "0"),
      level,
      topic: TOPICS[index % TOPICS.length],
      prompt: level + " test prompt " + (index + 1),
      options: ["Option A " + index, "Option B " + index, "Option C " + index, "Option D " + index],
      correctIndex: index % 4,
      explanation: "Fixture explanation for " + level + " question " + (index + 1),
      source: { title: "WALLORA IQ test fixture", url: "https://example.com/iq-fixture/" + level + "/" + (index + 1) },
      license: "CC BY 4.0 test fixture",
      approved: true,
      reviewedAt: "2026-12-28T00:00:00.000Z",
    })),
  );
}

async function callCore(uid, path, method = "GET", body) {
  const stub = env.IQ_CORE.getByName(uid);
  const response = await stub.fetch(new Request("https://iq-core" + path, {
    method,
    headers: {
      "x-iq-uid": uid,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  }));
  return { response, data: await response.json() };
}

async function createChallenge(uid, level) {
  const result = await callCore(uid, "/api/iq/challenge", "POST", { level });
  expect(result.response.status, JSON.stringify(result.data)).toBe(200);
  expect(result.data.questions).toHaveLength(20);
  return result.data;
}

async function startAndComplete(uid, attemptId) {
  const started = await callCore(uid, "/api/iq/start", "POST", { attemptId });
  expect(started.response.status, JSON.stringify(started.data)).toBe(200);
  const submitted = await callCore(uid, "/api/iq/submit", "POST", { attemptId, answers: [] });
  expect(submitted.response.status, JSON.stringify(submitted.data)).toBe(200);
  return submitted.data;
}

function ids(challenge) {
  return challenge.questions.map((question) => question.id);
}

function topicCounts(challenge) {
  return challenge.questions.reduce((counts, question) => {
    counts[question.topic] = (counts[question.topic] || 0) + 1;
    return counts;
  }, {});
}

beforeAll(async () => {
  await env.IQ_BANK.put(BANK_KEY, JSON.stringify({ items: makeBank() }));
});

describe("WALLORA IQ dynamic bank storage", () => {
  it("uses a separate generated R2 object for each level", () => {
    const env = { IQ_DYNAMIC_BANK_OBJECT_KEY: "generated-bank-preview.json" };
    expect(LEVELS.map(level => dynamicBankObjectKey(env, level))).toEqual([
      "generated-bank-preview-advanced.json",
      "generated-bank-preview-expert.json",
      "generated-bank-preview-master.json",
      "generated-bank-preview-insane.json",
    ]);
    expect(dynamicBankObjectKey({}, "advanced")).toBe("generated-bank-advanced.json");
  });
});

describe("WALLORA IQ question rotation — isolated Workers runtime", () => {
  it("keeps legacy recycling isolated to bank-only mode when dynamic generation is off", async () => {
    const uid = "rotation-cycle-" + crypto.randomUUID();
    const rounds = [];

    for (let round = 0; round < 4; round++) {
      const challenge = await createChallenge(uid, "advanced");
      const current = new Set(ids(challenge));
      for (const previous of rounds) {
        expect([...current].some((id) => previous.has(id))).toBe(false);
      }
      rounds.push(current);
      await startAndComplete(uid, challenge.attemptId);
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    const recycled = await createChallenge(uid, "advanced");
    expect(new Set(ids(recycled))).toEqual(rounds[0]);
  });

  it("gives another player a different fresh combination when unused questions remain", async () => {
    const firstUid = "rotation-player-a-" + crypto.randomUUID();
    const secondUid = "rotation-player-b-" + crypto.randomUUID();
    const first = await createChallenge(firstUid, "expert");
    await callCore(firstUid, "/api/iq/start", "POST", { attemptId: first.attemptId });

    const second = await createChallenge(secondUid, "expert");
    const firstIds = new Set(ids(first));
    expect(ids(second).some((id) => firstIds.has(id))).toBe(false);
  });

  it("keeps same-player concurrent allocations to one active challenge and reserves different players' sets", async () => {
    const sameUid = "rotation-concurrent-same-" + crypto.randomUUID();
    const sameResults = await Promise.all([
      callCore(sameUid, "/api/iq/challenge", "POST", { level: "master" }),
      callCore(sameUid, "/api/iq/challenge", "POST", { level: "master" }),
    ]);
    expect(sameResults.map((result) => result.response.status).sort()).toEqual([200, 409]);

    const uidA = "rotation-concurrent-a-" + crypto.randomUUID();
    const uidB = "rotation-concurrent-b-" + crypto.randomUUID();
    const [a, b] = await Promise.all([
      createChallenge(uidA, "master"),
      createChallenge(uidB, "master"),
    ]);
    const aIds = new Set(ids(a));
    expect(ids(b).some((id) => aIds.has(id))).toBe(false);
    expect(Object.values(topicCounts(a)).sort()).toEqual([5, 5, 5, 5]);
    expect(Object.values(topicCounts(b)).sort()).toEqual([5, 5, 5, 5]);
  });

  it("resumes the identical set and deadline, hides answer keys, scores server-side, and prevents double XP", async () => {
    const uid = "rotation-resume-" + crypto.randomUUID();
    const challenge = await createChallenge(uid, "insane");
    const initialQuestions = challenge.questions;

    for (const question of initialQuestions) {
      expect(Object.keys(question).sort()).toEqual(["id", "options", "prompt", "topic"]);
      expect(question.options).toHaveLength(4);
      for (const option of question.options) {
        expect(Object.keys(option).sort()).toEqual(["id", "text"]);
      }
    }

    const readyResume = await callCore(uid, "/api/iq/resume?attemptId=" + challenge.attemptId);
    expect(readyResume.response.status).toBe(200);
    expect(readyResume.data.questions).toEqual(initialQuestions);

    const started = await callCore(uid, "/api/iq/start", "POST", { attemptId: challenge.attemptId });
    expect(started.response.status).toBe(200);
    expect(started.data.durationSeconds).toBe(200);

    const openResume = await callCore(uid, "/api/iq/resume?attemptId=" + challenge.attemptId);
    expect(openResume.response.status).toBe(200);
    expect(openResume.data.questions).toEqual(initialQuestions);
    expect(openResume.data.deadlineAt).toBe(started.data.deadlineAt);
    expect(openResume.data.durationSeconds).toBe(200);

    const core = env.IQ_CORE.getByName(uid);
    const payload = await runInDurableObject(core, async (_instance, state) => {
      const row = state.storage.sql.exec("SELECT payload FROM attempts WHERE id = ?", challenge.attemptId).toArray()[0];
      return JSON.parse(row.payload);
    });
    const answers = payload.questions.map((questionId) => ({
      questionId,
      optionId: payload.answers[questionId].correct,
    }));

    const submitted = await callCore(uid, "/api/iq/submit", "POST", { attemptId: challenge.attemptId, answers });
    expect(submitted.response.status).toBe(200);
    expect(submitted.data.score).toBe(20);
    expect(submitted.data.total).toBe(20);
    expect(submitted.data.accuracy).toBe(100);

    const repeatedSubmit = await callCore(uid, "/api/iq/submit", "POST", { attemptId: challenge.attemptId, answers });
    expect(repeatedSubmit.response.status).toBe(200);
    expect(repeatedSubmit.data.alreadySubmitted).toBe(true);
    expect(repeatedSubmit.data.lifetimeXp).toBe(submitted.data.lifetimeXp);
  });


  it("accepts only dynamically verified items without pretending they were human-approved", () => {
    const item = {
      id: "g-dynamic-fixture-001",
      level: "advanced",
      topic: "History",
      prompt: "Which archival record identifies the instrument's navigational use?",
      options: ["Star navigation", "Crop irrigation", "Textile dyeing", "Bridge surveying"],
      correctIndex: 0,
      explanation: "The source excerpt explicitly identifies the instrument's use in celestial navigation.",
      source: { title: "University archive", url: "https://archive.example.edu/catalogue/item-1" },
      license: "Original WALLORA IQ question; source cited for factual verification.",
      approved: false,
      reviewedAt: null,
      evidenceQuote: "The instrument was used to measure star positions during navigation.",
      verification: {
        status: "passed",
        method: "source-grounded-dual-model",
        verifiedAt: "2026-12-28T00:00:00.000Z",
      },
    };
    expect(cleanQuestion(item, "advanced")).toBe(item);
    expect(cleanQuestion({ ...item, verification: { ...item.verification, status: "pending" } }, "advanced")).toBeNull();
    expect(cleanQuestion({ ...item, evidenceQuote: "" }, "advanced")).toBeNull();
  });

  it("does not require a fixed 200-question bank when dynamic generation is configured", async () => {
    const readiness = await getReadiness({
      IQ_TEST_MODE: "true",
      IQ_DYNAMIC_GENERATION: "true",
      IQ_BANK: env.IQ_BANK,
      IQ_BANK_OBJECT_KEY: BANK_KEY,
      AI: { run: async () => ({}) },
    });
    expect(readiness.dynamicGeneration).toBe(true);
    expect(readiness.requiredPerLevel).toBe(0);
    expect(readiness.ready).toBe(true);
    expect(readiness.blockers).toEqual([]);
  });

  it("persists per-user seen timestamps in SQLite for the selected difficulty", async () => {
    const uid = "rotation-history-" + crypto.randomUUID();
    const challenge = await createChallenge(uid, "advanced");
    const core = env.IQ_CORE.getByName(uid);
    const rows = await runInDurableObject(core, async (_instance, state) =>
      state.storage.sql.exec(
        "SELECT qid, seenAt FROM seen WHERE uid = ? AND level = ? ORDER BY seenAt, qid",
        uid,
        "advanced",
      ).toArray(),
    );
    expect(rows).toHaveLength(20);
    expect(rows.every((row) => Number.isFinite(row.seenAt) && row.seenAt > 0)).toBe(true);
    expect(new Set(rows.map((row) => row.qid))).toEqual(new Set(ids(challenge)));
  });
});
