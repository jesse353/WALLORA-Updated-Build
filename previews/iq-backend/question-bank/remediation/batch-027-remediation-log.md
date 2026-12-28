# WALLORA IQ remediation log — batch 027

**Branch:** `feat/iq-remediation-444`  
**Candidate bank:** `previews/iq-backend/question-bank/review-bank-consolidated.json`  
**Scope:** 16 candidate records (a209–a212, e209–e212, m209–m212, i209–i212).  
**Disposition:** AI-assisted remediation only. No items approved.  
**Runtime/R2/production:** unchanged.

## Work completed

All 16 prompts were rewritten to address the batch audit's repeated lamassu, ziggurat, cylinder-seal and cuneiform recall questions. The replacements focus on distinct evidence and reasoning objectives: object material and iconographic details; the limits of interpretation; early administrative writing; seal materials and chronology; sealing functions; architectural development and reconstruction evidence; tablet-making sequence; and the evidential limits of surviving impressions.

Sources were updated to more specific institutional records:
- The Metropolitan Museum of Art, [Human-headed winged lion (lamassu)](https://www.metmuseum.org/art/collection/search/322609).
- The Metropolitan Museum of Art, [Ur: The Ziggurat](https://www.metmuseum.org/essays/ur-the-ziggurat).
- The Metropolitan Museum of Art, [Cylinder Seal](https://www.metmuseum.org/art/collection/search/327207).
- The Metropolitan Museum of Art, [Cylinder Seal and Modern Impression: Hunting Scene](https://www.metmuseum.org/-/media/files/learn/for-educators/publications-for-educators/art-of-the-ancient-near-east.pdf#page=69).
- The British Museum, [Visit Mesopotamia](https://www.britishmuseum.org/sites/default/files/2019-09/Visit_Mesopotamia_KS2b.pdf).

## Validation

- 16/16 target IDs found and updated.
- Four distinct answer options retained for each item.
- Correct-answer indices remain in range.
- HTTPS source references present for all 16.
- All 16 remain `approved: false` and `reviewedAt: null`.
- The candidate bank remains 800 records.
- No runtime Worker, R2 object, or production code changed.

## Outstanding

These revisions are not independent human editorial approval. A named reviewer must still verify each source passage, factual claim, unambiguous best answer, distractor quality, difficulty, concept uniqueness and rights status. Any item with an unresolved concern must remain pending or be rejected.