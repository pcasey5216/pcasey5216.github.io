# Cost equations from the ACE workbook

Seven detailed estimate rows total **$17,530,270.58 in constant FY2024 dollars**, or **1.97%** of the ACE program point estimate. Import `cost-equations.case.json` in CASE and run the simulation. The model contains editable staff counts, hourly rates, hours, annual schedules, quality allowances and the priced bases to which those allowances apply. All variables are deterministic.

| ACE external code | Cost calculation | CASE lifecycle amount |
|---|---|---:|
| ACE205016 | Contractor rate × staff × fraction of fiscal year | $9,746.66 |
| ACE205017 | Government rate × staff × fraction of fiscal year | $11,253.11 |
| ACE205100 | Support staff × annual hours × hourly rate during the support window | $6,167,491.20 |
| ACE205118 | Annual jobs A × hours per job × shared hourly rate | $3,834,449.28 |
| ACE205119 | Annual jobs B × hours per job × shared hourly rate | $3,354,445.44 |
| ACE118000 | Portfolio A annual priced cost base × applicable quality percentage | $2,803,753.17 |
| ACE109000 | Portfolio B annual priced cost base × applicable quality percentage | $1,349,131.72 |

## What the inputs establish

**Staffing and program management account for $6,188,490.97.** The first two equations come from O87:O88 on **All Column Export**. The source multiplies the quoted rates in O209:O210 by the staff counts in O214:O215 and prorates by time. The workbook supplies July 1, 2025 in O170 and 40 months in O171. O172 calculates the end date of November 1, 2028, and AE88 advances the government start by 21 months. The builder computes inclusive date overlap divided by the actual number of days in each federal fiscal year and exposes both resulting profiles in CASE. FY2025 contractor staffing uses 92/365 of the annual charge. FY2029 uses 32/365 for each line. The model follows the first two ACE equations literally. The explicit 2,080 hours per person-year belongs only to the sustaining equation in O164. That line takes its staff count from O298, hourly rate from O277 and the calculated start and end fiscal years from M192:M193.

**Maintenance labor accounts for $7,188,894.72.** O159:O160 supply both cost equations. O292 and O295 supply the hours per job. Both lines use the rate in O277. The **Time Phased - CP @PE** worksheet supplies previously calculated, nonmonetary job counts from F306:Z306 and F309:Z309. CASE calculates the labor charges for each year. The underlying workload calculation sits upstream of this model.

**Quality allowances account for $4,152,884.89.** O114 and O136 apply the same quality rate schedule to their respective portfolios. AU261:BB261 provide the eight percentages. AG261 references the offset and M257 supplies the three-year shift. The rates fall in FY2027–FY2034 at 2.2%, 2.0% and then 1.8%. The priced cost bases come from **Time Phased - CP @PE** F114:Z114 and F132:Z132. The two bases are upstream monetary outputs. Only the quality charge contributes to the seven-row total. CASE uses one active fiscal driver per formula, so the package partitions each base by percentage and rolls the charge lines into their common WBS. The verifier groups those lines by the original ACE external code.

**Rate normalization uses two upstream reference rates.** The source identifies CP2024 $K in **Time Phased - CP @PE** D12. An exported deflator index series is unavailable in this workbook. The builder derives the FY2023-to-FY2024 change for each index from a separate rate observation in that report. For APW_D it uses E221 ($0.09728K) and the $95 raw rate in All Column Export O209, yielding 1.024. The contractor line therefore reuses this calibration rate. The government line applies the same factor to its own $80 raw rate. For MPW it uses E286 ($0.07695K) and the separate $75 reference rate in O274, yielding 1.026. CASE uses that factor with the $85 service rate in O277 for three lines. The raw rates carry FY2023 as their variable basis in CASE. The package's four-digit codes select the corresponding comparison index tables. The codes and WBS are local grouping keys. These two-year index pairs establish conversions for this CP2024 fixture alone.

## Reproduce the checks

`build.py` reads the original Excel file using Python and openpyxl. The builder takes six upstream rows from the CP post report, consisting of two rate observations, two job counts and two priced bases. It reads the cost equations and inputs from All Column Export. The seven target line costs are used exclusively by the separate verifier. The native package stores dollars. The verifier multiplies the Cases JSON's thousands of dollars by 1,000.

```powershell
python build.py "C:\path\to\ACE All Column Example + Post.xlsx"
node verify.cjs "C:\path\to\07 - Detailed LCC Estimate.act - Cases.json" "C:\path\to\Cost_Analysis_Simulation_Engine.html"
```

The verification command requires Node.js, Playwright and Chrome. Set `NODE_PATH` to the Playwright dependency directory if needed. Set `CHROME_PATH` to use a specific Chrome executable. It opens the local CASE HTML, imports the saved package through the normal file control and runs the model. It compares 161 line-year amounts, seven line totals, 23 fiscal-year scope totals, the scope point estimate and the WBS total to a tolerance of $0.01. The workbook CP post table ends at FY2044. The package extends through FY2046 with zero charges, verified against the two additional JSON fiscal years.

`check-results.json` contains the source and CASE amounts, the source and package hashes, the tested HTML hash, and the browser version. The lifecycle difference was $0.00. The largest absolute fiscal-year difference for the modeled scope was less than $0.000001. In a second run, increasing the shared service rate from $85 to $170 doubled all three linked labor results in each year. The verifier checked the original amounts on all four other rows. The combined scope became $30,886,656.50.

These checks cover the selected CP2024 point-estimate equations and their stated upstream boundaries. Program-wide independent pricing, outlay conversion and stochastic behavior remain outside this comparison.
