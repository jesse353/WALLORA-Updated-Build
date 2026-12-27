# WALLORA IQ — Preliminary editorial audit, batch 003

**Scope:** IDs a37–a39 (Advanced)  
**Audit date:** 2026-12-26  
**Audit type:** AI-assisted preliminary source and item-quality review; **not human editorial sign-off**.  
**Approval effect:** None. Candidate records remain unapproved and CSV decisions remain pending.

| ID | Source verification | Preliminary content assessment | Outcome |
|---|---|---|---|
| a37 | The Met essay “Photography at the Bauhaus” (https://www.metmuseum.org/essays/photography-at-the-bauhaus) directly defines a photogram as placing objects on photographic paper and exposing them to light. | Keyed answer is directly supported. The camera-based and photomechanical alternatives are clearly different methods. | **Preliminarily supported.** |
| a38 | The Library of Congress page “Popular Photographic Print Processes: Platinum and Palladium Prints” (https://wwws.loc.gov/rr/print/coll/589_platinum.html) says platinum and/or palladium salts are used instead of silver as the light-sensitive material. | Platinum is a valid answer for platinum printing, but the source treats platinum and palladium together. The prompt says “traditional platinum printing process,” while the options omit palladium. Recommend tightening the wording to “Which metal gives the process its name?” or adding palladium as a paired alternative only if the learning objective is specifically the sensitizer chemistry. **Do not approve as currently phrased without editorial resolution.** | **Revise for precision.** |
| a39 | The Library of Congress page “Popular Photographic Print Processes: Gelatin Silver Prints” (https://wwws.loc.gov/rr/print/coll/589_gelatinsil.html) says gelatin-silver prints have been the most common black-and-white photographic print process since the 1890s. | Keyed answer is supported. “From the 1890s onward” is a reasonable concise rendering of “since the 1890s.” Other periods are clearly wrong. | **Preliminarily supported.** |

## Required follow-up before human review

1. **Resolved in the candidate record:** a38 now asks which metal's salts are used in platinum printing, explicitly allowing palladium salts alongside platinum. The keyed answer remains Platinum. This is a wording correction only; it does not constitute editorial approval.
2. A named human editor must independently verify each item, record the relevant source passage and complete all eight review checks in `editorial-review-queue.csv`.
3. Do not populate reviewer identity, review timestamp, pass/fail fields, or approved decisions based on this preliminary audit.

**Batch 003 result:** 2 preliminarily supported; 1 requires revision; 0 human-approved; 0 exported to the approved bank.


## Additional adjacent candidates checked: a40 and e37–e40

This follow-on check was completed after the original a37–a39 pass. It remains AI-assisted preliminary verification, not independent human approval.

| ID | Preliminary finding | Evidence |
|---|---|---|
| a40 | Supported | The Met explains that tone blocks in chiaroscuro woodcuts print mid-tones and shading alongside a line block. |
| e37 | Supported | The Met's calotype overview confirms a paper negative could yield multiple positive prints, unlike the unique daguerreotype. |
| e38 | Supported; source attribution corrected in both bank and queue | The National Gallery of Art documents palladium as a cheaper alternative to platinum during World War I. |
| e39 | Supported | The Met lists double exposure, combination printing, montage and solarization among Surrealist photographic procedures. |
| e40 | Supported | The Met describes Eakins's camera as a teaching device comparable to anatomical drawing, used to train close observation. |

References:
- https://www.metmuseum.org/essays/the-printed-image-in-the-west-woodcut
- https://www.metmuseum.org/exhibitions/listings/2007/impressed-by-light
- https://www.nga.gov/research/publications/alfred-stieglitz-key-set/stieglitzs-practices-and-processes
- https://www.metmuseum.org/essays/photography-and-surrealism
- https://www.metmuseum.org/essays/thomas-eakins-1844-1916-photography-1880s-1890s

All five remain unapproved and pending human editorial review.


## Duplicate correction — candidate a193

A193 previously repeated the daguerreotype identification tested by several other candidates. It has been rewritten to test the distinct ambrotype mechanism: an underexposed collodion glass negative appears positive when backed with dark material. The Library of Congress source is linked directly in both the candidate bank and editorial queue. The question remains unapproved and pending human review.
