# WALLORA IQ — Preliminary editorial triage, batch 001

**Scope:** first 12 records in `review-bank-consolidated.json` (IDs a31–a33, e31–e33, m31–m33, i31–i33).  
**Review type:** AI-assisted source and content triage only. This is not named-human editorial approval. No candidate approval flags or review timestamps were changed.

## Results

| ID | Source/content finding | Distinct-concept finding | Triage |
|---|---|---|---|
| a31 | Daguerreotype material/process claim is consistent with the Library of Congress account of a photograph on a chemically sensitized copper plate; calotype is separately described as negative-to-positive. | Substantially repeated by m33 and i32. | Revise/replace for cross-level duplication. |
| a32 | The Met explicitly says the 1874 Paris exhibition organized by the Anonymous Society launched Impressionism. | No duplicate found in this 12-item batch. | Factual claim supported; still needs human difficulty and distractor sign-off. |
| a33 | The Met explicitly distinguishes Divisionism (individual strokes) from Pointillism (precise dots). | i33 tests essentially the same distinction. | Revise/replace one of the pair. |
| e31 | The Library of Congress describes the calotype as a paper negative printed positively, and contrasts it with the daguerreotype. | No exact duplicate found in this batch; comparison overlaps a31's topic but tests the calotype's negative-positive innovation. | Factual claim supported; difficulty calibration still required. |
| e32 | The cited source was not retrievable in this check. An alternative Library of Congress article confirms tintypes use a thin iron sheet, not tin. | No duplicate found in this batch. | Fact corroborated, but replace/update the source URL to the accessible LOC reference before approval. |
| e33 | CIE source explicitly identifies V(λ) as photopic and V′(λ) as scotopic. | Repeated by m31 and i31. | Revise/replace at least two items; update citation to the current 2023 superseding standard. |
| m31 | Correct CIE distinction is supported by CIE. | Same core concept as e33 and i31. | Revise/replace. |
| m32 | The Met explicitly describes mélange optique as separate colours combining in the viewer's eye. | Related to the same Neo-Impressionist technique cluster as a33/i33, but tests a different optical premise. | Factual claim supported; assess difficulty and distinguish from other colour-theory items. |
| m33 | Daguerreotype direct-positive description is consistent with LOC material. | Repeats a31 and i32. | Revise/replace. |
| i31 | CIE supports the photopic/scotopic function pairing. | Same concept as e33 and m31; increased wording complexity does not create a new concept. | Revise/replace. |
| i32 | Daguerreotype identification is factually plausible and supported by LOC material. | Same central identifying concept as a31 and m33. | Revise/replace. |
| i33 | The Met directly supports the Divisionism/Pointillism distinction. | Same core distinction as a33. | Revise/replace. |

## Source checks used

- The Met, *Impressionism: Art and Modernity*: https://www.metmuseum.org/pt/essays/impressionism-art-and-modernity — supports the 1874 exhibition claim.
- The Met, *Neo-Impressionism: The Circle of Paul Signac*: https://www.metmuseum.org/press-releases/neoimpressionism-the-circle-of-paul-signac-2001-exhibitions — supports mélange optique, Divisionism and Pointillism.
- Library of Congress, *Pre-Civil War Photographic Technologies: The Calotype and Daguerreotype*: https://blogs.loc.gov/teachers/2018/09/pre-civil-war-photographic-technologies-the-calotype-and-daguerreotype/ — supports daguerreotype copper plate and calotype negative-to-positive process.
- Library of Congress, *Ambrotypes and Tintypes*: https://www.loc.gov/collections/liljenquist-civil-war-photographs/articles-and-essays/ambrotypes-and-tintypes/ — supports iron support for tintypes.
- CIE, *Photometry — The CIE system of physical photometry*: https://www.cie.co.at/publications/photometry-cie-system-physical-photometry — supports V(λ) photopic and V′(λ) scotopic. The page notes that the 2004 standard is superseded by ISO/CIE 23539:2023.

## Batch conclusion

- Factual claims corroborated against authoritative material in this pass: all 12. The supplied URLs for some LOC records were not retrievable in this check, so supporting LOC material was used; e32's supplied URL should be replaced with the accessible LOC reference listed above.
- Clear cross-level duplicate clusters: daguerreotype (a31/m33/i32), CIE photopic/scotopic functions (e33/m31/i31), and Divisionism/Pointillism (a33/i33).
- No item is approved by this triage. Difficulty calibration, full distractor review, rights review, and named human sign-off remain outstanding.
- The repeated concepts demonstrate that per-level counts alone do not establish 800 unique concepts. A global semantic duplicate audit across the full bank is required before the 200-per-level release gate can be trusted.
