// Deterministic stand-ins for the two Workers AI models and the source pages.
export const EVIDENCE = "The archive records that the bronze instrument was made for measuring the position of stars during navigation.";

export function catalogue(count = 10) {
  return Array.from({ length: count }, (_, index) => ({ topic: "Art", title: "University archive source " + index, url: "https://archive.example.edu/item/" + index }));
}

export function page(body) {
  return async url => ({
    ok: true, status: 200, url,
    headers: { get: name => name === "content-type" ? "text/html; charset=utf-8" : null },
    text: async () => body,
  });
}

export const articleFetch = page("<html><nav><a>Home</a></nav><main><h1>Catalogue</h1>" +
  ("<p>" + EVIDENCE + " Curators have compared the object with several related instruments in the collection.</p>").repeat(6) + "</main></html>");

export function reply(value) {
  return { choices: [{ message: { content: typeof value === "string" ? value : JSON.stringify(value) }, finish_reason: "stop" }] };
}

let serial = 0;
export function question(overrides = {}) {
  const tag = "specimen" + (serial++);
  return {
    topic: "History",
    prompt: "Which archival detail links the bronze instrument to the " + tag + " research record?",
    options: ["Measuring star positions " + tag, "Recording rainfall totals " + tag, "Weighing harvested grain " + tag, "Mapping mineral deposits " + tag],
    correctIndex: 0,
    explanation: "The cited archive explicitly states that the instrument measured the position of stars.",
    conceptKey: "bronze navigation instrument star measurement " + tag,
    sourceId: "S1",
    evidenceQuote: EVIDENCE,
    ...overrides,
  };
}

/**
 * Behaves like Gemma 4 on Workers AI: unless thinking is disabled, the whole
 * output budget goes on hidden reasoning and the answer is empty.
 */
export function makeAi({ generate, review, solve } = {}) {
  const keys = new Map();
  const calls = [];
  const ai = {
    calls,
    async run(model, input) {
      const payload = JSON.parse(input.messages[1].content);
      const stage = payload.requestedCount ? "generation" : payload.candidates ? "review" : "blind";
      calls.push({ model, stage, input, payload });
      if (stage === "generation") {
        if (input.chat_template_kwargs?.enable_thinking !== false) {
          return { choices: [{ message: { content: "", reasoning_content: "thinking ".repeat(500) }, finish_reason: "length" }] };
        }
        const questions = Array.from({ length: payload.requestedCount }, () => question());
        for (const item of questions) keys.set(item.prompt, item.correctIndex);
        return generate ? generate(questions, payload) : reply({ questions });
      }
      if (stage === "review") {
        const decisions = payload.candidates.map(item => ({
          candidateId: item.candidateId, supported: true, singleAnswer: true, levelFit: true, duplicate: false,
          ...(Object.hasOwn(item, "correctIndex") ? {} : { correctOptions: [keys.get(item.prompt) ?? 0] }),
        }));
        return review ? review(decisions, payload) : reply({ decisions });
      }
      const answers = payload.questions.map(item => ({ candidateId: item.candidateId, correctOptions: [keys.get(item.prompt) ?? 0] }));
      return solve ? solve(answers, payload) : reply({ answers });
    },
  };
  return ai;
}
