# CASE overhaul review

The portfolio serves the root `Cost_Analysis_Simulation_Engine.html`. The local review branch is `case/scenario-fidelity`. The starting revision was `240db7bdd7b8bfc0501a5cfbe8f32253e291bbba`, with HTML blob `0d3b6977904e41ccfc7bc8981ed9c8082d60b314`. The audited build identified itself as v5.1.0-presenterDemo, with application schema 2, pack format 1.1 and scenario package schema 1.

The local review build is v5.2.0-review. It uses application schema 3, review-pack format 1.1 and editable scenario-package schema 2. The importer also accepts version 1 editable packages. [Open the standalone application](Cost_Analysis_Simulation_Engine.html)

The last application change is commit `e5309c569f3340e8a76227aa80289a0de1de1f75` on the local review branch. The Git blob is `4d5c02dfd14f01cc7a6a01be764a6e8c9f8712fb`. The Windows checkout uses CRLF line endings and its SHA-256 is `95f328fbc57b65dd6ff2ce1dc885bf3147fa6ea7dab73f17394f1dc726f973d9`. This identifies the standalone file independently of subsequent documentation commits.

## Reproducibility checkpoints

| Batch | Observed behavior on the original build | Verified result on the local candidate |
| --- | --- | --- |
| B01 · Scenario transfer | Saving and reloading a $100 TY line with inflation disabled produced $120. | $100 with inflation off, $120 with inflation on. Named save, autosave and a fresh profile retain inputs, IDs, settings and rationale. |
| B02 · Run ownership | A four-line run exported a fifth edited input. Reload lost the point estimate and changed a $50/$50 FY split. | The report stays tied to its run, seed and immutable input snapshot. Reload preserves both $50 amounts and PE. |
| B03 · Formula references | Removing an unrelated line moved a 10% allowance from $10 to $40. | The allowance stays $10. Deleting its source blocks a run and identifies the broken reference. |
| B04 · Sampled formulas | A nominally valid formula yielded 2,501 zero-cost trials out of 10,000 after division by zero. | Seed 12345 reports 2,501 invalid trials. The first example is trial 6 with DRIVER = 6.7502158. Previous successful outputs survive. Valid zero costs pass. |
| B05 · PERT | For minimum/mode/maximum 80/100/180 the old mean was 116.641. P80 of two lines was 256.18 at both tested correlations. | The fixed-seed mean over 200,000 draws is 109.9995 against an exact 110. Seven quantiles match independent numerical integration. At latent correlations 0 and 0.9, P80 is 240.62 and 249.10. |
| B06 · Dollar input base year | An inherited year could become FY1950 during rendering. | Inherited $100 stays $100. FY2020 gives $125 and explicit FY1950 gives $200 with the supplied test indices. Historical FY1950 records can be reviewed. |
| B07 · WBS percentiles | A one-line lognormal run reported P80 158.96 in the headline and 172.94 in the WBS. | Headline, WBS root and leaf agree. Two offsetting lines retain a combined P80 of 100. Large subgroup results identify their sample size and rank-error bound. |
| B08 · Distribution conventions | A $100 base with entered P10/P90 of 80/180 yielded approximately 66.67/150 under the historical fit. | The percentile fit gives 80/120/180 for P10/median/P90 and a $100 deterministic PE. Historical LOGN files keep their base-median fit. |
| B09 · Built-in diagnostics | Running checks could alter an analyst's estimate or stored results. | Both suites run in an isolated offline document. The tests compare storage, editor fields, results and downloaded report before and after. |
| B10 · Cost-line CSV | Parsing each physical line separately broke quoted multi-line fields. | Unicode, quotes, commas and line breaks survive exchange. Seven malformed-file cases block the import and preserve the working model. |
| B11 · Accessible editing and review | The starter audit found seven accessibility rules affected and horizontal overflow at 768 CSS pixels. | Controls have names, dialogs return keyboard focus, and charts have tabular data. The starter, expanded lines, formula editor, import, Help and tour passed the automated and keyboard checks. |

## Analyst workflows

| Batch | What the analyst can do | Verified example |
| --- | --- | --- |
| F01 | Run and cancel simulations offline, with progress. An embedded worker and a chunked fallback share one engine. The extra convergence calculation is optional. | A 200-trial run uses the selected trial count. A cancelled run cannot overwrite its successor. Both execution paths reproduced the same seeded outputs. |
| F02 | Move between Build, Run and Review with the current estimate and run identity visible. | Open RAVENSHIELD, edit a named input, run, enter a budget and download the identified result. Subsequent edits flag the result as stale. |
| F03 | Inspect a line's equation, inputs, sources, dates, units, assumptions and reviewer notes. Trace a shared input to consuming lines. | The reviewer can reopen the same evidence from a transferred model or inspect the snapshot behind a completed result. |
| F04 | Capture an immutable baseline and see which inputs changed cost, by WBS and FY. Review sampling changes separately. | Increasing 10 units to 12 at $100 adds $200. A second case with simultaneous changes attributes $40 to their interaction. |
| F05 | Evaluate recurring cost formulas directly in each fiscal year. | Quantities 2, 3 and 5 at $10 give $20, $30 and $50. Schedule weights do not redistribute the $100. |
| F06 | Build a cost line from shared quantities and rates, record their units and specify whether the rate includes burdens. | 20 hours at $150/hour yields $3,000. The same rate can drive multiple lines and retains its identity in a package. |
| F07 | Model discrete risk occurrence, conditional impact, mitigation and allocations across WBS elements and years. | A 25% chance of $400 adds $100 to expected cost. The 60/40 allocation yields impacts of $240 and $160 on occurrence, and expected allocations of $60 and $40. |
| F08 | Model one shared whole-FY slip and duration change. Specify which fixed costs move and which labor costs extend. | A one-year slip moves $100 of equipment from FY2026 to FY2027. A separately assigned $40 event stays in FY2028. TY escalation follows the year each cost occurs. |
| F09 | Select a funding percentile and contingency reference, enter a budget and download a review report with its exact editable companion. | Three of four trials meet a $100 budget when totals are $80, $100, $100 and $120. A P75 report replays its original estimate after subsequent edits. |
| F10 | Compare complete analyst workflows across three browsers against hand-calculated references. | A deterministic $385 TY estimate reconciles to $120 and $265 by year. The repair-risk pilot checks known percentiles and measures deviation from the $1,100 expected cost. [Full pilot results](CASE-pilot.md) |

The combined fiscal-driver, risk and schedule regression gives a $196 nominal point estimate and a $225 realized TY total across five years. Program and WBS yearly amounts are $60, $24, $45, $16 and $80. The offline worker and fallback reproduce the same result.

## Historical starter results

The starter used 10,000 LHS trials, seed 12345, global correlation at zero and BY dollars. After the PERT correction, the deterministic PE remains $4,710,000. Mean changed from $5,043,343 to $5,007,319, P50 from $5,032,257 to $4,987,540 and P80 from $5,342,010 to $5,299,317. The original seeded self-test ran at mean 4,149,285.407508, P50 4,144,834.600059 and P80 4,335,791.273635. Its historical embedded expected values were 4,144,918.169798, 4,137,537.289776 and 4,336,105.793031. The corrected self-test mean is 4,099,998.712986 against the analytical mean of 4,100,000.

## Measured performance

The background engine made the largest difference to interaction during a run. On RAVENSHIELD at 200 trials, the median elapsed time fell from 1,155 to 321 ms and the longest main-thread task fell from 1,155 to 73 ms. At 10,000 trials the elapsed times were 1,765 and 1,743 ms, with longest tasks of 1,765 and 82 ms. The three-line starter at 10,000 trials took 304 ms synchronously and 564 ms with the first worker implementation. The worker eliminated measured long tasks for that starter run. These matched tests compared the repaired synchronous engine at `f5cab73` and the initial worker at `adc7372`.

A second matched comparison isolated the final numeric-sample sorting and progress changes on a fictional 100-line, ten-FY estimate. Timings are medians of three after one warm-up in headless Chrome 158.0.8127.108, offline at 1440 × 900, using LHS and seed 12345. The comparison used engine revisions `3619102` and `25a9cc7`. The main review branch incorporates that optimization in `b05029e`.

| Trials | Elapsed before → after | Peak renderer memory before → after | Longest main-thread task before → after | First feedback, after | First trial progress, after |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 10,000 | 2.324 → 0.962 s | 434 → 341 MiB | 160 → 106 ms | 9.9 ms | 144.2 ms |
| 100,000 | 6.829 → 4.923 s | 689 → 583 MiB | 118 → 145 ms | 8.8 ms | 350.6 ms |

At 100,000 trials LHS preparation progress appeared after 32.7 ms. A separate 200,000-trial starter acknowledged Cancel in 0.3 ms inside the click handler. Renderer memory is the largest lifetime peak working set of a renderer, including warm-up. Machine load differed between the two comparisons. The optimization produced identical sorted trial totals on a 60,000-trial replay, as well as identical summary, FY, line, rank, convergence and WBS results.

Program percentiles use the full program distribution. Above a 32 MiB subgroup sample budget, WBS subgroups can use a seeded sample of common trials. The interface reports the sample size and a simultaneous 99% rank-error bound in percentile points. Individual line percentiles use a stride sample above 50,000 trials. Each fiscal year's reported percentile belongs to its own marginal distribution.

## Running the checks

Open the root HTML directly for offline use. The development-only dependencies are listed in [tests/package.json](tests/package.json). With Node 24.4 or newer, run `npm --prefix tests install` once. The fixtures use Playwright. Set `CHROME_PATH` and `CASE_BROWSER` to the installed Chrome executable, or install Playwright Chromium for the runners that use its default browser. The pilot uses installed Chrome by default. Set `NODE_PATH` when using an external Playwright installation.

```sh
node tests/case-check.cjs
node tests/case-engine-interactions.cjs
node tests/case-release-a11y.cjs
```

The first command runs all 21 named batches. Pass IDs such as `b01 b02 b03` to repeat a checkpoint. The second covers interactions across the engine. The third checks the inspector, risk register, schedule, comparison and funding surfaces. Use `CASE_ENGINE=firefox` and unset `CASE_BROWSER` for the Firefox accessibility runner. The performance fixture is available with `node tests/case-f01.cjs --benchmark`. [Cross-browser pilot instructions](CASE-pilot.md)

## Review limits and next comparison

Regression checkpoints followed batches 3, 6, 9, 12, 15, 18 and 21. The checks led to fixes for legacy replay setup, the optional convergence control, risk-register targets, expected event allocations in baseline comparisons and currency precision in decision reports. A Firefox check then exposed a sticky workspace warning covering part of the Advanced button at 768 pixels. At stacked-pane widths the workspace bar now scrolls with the page.

The final HTML passed all 21 batch regression suites, the combined engine regression, the 24 reference tasks in the pilot and 80 supplemental accessibility checks. Those 80 covered the inspector and build-up, populated risk register, schedule editor, baseline reconciliation and downloaded funding report at 320, 390, 768 and 1280 pixels in Chrome and Firefox. Both browsers exercised offline file access and local HTTP. All 80 recorded zero axe violations and zero page overflow or overhanging routine controls. The six original Chrome interface states also passed, including keyboard and zoom checks.

All financial fixtures are fictional. Automated accessibility checks include axe-core 4.10.3, keyboard actions, browser accessibility-tree checks, four viewport widths and 200% browser zoom. A human screen-reader listening session and human analyst task timing remain open. Public-site network performance and field Core Web Vitals apply to a future deployment.

When the sanitized ACE sample and expected outputs arrive, begin with deterministic line, FY and WBS totals on the same dollar basis. Then compare marginal distributions, dependence assumptions and budget results using the same percentile conventions. Record convention differences alongside numerical discrepancies. The current figures establish CASE behavior independently of ACE.
