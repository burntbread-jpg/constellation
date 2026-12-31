# R12 / P31 — candidate supply and real ranking (2027-01-01 KST)

This release integrates the previously tested R11/R12 favorite-work evidence and P47/P31 stages into the current deployed code. No new engine, UI design, account writes, or paid service.

- Target: 31 remaining PARTIAL cards from the 9 exact-edition × 6-mode tuning panel.
- Model: GPT-6.3 Astra Ultra unavailable on the account; GPT-6.2 Astra Ultra performed separate source research. Root independently compared source evidence; this is AI-assisted, not a human-blind assessment.
- 18 separately researched candidates, plus game references and targeted root visual comparisons. Only exact-source supported evidence was eligible. 29 of 31 actual displayed PARTIAL cards replaced; 2 remain PARTIAL rather than forcibly promoted.
- 54/54 first cards and all 131 prior independently rated STRICT cards unchanged. Lower cards 77/108 → 106/108. Total 131/162 → 160/162 (98.8%); 3/3 decks 30/54 → 52/54. This is the previously used tuning panel, not the independent randomly sampled 60-condition release score.
- Existing 3,264 catalog decks compared against the P47 checkpoint: no unintended change, no previously protected proof lost. 230 continuation journeys / 1,150 follow-up decks; 40 click branches have zero collateral first-card, credible-card, count, media, or total unique-title losses. 29 new card search/hide/visit checks pass, 174 new-card mode branches: no self/duplicate/short deck. Mock-auth and guest archive paths unchanged; no actual user database writes.
- Two additional exact game editions (2011 To the Moon and 2021 Before Your Eyes) are searchable. Official release/developer sources and Steam portrait URLs checked. Search-only records, not indiscriminately inserted into the global candidate pool.
- In targeted PARTIAL slots, selection may now trade an excess media-category or cross-media count for verified quality while retaining at least two media types / at least two cross-media cards where before available. Four direct decks have one fewer medium type and four have fewer cross-media cards. All existing 131 STRICT cards preserved. Displaced PARTIAL connections remain in source/candidate data; some were not restored in the next two retries, so no blanket restoration claim.
- Remaining: Secret Sunshine MOOD (Pluto), Shin Evangelion VISUAL (Vagabond). Both still insufficient for strict mode-specific evidence/ranking under preservation gate.
- Original deployed commit test suite with dependencies: 274 pass, 13 pre-existing fail. Candidate same exact 274 pass/13 fail plus new P31 test 1 pass; no added test failures. Pinned build reproduces runtime SHA 379410a252ef4143a3d2d148dc8170e087470bf0e1f37592654d403479eaf3c3, validates all 79 generated assets. Historical AL build/other known test failures are not represented as passing.
- The actual production account/personalization effect and fresh holdout remain unverified. No claimed whole-project 95/100.

The direct-results.json, source research JSONL, approved plans, and regression summary in this folder reproduce the audit. Pinned generated registry contents are hash-checked at build time. No diagnostic rank override ships.

## Live provider follow-up
The first deployment was successful, but public API checks found two exact source/mode cases where live pgvector returned a different initial trio from the offline replay: Project Hail Mary STORY and Orb VISUAL. The P31 clean-entry eligibility is now guarded against actual live deck variation: on a mismatch, only independently approved exact-edition candidates may fill an unverified lower card, never the first card or an existing checked/credible card. No fictional continuity reservations are generated for a new provider deck. The new lower-card evidence is checked against actual availability and minimum media diversity. The previously tested fixture deck path is unchanged. Captured public API variation fixtures and mock pgvector tests accompany the patch; production personal account satisfaction is still not measured.

Follow-up pinned runtime SHA: cd49876c52dfee6388b22174b49423dcea2fa90e11342f865646cd845d8b5913. Both P31 release and live-provider mock tests pass.
