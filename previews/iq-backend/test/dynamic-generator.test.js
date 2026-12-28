import { describe, expect, it } from "vitest";
import {
  classifyModelError, extractProse, extractReadableText, generateVerifiedQuestions,
  parseArray, probeCuratedSources, runGenerationWave,
} from "../dynamic-generator.js";
import { EVIDENCE, articleFetch, catalogue, makeAi, page, question, reply } from "./helpers.js";

const options = extra => ({ level: "advanced", sourceCatalog: catalogue(), fetchImpl: articleFetch, retryDelayMs: 0, providerThrottleIntervals: { openrouter_generator: 0, openrouter_validator: 0 }, ...extra });
const wave = (ai, extra) => runGenerationWave({ AI: ai, IQ_TEST_MODE: true }, options(extra));

describe("OpenRouter-only generation routing", () => {
  function externalFetch({ failGeneration = false, failReview = false } = {}) {
    const keys = new Map();
    const calls = [];
    const source = articleFetch;
    const fetchImpl = async function(url, init = {}) {
      if (this !== undefined) throw new TypeError("fetch was called with a receiver");
      if (url.startsWith("https://archive.example.edu/")) return source(url);
      if (url !== "https://openrouter.ai/api/v1/chat/completions") throw new Error("unexpected_provider_endpoint");
      const body = JSON.parse(init.body || "{}");
      const model = body.model;
      const provider = model === "google/gemma-4-26b-a4b-it:free" ? "openrouter_generator" : "openrouter_validator";
      const payload = JSON.parse(body.messages?.[1]?.content || "{}");
      const stage = payload.requestedCount ? "generation" : payload.candidates ? "review" : "blind";
      calls.push({ provider, model, stage, batch: payload.sources?.[0]?.url || "unknown" });
      if (failGeneration && provider === "openrouter_generator" && stage === "generation") {
        return { ok: false, status: 402, headers: { get: () => null }, json: async () => ({ error: "credit exhausted" }) };
      }
      if (failReview && provider === "openrouter_validator" && stage === "review") {
        return { ok: false, status: 429, headers: { get: name => name === "retry-after" ? "13" : null }, json: async () => ({}) };
      }
      let result;
      if (stage === "generation") {
        const questions = Array.from({ length: payload.requestedCount }, () => question());
        for (const item of questions) keys.set(item.prompt, item.correctIndex);
        result = { questions };
      } else if (stage === "review") {
        result = { decisions: payload.candidates.map(item => ({ candidateId: item.candidateId, supported: true, singleAnswer: true, levelFit: true, duplicate: false, correctOptions: [keys.get(item.prompt) ?? 0] })) };
      } else {
        result = { answers: payload.questions.map(item => ({ candidateId: item.candidateId, correctOptions: [keys.get(item.prompt) ?? 0] })) };
      }
      const text = JSON.stringify(result);
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ choices: [{ message: { content: text }, finish_reason: "stop" }] }) };
    };
    fetchImpl.calls = calls;
    return fetchImpl;
  }

  it("uses Gemma 4 free for generation and GLM 5.3 free for independent review and blind answers", async () => {
    const fetchImpl = externalFetch();
    const result = await runGenerationWave({ OPENROUTER_API_KEY: "test-openrouter" }, options({ fetchImpl }));
    expect(result.accepted).toHaveLength(30);
    expect(fetchImpl.calls.filter(call => call.stage === "generation").every(call => call.model === "google/gemma-4-26b-a4b-it:free")).toBe(true);
    expect(fetchImpl.calls.filter(call => call.stage !== "generation").every(call => call.model === "z-ai/glm-5.3:free")).toBe(true);
    expect(result.accepted.every(item => item.verification.generatorModel === "google/gemma-4-26b-a4b-it:free" && item.verification.validatorModel === "z-ai/glm-5.3:free")).toBe(true);
    expect(fetchImpl.calls.every(call => call.provider.startsWith("openrouter_"))).toBe(true);
  });

  it("does not fall back or retry when OpenRouter credits are exhausted", async () => {
    const fetchImpl = externalFetch({ failGeneration: true });
    const ai = makeAi();
    const result = await runGenerationWave({ AI: ai, OPENROUTER_API_KEY: "test-openrouter" }, options({ fetchImpl }));
    expect(result.accepted).toHaveLength(0);
    expect(result.diagnostics.fatal).toBe("question_quota_exhausted");
    expect(fetchImpl.calls).toHaveLength(1);
    expect(ai.calls).toHaveLength(0);
  });

  it("does not fall back to Workers AI or repeat a failed independent review", async () => {
    const fetchImpl = externalFetch({ failReview: true });
    const ai = makeAi();
    const result = await runGenerationWave({ AI: ai, OPENROUTER_API_KEY: "test-openrouter" }, options({ fetchImpl }));
    expect(result.accepted).toHaveLength(0);
    expect(fetchImpl.calls.filter(call => call.stage === "review")).toHaveLength(1);
    expect(ai.calls).toHaveLength(0);
    expect(result.diagnostics.providerErrors.some(error => error.provider === "openrouter" && error.status === 429)).toBe(true);
  });
});

describe("the live failure: Gemma 4 hidden reasoning", () => {
  it("disables thinking so the generator returns questions instead of an empty answer", async () => {
    const ai = makeAi();
    const result = await wave(ai);
    expect(result.accepted).toHaveLength(30);
    expect(ai.calls.filter(call => call.stage === "generation").every(call => call.input.chat_template_kwargs.enable_thinking === false)).toBe(true);
  });

  it("reports an empty reasoning-only response as malformed, not as a quality failure", async () => {
    const ai = { run: async () => ({ choices: [{ message: { content: "", reasoning_content: "hmm" }, finish_reason: "length" }] }) };
    const result = await wave(ai);
    expect(result.diagnostics.fatal).toBe("question_model_malformed");
    expect(result.diagnostics.malformedResponses).toBe(2);
  });
});

describe("assembling a full round", () => {
  it.each(["advanced", "expert", "master", "insane"])("verifies 20 distinct %s questions", async level => {
    const questions = await generateVerifiedQuestions({ AI: makeAi(), IQ_TEST_MODE: true }, options({ level }));
    expect(questions).toHaveLength(20);
    expect(questions.every(item => item.level === level && item.approved === false && item.verification.status === "passed")).toBe(true);
    expect(new Set(questions.map(item => item.conceptKey)).size).toBe(20);
    expect(new Set(questions.map(item => item.id)).size).toBe(20);
  });

  it("hands verified items over batch by batch so a later failure loses nothing", async () => {
    let generations = 0;
    const ai = makeAi({ generate: questions => {
      if (++generations > 1) throw new Error("4006: you have used up your daily free allocation of 10,000 neurons");
      return reply({ questions });
    } });
    const saved = [];
    const result = await wave(ai, { batches: 2, onAccepted: async items => saved.push(...items) });
    expect(saved).toHaveLength(30);
    expect(result.diagnostics.fatal).toBe("question_quota_exhausted");
    expect(generations).toBe(2);
  });

  it("surfaces storage failures instead of swallowing them", async () => {
    await expect(wave(makeAi(), { onAccepted: async () => { throw new Error("question_bank_write_failed"); } })).rejects.toThrow("question_bank_write_failed");
  });
});

describe("malformed and incomplete responses", () => {
  it("keeps every complete object from a truncated array", () => {
    const full = JSON.stringify({ questions: [{ prompt: "a } tricky \" string" }, { prompt: "two" }] });
    const parsed = parseArray(reply(full.slice(0, -8)), "questions");
    expect(parsed.truncated).toBe(true);
    expect(parsed.items).toEqual([{ prompt: "a } tricky \" string" }]);
  });

  it("retries a malformed batch once, without restarting the others", async () => {
    let generations = 0;
    const ai = makeAi({ generate: questions => ++generations === 1 ? reply("not json") : reply({ questions }) });
    const result = await wave(ai);
    expect(result.accepted).toHaveLength(30);
    expect(generations).toBe(2);
    expect(result.diagnostics.malformedResponses).toBe(1);
  });

  it("fails closed when the validator is unreadable", async () => {
    const result = await wave(makeAi({ review: () => reply("I think they are all fine") }));
    expect(result.accepted).toHaveLength(0);
    expect(result.diagnostics.fatal).toBe("question_model_malformed");
  });
});

describe("quality gates", () => {
  const rejected = async (extra, reason) => {
    const result = await wave(makeAi(extra));
    expect(result.accepted).toHaveLength(0);
    expect(result.diagnostics.rejections[reason]).toBe(30);
  };

  it.each([
    ["supported", "validator_unsupported"],
    ["singleAnswer", "validator_ambiguous"],
    ["levelFit", "validator_level_mismatch"],
  ])("rejects items the reviewer fails on %s", async (field, reason) => {
    await rejected({ review: decisions => reply({ decisions: decisions.map(item => ({ ...item, [field]: false })) }) }, reason);
  });

  it("rejects an item when the blind answer disagrees with the key", async () => {
    await rejected({ solve: answers => reply({ answers: answers.map(item => ({ ...item, correctOptions: [2] })) }) }, "blind_answer_disagrees");
  });

  // Seen live: "865,000 miles" and "1.4 million kilometers" offered as separate options.
  it("rejects an item with more than one true option", async () => {
    await rejected({ solve: answers => reply({ answers: answers.map(item => ({ ...item, correctOptions: [0, 1] })) }) }, "blind_answer_multiple");
  });

  it("rejects prompts that refer to the source text", async () => {
    await rejected({ generate: questions => reply({ questions: questions.map(item => ({ ...item, prompt: "According to the provided text, " + item.prompt })) }) }, "refers_to_source");
  });

  it("never shows the key to the blind check", async () => {
    const ai = makeAi();
    await wave(ai);
    for (const call of ai.calls.filter(item => item.stage === "blind")) {
      expect(call.input.messages[1].content).not.toContain("correctIndex");
      expect(call.input.messages[1].content).not.toContain("explanation");
    }
  });

  it("rejects quotes that are not in the cited source, before paying for validation", async () => {
    const ai = makeAi({ generate: questions => reply({ questions: questions.map(item => ({ ...item, evidenceQuote: "This claim is not present anywhere in the retrieved source." })) }) });
    await expect(generateVerifiedQuestions({ AI: ai, IQ_TEST_MODE: true }, options())).rejects.toThrow("question_quality_threshold_not_met");
    expect(ai.calls.every(call => call.stage === "generation")).toBe(true);
  });

  it("rejects repeats of concepts the player could already have seen", async () => {
    const existing = question();
    const ai = makeAi({ generate: questions => reply({ questions: questions.map(item => ({ ...item, conceptKey: existing.conceptKey })) }) });
    const result = await wave(ai, { existingQuestions: [existing] });
    expect(result.accepted).toHaveLength(0);
    expect(result.diagnostics.duplicates).toBe(30);
  });
});

describe("limits and outages", () => {
  it("classifies Workers AI errors", () => {
    expect(classifyModelError(new Error("4006: you have used up your daily free allocation of 10,000 neurons"))).toBe("quota_exhausted");
    expect(classifyModelError(new Error("provider_openrouter_http_402"))).toBe("quota_exhausted");
    expect(classifyModelError(new Error("3040: Capacity temporarily exceeded, please try again."))).toBe("rate_limited");
    expect(classifyModelError(new Error("Too many subrequests."))).toBe("subrequest_limit");
  });

  it("stops at once when the free allowance is exhausted", async () => {
    let calls = 0;
    const ai = { run: async () => { calls++; throw new Error("4006: daily free allocation used"); } };
    const result = await wave(ai);
    expect(result.diagnostics.fatal).toBe("question_quota_exhausted");
    expect(calls).toBe(1);
  });

  it("retries a rate limited call exactly once", async () => {
    let calls = 0;
    const ai = { run: async () => { calls++; throw new Error("429 too many requests"); } };
    const result = await wave(ai);
    expect(result.diagnostics.fatal).toBe("question_model_rate_limited");
    expect(calls).toBe(2);
  });

  it("names a timeout as a timeout", async () => {
    const result = await wave({ run: () => new Promise(() => {}) }, { modelTimeoutMs: 10 });
    expect(result.diagnostics.fatal).toBe("question_model_timeout");
  });

  it("names a source outage, with the reason per source", async () => {
    const result = await wave(makeAi(), { fetchImpl: async () => ({ ok: false, status: 403, headers: { get: () => null } }) });
    expect(result.diagnostics.fatal).toBe("question_sources_insufficient");
    expect(result.diagnostics.sourceFailures.http_403).toBe(10);
  });

  it("does not follow redirects to untrusted or private hosts", async () => {
    let calls = 0;
    const result = await wave(makeAi(), { sourceCatalog: catalogue(5), fetchImpl: async () => {
      calls++;
      return { ok: false, status: 302, url: "", headers: { get: name => name === "location" ? "http://127.0.0.1/private" : null } };
    } });
    expect(result.diagnostics.fatal).toBe("question_sources_insufficient");
    expect(calls).toBe(5);
  });

  it("rejects an unavailable AI binding", async () => {
    await expect(generateVerifiedQuestions({}, { level: "master" })).rejects.toThrow("openrouter_api_key_missing");
  });
});

describe("source evidence", () => {
  it("removes scripts and navigation", () => {
    const text = extractReadableText("<html><script>alert(1)</script><nav>Menu</nav><main><h1>Archive</h1><p>Historical evidence survives.</p></main></html>");
    expect(text).toContain("Historical evidence");
    expect(text).not.toContain("alert");
    expect(text).not.toContain("Menu");
  });

  it("keeps article sentences, drops link lists, and decodes numeric entities", () => {
    const prose = extractProse("<ul><li>Collections</li><li>Visit us</li></ul><p>The <a href='x'>observatory</a>&#8217;s great refractor was completed after several years of careful work.</p>");
    expect(prose).toBe("The observatory\u2019s great refractor was completed after several years of careful work.");
  });

  it("treats a navigation-only page as unusable", async () => {
    const result = await probeCuratedSources(page("<main>" + "<li>Browse the collection</li>".repeat(200) + "</main>"), catalogue(3));
    expect(result.reachable).toBe(0);
    expect(result.failed[0].reason).toBe("too_little_prose");
  });

  it("probes trusted HTTPS pages in slices that respect the subrequest limit", async () => {
    const result = await probeCuratedSources(page("<main><p>" + EVIDENCE + "</p>".repeat(1) + ("<p>" + EVIDENCE + "</p>").repeat(8) + "</main>"), catalogue(40), { offset: 14 });
    expect(result.checked).toBe(14);
    expect(result.reachable).toBe(14);
  });
});
