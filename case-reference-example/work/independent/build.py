"""Build the neutral cost mini-models from workbook inputs. The Cases JSON is never opened."""
import argparse
import calendar
import hashlib
import json
import math
import re
from datetime import date, timedelta
from pathlib import Path

from openpyxl import load_workbook


OUT = Path(__file__).resolve().parent
FYS = range(2024, 2047)
POST_INPUTS = {"ACE205077", "ACE205131", "ACE205139", "ACE205133", "ACE83000", "ACE91000"}


def add_months(day, months):
    index = day.year * 12 + day.month - 1 + months
    year, month = divmod(index, 12)
    return date(year, month + 1, min(day.day, calendar.monthrange(year, month + 1)[1]))


def annual_fractions(start, end):
    values = {}
    for year in FYS:
        lo, hi = date(year - 1, 10, 1), date(year, 9, 30)
        days = max(0, (min(end, hi) - max(start, lo)).days + 1)
        values[year] = days / ((hi - lo).days + 1)
    return values


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path)
    args = parser.parse_args()
    book = load_workbook(args.workbook, read_only=True, data_only=True)
    input_sheet = book["All Column Export"]
    post = book["Time Phased - CP @PE"]
    assert "CP2024 $K" in post["D12"].value
    input_rows = list(input_sheet.values)
    inputs = {row[69]: row for row in input_rows[1:] if row[69]}
    post_rows = {row[0]: row for row in post.values if row[0] in POST_INPUTS}
    assert set(post_rows) == POST_INPUTS
    header = next(post.iter_rows(min_row=13, max_row=13, values_only=True))
    post_years = [int(s[2:]) for s in header[5:] if isinstance(s,str) and re.fullmatch(r"FY\d{4}",s)]
    assert post_years == list(range(2024,2045))
    def expr(code):
        return inputs[code][14]
    def section(code):
        return {y: float(v or 0) for y, v in zip(post_years, post_rows[code][5:])}
    def ratio(code, expected_index):
        row = inputs[code]
        assert (row[8], row[15], row[17]) == (expected_index, 2023, "$")
        return float(post_rows[code][4]) * 1000 / float(expr(code))

    formulas = {
        "ACE205016":"ContLab$*ContStaffQty",
        "ACE205017":"GovtLab$*GovtStaffQty",
        "ACE205118":"IntMaintQty*IntMaintHrs*MaintLab$",
        "ACE205119":"DepMaintQty*DepMaintHrs*MaintLab$",
        "ACE205100":"MaintPersQty*MaintLab$*2080 [convert hourly rate to yearly rate]",
        "ACE118000":"QC% * AF_AV$",
        "ACE109000":"QC%*Army_AV$",
    }
    for code, original in formulas.items():
        assert expr(code) == original and inputs[code][13] == "FP", code

    variables, lines = [], []
    def new_var(name, unit, note, value=None, series=None, by_fy=None):
        money = unit in ("DOLLARS", "RATE")
        var = dict(id="VAR_"+name, name=name, type="SCALAR" if series is None else "FY_SERIES",
                   unit=unit, basis="BY" if money else "NA", dist="DET", notes=note,
                   value=float(value or 0), lowPct=0, highPct=0)
        if by_fy is not None:
            var["byFY"] = by_fy
        if series is not None:
            var["series"] = {f"FY{year}": float(series.get(year, 0)) for year in FYS}
        variables.append(var)
    def line(code, name, wbs, table, driver, formula, suffix=""):
        lines.append(dict(id=code+suffix, name=name, wbs=wbs, appn=table, baseCost=0,
                          baseMode="FORMULA", baseExpr=formula, fyDriver=driver,
                          dist="DET", lowPct=0, highPct=0, start="2023-10-01", end="2046-09-30",
                          phase="PARTIAL_FISCAL", inflRule="DEFAULT"))

    # The rate factors come from two upstream reference rates. No target cost is used.
    tables = {"9001":{"label":"Fixture labor rate index / APW_D", "levels":{"FY2023":1, "FY2024":ratio("ACE205077","APW_D")}},
              "9002":{"label":"Fixture labor rate index / MPW", "levels":{"FY2023":1, "FY2024":ratio("ACE205131","MPW")}},
              "9003":{"label":"Already in CP2024 dollars", "levels":{"FY2024":1}}}
    for name, code, index in [("CONTRACT_RATE","ACE205077","APW_D"), ("GOV_RATE","ACE205078","APW_D"), ("SERVICE_RATE","ACE205125","MPW")]:
        assert (inputs[code][8], inputs[code][15], inputs[code][17]) == (index,2023,"$")
        new_var(name, "RATE", f"All Column Export {code} column O, FY2023 dollars. CASE converts the rate with the assigned labor index.", expr(code), by_fy=2023)
    for name, code in [("CONTRACT_STAFF","ACE205079"),("GOV_STAFF","ACE205066"),("SUPPORT_STAFF","ACE205134"),
                       ("HOURS_JOB_A","ACE205137"),("HOURS_JOB_B","ACE205140")]:
        new_var(name, "COUNT", f"All Column Export {code}, input in column O.", expr(code))
    hours = int(re.search(r"\*(\d+) \[", expr("ACE205100")).group(1))
    new_var("HOURS_PER_YEAR", "COUNT", "All Column Export O164, annualization constant in the source staffing formula.", hours)
    start = expr("ACE205042").date()
    assert expr("ACE205044") == "DateAdd(DevStartDate,0,DevDuration,0)"
    finish = add_months(start, int(expr("ACE205043")))
    gov_start = inputs["ACE205017"][30]
    offset = int(re.fullmatch(r"DateAdd\(DevStartDate,0,(-?\d+)\)", gov_start).group(1))
    for name, first in [("CONTRACT_FRACTION",start), ("GOV_FRACTION",add_months(start,offset))]:
        new_var(name,"OTHER",f"Fiscal day fraction from All Column Export O170, O171, O172 and AE87:AF88. Inclusive {first} through {finish}.",
                series=annual_fractions(first,finish))
    line("ACE205016","Contractor program management","1.1.1","9001","CONTRACT_FRACTION","CONTRACT_FRACTION * CONTRACT_STAFF * CONTRACT_RATE")
    line("ACE205017","Government program management","1.1.2","9001","GOV_FRACTION","GOV_FRACTION * GOV_STAFF * GOV_RATE")

    # Fiscal service-window boundaries and job volumes are supplied nonmonetary upstreams.
    first = int(inputs["ACE205165"][12])
    last = int(re.fullmatch(r"(\d{4}) \([^)]*\)", str(inputs["ACE205166"][12])).group(1))
    new_var("SUPPORT_YEARS","COUNT","All Column Export M192:M193. Calculated service-window boundary years, held fixed.",
            series={y: int(first <= y <= last) for y in FYS})
    line("ACE205100","Sustaining program management","1.2.1","9002","SUPPORT_YEARS","SUPPORT_YEARS * SUPPORT_STAFF * HOURS_PER_YEAR * SERVICE_RATE")
    for name, count_code, target_code, hours_var, wbs in [
        ("A","ACE205139","ACE205118","HOURS_JOB_A","1.2.2"),("B","ACE205133","ACE205119","HOURS_JOB_B","1.2.3")]:
        var = "ANNUAL_JOBS_"+name
        jobs = section(count_code)
        assert math.isclose(sum(jobs.values()),post_rows[count_code][4])
        new_var(var,"COUNT",f"Workbook CP @PE report {count_code}, annual job counts. Upstream quantities.", series=jobs)
        line(target_code,"Maintenance labor "+name,wbs,"9002",var,f"{var} * {hours_var} * SERVICE_RATE")

    # CASE permits one active fiscal series in a formula. Partition the given upstream
    # basis by percentage band so the original percentage remains an editable scalar.
    qc = inputs["ACE129000"]
    assert qc[32] == "-AdjYrs,1"
    lag = int(inputs["ACE176000"][12])
    rates = {int(str(label)[3:])+lag: float(v) for label,v in zip(input_rows[0][46:69],qc[46:69]) if v is not None}
    band = {}
    for pct in dict.fromkeys(rates.values()):
        name = "QC_PCT_"+str(len(band)+1)
        band[pct] = name
        new_var(name,"PERCENT","All Column Export AU261:BB261, fiscal shift from M257 and AG261.",pct)
    for portfolio, cost_code, target_code, wbs in [
        ("A","ACE83000","ACE118000","1.3.1"),("B","ACE91000","ACE109000","1.3.2")]:
        basis = section(cost_code)
        assert all(y in rates for y,cost in basis.items() if cost)
        for pct, key in band.items():
            part = {y: value*1000 for y,value in basis.items() if rates.get(y)==pct}
            if not any(part.values()):
                continue
            var = f"QUALITY_BASE_{portfolio}_{key.rsplit('_',1)[1]}"
            new_var(var,"DOLLARS",f"Upstream priced basis {cost_code} in workbook CP @PE report, converted from CP2024 $K to dollars and restricted to this rate band.",series=part)
            line(target_code,f"Quality allowance {portfolio} / {pct*100:g}%",wbs,"9003",var,f"{var} * {key}",suffix="_"+key)
    pkg = {"type":"CASE_SCENARIO_PACKAGE","schemaVersion":2,"includes":{"settings":True,"vars":True,"inflation":True,"wbsSelection":True,"notes":True},
           "notes":"Seven neutral ACE target rows. Values are CP2024 dollars. Inputs include calibrated price-normalization ratios, service-window years, job counts and the priced bases for the two quality allowances. See README for traceability. The CASE WBS and appropriation codes are fixture grouping keys.",
           "sourceWorkbookSha256":hashlib.sha256(args.workbook.read_bytes()).hexdigest(),
           "scenario":{"name":"ACE cost equations / labor and quality allowances","wbsTemplateId":"","vars":variables,"lines":lines,
                       "inflationTables":tables,"settings":{"iterations":200,"seed":5216,"sampling":"MC","baseYearFY":2024,"outputBasis":"BY","rho":0,"riskRegister":[]}}}
    (OUT / "cost-equations.case.json").write_text(json.dumps(pkg,indent=2)+"\n",encoding="utf-8")
    book.close()


if __name__=="__main__":
    main()
