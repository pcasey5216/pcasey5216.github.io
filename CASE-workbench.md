# CASE 5.5 workbench

## Run review in 5.5.0

CASE 5.5.0 retains the 5.4.0 calculation methods and adds separately versioned review records. Use fictional estimates. Complete a run, then open **Diagnostics → Review this run** or **Charts → Review & create PowerPoint**. See [Run review and recovery](case-src/review.md), [Independent calculation checks](case-src/verify.md), [Courses of action](case-src/alternatives.md) and [Editable briefings](case-src/briefing.md).

The question panel uses six local scripted questions. Review decisions are simulations. Earlier saved results remain available, but a summary cannot supply missing trial evidence. Rerun the working estimate in 5.5.0 to create a new review or test a range. For rollback to 5.4.0, follow the [recovery steps](case-src/review.md#rollback).

[Open the offline workbench](Cost_Analysis_Simulation_Engine.html) in a modern browser. The root HTML contains the application, worker, Help and built-in examples. The portfolio entry and public URL are unchanged. The optional online example opens a preview before changing the working estimate. Local files continue to work offline.

## Worksheet controls introduced in 5.4

* **Appearance** switches the worksheet, menus and dialogs between Light, Dark and System. Light is the initial setting. System follows the device. Briefing files use their own print palette.
* Drag the WBS divider to make room for descriptions or costs. On a stacked screen, drag it vertically. Drag a column edge to resize that field. Use **Layout** for exact pixels and **Reset all** for the original sizes. Focus a divider and use arrow keys, hold Shift for larger steps or press Enter to reset that divider. Double-click also resets it. Layout and appearance stay in this browser, outside model and run evidence.
* Choose **Edit** on a formula line. The preview uses the evaluated base cost. Selecting a function wraps the selected expression. Search by variable, line or fiscal year to insert a reference. **Ctrl+Enter** saves a valid formula and **Escape** discards the draft. The active line is omitted from its own reference list. Annual evaluation replaces schedule weights for that line.
* Open **Tours** for guided tasks or **Help** for searchable instructions, the glossary, calculation methods and examples. **F6** moves between the tour and its highlighted control. To inspect a dialog, close the dialog before continuing the tour. The arrow keys, Home, End and Escape work in Tours and the CSV download menu.

### Entering line uncertainty

Choose a distribution in a cost row, then choose **Fit**. Start with a positive numeric or calculated base. This is an alternative way to enter the line’s existing percentage parameters. The saved percentages stay relative to the current base, so a later change in an equation or rate also scales the dollar range. Use **Undo** to reverse a saved fit.

| Line distribution | Inputs | Interpretation |
| --- | --- | --- |
| Uniform, triangular, Beta-PERT | Minimum and maximum dollars spanning the base | Triangular and Beta-PERT use the base as mode. Beta-PERT uses a mode weight of four. |
| Normal | Standard deviation in dollars or CV in percent | The base sets the underlying mean. Fit stores a symmetric two-standard-deviation span on each side. Negative line draws become zero. |
| Fitted lognormal | P10 and P90 dollars or arithmetic mean and CV in percent | Fit stores both percentiles relative to the base. Percentiles are unbounded-tail reference points. The base remains the deterministic estimate. |
| Legacy lognormal or fixed | Read-only explanation in Fit | Legacy lognormal keeps the base median. Fixed removes the line’s own draw. Shared variables and risk events can still affect its cost. |

For a $100 base with bounds of $80 and $150, the means are $115 uniform, $110 triangular and $105 Beta-PERT. For a lognormal fit to P10 of $80 and P90 of $180, the implied median is $120. With mean and CV inputs, divide percentage CV by 100 first. Compute `sigma² = log(1 + CV²)` and `mu = log(mean) − sigma² / 2` on the log scale. See [NIST’s lognormal reference](https://www.itl.nist.gov/div898/handbook/eda/section3/eda3669.htm).

### Entering discrete risk

The risk register separates the probability of an event from the size of its cost if it occurs. For each mitigation case enter probability from 0 to 1 and conditional base-year costs. A uniform pair with equal bounds gives a fixed impact. The other choices are triangular or Beta-PERT with minimum, mode and maximum, or lognormal with P10/P90 or arithmetic mean and CV. Verify the active case, allocation shares and enabled layer. Do not include the same impact again in line or schedule assumptions.

A 25% chance of a $40,000 conditional mean adds $10,000 to the BY point estimate. A trial samples occurrence once and uses one shared impact for the event’s allocations. FY escalation and WBS aggregation then operate on the allocations. The conditional mean and a particular run’s mean can differ substantially. Test different seeds and trial counts for long tails.

### Earlier 5.4 risk formats and rollback to 5.3.1

Back up complete working packages, other scenarios and evidence separately before changing versions. Earlier uniform event cases keep their flat fields and seeded behavior. The optional `impactSpec` field is version 1 for the other shapes. Use 5.4 or later for these files. The 5.3.1 import test rejects them because they lack the old uniform endpoints. Line fits keep the existing percentage fields. There is no bulk rewrite of stored scenarios.

For rollback, close all tabs and open the 5.3.1 entry from `a34644f` in a fresh profile. Restore the pre-upgrade packages. Retain new event models separately for use with 5.4. A code rollback cannot recover deleted browser data or recreate pins. Generate a fresh training folder for each revision and verify its matching response headers.

## Data handling and the 5.3.1 safeguards

Use the **Privacy & sharing** panel and [data handling guide](SECURITY.md) before working with saved files. Use fictional data only. To share a result, **Charts → Download summary only** exports aggregate results without the editable model. The full decision report embeds the run’s editable estimate. For a backup, keep notes and documentation enabled. Turning that option off omits supporting notes and source documentation but keeps model inputs, names and identifiers. Editable lines CSV includes notes and uses UTF-8 with a byte order mark for Excel.

Use one editing tab. On a conflict, download a recovery package before reloading. Newer browsers can serialize edits with Web Locks. The fallback checks the last saved value and cannot guarantee atomic writes. The reset confirmation covers named saves, the working estimate and this page’s run evidence. Close other tabs first. Review any incomplete reset warning and clear downloads separately.

The training build contains a single HTML file with the fictional examples. It excludes the companion reference and uses separate storage keys to avoid automatically loading existing full-workbench data. These keys provide no access control. Keep the training copy on an isolated origin or in a dedicated browser profile. To generate a new folder outside this checkout and serve only the training file on loopback, run the following from the repository root with Node 24.4 or later.

```powershell
node case-src/build.cjs --check
node case-src/demo.cjs ../CASE-demo-review
node case-src/preview.cjs ../CASE-demo-review --headers
node case-src/preview.cjs ../CASE-demo-review
```

Open [the local preview](http://127.0.0.1:8137/) and stop it with Ctrl+C. Choose a fresh folder name for each new build. The printed response headers apply to that exact file. Regenerate them after code changes. A hosted copy needs its own response configuration and release review. Opening the file directly supports offline use without HTTP response headers.

For 5.3.1 rollback, back up the working estimate, any other scenarios and comparison evidence separately. Close CASE tabs. Open the 5.3.0 entry from revision `b9498e5` in a separate profile and import the saved packages. A local upgrade and reversal at the same URL also retained a fictional working estimate and pin. Both versions replayed each other’s full editable packages. Neither version restores deleted files or browser storage on a code rollback.

## Working with the estimate

Open the current scenario in the header to load a saved model or the fictional RAVENSHIELD example. Find a line by name, appropriation or WBS. Direct cost belongs to that code. Roll-up includes its descendants. A filtered estimate includes only matching lines and allocations. Choose **All lines** to see the whole program. **Inspect** opens assumptions, sources, references and supporting notes.

Change a cost, watch the working point estimate by year, then open **FY Profile** for the full table. Select a working amount to edit the source. Select a run mean to see its frozen input. Run the estimate and pin the completed run in **Compare Runs**. Edit, run again and inspect the changes. **Charts** includes the pinned cumulative distribution when the bases and methods match. **Download decision report** produces a standalone HTML briefing with its editable model attached.

Arrow keys move between tabs. Home and End select the first and last tabs. In the tree, use up and down to move, left and right to fold or expand, and Enter to filter. Alt plus an arrow moves between editable cells. Tab remains available for the individual controls. On a phone, the cost column sits beside the name and the grid scrolls horizontally. The fiscal view opens with an annual and cumulative summary.

## Replaying the reference and funding examples

The reference links in this section apply to the full workbench only. Use the built-in RAVENSHIELD example in the training copy.

Choose **Examples & reference reports** or select the scenario name in the header. On the hosted site, **Preview working estimate** opens the normal import dialog. Choose Replace and Apply to load the example. Closing the preview leaves the working estimate unchanged. Offline, import a previously downloaded package.

* [Reconciliation and downloads](case-reference-example/Estimate-reconciliation.html) pairs 69 detailed lines and 32 parent totals with 23 fiscal years of constant FY2024 dollars. The [working model](case-reference-example/Working-estimate-example.case.json) uses 71 lines because one quality allowance is split across three rates. Seven of the 69 source lines use rebuilt equations. The other 62 replay published annual costs. The [fiscal input model](case-reference-example/Fiscal-input-example.case.json) replays all 69.
* Both packages reproduced $889,652,446.00 to the cent. For each model, the 101 totals and 2,323 annual amounts matched the published reference within one cent. FY2045 and FY2046 remained zero. The [equation subset](case-reference-example/work/independent/cost-equations.case.json) reproduced $17,530,270.58.
* [Seven example reports](case-reference-example/Example-POST-reports.html) show the published tables and charts, each with its own basis and trial count. The historical risk distribution is separate from the deterministic reconciliation.
* To demonstrate uncertainty, load the built-in fictional RAVENSHIELD Baseline. Keep TY, 20,000 LHS trials and seed 24680. Run and enter **200M** under Charts. P50 was $198.88 million, P80 was $212.61 million, and 10,598 of 20,000 trials met the budget (52.99%). The presenter tour uses the same example.

## Historical 5.3.0 checkout and inventory

The clean checkout on December 13, 2026 had `main`, `origin/main` and `case/scenario-fidelity` at `6a3731d`. Its standalone HTML blob was `4d5c02dfd14f01cc7a6a01be764a6e8c9f8712fb` and its Windows SHA-256 was `95f328fbc57b65dd6ff2ce1dc885bf3147fa6ea7dab73f17394f1dc726f973d9`. It already included the earlier 21-batch overhaul, seeded worker, scenario fidelity fixes and a reference example. The release HTML has Git blob `3cd53f1bff0c525bea817bec7d7ebc4f3b018ead` and Windows CRLF SHA-256 `ba80ffe437f741f1f81ae77f619fd2b51f2f3ef93bfb3195fa06daec7780ebec`. The previous presenter build at `240db7b` predates these changes. There was no separate active demo checkout. [Earlier review](CASE-review.md) and [earlier pilot](CASE-pilot.md) describe that history.

| Area | Working in the starting build | Review changes |
| --- | --- | --- |
| Workspace | Build, Run and Review jump links, optional focus and split layouts, first-run prompt | Five mounted tab panels, compact shared actions and opt-in tours. The standalone diagnostic sandbox retains the older layout checks. |
| Inputs | Cost lines, multi-selection, WBS template library, variable and formula editors, source evidence, schedule and risk dialogs | Searchable costed hierarchy, direct and rolled amounts, unassigned filter, visible-row selection, manual or library bulk assignment, focused column views and live phasing |
| Engine | Seeded MC and LHS, latent global or group correlation, annual drivers, discrete events, shared schedule case, cancellation, convergence and self-tests | Retained simulation methods. Added strict calendar, settings, amount and index validation. Edits and undo preserve completed evidence. |
| Results | Summary, line, WBS and FY tables, distribution, S-curve, convergence, driver charts, six-run summary and editable-scenario reconciliation | Analytical FY sheet with groupings and drillback, SVG briefing views, pinned run evidence, candidate differences and linked findings |
| Exchange | Named JSON, editable package, review pack, line CSV, output CSV, copied tables and HTML decision report | Import size and structure checks, spreadsheet text protection, FY CSV and copy, run-pair CSV and JSON, single-chart SVG, coverage counts and provenance |
| Guidance | Quick, guided, line, WBS, schedule, risk, results, task, reviewer and locked presenter tours | Help and tour routing follow the workspace. The presenter path through comparison was retested. The built-in prompt is only a presentation convenience. |

The starting budget field parsed four formats but its Next gate accepted only plain digits. Layer checkpoints counted table rows, so a seventh run could never advance the gate. In `fc60f24` and `054aa91` the common parser, run IDs and matched snapshots replace those tests. The first run must have cost uncertainty on and correlation off. The second must enable correlation while preserving the model, other layers, sampling and method. Zero correlation coefficients may still produce identical outputs.

## Numerical contract

* The point estimate uses deterministic input values, the original schedule and the expected allocated impact of enabled events. Mean cost averages realized trial totals. FY Profile distinguishes a working point estimate from the last run mean, including stale evidence. Annual formulas supply their own FY costs. A fixed line’s mean is distributed using its fixed weights and index ratios. Moving lines and annual formulas use captured FY means.
* Dates are UTC calendar days with both endpoints included. Federal FY2028 starts October 1, 2027. Partial fiscal uses overlapping days. Rounded fiscal uses full days in each touched month. Uniform weights each touched month equally. Trapezoidal phasing approximates area in each FY by midpoint integration. Positive custom weights normalize to one. Empty weights fall back to the dates with a warning. Zero is an amount. A dash marks an inapplicable year. Cumulative amounts carry prior spending forward.
* Monetary variables expressed in another BY use the line appropriation’s estimate-year index divided by the source-year index. TY multiplies each phased BY amount by the spending-year index divided by the estimate-year index, except for inflation-off lines. A missing level remains provisional, with the previous available level, then the next, then 1.0 used as in the starting engine. Review those levels before briefing. Nonpositive levels are invalid. Dollar display rounds for readability. Coverage and fiscal reconciliation use unrounded amounts.
* Program and parent quantiles use trial sums. The reported quantile uses ascending index `round(p × (N − 1))`. An FY quantile describes that year's marginal distribution. Summing line or FY quantiles is invalid. Above the 32 MiB WBS sample allowance, subgroups can use common sampled trials with a rank-error bound. Individual lines use a stride sample above 50,000 trials. Historical normal subgroup approximations should be rerun before making a tail decision.
* The funding buttons use the first whole-cent budget meeting the requested trial count. Ties count. For $1 through $504, the reported P80 is $403, covering 403 trials or 79.9603%. The 80% floor is $404, covering 404 or 80.1587%. Funding relative to a reference still uses the selected reported percentile. The report lists the empirical floor separately.
* Use different seeds to assess sampling variation. LHS stratifies the original line draws. Latent correlation can move several draws into the same stratum. Spearman ranks measure association, including shared inputs. A repeated seed checks reproducibility. A failed or cancelled run cannot replace the last successful result. Negative base and sampled formula costs are rejected. The existing normal line sampler censors negative draws at zero.
* A discrete event draws occurrence separately from conditional impact and uses its fixed allocations. The schedule layer models a shared whole-FY slip and extension for designated lines. The engine does not calculate a validated joint cost and schedule confidence. Review any overlap between event impacts, schedule extensions, line uncertainty and uncertain variables.

## Historical 5.3.0 acceptance results

Windows, December 13, 2026. Playwright 1.62.1 drove installed Chrome 158.0.8127.109. The 21 historical regression batches passed, including the standalone and loopback pilot. All eight supplemental workflow and calculation scripts passed. The presenter click test caught an overlay covering the header after the sticky header change. The fix removes the stacking context while a header action is highlighted. The visible presenter test passed twice after that fix. Eight keyboard and interface states and 32 supplemental axe-core scans passed across the release checks. Tested widths included 320, 390, 768 and 1280 CSS pixels, plus a 200% browser zoom check. Automated scans do not establish accessibility conformance.

| Independent check | Result |
| --- | --- |
| $100 split equally and $40 in FY2028 | FY2027 and FY2028 were $50 and $90 BY, totaling $140. The 1.00 and 1.10 index ratios produced $50 and $99 TY, totaling $149. |
| September 30 to October 1 | Two inclusive days split $100 evenly across the FY boundary. The unassigned zero line remained distinct from a year outside its schedule. |
| Missing FY2028 permit index | The retained prior level produced a provisional TY total of $145. The fiscal table flagged the gap. |
| Seeded uniform input | Seed 728, 1,000 LHS trials. Replay matched exactly. Mean and P80 agreed within $0.10 of $149 and $161.60. |
| Offset lines | Two complementary lines with individual P80s of $100 gave their parent P80 of $100. A further $3 fixed line gave program P80 of $103. |
| End-to-end scenario | A legacy package was opened over loopback at 1680 and 390 pixels. The edit moved $140 to $160. Two FY means increased by $10 each. The report’s v2 companion replayed at $160. The scenario replacement did not resurrect the earlier result on reload. |
| Presenter | The four requested formats advanced Next. A malformed value blocked it. The six-row history stayed full, a changed seed and wrong correlation states failed, and the matched off/on pair passed. |
| Fault handling | Empty and negative costs, invalid dates, invalid correlation, failed sampled formulas, supersession and cancellation were exercised. Stale edits kept prior results attached to their original inputs. |
| Transfer | Inert imported markup, spreadsheet triggers, literal apostrophes, signed numeric fields, legacy files, multiline CSV and malformed or oversized files were checked. |

In a separate RAVENSHIELD review, raising line 1.3.3 from $9,000,000 to $9,600,000 BY changed the TY point estimate by $616,360.53 and P80 by $655,109.31. With 20,000 LHS trials, seed 24680, coverage at the pinned $212,609,424.38 budget changed from 16,000 to 15,789 trials. The comparison identified one changed input. This change example uses synthetic figures.

### Matched performance

The baseline was the exact 6a3731d standalone file. The candidate used the five-tab review build. On the same machine, each sample used a fresh offline Chrome profile, a 1440 × 900 viewport and reduced motion. The three-line starter used FY2027 BY dollars, seed 12345, LHS and global ρ of zero. The numeric test line was edited from $650,000 to $651,000. Measurements are medians of five observations after one warm-up per build and count. The high-count pair ran baseline first, the low-count pair candidate first.

| Trials | Build | Load event ms | Edit handler ms | Edit through two frames ms | Run to result ms | Engine ms |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 200 | Starting | 320.4 | 3.8 | 33.0 | 122.4 | 43 |
| 200 | Review | 396.8 | 4.6 | 33.2 | 111.5 | 41 |
| 10,000 | Starting | 330.6 | 4.6 | 33.4 | 340.1 | 246 |
| 10,000 | Review | 421.9 | 4.9 | 33.5 | 288.1 | 207 |

Navigation timing ends at loadEventEnd. The edit includes focus, input, change and blur. Two animation frames are a proxy for a painted update. Run time includes the UI click, worker and result handling until the new run ID is observable. Engine time uses the run’s own timer. Local load increased. Edit-to-frame times were similar and these two run medians were lower. These small offline samples do not establish a general speedup.

All ten observations at each count agreed on the edited $4,711,000 point estimate, mean and P80 across builds. At 10,000 trials the mean was $5,008,319.32 and P80 was $5,300,282.61. At 200 trials they were $4,999,723.30 and $5,239,318.80.

## Storage and the earlier 5.3.0 migration

Application schema 3, editable package schema 2, review pack schema 1, legacy scenario pack format 1.1 and line CSV schema 1 are unchanged. Version 1 editable packages still import. No new bulk migration, mathematical re-fit or in-place rewrite of named scenarios was introduced. Historical LOGN retains its base-median convention. Explicit percentile fits remain LOGN_Q. The optional CSV text-encoding column identifies protected fields so a literal apostrophe can round-trip. Amounts and signed numeric deltas stay numeric. The FY export includes unrounded line allocations without subtotals so a spreadsheet can sum them once.

Browser storage is local to the profile and origin. Working state, preferences, named scenarios and selection use `case_v4_0_state`, `case_v4_0_ui_prefs`, `case_v4_0_scenarios` and `case_v4_0_scenario_selected`. Fallback reads for earlier costtool keys are retained. The WBS result disclosure, tours and Help keep their existing preferences. A separate path-scoped IndexedDB database named `case_run_evidence_v1:` plus the pathname holds the last six recorded runs and a separate pin. The saved summary can recover trials when run ID, method, count, captured inputs and summary match. Missing, blocked or unfinished database writes can leave a summary-only run. Rerun to recover the distribution. Export evidence before clearing browser storage or changing profiles.

For a private review use a fresh browser profile. Before testing in an existing profile, download the working estimate and important named scenarios as editable packages, and export pinned evidence separately. A comparison JSON records evidence. Use scenario packages for editable models. Import accepts files up to 20 MiB, 100 scenarios per pack, 10,000 lines and 500 variables. Replacement clears the previous result before saving. To undo a replacement immediately use Undo. To return to the previous application, close the tab and open the standalone file from the previous revision `6a3731d` in a clean checkout. Reopen the original entry and import the backed-up packages as needed. Switching branches does not restore browser data.

## Reproducing the review

Run from the repository root with Node 24.4 or later. The application itself requires no installation. Edit the workspace UI modules in `case-src` and rebuild the embedded sections. The original engine, dialogs, import and export paths remain in the standalone HTML outside those sections.

```powershell
node case-src/build.cjs
node case-src/build.cjs --check
npm --prefix tests ci --ignore-scripts
$env:CHROME_PATH = "C:/Program Files/Google/Chrome/Application/chrome.exe"
$env:CASE_BROWSER = $env:CHROME_PATH
node tests/case-check.cjs
node tests/case-daily.cjs
node tests/case-reference.cjs
node tests/case-presenter.cjs
node tests/case-fiscal.cjs
node tests/case-comparison.cjs
node tests/case-checks.cjs
node tests/case-transfer.cjs
node tests/case-engine-interactions.cjs
node tests/case-release-a11y.cjs
node tests/case-storage-safety.cjs
node tests/case-export-safety.cjs
node tests/case-demo.cjs
node tests/case-policy.cjs
node tests/case-sizing.cjs
node tests/case-linefit.cjs
node tests/case-riskinputs.cjs
node tests/case-appearance.cjs
node tests/case-guidance.cjs
```

The reference test serves only the release files on loopback. The public site can be on a different version. The default checks run locally. Set `CASE_OLD_ENTRY` to a preserved 5.3.1 HTML file to compare seeded uniform events and old-version rejection in the risk suite. Set the local `CASE_PRESENTER_CODE` to include the presenter route in the guidance suite. Keep the prompt value out of logs and source control.

With the local presenter code in `CASE_PRESENTER_CODE`, run `node tests/case-presenter-ui.cjs` to exercise the locked tour. For matched offline measurements run `node tests/case-measure.cjs ../captures after-10000`. Set `CASE_HTML` to the starting file for the baseline and `CASE_TRIALS` to change sample count. The timing script creates separate profiles, measures a numeric edit and runs the edited model.

## What still needs work

The interface retains specialized editors, detailed results and the original self-test harness. Large-grid rendering remains on the main thread. The simulation uses a worker with a chunked fallback. Additional distribution families, independent schedule networks, full variable-unit algebra and joint confidence remain out of scope. Human screen-reader evaluation, real phones, analyst timing, Firefox, Safari and field performance on a published site still need review.
