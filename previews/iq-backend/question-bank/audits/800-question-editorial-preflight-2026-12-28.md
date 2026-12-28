# WALLORA IQ — 800-question editorial preflight

**Date:** 2026-12-28  
**Source branch:** `feat/wallora-discovery`  
**Candidate bank:** `previews/iq-backend/question-bank/review-bank-consolidated.json`  
**Review status:** AI-assisted structural preflight only; **not independent human editorial sign-off**.

## Scope and verified structural results

- Candidate records inspected: **800**
- Per-level counts: Advanced 200; Expert 200; Master 200; Insane 200
- Unique IDs: **800/800**
- Exact normalized prompt duplicates: **0**
- Missing source URLs: **0**
- Non-HTTPS / malformed source URLs: **0**
- Records with malformed four-option / answer-index / approval metadata: **0** (structural checks on the current candidate JSON)
- All candidates remain `approved: false` and `reviewedAt: null`.

## Source distribution

The bank uses 28 distinct source domains. Highest-volume domains:
- metmuseum.org: 496
- nga.gov: 76
- vam.ac.uk: 52
- moma.org: 45
- wwws.loc.gov: 34
- resources.metmuseum.org: 15
- getty.edu: 13
- loc.gov: 11
- cie.co.at: 7
- tate.org.uk: 7
- manual.museum.wa.gov.au: 7
- canada.ca: 7
- artmuseum.princeton.edu: 3
- britishmuseum.org: 3
- artistproject.metmuseum.org: 3

## Existing preliminary editorial findings that must be resolved

Prior batch audits already identified issues that prevent treating the bank as release-ready:

- Cross-level duplicate concepts: daguerreotype identification; CIE photopic/scotopic functions; Divisionism/Pointillism.
- Additional duplicate or overlapping concepts: carbon-print mechanism; basic woodcut relief surface; combination printing; optical mixture; Analytic/Synthetic Cubism; and other repeated process clusters.
- Source corrections / stronger direct references required for some candidates, including a31 and e32.
- Some claims need more precise supporting passages, including stereoscopic binocular-fusion wording and latent-image/developed-out process wording.
- Difficulty calibration and distractor quality remain unverified across the full bank.
- Rights review and named human reviewer sign-off remain outstanding for every item.

See the existing batch reports under `previews/iq-backend/question-bank/audits/` and `triage-batch-001.md`.

## Decision

**No question is approved by this preflight.** The source bank and editorial queue are unchanged. The 800-item ranked release gate must remain closed until each candidate has all eight checks passed, direct source evidence recorded, a real named human reviewer and reference, and a UTC timestamp. The current export script correctly blocks release when any of those requirements is missing.

## Next review work

1. Complete item-by-item source verification and answer/explanation checks.
2. Resolve all cross-level duplicate-concept clusters, not merely exact prompt matches.
3. Revise or reject ambiguous items and weak distractors.
4. Calibrate Advanced, Expert, Master and Insane against the actual reasoning burden.
5. Obtain independent human editorial sign-off for every surviving candidate.
6. Export and validate exactly 200 approved unique questions per level; keep the private R2 runtime bank and production untouched until release approval.
