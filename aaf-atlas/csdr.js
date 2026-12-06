(() => {
  "use strict";

  const instruction = "https://www.esd.whs.mil/Portals/54/Documents/DD/issuances/dodi/500073p.pdf";
  const sources = {
    program: [instruction + "#page=46", "DoDI 5000.73, Table 1"],
    effort: [instruction + "#page=47", "Table 2, report families"],
    notes: [instruction + "#page=48", "Table 2, notes 1–6"],
    cases: [instruction + "#page=49", "Special cases and planning"],
    manual: ["https://www.esd.whs.mil/Portals/54/Documents/DD/issuances/dodm/500004p.pdf#page=11", "DoDM 5000.04, §§ 5.1–5.3"],
    deviation: ["https://www.acq.osd.mil/dpap/dars/classdev/DFARS_RFO/Part-234/2026-O0011_Rev1_TAB_A1_DFARS_Part_234.docx", "DFARS deviation, §§ 234.7101–.7105 (Word)"],
    statute: ["https://uscode.house.gov/us/usc/t10/s3227/", "10 USC § 3227"],
    lookup: ["lookup.html", "Cost lookup"]
  };
  const yesNo = [["yes", "Yes"], ["no", "No"]];
  const pathways = [["mca", "Major Capability Acquisition"], ["mta", "Middle Tier of Acquisition"], ["software", "Software Acquisition"], ["dbs", "Defense Business Systems"], ["services", "Acquisition of Services"], ["urgent", "Urgent Capability Acquisition"]];
  const bands = [["low", "$20 million or less"], ["mid", "Over $20 million through $50 million"], ["high", "Over $50 million"]];
  const steps = [
    ["Is this program covered?", "Start with the acquisition decision and the projected spending profile. Choose “Unsure” wherever a record is missing.", "Program finding"],
    ["Which reports fit the effort?", "Use one defined reporting effort and its estimated cost at completion. Several report families can apply to the same effort.", "Report families to check"],
    ["What establishes the obligation?", "Check the approved reporting plan against the applicable instrument and any signed waiver.", "Documents to verify"]
  ];

  function answer(value) {
    return value === "yes" ? true : value === "no" ? false : null;
  }
  function all(...facts) {
    return facts.includes(false) ? false : facts.includes(null) ? null : true;
  }
  function any(...facts) {
    return facts.includes(true) ? true : facts.includes(null) ? null : false;
  }
  function hasWindow(path) {
    return ["mta", "software", "dbs"].includes(path);
  }
  function comparisonPath(f) {
    return f.scope === "direct" ? "mca" : f.path;
  }
  function programTotal(f) {
    return hasWindow(comparisonPath(f)) && f.window === "yes" ? true : answer(f.total);
  }
  function ordinaryCriteria(f) {
    const path = comparisonPath(f);
    if (path === "mca") return answer(f.category);
    if (path === "mta" || path === "software") return answer(f.window);
    if (path === "dbs") return all(answer(f.category), answer(f.window));
    if (path === "services") return any(answer(f.category), answer(f.support));
    return path === "urgent" ? false : null;
  }
  function finding(code, status, title, body) {
    return {code, status, title, body};
  }
  function programResult(f) {
    const path = comparisonPath(f);
    if (!f.path || !f.scope) return finding("open", "More information needed", "Identify the acquisition basis", "Choose the pathway and the relationship to the program whose costs you are screening.");
    if (f.scope === "sustain" && f.history !== "rebuild") {
      if (f.history === "covered") return finding("matched", "Program coverage indicated", "The acquisition-phase requirement carries forward", "Use the original coverage record through sustainment, including after a change in pathway or category. Gather the new support effort’s cost and scope for Table 2.");
      return finding("open", "More information needed", "Find the original acquisition record", "Use the original pathway, category and spending profile. Choose the option to screen those records when available.");
    }
    const total = programTotal(f);
    const ordinary = ordinaryCriteria(f);
    if (path === "services" && f.support === "yes") return finding("matched", "Program coverage indicated", "The service supports a program with CSDR requirements", "Table 1 includes services directly supporting a current or former covered program. Use that program’s coverage record and screen the individual service effort next.");
    if (total === true && ordinary === true) {
      const reasons = {
        mca: "The signed ACAT I or II designation and total acquisition projection meet the MCA rule.",
        mta: "Projected spending over the MTA period crosses $100 million.",
        software: "The acquisition profile crosses $100 million in at least one five-year period.",
        dbs: "The BCAT I or II program crosses $100 million in at least one five-year period.",
        services: "The SCAT I program crosses the general acquisition spending threshold."
      };
      const basis = f.scope === "direct" ? " Use the supported MCA’s total and decision record." : "";
      return finding("matched", "Program coverage indicated", "Plan reporting or verify a waiver", reasons[path] + basis);
    }
    if (total === true && f.direction === "yes") return finding("matched", "Authority directed reporting", "Retain the approval authority’s decision", "The program crosses $100 million in total acquisition expenditures and the authority has required reporting. Identify covered efforts with the resource distribution table.");
    if (total === false) {
      if (path === "services" && !f.support) return finding("open", "Supported program unknown", "Verify the service’s direct-support relationship", "The standalone spending band is within $100 million. Services can also qualify through direct support to a current or former program with CSDR requirements. Check the supported program record.");
      if (ordinary === true) return finding("open", "Reconcile the records", "The category and spending facts need review", "Section 4.3 introduces Table 1 for programs above $100 million. Check the documented designation, spending scope and existing coverage with the plan approval authority.");
      return finding("outside", "Standard program threshold not crossed", "Check inherited requirements and the statute", "The selected acquisition total is at or below $100 million. Confirm the applicable program record and screen the independent statutory collection duty in the cost lookup.");
    }
    if (total === true && path === "urgent" && f.direction !== "no") return finding("open", "Authority decision needed", "Urgent Capability coverage is discretionary", "The acquisition total crosses $100 million. Obtain the CSDR plan approval authority’s decision before assigning report families.");
    if (total === true && ordinary === false && f.direction === "no") return finding("outside", "Standard coverage not indicated", "Record the pathway finding", "The ordinary pathway criteria are unmet and the plan approval authority has not directed reporting. Check any other supported program and the separate statutory collection test.");
    if (total === true && ordinary === false) return finding("open", "Authority decision needed", "Check a discretionary requirement", "The ordinary pathway rule is unmet. Above $100 million in total acquisition spending the authority can direct collection for another high-interest program.");
    return finding("open", "More information needed", "Resolve the program scope", "Check the signed category, acquisition spending window or total, supported program and any applicable authority direction. Use the pathway rules below for the exact comparison.");
  }

  function government(f) { return f.instrument === "gov"; }
  function procurement(f) { return ["prime", "order", "umbrella"].includes(f.instrument); }
  function threshold(band, within) { return !band ? null : within.includes(band); }
  function families(f) {
    const over20 = threshold(f.eac, ["mid", "high"]);
    const over50 = threshold(f.eac, ["high"]);
    const sw = answer(f.soft);
    const hi = answer(f.interest);
    const subcontractOK = any(f.instrument ? f.instrument !== "sub" : null, hi);
    const unitEligible = all(f.instrument ? !government(f) : null, f.unit ? f.unit === "eligible" : null);
    return [
      ["Cost and quantity", any(over50, all(over20, any(sw, hi))), "FlexFile and Quantity Data Report. Screen all efforts over $50M, and software or designated high-interest efforts over $20M."],
      ["Software resources", all(over20, sw), "For software efforts over $20M on any pathway, check DD Form 3026-1 for development, 3026-2 for maintenance or 3026-3 for enterprise resource planning development."],
      ["Technical data", all(over50, subcontractOK), "The effort must exceed $50M. A subcontract also needs a high-interest designation."],
      ["Maintenance and repair parts", all(over50, answer(f.maintenance), subcontractOK), "The sustainment effort must exceed $50M. A subcontract also needs a high-interest designation."],
      ["Contractor business data", all(unitEligible, answer(f.businessLarge)), government(f) ? "This effort identifies a government performer. Screen any associated contractor business unit separately for DD Form 1921-3." : "DD Form 1921-3 uses any individual CSDR-covered contract or subcontract over $250M at the business unit. The foreign-company and MTA-only-unit exceptions apply."]
    ];
  }
  function effortHeading(f) {
    const p = programResult(f);
    if (p.code !== "matched") return finding("open", "Conditional on program coverage", "Confirm the program before assigning reports", p.title + ". The comparisons below describe effort criteria only.");
    if (f.instrument === "umbrella" || f.fms === "only") return finding("open", "Scope decision needed", f.instrument === "umbrella" ? "Identify the reporting orders" : "Consult CAPE on this FMS-only contract", "The effort comparisons below identify thresholds for planning. Confirm the reporting scope first.");
    if (!f.instrument || !f.eac) return finding("open", "More information needed", "Identify the performing entity and effort value", "Obtain the resource distribution table, the defined work and its then-year estimate at completion, including anticipated authorized changes and all options.");
    return finding("matched", "Program coverage indicated", "Compare this effort with Table 2", "Take the matching report families to the approved DD Form 2794 and implementing instrument. Each row has its own conditions.");
  }
  function clauseResult(f) {
    if (!f.instrument) return finding("open", "Instrument unknown", "Identify the legal instrument", "The contracting officer needs the procurement contract and applicable deviation version to screen the clause.");
    if (!procurement(f)) {
      const message = {gov: "Match government data requirements to the signed work order or agreement and approved DD Form 2794.", agreement: "Check the reporting terms in the signed agreement, including applicable modifications.", sub: "Check the approved subcontract plan and the reporting terms flowed down from the prime."};
      return finding("open", "Check implementing terms", "Verify how reporting was imposed", message[f.instrument]);
    }
    if (!f.contract || f.contract === "low" || f.clauseProgram === "no") {
      if (!f.contract) return finding("open", "More information needed", "Check the expected contract value", "Use the individual procurement contract value and applicable deviation. The total program value and effort EAC alone do not settle the clause.");
      return finding("outside", "Value condition not crossed", "Check the operative contract text", "These selections do not meet the Revision 1 program and contract value combination in § 234.7105. Inspect the actual award and modifications.");
    }
    const basic = f.contract === "high";
    const check = basic ? f.basicCriteria : f.altCriteria;
    const paragraph = basic ? "§ 234.7101(a)(1)" : "§ 234.7101(a)(2) or (b)";
    if (f.clauseProgram !== "yes" || !check) return finding("open", "More information needed", "Confirm the separate clause criteria", "Verify a qualifying program over $100M and the determination under " + paragraph + " for this contract. Read the clause version applicable to the solicitation or award.");
    if (check === "no") return finding("outside", "Prescription criteria unmet", "Verify the issued terms", "The selected contract band alone cannot establish the clause. The contracting record does not establish " + paragraph + " under Revision 1.");
    if (basic && f.scope === "own" && (f.path === "urgent" || (f.path === "services" ? f.category === "no" : ordinaryCriteria(f) === false))) return finding("open", "Reconcile the contracting record", "The selected pathway and clause facts differ", "Verify which qualifying program the procurement contract supports. Urgent Capability and directly supporting services without SCAT I are outside the named rows in § 234.7101(a)(1).");
    if (f.instrument === "umbrella" || f.fms === "only") return finding("open", "Scope decision needed", basic ? "Confirm Basic and the reporting scope" : "Confirm Alternate I and the reporting scope", "The selected facts match the clause criteria. Confirm the relevant order and whole-contract decision for an ordering vehicle, or the CAPE determination for an FMS-only contract, before identifying reports.");
    return finding("matched", "Prescription screen matched", basic ? "Check 252.234-7004 Basic" : "Check 252.234-7004 Alternate I", "The program, contract band and " + paragraph + " criteria you selected match the August 2026 prescription. Verify the actual clause and its date with the contracting officer.");
  }
  function evidenceResult(f) {
    if (f.waiver === "signed") return finding("open", "Signed waiver identified", "Read precisely what the waiver covers", "Verify the issuing authority, delegation where applicable, covered entity, scope and period. Check remaining plan and award obligations outside its terms.");
    if (f.plan === "yes" && f.terms === "yes" && f.waiver === "none") return finding("matched", "Records located", "Read the deliverables from the matched records", "Record each report, reporting entity, WBS scope, event, delivery date and version from the approved DD Form 2794 and signed instrument. Reconcile any differences with contracting and the plan approval authority.");
    if (f.waiver === "pending") return finding("open", "Waiver pending", "Retain the current reporting basis", "A request or tailored plan does not grant a waiver. Obtain the written decision and reconcile it with current reporting terms.");
    if (f.plan === "yes" && f.terms !== "yes") return finding("open", "Implementing instrument needed", "Trace each planned report into the signed terms", "The approved plan identifies intended reports. Locate the executed award, order or agreement and modifications to verify who owes each deliverable and when.");
    return finding("open", "Verify program records", "Gather the plan, signed terms and waiver decision", "Match the approved plan and its entity to the operative award, CDRLs and DIDs, or government agreement. Check whether an applicable waiver changes any requirement.");
  }

  function statutoryResult(hash) {
    if (hash === "#collection-over") return finding("matched", "Approximate screen above the limit", "Statutory cost collection", "The cost lookup indicates at least one § 3041(c)(1) spending limit is exceeded. Confirm the source totals in FY 2024 constant dollars. For a confirmed crossing, the PM and contracting officer coordinate collection with the component cost office under § 3227(b).");
    if (hash === "#collection-within") return finding("outside", "Approximate screen within the limits", "Statutory cost collection", "The cost lookup placed both measures within the § 3041(c)(1) limits. Confirm the RDT&E and procurement totals in FY 2024 constant dollars. Table 1 can still require reporting.");
    if (hash === "#collection-verify") return finding("open", "Source amounts need verification", "Statutory cost collection", "The cost lookup flagged an approximate conversion or an unresolved band. Confirm program totals in FY 2024 constant dollars and resolve uncertainty near either cutoff before drawing a statutory conclusion.");
    return finding("open", "Not yet screened", "Statutory cost collection", "Use the cost lookup to compare program RDT&E and procurement against the § 3041(c)(1) FY 2024 constant-dollar limits. Evaluate the separate then-year pathway rule here.");
  }

  if (typeof module !== "undefined" && module.exports) module.exports = {programResult, families, effortHeading, clauseResult, evidenceResult, statutoryResult};
  if (typeof document === "undefined") return;

  const facts = {};
  let stage = 0;
  let collectionHash = location.hash;
  const get = id => document.getElementById(id);
  function field(id, label, options, help = "") { return {id, label, options, help}; }
  function yn(id, label, help = "") { return field(id, label, yesNo, help); }

  function programFields() {
    const f = facts;
    const rows = [field("path", "Which pathway is in the acquisition record?", pathways, "For sustainment, use the original acquisition pathway.")];
    if (!f.path) return rows;
    rows.push(field("scope", "Whose acquisition program are you screening?", [
      ["own", "This acquisition program"], ["direct", "A directly supported Major Capability program"], ["sustain", "The acquired system, now in sustainment"]
    ]));
    if (!f.scope) return rows;
    if (f.scope === "sustain") {
      rows.push(field("history", "What do the acquisition-phase records establish?", [["covered", "Program had CSDR requirements"], ["rebuild", "Screen the original pathway and spending profile"]], "A change of pathway during sustainment preserves prior coverage."));
      if (f.history !== "rebuild") return rows;
    }
    const path = comparisonPath(f);
    if (path === "mca") rows.push(yn("category", "Does the signed MCA decision designate ACAT I or II?", f.scope === "direct" ? "Use the supported MCA’s decision and projected expenditures." : ""));
    if (path === "dbs") rows.push(yn("category", "Does the signed decision designate BCAT I or II?"));
    if (path === "services") {
      rows.push(yn("support", "Does this service directly support a current or former program with CSDR requirements?", "Verify the supported program’s acquisition record."));
      if (f.support === "yes") return rows;
      rows.push(yn("category", "Is the service designated SCAT I?"));
    }
    if (hasWindow(path)) {
      const window = path === "mta" ? "over the MTA period" : "in any five-year period";
      rows.push(yn("window", "Does acquisition spending exceed $100M " + window + "?", "Use then-year expenditures across acquisition-phase funding sources. Exactly $100M is in the lower band."));
    }
    if (!hasWindow(path) || f.window !== "yes") {
      rows.push(yn("total", "Does total projected acquisition spending exceed $100M?", "Use all acquisition-phase funds in then-year dollars across the relevant program. For direct MCA support use the MCA total."));
    }
    if (programTotal(f) === true && ordinaryCriteria(f) !== true) {
      rows.push(yn("direction", "Has the CSDR plan approval authority directed this program to report?", "Check the written determination for the urgent or other high-interest program."));
    }
    return rows;
  }
  function effortFields() {
    const f = facts;
    const rows = [field("instrument", "Which reporting effort are you examining?", [
      ["prime", "Prime procurement contract"], ["sub", "Subcontract"], ["order", "Individual task or delivery order"],
      ["umbrella", "Whole IDIQ or similar ordering vehicle"], ["agreement", "Other agreement or intercompany instrument"], ["gov", "Government-performed effort"]
    ], "Use the performer and work boundary from the program resource distribution table.")];
    rows.push(field("eac", "Estimated cost at completion of this effort", bands, "Use then-year dollars. Include expected authorized changes and all possible options. For an ordering vehicle, confirm the reporting orders with the CWIPT."));
    if (!f.eac || f.eac !== "low") {
      rows.push(yn("soft", "Is this a software effort?", "Include software analysis, development, integration, test, maintenance and support. Resolve the software scope of a mixed effort with the CWIPT."));
      if (f.eac !== "high" || f.instrument === "sub" || !f.instrument) rows.push(yn("interest", "Has the authority designated this effort high interest?", "Verify the effort-level decision. The program designation is a separate record."));
    }
    if (!f.eac || f.eac === "high") rows.push(yn("maintenance", "Does this effort operate or maintain a completed system?", "Use the work scope to identify sustainment, including a support effort on an acquisition program."));
    if (f.instrument && !government(f)) {
      rows.push(field("unit", "Which description fits the contractor business unit?", [["eligible", "U.S. company, unit has work beyond MTA"], ["exempt", "Foreign company or unit based solely on MTA contracts"]], "Only the business-data report uses this exception."));
      if (f.unit === "eligible") rows.push(yn("businessLarge", "Does this unit have any individual CSDR-covered contract or subcontract above $250M?", "Check the unit’s covered instruments individually in then-year dollars. Exactly $250M stays below the trigger."));
      if (f.instrument !== "agreement") rows.push(field("fms", "Which customer scope does the contract include?", [["dod", "DoD only"], ["mixed", "DoD and foreign military sales (FMS)"], ["only", "FMS only"]]));
    }
    return rows;
  }
  function documentFields() {
    const f = facts;
    const rows = [
      yn("plan", "Have you found the approved DD Form 2794 for this entity?", "Verify the approval, revision and reporting scope."),
      yn("terms", "Have you matched the plan to the executed instrument?", "Check modifications, data requirements and relevant orders or the government work agreement."),
      field("waiver", "What is the waiver status for this requirement?", [["none", "Checked the file, no applicable waiver"], ["pending", "Requested or pending"], ["signed", "Signed waiver identified"]])
    ];
    if (procurement(f)) {
      rows.push(field("contract", "Expected individual contract value for the DFARS check", bands, "Use the contracting officer’s valuation of this instrument under the applicable prescription. This is separate from the effort EAC comparison."));
      if (f.contract === "mid" || f.contract === "high") {
        rows.push(yn("clauseProgram", "Is the supported program expected to exceed $100M under § 234.7101?", "Verify the acquisition or sustainment program identified in the contracting file."));
        if (f.clauseProgram !== "no" && f.contract === "high") rows.push(yn("basicCriteria", "Does the program meet § 234.7101(a)(1)?", "Listed rows cover ACAT I/II MCA, MTA over $100M during its period, software over $100M in any five years, BCAT I/II over $100M in any five years, and SCAT I services."));
        if (f.clauseProgram !== "no" && f.contract === "mid") rows.push(yn("altCriteria", "Is § 234.7101(a)(2) or (b) documented?", "Verify that the CSDR plan authority required reporting under (a)(2), or identified another qualifying program as high-risk or of high technical interest under (b)."));
      }
    }
    return rows;
  }
  const fieldsFor = [programFields, effortFields, documentFields];
  function updateFields() {
    const container = get("fields");
    const descriptors = fieldsFor[stage]();
    const visible = new Set(descriptors.map(row => row.id));
    for (const el of Array.from(container.children)) {
      if (!visible.has(el.dataset.field)) el.remove();
    }
    descriptors.forEach(({id, label, help, options}, index) => {
      let el = get(id);
      if (!el) {
        const group = document.createElement("div");
        group.className = "csdr-field";
        group.dataset.field = id;
        const caption = document.createElement("label");
        caption.htmlFor = id;
        const description = document.createElement("p");
        description.className = "help";
        description.id = id + "-help";
        el = document.createElement("select");
        el.id = el.name = id;
        el.autocomplete = "off";
        el.add(new Option("Unsure / choose an answer", ""));
        options.forEach(([value, text]) => el.add(new Option(text, value)));
        group.append(caption, description, el);
        container.insertBefore(group, container.children[index] || null);
      }
      el.parentElement.querySelector("label").textContent = label;
      const description = get(id + "-help");
      description.textContent = help;
      description.hidden = !help;
      if (help) el.setAttribute("aria-describedby", description.id);
      else el.removeAttribute("aria-describedby");
      el.value = facts[id] || "";
    });
  }
  function addFinding(result) {
    const section = document.createElement("div");
    section.className = "finding";
    const title = document.createElement("h3");
    title.textContent = result.title;
    const status = document.createElement("span");
    status.className = "status";
    status.dataset.tone = result.code;
    status.textContent = result.status;
    const body = document.createElement("p");
    body.textContent = result.body;
    section.append(status, title, body);
    get("assessment").append(section);
  }
  function addSources(keys) {
    const p = document.createElement("p");
    p.className = "source-line";
    keys.forEach((key, i) => {
      const [href, label] = sources[key];
      const link = document.createElement("a");
      link.href = href;
      link.textContent = label;
      if (i) p.append(" · ");
      p.append(link);
    });
    get("assessment").append(p);
  }
  function updateResults() {
    const f = facts;
    get("assessment").replaceChildren();
    if (stage === 0) {
      addFinding(programResult(f));
      addSources(["program"]);
      addFinding(statutoryResult(collectionHash));
      addSources(["lookup", "statute"]);
    } else if (stage === 1) {
      addFinding(effortHeading(f));
      const contractCustomerKnown = ["gov", "agreement"].includes(f.instrument) || ["dod", "mixed"].includes(f.fms);
      const individualScope = programResult(f).code === "matched" && !!f.instrument && f.instrument !== "umbrella" && contractCustomerKnown;
      for (const [title, match, text] of families(f)) {
        const code = match === true && individualScope ? "matched" : match === false ? "outside" : "open";
        const label = match === true ? (individualScope ? "Criteria matched" : "Conditional match") : match === false ? "Family criteria not met" : "More information needed";
        addFinding(finding(code, label, title, text));
      }
      if (f.instrument === "umbrella" || f.instrument === "order") addFinding(finding("open", "Ordering vehicle", "Verify the reporting boundary", "For a vehicle crossing the threshold in total, the CWIPT selects reporting orders and considers whole-contract reporting. The contracting officer identifies applicability at task or delivery order level."));
      if (f.instrument && !["gov", "agreement"].includes(f.instrument) && !f.fms) addFinding(finding("open", "Customer scope unknown", "Check for FMS-only work", "An FMS-only contract crossing the threshold requires a CAPE determination. Confirm the customer scope to interpret the report-family comparisons."));
      if (f.fms === "mixed" || f.fms === "only") addFinding(finding("open", "Foreign military sales", "Verify the customer scope", f.fms === "only" ? "For an FMS-only contract crossing a reporting threshold, the PM contacts CAPE for a determination." : "Report FMS and DoD content together when the mixed contract crosses the threshold."));
      addSources(["effort", "notes", "cases"]);
    } else {
      addFinding(evidenceResult(f));
      addSources(["manual", "statute"]);
      addFinding(clauseResult(f));
      addSources(["deviation"]);
      addFinding(finding("open", "Analyst workpaper", "Record the trail back to the source", "Record the pathway decision, costing period, resource distribution, effort scope, approved plan and instrument revision. If individual thresholds miss most program spending, take a tailored collection proposal to the approval authority."));
      addSources(["cases"]);
    }
  }
  function render() {
    const [title, help, result] = steps[stage];
    get("step-title").textContent = title;
    get("step-help").textContent = help;
    get("result-heading").textContent = result;
    get("next").textContent = ["Continue to effort", "Continue to documents", "Read document finding"][stage];
    document.querySelectorAll("[data-stage]").forEach((button, i) => {
      if (i === stage) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
    updateFields();
    updateResults();
  }
  function focusHeading(id) {
    const heading = get(id);
    heading.focus({preventScroll: true});
    heading.scrollIntoView({block: "start"});
  }
  function changeStage(next) {
    stage = next;
    render();
    focusHeading("step-title");
    rememberScreen();
  }
  function clearImportedScreen() {
    collectionHash = "";
    if (location.hash.startsWith("#collection-")) {
      try { history.replaceState(history.state, "", location.href.split("#")[0]); } catch {}
    }
  }
  get("fields").addEventListener("change", event => {
    const {name, value} = event.target;
    if (!name) return;
    if (name === "path" || name === "scope" || name === "history") {
      if (facts[name] || (name === "scope" && ["direct", "sustain"].includes(value))) clearImportedScreen();
      const sameContext = new Set(["path", "scope", "history"]);
      Object.keys(facts).forEach(key => { if (!sameContext.has(key)) delete facts[key]; });
      if (name === "path") delete facts.scope;
      if (name !== "history") delete facts.history;
    }
    if (name === "instrument") {
      for (const key of ["eac", "soft", "interest", "maintenance", "unit", "businessLarge", "fms", "plan", "terms", "waiver", "contract", "clauseProgram", "basicCriteria", "altCriteria"]) delete facts[key];
    }
    facts[name] = value;
    // Hidden answers must never affect a finding after a route or band changes.
    const visible = new Set(fieldsFor.flatMap(getFields => getFields().map(row => row.id)));
    Object.keys(facts).forEach(key => { if (!visible.has(key)) delete facts[key]; });
    render();
    const first = get("assessment").querySelector(".finding");
    get("announcement").textContent = steps[stage][2] + " updated. " + first.querySelector(".status").textContent + ". " + first.querySelector("h3").textContent + ".";
    rememberScreen();
  });
  get("stages").addEventListener("click", event => {
    const button = event.target.closest("[data-stage]");
    if (button) changeStage(Number(button.dataset.stage));
  });
  get("see").addEventListener("click", () => focusHeading("result-heading"));
  get("next").addEventListener("click", () => stage < 2 ? changeStage(stage + 1) : focusHeading("result-heading"));
  get("clear").addEventListener("click", () => {
    Object.keys(facts).forEach(key => delete facts[key]);
    clearImportedScreen();
    changeStage(0);
    get("announcement").textContent = "Selections cleared.";
  });
  window.addEventListener("hashchange", () => {
    if (location.hash.startsWith("#collection-") || !location.hash) {
      collectionHash = location.hash;
      updateResults();
    }
  });
  function rememberScreen() {
    const state = {...history.state};
    state.csdrAssistant = {
      facts: {...facts}, stage, collectionHash, y: window.scrollY,
      references: Array.from(document.querySelectorAll(".desk details[open]"), el => el.id)
    };
    try { history.replaceState(state, ""); } catch {}
  }
  document.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    if (link && !link.getAttribute("href").startsWith("#")) rememberScreen();
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) return;
    const saved = history.state?.csdrAssistant;
    if (!saved) return;
    if (performance.getEntriesByType("navigation")[0]?.type === "back_forward") {
      Object.assign(facts, saved.facts);
      stage = steps[saved.stage] ? saved.stage : 0;
      collectionHash = saved.collectionHash || "";
      render();
      for (const details of document.querySelectorAll(".desk details")) details.open = saved.references?.includes(details.id) || false;
      requestAnimationFrame(() => window.scrollTo({top: saved.y || 0, behavior: "instant"}));
    } else {
      const state = {...history.state};
      delete state.csdrAssistant;
      try { history.replaceState(state, ""); } catch {}
      render();
    }
  });
  render();
  get("screen").hidden = false;
})();
