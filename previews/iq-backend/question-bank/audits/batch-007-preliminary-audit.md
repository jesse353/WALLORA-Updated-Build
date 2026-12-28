# WALLORA IQ — Editorial audit batch 007 (preliminary)
Date: 2026-12-28
Scope: a71–a73, e71–e73, m71–m73, i71–i73 (12 candidates)
Status: preliminary source/logic audit only. **No question approved. No bank/runtime object changed.**

## Findings

### Critical answer-key defect
- **m72 — incorrect answer index.** The prompt asks for the LOC chronology from earliest to latest. The correct sequence is salted paper (ca. 1840), calotype (1841), albumen (1850), gelatin silver (ca. 1890s). That is option C (index 2), but the candidate currently stores index 3 (option D). Block from release until corrected and independently rechecked.

### Ambiguous / weak wording
- **a72 — answer not uniquely established by the wording.** The LOC chronology dates salted paper prints ca. 1840–ca. 1860 and calotypes 1841–1860, both before albumen prints (1850–1895). Calotype is not one of the options, but the stem asks broadly “which process ... before albumen prints became widespread around 1850?” It should ask for a specific date range or process characteristic, e.g. “Which process does the LOC chronology date to ca. 1840–ca. 1860?” Answer: salted-paper prints.
- **e72 — factual date is supported, but recall-only and weakly discriminating for Expert.** Consider a comparative/interpretive version, or retain only if the wider level blueprint needs a chronological item.
- **a71 / m71 / i71 — one repeated camera-obscura fact.** All ask about the inverted projection / ray-crossing mechanism. Keep one as a direct concept item; rewrite the others as materially different applications or replace them.
- **a72 / m72 / i72 — same LOC photographic chronology concept.** Keep one chronology question; replace/reframe the other two so they assess distinct reasoning, not the same date table.
- **a73 / e73 / m73 / i73 — four questions on the same buon-fresco wet-intonaco / giornate concept cluster.** The level progression is not sufficiently distinct. Keep at most one direct definition; make higher levels require conservation evidence, process comparison, or interpretation of a specific production constraint.

### Preliminary item-by-item disposition
| ID | Preliminary finding | Action before approval |
|---|---|---|
| a71 | Core fact plausible; same camera-obscura concept repeated in m71/i71. Supplied Met PDF source is indirect for the specific optics explanation. | Replace source with a direct authoritative camera-obscura reference; differentiate or replace. |
| a72 | Correct option among listed choices, but stem is broad/ambiguous because calotype also predates albumen. | Narrow stem to LOC date range; cite chronology directly. |
| a73 | Wet intonaco claim directly supported by Met. | Differentiate from e73/m73/i73. |
| e71 | LOC supports support, binder, final image material. | Factually sound preliminarily; consider improving distractor quality and making the task more expert-level. |
| e72 | LOC dates platinum/palladium general use from 1873. | Factually supported; improve analytical demand or justify level placement. |
| e73 | Intonaco definition supported by Met. | Duplicate cluster; replace or substantially deepen. |
| m71 | Ray-crossing explanation is consistent with camera-obscura optics; supplied Met source establishes inverted image but does not explicitly explain ray geometry in the excerpt reviewed. | Add direct optics source; differentiate from a71/i71. |
| m72 | **Answer key wrong:** correct option C (index 2), stored index 3. | Correct index only after second-person verification; do not approve now. |
| m73 | Giornate/intonaco description supported by Met; stem tests a basic definition rather than Master-level analysis. | Rewrite to require evidence-based inference and differentiate from other fresco items. |
| i71 | Camera obscura device and inverted image correctly identified; duplicates same core concept. | Replace with a distinct advanced application or remove. |
| i72 | LOC chronology supports gelatin silver as the latest start among listed processes (ca. 1890s vs photogravure ca. 1880). | Strengthen reasoning; remove chronology duplication with a72/m72. |
| i73 | Wet intonaco / pigment binding as plaster dries supported by Met. | Avoid repeating the same definition across four levels; use a genuinely distinct conservation/material inference if retained. |

## Source evidence consulted
- Library of Congress, *Photographic Processes: Chronological Listing*: https://wwws.loc.gov/rr/print/coll/589_chronology.html
  - Dates listed: salted paper ca. 1840–ca. 1860; calotypes 1841–1860; albumen 1850–1895; platinum/palladium 1873–ca. 1920; photogravures ca. 1880–present; gelatin silver ca. 1890s–present.
- Library of Congress, *Information Leaflet on the Care, Handling, and Storage of Photographs*: https://www.loc.gov/preservation/care/photolea.html
  - Typical photograph components: support, binder, final image material.
- The Metropolitan Museum of Art, *Italian Painting of the Later Middle Ages*: https://www.metmuseum.org/essays/italian-painting-of-the-later-middle-ages
  - Arriccio, sinopia, giornate, intonaco; pigments applied to wet intonaco; drying chemically binds pigment to plaster; dry-wall additions are fresco a secco.
- The Metropolitan Museum of Art, *Looking to Connect: Terms* (PDF supplied by candidate): https://resources.metmuseum.org/resources/metpublications/pdf/Looking_to_Connect_with_European_Paintings_Visual_Approaches_for_Teaching_in_the_Galleries.pdf
  - Candidate cites this for camera obscura. A direct, accessible source for ray-crossing mechanism should be added before approval.
- Library of Congress, *Calotypes (Talbotypes)*: https://wwws.loc.gov/rr/print/coll/589_calotype.html
  - Calotype dates 1841–1860; paper negative permits multiple positive prints.

## Batch outcome
- 12 candidates inspected.
- 1 confirmed answer-key defect (m72).
- 1 ambiguous stem requiring rewrite (a72).
- 3 repeated-concept clusters identified (camera obscura; photographic chronology; buon fresco).
- 0 approved.
- 0 reviewedAt timestamps added.
- 0 runtime/R2 bank changes.
- Human editorial sign-off remains required before any candidate can be approved.
