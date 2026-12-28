# WALLORA IQ — Preliminary editorial audit, batch 006

**Date:** 2026-12-28  
**Scope:** a61–a63, e61–e63, m61–m63, i61–i63 (12 candidates).  
**Audit type:** AI-assisted source and content triage. This is not independent human editorial sign-off.  
**Approval effect:** None. All 12 remain `approved: false`, `reviewedAt: null`, and pending in the editorial queue.

## Candidate findings

| ID | Source / factual finding | Quality and disposition |
|---|---|---|
| a61 | Met's lithography explanation confirms a flat stone/metal matrix, greasy drawing material, water-receptive blank areas and oil-based ink adhering to the greasy image. | **Supported.** Current direct Met lithograph page is a stronger source URL than the supplied generic essay URL. The prompt's grease/water principle is accurate. |
| a62 | Met's intaglio overview confirms ink is held in incised lines/grooves and transferred under pressure. | **Fact supported; difficulty concern.** This is a foundational definition and may be too elementary for Advanced. Rework to require comparison or application, or lower the level. |
| a63 | V&A states cyanotype was invented by Sir John Herschel in 1842, using iron salts and producing a blue image. | **Supported.** The supplied V&A process A–Z page directly supports both inventor and blue result. |
| e61 | Met confirms drypoint is made by scratching directly into a metal plate with a sharp stylus/needle; displaced metal burr retains ink and produces velvety lines. | **Supported.** |
| e62 | Met confirms etching uses acid biting exposed metal through a resistant ground, while engraving cuts directly into the plate. | **Supported.** |
| e63 | MoMA and National Galleries of Scotland describe Dada as a response to World War I, rejecting conventional art/order and adopting anti-establishment experimentation. | **Supported.** Replace the supplied Tate URL if it is not retrievable; MoMA is a direct, authoritative alternative. |
| m61 | Met's etching description supports the acid-resistant ground, drawn-through lines and acid bite. | **Fact supported; duplicate-concept flag.** It tests essentially the same mechanism as e62. One must be materially rewritten to test a distinct objective. |
| m62 | Met's intaglio overview describes aquatint as a tonal process approximating wash drawings. Prior Met aquatint source audit confirms resin-grain/acid-biting mechanism. | **Supported; duplicate-concept flag.** Overlaps i61, which tests the same resin-ground aquatint mechanism. Replace or materially differentiate one. |
| m63 | MoMA and National Galleries of Scotland support Constructivism's geometric abstraction, industrial materials and socially purposeful / utilitarian role. | **Supported; duplicate-concept flag.** Overlaps i63's Constructivism identification and social-purpose framing. |
| i61 | Met supports aquatint's tonal fields; the prior aquatint audit supports the granular resin ground and acid-biting process. | **Supported; duplicate-concept flag.** Same core mechanism as m62. |
| i62 | Met confirms the needle-cut groove and burr retain ink, producing the soft/velvety drypoint line. | **Supported; duplicate-concept flag.** Repeats e61's core identification and mechanism. |
| i63 | MoMA and National Galleries of Scotland support Constructivism's industrial materials and social/utilitarian purpose. | **Supported; duplicate-concept flag.** Repeats m63's central learning objective. |

## Cross-item and level-calibration findings

1. **Drypoint cluster:** e61 and i62 test the same identifying evidence (needle-scratched grooves, burr, velvety line). Rewrite one around a distinct advanced issue, such as plate wear / edition-size implications, only with a suitable source and a clearly different learning objective.
2. **Etching cluster:** e62 and m61 both test the acid-resistant ground and acid-biting mechanism. Retain one as a direct process distinction; redesign the other around a different concept.
3. **Aquatint cluster:** m62 and i61 both test resin ground + acid bite + tonal field. Rewrite one or remove it.
4. **Constructivism cluster:** m63 and i63 both identify Constructivism from industrial materials and social function. Different wording does not create a distinct concept; rewrite one.
5. **Difficulty calibration:** a62 is likely below Advanced difficulty in its current simple definition form. A higher level needs reasoning/application, not merely longer wording.

## Source references checked

- The Metropolitan Museum of Art, *Lithograph*: https://www.metmuseum.org/zh/about-the-met/collection-areas/drawings-and-prints/materials-and-techniques/printmaking/lithograph
- The Metropolitan Museum of Art, *The Printed Image in the West: History and Techniques*: https://www.metmuseum.org/pt/essays/the-printed-image-in-the-west-history-and-techniques
- The Metropolitan Museum of Art, *The Printed Image in the West: Drypoint*: https://www.metmuseum.org/fr/essays/the-printed-image-in-the-west-drypoint
- The Metropolitan Museum of Art, *The Printed Image in the West: Etching*: https://www.metmuseum.org/zh/essays/the-printed-image-in-the-west-etching
- Victoria and Albert Museum, *An A to Z of photographic processes*: https://www.vam.ac.uk/articles/photographic-processes
- Museum of Modern Art, *What is Dada?*: https://www.moma.org/collection/terms/dada/whatisdada
- National Galleries of Scotland, *Dada*: https://www.nationalgalleries.org/art-and-artists/glossary-terms/dada
- Museum of Modern Art, *Constructivism*: https://www.moma.org/collection/terms/constructivism
- National Galleries of Scotland, *Constructivism*: https://www.nationalgalleries.org/art-and-artists/glossary-terms/constructivism

## Batch result

- 12 candidate claims checked against institutional sources.
- 12 claims preliminarily supported.
- 6 candidates flagged for duplicate-concept resolution (e62/m61, m62/i61, e61/i62, m63/i63; count includes each member of the four overlapping pairs).
- 1 level-calibration concern (a62).
- 0 human-approved; 0 approved-bank exports.

**No candidate approval, reviewer identity, review timestamp, or pass/fail field was populated.**
