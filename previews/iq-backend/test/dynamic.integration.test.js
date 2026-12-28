import { describe, expect, it } from "vitest";
import { env } from "cloudflare:workers";
import { runInDurableObject } from "cloudflare:test";
import { articleFetch, catalogue, makeAi, reply } from "./helpers.js";

const SECONDS = { advanced: 80, expert: 120, master: 160, insane: 200 };
const SERVICE_ACCOUNT = JSON.stringify({ client_email: "test@example.com", private_key: "-----BEGIN PRIVATE KEY-----\nx\n-----END PRIVATE KEY-----" });

async function configure(uid, level, ai, bankKey) {
  const overrides = {
    IQ_TEST_MODE: "false", IQ_PREVIEW_MODE: "true", IQ_DYNAMIC_GENERATION: "true",
    IQ_BANK_OBJECT_KEY: "no-approved-bank.json", IQ_DYNAMIC_BANK_OBJECT_KEY: bankKey,
    FIREBASE_SERVICE_ACCOUNT_JSON: SERVICE_ACCOUNT, AI: ai,
  };
  await runInDurableObject(env.IQ_ALLOCATOR.getByName(level), instance => {
    instance.env = { ...env, ...overrides };
    instance.generation = { sourceCatalog: catalogue(), fetchImpl: articleFetch, retryDelayMs: 0 };
  });
  await runInDurableObject(env.IQ_CORE.getByName(uid), instance => { instance.env = { ...env, ...overrides }; });
}

async function call(uid, path, body) {
  const response = await env.IQ_CORE.getByName(uid).fetch(new Request("https://iq-core/api/iq" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "x-iq-uid": uid, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  }));
  return { status: response.status, data: await response.json() };
}

// An AI that verifies only a few questions per step.
const slowAi = perStep => {
  let generations = 0;
  return makeAi({ generate: questions => reply({ questions: (generations++ % 4) === 0 ? questions.slice(0, perStep) : [] }) });
};

describe("dynamic challenge preparation end to end", () => {
  it.each(Object.keys(SECONDS))("prepares, times, scores and never repeats %s rounds", async level => {
    const uid = "dyn-" + level + "-" + crypto.randomUUID();
    await configure(uid, level, makeAi(), "dyn-" + crypto.randomUUID() + ".json");
    const seen = new Set();
    for (let round = 0; round < 2; round++) {
      const challenge = await call(uid, "/challenge", { level });
      expect(challenge.status, JSON.stringify(challenge.data)).toBe(200);
      expect(challenge.data.questions).toHaveLength(20);
      for (const item of challenge.data.questions) {
        expect(seen.has(item.id)).toBe(false);
        seen.add(item.id);
        expect(Object.keys(item).sort()).toEqual(["id", "options", "prompt", "topic"]);
      }
      const started = await call(uid, "/start", { attemptId: challenge.data.attemptId });
      expect(started.data.deadlineAt - started.data.startedAt).toBe(SECONDS[level] * 1000);
      await new Promise(resolve => setTimeout(resolve, 20));
      const resumed = await call(uid, "/resume?attemptId=" + challenge.data.attemptId);
      expect(resumed.data.deadlineAt).toBe(started.data.deadlineAt);
      expect(resumed.data.remainingMs).toBeLessThan(SECONDS[level] * 1000);
      const again = await call(uid, "/start", { attemptId: challenge.data.attemptId });
      expect(again.data.deadlineAt).toBe(started.data.deadlineAt);
      expect((await call(uid, "/submit", { attemptId: challenge.data.attemptId, answers: [] })).status).toBe(200);
    }
    expect(seen.size).toBe(40);
  });

  it("saves partial progress, reports it, and finishes on later steps", async () => {
    const uid = "dyn-partial-" + crypto.randomUUID();
    const key = "dyn-" + crypto.randomUUID() + ".json";
    await configure(uid, "expert", slowAi(5), key);
    const progress = [];
    let result;
    for (let step = 0; step < 6; step++) {
      result = await call(uid, "/challenge", { level: "expert", continue: step > 0 });
      if (result.status !== 202) break;
      progress.push(result.data.ready);
    }
    expect(progress).toEqual([5, 10, 15]);
    expect(result.status).toBe(200);
    expect(result.data.questions).toHaveLength(20);
  });

  it("reports quota exhaustion by name, keeps the lock clear, and issues nothing", async () => {
    const uid = "dyn-quota-" + crypto.randomUUID();
    await configure(uid, "master", { run: async () => { throw new Error("4006: daily free allocation used"); } }, "dyn-" + crypto.randomUUID() + ".json");
    for (let i = 0; i < 2; i++) {
      const result = await call(uid, "/challenge", { level: "master" });
      expect(result.status).toBe(503);
      expect(result.data.error).toBe("question_quota_exhausted");
      expect(result.data.questions).toBeUndefined();
    }
    expect((await call(uid, "/resume")).data.active).toBe(false);
  });

  it("releases a cancelled ready challenge so a new one can start", async () => {
    const uid = "dyn-cancel-" + crypto.randomUUID();
    await configure(uid, "insane", makeAi(), "dyn-" + crypto.randomUUID() + ".json");
    const first = await call(uid, "/challenge", { level: "insane" });
    expect(first.status).toBe(200);
    expect((await call(uid, "/cancel", {})).data.cancelled).toBe(1);
    const second = await call(uid, "/challenge", { level: "insane" });
    expect(second.status, JSON.stringify(second.data)).toBe(200);
    const firstIds = new Set(first.data.questions.map(item => item.id));
    expect(second.data.questions.some(item => firstIds.has(item.id))).toBe(false);
  });
});
