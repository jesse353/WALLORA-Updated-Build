import { describe, expect, it } from "vitest";
import { extractReadableText, generateVerifiedQuestions, probeCuratedSources } from "../dynamic-generator.js";

function makeAi() {
  const evidence = "The archive records that the bronze instrument was made for measuring the position of stars during navigation.";
  const concepts = ["amber","basalt","cedar","delta","ember","fossil","granite","harbor","ivory","jasper","kelp","linen","marble","nickel","onyx","pewter","quartz","rattan","saffron","topaz","umber","velvet","willow","xenon"];
  const questions = Array.from({ length: 24 }, (_, index) => ({
    topic: ["Art", "History", "Science", "Design"][index % 4],
    prompt: "Which archival detail links the bronze instrument to the " + concepts[index] + " research record?",
    options: [
      "Measuring the position of stars during navigation " + index,
      "Recording seasonal rainfall totals " + index,
      "Calculating the mass of harvested grain " + index,
      "Mapping underground mineral deposits " + index,
    ],
    correctIndex: 0,
    explanation: "The cited archive explicitly identifies the instrument's navigational purpose by describing its use in measuring star positions.",
    conceptKey: "bronze navigation instrument star measurement " + concepts[index],
    sourceId: "S1",
    evidenceQuote: evidence,
  }));
  let runCount = 0;
  let lastBatch = [];
  return {
    questions,
    ai: {
      run: async () => {
        runCount++;
        if (runCount % 2 === 1) {
          const batchIndex = Math.floor((runCount - 1) / 2);
          lastBatch = questions.slice(batchIndex * 12, (batchIndex + 1) * 12);
          return { response: JSON.stringify({ questions: lastBatch }) };
        }
        return { response: JSON.stringify({ decisions: lastBatch.map((_, candidateId) => ({ candidateId, pass: true, reason: "Supported by the cited source." })) }) };
      },
    },
  };
}

describe("WALLORA IQ dynamic question engine", () => {
  it("extracts readable source text and removes executable page content", () => {
    const text = extractReadableText("<html><script>alert(1)</script><nav>Menu</nav><main><h1>Archive</h1><p>Historical evidence survives in the catalogue.</p></main></html>");
    expect(text).toContain("Archive");
    expect(text).toContain("Historical evidence");
    expect(text).not.toContain("alert");
    expect(text).not.toContain("Menu");
  });

  it("generates 20 source-grounded questions only after a separate validator approves them", async () => {
    const { ai } = makeAi();
    const originalRun = ai.run;
    let requestedCount = 0;
    ai.run = async (model, input) => {
      const payload = JSON.parse(input.messages[1].content);
      if (Number.isInteger(payload.requestedCount)) requestedCount = payload.requestedCount;
      return originalRun(model, input);
    };
    const evidence = "The archive records that the bronze instrument was made for measuring the position of stars during navigation.";
    const questions = await generateVerifiedQuestions(
      { AI: ai },
      {
        level: "advanced",
        count: 20,
        sourceCatalog: Array.from({ length: 5 }, (_, index) => ({ topic: "Art", title: "University archive source " + index, url: "https://archive.example.edu/item/" + index })),
        fetchImpl: async url => ({
          ok: true,
          status: 200,
          url,
          headers: { get: name => name === "content-type" ? "text/html; charset=utf-8" : null },
          text: async () => "<html><main><h1>University archive catalogue</h1><p>" + evidence + "</p><p>" + evidence.repeat(4) + "</p></main></html>",
        }),
      },
    );
    expect(questions).toHaveLength(20);
    expect(requestedCount).toBe(12);
    expect(questions.every(question => question.approved === false)).toBe(true);
    expect(questions.every(question => question.verification.status === "passed")).toBe(true);
    expect(questions.every(question => question.source.url.startsWith("https://archive.example.edu/"))).toBe(true);
    expect(new Set(questions.map(question => question.conceptKey)).size).toBe(20);
  });

  it("fails closed when the source quote is not present in the retrieved evidence", async () => {
    const { ai, questions } = makeAi();
    for (const question of questions.slice(0, 5)) question.evidenceQuote = "This claim is not present in the retrieved archive source.";
    ai.run = async (_model, input) => {
      const userMessage = input.messages[1].content;
      if (userMessage.includes("requestedCount")) return { response: JSON.stringify({ questions }) };
      return { response: JSON.stringify({ decisions: questions.map((_, candidateId) => ({ candidateId, pass: true })) }) };
    };
    await expect(generateVerifiedQuestions(
      { AI: ai },
      {
        level: "expert",
        sourceCatalog: Array.from({ length: 5 }, (_, index) => ({ topic: "Art", title: "University archive source " + index, url: "https://archive.example.edu/item/" + index })),
        fetchImpl: async url => ({
          ok: true,
          status: 200,
          url,
          headers: { get: name => name === "content-type" ? "text/html" : null },
          text: async () => "<main><p>The archive records that the bronze instrument was made for measuring the position of stars during navigation.</p>" + "Historical archive content. ".repeat(30) + "</main>",
        }),
      },
    )).rejects.toThrow("question_quality_threshold_not_met");
  });

  it("does not follow redirects to untrusted or private hosts", async () => {
    const { ai } = makeAi();
    let fetchCalls = 0;
    const sourceCatalog = Array.from({ length: 5 }, (_, index) => ({
      topic: "Art",
      title: "University archive source " + index,
      url: "https://archive.example.edu/item/" + index,
    }));
    await expect(generateVerifiedQuestions(
      { AI: ai },
      {
        level: "master",
        sourceCatalog,
        fetchImpl: async () => {
          fetchCalls++;
          return {
            ok: false,
            status: 302,
            url: "",
            headers: { get: name => name === "location" ? "http://127.0.0.1/private" : null },
          };
        },
      },
    )).rejects.toThrow("question_sources_insufficient");
    expect(fetchCalls).toBe(5);
  });

  it("probes only trusted curated HTTPS pages and reports reachable evidence", async () => {
    const sourceCatalog = Array.from({ length: 5 }, (_, index) => ({
      topic: "Art",
      title: "University archive source " + index,
      url: "https://archive.example.edu/item/" + index,
    }));
    const result = await probeCuratedSources(async url => ({
      ok: true,
      status: 200,
      url,
      headers: { get: name => name === "content-type" ? "text/html" : null },
      text: async () => "<main>" + "Readable institutional evidence. ".repeat(30) + "</main>",
    }), sourceCatalog);
    expect(result.checked).toBe(5);
    expect(result.reachable).toBe(5);
    expect(result.sources.every(source => source.url.startsWith("https://archive.example.edu/"))).toBe(true);
  });

  it("fails quickly when a generation model stalls instead of leaving challenge preparation pending", async () => {
    const sourceCatalog = Array.from({ length: 5 }, (_, index) => ({
      topic: "Art",
      title: "University archive source " + index,
      url: "https://archive.example.edu/item/" + index,
    }));
    await expect(generateVerifiedQuestions(
      { AI: { run: () => new Promise(() => {}) } },
      {
        level: "advanced",
        sourceCatalog,
        modelTimeoutMs: 10,
        fetchImpl: async url => ({
          ok: true,
          status: 200,
          url,
          headers: { get: name => name === "content-type" ? "text/html" : null },
          text: async () => "<main>" + "Verified archive evidence. ".repeat(40) + "</main>",
        }),
      },
    )).rejects.toThrow("question_model_timeout_generation");
  });

  it("rejects an unavailable AI binding instead of serving unverified items", async () => {
    await expect(generateVerifiedQuestions({}, { level: "master" })).rejects.toThrow("question_generator_unavailable");
  });
});
