# CASE reference estimate pilot

All 24 automated analyst tasks passed on Windows. Each task imported a scenario package, ran 10,000 Monte Carlo trials, entered a budget, downloaded the results CSV, and reconciled the displayed estimate, FY amounts, WBS total, seed, and percentiles. A clean browser profile opened each copy. The six matrix entries cover Chrome, Edge, and Firefox through both offline file access and loopback HTTP.

The release pilot used source revision `e5309c569f3340e8a76227aa80289a0de1de1f75`. The standalone HTML had SHA-256 `95f328fbc57b65dd6ff2ce1dc885bf3147fa6ea7dab73f17394f1dc726f973d9`. The fixtures and independent assertions are in [tests/case-f10.cjs](tests/case-f10.cjs).

## Deterministic assembly estimate

Three units cost $80 each in FY2020 dollars. Index levels of 80 in FY2020 and 100 in base FY2026 give a $100 base-year rate and a $300 assembly estimate. Assigning 40% to FY2026 and 60% to FY2027 gives $120 and $180 BY. The FY2027 index is 125, so the latter amount becomes $225 TY. A separate $40 permit fee in FY2027 has inflation off.

| TY reference | Expected | Observed |
|---|---:|---:|
| FY2026 | $120 | $120 |
| FY2027 | $265 | $265 |
| Program PE, mean, P50 and P80 | $385 each | $385 each |
| Probability of meeting $385 | 100% | 100% |

The deterministic acceptance limit was half a cent. All monetary differences were zero.

## Two-year repair exposure

Setup costs $100 in FY2026 and construction costs $900 in FY2027. An independent uniform draw on [0, 1] incurs one additional $400 repair in FY2027 when the draw exceeds 0.75. The fixture uses the expression `400 * CEIL(MAX(0, DRAW - 0.75))`. This makes the reference repeatable through the formula engine without requiring a particular risk-register implementation.

The program costs $1,000 with 75% probability and $1,400 with 25% probability. Its expected cost is $1,100, P50 is $1,000, P80 is $1,400, and a $1,000 budget covers 75% of trials, including ties. Every platform returned the expected P50, P80, FY2026 mean of $100, and FY2027 marginal P80 of $1,300.

| Random seed | CASE mean | Difference from expectation | CASE probability at $1,000 |
|---:|---:|---:|---:|
| 17 | $1,099.84 | −$0.16 | 75.0% |
| 241 | $1,100.36 | +$0.36 | 74.9% |
| 12,345 | $1,098.88 | −$1.12 | 75.3% |

Results agreed across browsers for these seeds. The acceptance band for each mean was four binomial standard errors, or $6.93. The probability band was 1.73 percentage points plus 0.05 points for display rounding. The test also checked that the mean implied the displayed budget probability.

## Task timing and disposition

Values below are elapsed milliseconds from uploading the fixture to reading the downloaded report. The repair column gives the median of the three seeds. These automated timings include form actions, calculation, rendering and file exchange. Human analyst task time remains unmeasured.

| Browser and engine | Delivery | Assembly ms | Repair median ms | Tasks passed |
|---|---|---:|---:|---:|
| Chrome 158.0.8127.108, Chromium | Offline file | 689 | 449 | 4/4 |
| Chrome 158.0.8127.108, Chromium | Loopback HTTP | 877 | 1,216 | 4/4 |
| Edge 158.0.4370.61, Chromium | Offline file | 1,686 | 1,088 | 4/4 |
| Edge 158.0.4370.61, Chromium | Loopback HTTP | 1,898 | 1,067 | 4/4 |
| Firefox 153.0, Gecko | Offline file | 2,426 | 770 | 4/4 |
| Firefox 153.0, Gecko | Loopback HTTP | 2,122 | 547 | 4/4 |

**Disposition.** The deterministic reference reconciles. The observed stochastic differences fall within the specified sampling tolerance. Offline runs issued zero HTTP requests. The recorded dispositions are automated fixture checks. An analyst review and a matched ACE comparison remain open pending a shareable reference case and authorized outputs.

## Reproduce

With Node, Playwright 1.62.1, and the chosen browsers available, run `node tests/case-f10.cjs` from the checkout. It uses installed Chrome by default. Set `CASE_PILOT_BROWSERS=chrome,msedge,firefox` for the full matrix. For a different candidate, point `CASE_HTML` at its local standalone HTML. Playwright can use an existing Firefox binary cache through `PLAYWRIGHT_BROWSERS_PATH`. The runner starts and closes its own ephemeral loopback server, checks each result, and prints the observed values, artifact hash, browser versions and timings.
