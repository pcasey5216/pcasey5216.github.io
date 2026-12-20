# Reviewing a completed run

CASE 5.5.0 keeps the 5.4.0 calculation method, public entry filename and single-file build. Use a clean browser profile with fictional data. Rerun an older estimate to capture full evidence and enable range tests for the new run.

## From estimate to decision

1. Run the starter. Open **Diagnostics → Review this run**. Look for the provisional estimate. The license input uses FY2026 BY dollars, and appropriation 3400 lacks that year's index. Select the formula to inspect the recorded values. An unchanged engine result can still have a missing source.
2. Use **Checks & sources** to filter exceptions or search by WBS, expression, year or path. Move through the list with the arrow keys. The detail shows the independent result, recorded value, tolerance, frozen input and fiscal treatment. **Open working line** navigates to the current estimate. This does not apply any changes. The working input can differ from the frozen one.
3. Run the fictional RAVENSHIELD Baseline. In Charts enter **200M**, then select **Review & create PowerPoint**. If the budget differs, save a new decision. The funding panel shows 10,598 of 20,000 totals at or below $200M. At 80% and a one-cent increment the minimum is $212,609,424.38. The previous cent covers 15,999 trials.
4. **Funding decision** changes only the decision. The original is still available in the selector. A selected comparison ID records context. Scope exclusions document questions deferred to a reviewer and never drop trials or cost lines. An initial blank budget uses the selected target's floor, with an 80% target if none is applicable. If a floor exceeds the review domain, the decision uses the $10 trillion limit and reports the unavailable threshold. An entered budget does not have to equal the target floor.
5. **Run evidence** shows IDs, method, warnings, settings and digests. Export each revision to keep before changing browsers or upgrading. **Open JSON** restores an individual full review without changing working inputs. **Compare Runs** can open a separate [multi-option archive](alternatives.md). **Create briefing** opens the [PowerPoint composer](briefing.md).

## Interpreting evidence

A successful simulation captures line base values, original fiscal weights and escalation factors in addition to the ordinary results. The captured verification warnings belong to the inputs at run start. Review v1 retains program totals in sorted order. It cannot reconstruct the original trial order or child-level draws. Read the [supported arithmetic and missing evidence](verify.md) before using a result. The checker version is separate from the production method. A missing historical record cannot be recovered from a summary. Rerun the original model to create a new record, and retain the earlier report separately.

The validation inventory is recalculated when opening the record. The coverage counts are part of its saved decision. The checker can expose disagreements in a self-consistent file with recomputed hashes. It cannot authenticate a source or prove that a model was run by its claimed author.

## Local questions

Choose **Ask about this run** and select a question. Enable a local read using a fictional review. The question panel uses six predefined operations. The first three describe the run, trace one line in one fiscal year or report the inventory. The remaining three test a budget, compare P80 with an explicitly selected second review or inspect saved pivot counts bound to this revision. Evidence buttons navigate to checks. A comparison citation asks before switching to the other review. The range result also identifies the saved revision to inspect in Compare Runs.

The version 1 scripted adapter receives a revision key and ordered claim IDs. Only application code supplies the wording, observations, displayed precision, citations and caveats. Free-form questions, external providers and automatic edits are disabled. Notes, imported instructions and arbitrary code are outside the operation set. The answer path exposes no source notes, raw project or individual trial values. Source inspection through the normal worksheet remains available to the local user.

Each session is scoped to a model hash, review ID, local role, synthetic purpose and optional second review. It permits up to 24 requests with one active read, a four-second deadline, 12 claims and a 10,000-character response limit. A synchronous calculation cannot be interrupted mid-instruction. A late result is discarded. End session to cancel outstanding reads. Changing question or review ends the prior session. Only operation, sequence, adapter version and outcome live in the temporary audit list. Nothing goes to an AI service. These controls limit the local adapter. They provide no identity or authorization boundary against scripts on the same origin. A production service would need separate field-level authorization, identity, project isolation, audit, retention, revocation and security review.

## File contract and browser storage

- The editable input package remains v2 with v1 import. Application schema 3, the earlier v1 review pack, scenario pack 1.1 and line CSV are unchanged. A full **CASE_RUN_REVIEW** v1 is separate. It never replaces an input package or invokes the scenario importer.
- **CASE-JSON-1** uses plain JSON values, original array order, recursively sorted object keys in JavaScript UTF-16 order and JSON number formatting encoded in UTF-8. It omits insignificant whitespace. Invalid numeric values and unsafe object keys are rejected. The model hash covers the existing model signature. It includes line and variable IDs, notes and settings, excludes the preview distribution and ignores the workspace label. Matching financial results alone do not guarantee equal input hashes.
- The trial hash covers the sorted, unrounded program totals. Run identity includes complete captured metadata, warnings and results. The decision digest binds that run digest to the v1 decision, including any parent revision. Record identity hashes the schema, algorithm and component digests. Browser save order is outside those digests. SHA-256 requires Web Crypto. Use a modern browser on a local file or localhost.
- IndexedDB keeps a separate path-specific review library. The training build prefixes its stores to isolate normal application data. An individual review is limited to 12 MiB, and the library to 128 records or 96 MiB of serialized content. Limits on dimensions and the checker are separate. A failed background write leaves a temporary exportable record. At the library cap export the newest run before running again. An import fails closed on storage failure. Earlier successful records are kept outside the six-entry history. Use a single editing tab. A full review can disclose every assumption, cost label, note and trial total.
- Removing a record can make alternative evidence unavailable. Export it first. Diagnostics reset removes the review library and local alternative history along with the earlier data covered by that confirmation. A previous application version cannot restore the review library. No storage migration runs automatically.

## Build and tests

Run from the checkout with the locked test dependencies installed. Set CHROME_PATH and CASE_BROWSER for your installed browser.

```powershell
node case-src/build.cjs
node case-src/build.cjs --check
node tests/case-verify.cjs
node tests/case-review.cjs
node tests/case-alternatives.cjs
node tests/case-briefing.cjs
node tests/case-questions.cjs
node tests/case-review-handoff.cjs
node tests/case-replay.cjs
```

The handoff test accepts an optional external evidence folder with the preserved 5.4.0 file and sample review, comparison and PowerPoint files. To record matched timings, pass the archived entry path and a new output JSON path to `node tests/case-matched.cjs`. The script alternates build order and checks the complete trial digest. The existing [regression suite](../CASE-workbench.md) still applies.

## Rollback

Keep the original file, browser profile, full editable packages, named saves, comparison exports, reviews, alternative sets and briefing records separate. Close the review copy. Open the entry from 37af03b in a new profile and restore the original editable packages. Confirm the numerical result with the original seed and method. Keep later evidence for the review build. Do not clear the review profile as a rollback step.
