# CASE overhaul review

The portfolio serves the root `Cost_Analysis_Simulation_Engine.html`. The local review branch is `case/scenario-fidelity`. The starting revision was `240db7bdd7b8bfc0501a5cfbe8f32253e291bbba`, with HTML blob `0d3b6977904e41ccfc7bc8981ed9c8082d60b314`. The audited build identified itself as v5.1.0-presenterDemo, with application schema 2, pack format 1.1 and scenario package schema 1.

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

## Historical starter results

The starter used 10,000 LHS trials, seed 12345, global correlation at zero and BY dollars. After the PERT correction, the deterministic PE remains $4,710,000. Mean changed from $5,043,343 to $5,007,319, P50 from $5,032,257 to $4,987,540 and P80 from $5,342,010 to $5,299,317. The original seeded self-test ran at mean 4,149,285.407508, P50 4,144,834.600059 and P80 4,335,791.273635. Its historical embedded expected values were 4,144,918.169798, 4,137,537.289776 and 4,336,105.793031. The corrected self-test mean is 4,099,998.712986 against the analytical mean of 4,100,000.

## Running the checks

Open the root HTML directly for offline use. Development checks use Node and Playwright. Set `NODE_PATH` to a Playwright installation when it is outside the checkout. Set `CHROME_PATH` and `CASE_BROWSER` to the installed browser executable. Each `node tests/case-bNN.cjs` command exercises the indicated batch. Chrome 158.0.8127.108 ran the first and second cumulative three-batch checks. The B03 fixture also passed on Edge 158.0.4370.61.

All financial fixtures are fictional. A comparison against an authorized ACE model can use the same inputs, units, BY/TY conversions, phasing, risk conventions and sampling settings. The current fixtures establish CASE behavior independently of ACE.
