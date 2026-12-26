#!/usr/bin/env node
/**
 * Export only independently reviewed questions.
 * Usage:
 *   node export-approved-bank.mjs review-bank-consolidated.json editorial-review-queue.csv approved-bank.json
 * No question is approved by this script unless every human review gate is explicitly recorded as pass.
 */
import fs from "node:fs";

const [,, bankPath = "review-bank-consolidated.json", csvPath = "editorial-review-queue.csv", outPath = "approved-bank.json"] = process.argv;
const requiredChecks = [
  "fact_accuracy", "answer_unambiguous", "single_best_answer", "distractors_valid",
  "difficulty_calibrated", "distinct_concept", "source_verified", "rights_checked"
];
const levels = ["advanced", "expert", "master", "insane"];

function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field.replace(/\r$/, "")); rows.push(row); row = []; field = ""; }
    else field += c;
  }
  if (quoted) throw new Error("CSV contains an unterminated quoted field.");
  if (field.length || row.length) { row.push(field); rows.push(row); }
  if (!rows.length) throw new Error("Review CSV is empty.");
  const headers = rows.shift();
  if (new Set(headers).size !== headers.length) throw new Error("Review CSV has duplicate column names.");
  return rows.filter(r => r.some(v => v !== "")).map(r => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""])));
}

const bank = JSON.parse(fs.readFileSync(bankPath, "utf8"));
const reviews = parseCsv(fs.readFileSync(csvPath, "utf8"));
const reviewById = new Map();
for (const review of reviews) {
  if (!review.id || reviewById.has(review.id)) throw new Error("Missing or duplicate review ID: " + review.id);
  reviewById.set(review.id, review);
}
const sourceItems = bank.items ?? [];
if (sourceItems.length !== 800) throw new Error(`Expected 800 source candidates; found ${sourceItems.length}.`);
if (reviewById.size !== sourceItems.length) throw new Error(`Review ledger has ${reviewById.size} rows for ${sourceItems.length} candidates.`);

const approved = [];
const problems = [];
for (const q of sourceItems) {
  const r = reviewById.get(q.id);
  if (!r) { problems.push(`${q.id}: no review row`); continue; }
  const failed = requiredChecks.filter(k => r[k] !== "pass");
  if (failed.length) problems.push(`${q.id}: checks not passed: ${failed.join(", ")}`);
  if (r.decision !== "approved") problems.push(`${q.id}: decision is not approved`);
  if (!r.reviewer_name.trim() || !r.reviewer_reference.trim()) problems.push(`${q.id}: reviewer identity/reference missing`);
  const date = Date.parse(r.reviewed_at_utc);
  if (!r.reviewed_at_utc || !Number.isFinite(date) || !/^\d{4}-\d\d-\d\dT.*Z$/.test(r.reviewed_at_utc)) problems.push(`${q.id}: valid UTC review timestamp missing`);
  if (!r.review_notes.trim()) problems.push(`${q.id}: source evidence/review notes missing`);
  if (q.approved !== false || q.reviewedAt !== null) problems.push(`${q.id}: source candidate approval fields were unexpectedly modified`);
  if (failed.length === 0 && r.decision === "approved" && r.reviewer_name.trim() && r.reviewer_reference.trim() && Number.isFinite(date) && /^\d{4}-\d\d-\d\dT.*Z$/.test(r.reviewed_at_utc) && r.review_notes.trim()) {
    approved.push({ ...q, approved: true, reviewedAt: new Date(date).toISOString(), editorialReview: { reviewer: r.reviewer_name.trim(), reviewerReference: r.reviewer_reference.trim(), notes: r.review_notes.trim(), checks: Object.fromEntries(requiredChecks.map(k => [k, r[k]])) } });
  }
}
const counts = Object.fromEntries(levels.map(level => [level, approved.filter(q => q.level === level).length]));
for (const level of levels) if (counts[level] !== 200) problems.push(`${level}: expected 200 approved questions, found ${counts[level]}`);
if (problems.length) {
  console.error("APPROVAL EXPORT BLOCKED — no output written.");
  for (const p of problems.slice(0, 100)) console.error("- " + p);
  if (problems.length > 100) console.error(`...and ${problems.length - 100} more issues.`);
  process.exit(1);
}
const ids = approved.map(q => q.id);
if (new Set(ids).size !== ids.length) throw new Error("Duplicate IDs detected in approved output.");
const output = {
  schemaVersion: bank.schemaVersion,
  bankId: "wallora-iq-approved-bank",
  status: "editorially-approved",
  editorialPolicy: "Every item has a named human reviewer, a UTC review timestamp, recorded evidence and passing results for all required editorial checks.",
  counts,
  items: approved
};
fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + "\n");
console.log(JSON.stringify({ status: "exported", total: approved.length, counts, output: outPath }, null, 2));
