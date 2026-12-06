(() => {
  "use strict";

  const data = JSON.parse(document.getElementById("lookup-data").textContent);
  const controls = document.getElementById("band-controls");
  const year = document.getElementById("base-year");
  const yearNote = document.getElementById("year-note");
  const factorDetail = document.getElementById("factor-detail");
  const matrixCaption = document.querySelector(".matrix-scroll caption span");
  const matrixBoundary = document.getElementById("matrix-boundary");
  const reset = document.getElementById("reset-bands");
  const jump = document.getElementById("jump-result");
  const announcement = document.getElementById("lookup-status");
  const heading = document.getElementById("outcome-heading");
  const description = document.getElementById("outcome-description");
  const resultBands = document.getElementById("result-bands");
  const measures = document.getElementById("measure-results");
  const acat = document.getElementById("acat-explanation");
  const csdr = document.getElementById("csdr-explanation");
  const assistantLink = document.querySelector(".assistant-link");
  const initial = { heading: heading.textContent, description: description.textContent,
    acat: acat.textContent, csdr: csdr.textContent };
  const axes = { rdte: "RDT&E", procurement: "procurement" };
  const stateLabels = { crossed: "Crossed", within: "Within limit", unresolved: "Unresolved" };
  const resultHeadings = {
    within_both_limits: "Within both dollar limits",
    major_system_only: "Major-system amount crossed",
    at_least_major_system: "At least the major-system amount",
    mdap_dollar_threshold: "MDAP amount crossed",
    unresolved: "More cost information needed"
  };
  const estimatedHeadings = {
    within_both_limits: "Likely within both dollar limits",
    major_system_only: "Likely above only the major-system amount",
    at_least_major_system: "Likely above the major-system amount",
    mdap_dollar_threshold: "Likely above the MDAP amount",
    unresolved: "More cost information needed"
  };
  const categoryText = {
    within_both_limits: "Both statutory amounts are within the FY 2024 limits. For a Major Capability Acquisition program, check Table 1 on its own dollar basis and the program’s designation before identifying a lower category.",
    major_system_only: "For an eligible Major Capability Acquisition program, check ACAT I first. The published table uses FY 2020 dollars. If current component guidance and the program designation place it outside ACAT I, review ACAT II.",
    at_least_major_system: "The unknown band leaves the statutory MDAP test open. For an eligible Major Capability Acquisition program, check ACAT I on the published table’s FY 2020 basis and confirm current component guidance and designation before considering ACAT II.",
    mdap_dollar_threshold: "For an eligible Major Capability Acquisition program, consult ACAT I guidance. Check scope, designation and the signed decision before identifying the assigned category or decision authority.",
    unresolved: "Check the separate program-wide cost ranges, their common base year and how close they are to a cutoff. Consult the program decision and current component guidance for the assigned category."
  };

  // OMB FY 2027 Budget, Historical Table 10.1, column C, annual fiscal years only.
  // Composite outlay deflators in columns D onward serve a different purpose.
  const firstYear = 1940;
  const policyYear = 2024;
  const priceIndices = [
    0.0718, 0.0745, 0.0800, 0.0852, 0.0883, 0.0904, 0.0973, 0.1079, 0.1181, 0.1221, // 1940–49
    0.1204, 0.1269, 0.1320, 0.1344, 0.1360, 0.1370, 0.1405, 0.1458, 0.1502, 0.1525, // 1950–59
    0.1546, 0.1567, 0.1583, 0.1602, 0.1621, 0.1649, 0.1685, 0.1736, 0.1797, 0.1879, // 1960–69
    0.1979, 0.2080, 0.2179, 0.2273, 0.2435, 0.2687, 0.2874, 0.3082, 0.3289, 0.3555, // 1970–79
    0.3865, 0.4244, 0.4539, 0.4737, 0.4907, 0.5071, 0.5185, 0.5301, 0.5473, 0.5694, // 1980–89
    0.5902, 0.6113, 0.6266, 0.6413, 0.6553, 0.6692, 0.6818, 0.6939, 0.7026, 0.7113, // 1990–99
    0.7261, 0.7437, 0.7554, 0.7699, 0.7887, 0.8127, 0.8391, 0.8622, 0.8801, 0.8891, // 2000–09
    0.8968, 0.9148, 0.9314, 0.9483, 0.9656, 0.9756, 0.9834, 1.0000, 1.0222, 1.0409, // 2010–19
    1.0546, 1.0905, 1.1676, 1.2216, 1.2526, 1.2856, 1.3233, 1.3504, 1.3775, 1.4050, // 2020–29
    1.4330, 1.4615 // 2030–31
  ];
  const referenceIndex = priceIndices[policyYear - firstYear];
  const cutoffsInMillions = { rdte: [275, 1000], procurement: [1300, 4500] };
  const bandOrder = ["lower", "middle", "upper"];
  const unknownYear = "unknown";

  // Keep the alternative visible without making a reader scroll past historical years.
  year.replaceChildren(new Option("Unknown, mixed or then-year dollars", unknownYear));
  for (let i = priceIndices.length - 1; i >= 0; i--) {
    const fy = firstYear + i;
    const detail = fy === policyYear ? " · statutory basis" : fy >= 2026 ? " · OMB estimate" : "";
    year.add(new Option("FY " + fy + detail, String(fy), fy === policyYear, fy === policyYear));
  }

  function formatCutoff(millions) {
    const rounded = Math.round(millions);
    return rounded >= 1000 ? "$" + (rounded / 1000) + "B" : "$" + rounded + "M";
  }

  function showBasis(reselect = false) {
    const unknown = year.value === unknownYear;
    const displayedYear = unknown ? policyYear : Number(year.value);
    const index = priceIndices[displayedYear - firstYear];
    const factor = index / referenceIndex;
    const statutory = displayedYear === policyYear;
    yearNote.textContent = unknown
      ? "To compare the bands, find separate totals in one known constant-dollar year. For a then-year estimate, use the annual funding profile and the approved indices to convert it first."
      : statutory
        ? "The bands show the statutory FY 2024 amounts. Choose Unsure if your range spans a cutoff."
        : "Approximate FY " + displayedYear + " bands, rounded to the nearest $1M. Choose Unsure near a cutoff or if your range spans it.";
    if (reselect && !unknown) yearNote.textContent += " Select your bands again for this year.";
    factorDetail.textContent = unknown ? "" : "FY " + displayedYear + " index " + index.toFixed(4)
      + " ÷ FY 2024 index " + referenceIndex.toFixed(4) + " = " + factor.toFixed(4) + "× (displayed factor rounded).";
    factorDetail.hidden = unknown;
    matrixCaption.textContent = unknown ? "Reference only · statutory FY 2024 constant dollars"
      : statutory ? "Statutory result by band · FY 2024 constant dollars"
        : "Approximate comparison · FY " + displayedYear + " constant dollars";
    matrixBoundary.textContent = statutory
      ? "An amount exactly at a statutory cutoff stays in the band that ends there."
      : "These cutoffs are approximate. Use Unsure for totals near a displayed cutoff and verify the FY 2024 comparison.";
    for (const fieldset of controls.querySelectorAll("fieldset")) {
      fieldset.hidden = unknown;
      fieldset.disabled = unknown;
    }
    for (const [axis, cutoffs] of Object.entries(cutoffsInMillions)) {
      const [low, high] = cutoffs.map(value => formatCutoff(value * factor));
      const labels = [low + " or less", "Over " + low + " to " + high, "Over " + high];
      const headers = axis === "rdte" ? document.querySelectorAll(".matrix-scroll tbody th")
        : Array.from(document.querySelectorAll(".matrix-scroll thead th")).slice(1);
      bandOrder.forEach((band, i) => {
        const label = controls.querySelector('input[name="' + axis + '"][value="' + band + '"] + span');
        label.firstChild.nodeValue = labels[i];
        if (band === "middle") label.querySelector("small").textContent =
          statutory ? "Upper endpoint included" : "Choose Unsure near a cutoff";
        headers[i].textContent = labels[i];
      });
    }
  }
  const collectionText = {
    crossed: "The known band crosses the amount referenced by 10 U.S.C. § 3227(b). For an applicable acquisition program, the manager and contracting officer ensure cost-data collection in consultation with the cost estimating component.",
    within: "Both bands are within the amount referenced by § 3227(b). Check the separate reporting instruction, pathway coverage and any designation.",
    unresolved: "The amount referenced by § 3227(b) is unresolved. Check the cost basis and the separate reporting instruction."
  };

  function selected(name) {
    return controls.querySelector('input[name="' + name + '"]:checked')?.value;
  }

  function render() {
    const rdte = selected("rdte");
    const procurement = selected("procurement");
    const unknown = year.value === unknownYear;
    const approximate = !unknown && Number(year.value) !== policyYear;
    resultBands.hidden = unknown || !rdte || !procurement;
    assistantLink.href = unknown ? "csdr.html#collection-verify" : "csdr.html";
    reset.disabled = !rdte && !procurement && Number(year.value) === policyYear;
    jump.hidden = !unknown && (!rdte || !procurement);
    if (unknown) {
      heading.textContent = "Dollar basis needed";
      description.textContent = "Both statutory amount tests remain unresolved. Look for the base-year label in the estimate’s ground rules and assumptions, then select that year.";
      measures.hidden = true;
      acat.textContent = initial.acat;
      csdr.textContent = "You can still check CSDR separately using the pathway, expected then-year expenditures and individual effort information.";
      announcement.textContent = heading.textContent + ". " + description.textContent;
      return;
    }
    if (!rdte || !procurement) {
      measures.hidden = true;
      heading.textContent = initial.heading;
      description.textContent = rdte || procurement
        ? "Select the " + (rdte ? "procurement" : "RDT&E") + " band, or choose Unsure for that amount."
        : approximate ? "Choose both ranges in FY " + year.value + " constant dollars. Use Unsure near either approximate cutoff." : initial.description;
      acat.textContent = initial.acat;
      csdr.textContent = initial.csdr;
      announcement.textContent = description.textContent;
      return;
    }

    const match = data.cases["rdte-" + rdte + "-proc-" + procurement];
    const collectionHashes = {crossed: "collection-over", within: "collection-within", unresolved: "collection-verify"};
    assistantLink.href = "csdr.html#" + (approximate ? "collection-verify" : collectionHashes[match.section_3227b_amount]);
    const indicative = approximate && match.result !== "unresolved";
    heading.textContent = (approximate ? estimatedHeadings : resultHeadings)[match.result];
    const decisive = match.decisive_axes.map(axis => axes[axis]);
    const reason = decisive.length ? " The highest demonstrated crossing comes from " + decisive.join(" and ") + "." : "";
    description.textContent = approximate
      ? "Approximate FY " + year.value + " constant-dollar comparison with the FY 2024 statutory thresholds. Verify a close call using your component’s approved indices." + reason
      : data.labels[match.result] + reason + " Basis: FY 2024 constant dollars.";
    const rangeName = axis => controls.querySelector('input[name="' + axis + '"]:checked + span').firstChild.textContent;
    resultBands.textContent = "RDT&E · " + rangeName("rdte") + "   /   Procurement · " + rangeName("procurement");
    const measureLabel = state => indicative && state !== "unresolved" ? "Likely " + stateLabels[state].toLowerCase() : stateLabels[state];
    document.getElementById("major-state").textContent = measureLabel(match.major_system_amount);
    document.getElementById("mdap-state").textContent = measureLabel(match.mdap_amount);
    measures.hidden = false;
    const verifiedAcat = indicative
      ? "Confirm the amount on the FY 2024 statutory basis. For Major Capability Acquisition, also check Table 1 on its FY 2020 basis, current component guidance and the signed designation."
      : categoryText[match.result];
    acat.textContent = verifiedAcat + " Formal ACAT remains undetermined from the bands.";
    const verifiedCsdr = indicative
      ? "Verify the FY 2024 test for § 3227(b). If either major-system amount is exceeded, the program manager and contracting officer ensure collection in consultation with the cost estimating component. The separate pathway and effort tests use then-year dollars."
      : collectionText[match.section_3227b_amount];
    csdr.textContent = verifiedCsdr + " Check the approved plan and applicable award, agreement or government work order for specific reports and due dates.";
    announcement.textContent = heading.textContent + ". " + description.textContent;
  }

  function clearSelections() {
    controls.querySelectorAll("input").forEach(input => { input.checked = false; });
    render();
  }

  function rememberBands() {
    const state = { ...history.state };
    const rdte = selected("rdte"), procurement = selected("procurement");
    if (rdte || procurement || Number(year.value) !== policyYear) state.atlasLookup = {rdte, procurement, year: year.value};
    else delete state.atlasLookup;
    try { history.replaceState(state, ""); } catch { /* Some offline viewers restrict history. */ }
  }

  // Back can rebuild the page or resume it from the browser's page cache.
  // Remember the dollar basis and two categorical selections on the entry being left.
  document.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    if (link && !link.getAttribute("href").startsWith("#")) rememberBands();
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) { showBasis(); render(); return; }
    const entry = performance.getEntriesByType("navigation")[0];
    const saved = entry?.type === "back_forward" && history.state?.atlasLookup;
    if (saved) {
      year.value = saved.year || String(policyYear);
      if (!year.value) year.value = String(policyYear);
      showBasis();
      for (const input of controls.querySelectorAll("input[type=radio]")) {
        input.checked = year.value !== unknownYear && saved[input.name] === input.value;
      }
      render();
    } else {
      year.value = String(policyYear);
      showBasis();
      clearSelections();
      if (history.state?.atlasLookup) rememberBands();
    }
  });
  controls.addEventListener("change", () => {
    render();
    rememberBands();
  });
  year.addEventListener("change", () => {
    const hadBands = Boolean(selected("rdte") || selected("procurement"));
    showBasis(hadBands);
    clearSelections();
    rememberBands();
    announcement.textContent = yearNote.textContent;
  });
  reset.addEventListener("click", () => {
    year.value = String(policyYear);
    showBasis();
    clearSelections();
    rememberBands();
    year.focus();
  });
  showBasis();
  clearSelections();
  document.getElementById("year-controls").hidden = false;
  controls.hidden = false;
})();
