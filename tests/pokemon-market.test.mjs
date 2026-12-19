import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../src/pokemon-market.js", import.meta.url), "utf8");
const moduleUrl = "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const { runPokemonFeaturedRotation, normalizeCardNumber } = await import(moduleUrl);

function fakeBucket() {
  let stored = null;
  return {
    async get(key) {
      assert.equal(key, "system/pokemon-featured-rotation.json");
      return stored ? { async json() { return structuredClone(stored); } } : null;
    },
    async put(key, value, options) {
      assert.equal(key, "system/pokemon-featured-rotation.json");
      assert.equal(options.httpMetadata.contentType, "application/json");
      stored = JSON.parse(value);
    }
  };
}

test("featured cards are shared and stable throughout one Lagos calendar day", async () => {
  const env = { WALLORA_MEDIA: fakeBucket() };
  const now = new Date("2026-12-18T12:00:00.000Z");
  const first = await runPokemonFeaturedRotation(env, now);
  const second = await runPokemonFeaturedRotation(env, new Date("2026-12-18T20:00:00.000Z"));
  assert.equal(first.date, "2026-12-18");
  assert.deepEqual(second, first);
  assert.equal(first.featured.length, 4);
  assert.equal(new Set(first.featured).size, 4);
  assert.equal(first.persistence, "r2");
});

test("the rotation changes at midnight in Africa/Lagos", async () => {
  const env = { WALLORA_MEDIA: fakeBucket() };
  const before = await runPokemonFeaturedRotation(env, new Date("2026-12-18T22:59:00.000Z"));
  const after = await runPokemonFeaturedRotation(env, new Date("2026-12-18T23:00:00.000Z"));
  assert.equal(before.date, "2026-12-18");
  assert.equal(after.date, "2026-12-19");
  assert.equal(before.featured.some(name => after.featured.includes(name)), false);
});

test("cards do not repeat during the preceding seven featured days", async () => {
  const env = { WALLORA_MEDIA: fakeBucket() };
  const daily = [];
  for (let day = 1; day <= 8; day++) {
    const date = new Date(Date.UTC(2027, 0, day, 12));
    daily.push(await runPokemonFeaturedRotation(env, date));
  }
  for (let index = 1; index < daily.length; index++) {
    const recentNames = new Set(daily.slice(Math.max(0, index - 7), index).flatMap(day => day.featured));
    assert.equal(daily[index].featured.some(name => recentNames.has(name)), false);
  }
});

test("printed card numbers normalize for catalogue lookup", () => {
  assert.equal(normalizeCardNumber("123/198"), "123");
  assert.equal(normalizeCardNumber("TG01/TG30"), "TG01");
  assert.equal(normalizeCardNumber("SVP 001/165"), "001");
  assert.equal(normalizeCardNumber("001"), "001");
});

test("PokéWorld does not require the separate Pokémon TCG API key", () => {
  assert.equal(source.includes("POKEMON_TCG_API_KEY"), false);
  assert.equal(source.includes("fetchSealedProducts"), false);
  assert.equal(source.includes("TCGDEX_BASE"), true);
});

test("Vercel PokéWorld route has a public TCGdex fallback", async () => {
  const route = await readFile(new URL("../api/pokemon-market.js", import.meta.url), "utf8");
  assert.equal(route.includes("TCGDEX_BASE"), true);
  assert.equal(route.includes("POKEMON_TCG_API_KEY"), false);
  assert.match(route, /if \(!details\.length\) details = await tcgdexSearch/);
});
