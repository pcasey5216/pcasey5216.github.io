(() => {
  "use strict";

  const data = JSON.parse(document.getElementById("lookup-data").textContent);
  const controls = document.getElementById("band-controls");
  const reset = document.getElementById("reset-bands");
  const jump = document.getElementById("jump-result");
  const announcement = document.getElementById("lookup-status");
  const heading = document.getElementById("outcome-heading");
  const description = document.getElementById("outcome-description");
  const measures = document.getElementById("measure-results");
  const acat = document.getElementById("acat-explanation");
  const csdr = document.getElementById("csdr-explanation");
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
  const categoryText = {
    within_both_limits: "Both statutory amounts are within the FY 2024 limits. For a Major Capability Acquisition program, check Table 1 on its own dollar basis and the program’s designation before identifying a lower category.",
    major_system_only: "For an eligible Major Capability Acquisition program, check ACAT I first. The published table uses FY 2020 dollars. If current component guidance and the program designation place it outside ACAT I, review ACAT II.",
    at_least_major_system: "The unknown band leaves the statutory MDAP test open. For an eligible Major Capability Acquisition program, check ACAT I on the published table’s FY 2020 basis and confirm current component guidance and designation before considering ACAT II.",
    mdap_dollar_threshold: "For an eligible Major Capability Acquisition program, consult ACAT I guidance. Check scope, designation and the signed decision before identifying the assigned category or decision authority.",
    unresolved: "A usable, separate FY 2024 constant-dollar range is needed. Consult the program decision and current component guidance for the assigned category."
  };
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
    reset.disabled = !rdte && !procurement;
    jump.hidden = !rdte || !procurement;
    if (!rdte || !procurement) {
      measures.hidden = true;
      heading.textContent = initial.heading;
      description.textContent = rdte || procurement
        ? "Select the " + (rdte ? "procurement" : "RDT&E") + " band, or choose Unsure for that amount."
        : initial.description;
      acat.textContent = initial.acat;
      csdr.textContent = initial.csdr;
      announcement.textContent = description.textContent;
      return;
    }

    const match = data.cases["rdte-" + rdte + "-proc-" + procurement];
    heading.textContent = resultHeadings[match.result];
    const decisive = match.decisive_axes.map(axis => axes[axis]);
    const reason = decisive.length ? " The highest demonstrated crossing comes from " + decisive.join(" and ") + "." : "";
    description.textContent = data.labels[match.result] + reason + " Basis: FY 2024 constant dollars.";
    document.getElementById("major-state").textContent = stateLabels[match.major_system_amount];
    document.getElementById("mdap-state").textContent = stateLabels[match.mdap_amount];
    measures.hidden = false;
    acat.textContent = categoryText[match.result] + " Formal ACAT remains undetermined from the bands.";
    csdr.textContent = collectionText[match.section_3227b_amount] + " Check the approved plan and applicable award, agreement or government work order for specific reports and due dates.";
    announcement.textContent = heading.textContent + ". " + description.textContent;
  }

  function clearSelections() {
    controls.querySelectorAll("input").forEach(input => { input.checked = false; });
    render();
  }

  function rememberBands() {
    const state = { ...history.state };
    const rdte = selected("rdte"), procurement = selected("procurement");
    if (rdte || procurement) state.atlasLookup = {rdte, procurement};
    else delete state.atlasLookup;
    try { history.replaceState(state, ""); } catch { /* Some offline viewers restrict history. */ }
  }

  // Back can rebuild the page or resume it from the browser's page cache.
  // Remember just the two categorical selections on the entry being left.
  document.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    if (link && !link.getAttribute("href").startsWith("#")) rememberBands();
  });
  window.addEventListener("pagehide", rememberBands);
  window.addEventListener("pageshow", event => {
    if (event.persisted) { render(); return; }
    const entry = performance.getEntriesByType("navigation")[0];
    const saved = entry?.type === "back_forward" && history.state?.atlasLookup;
    if (saved) {
      for (const input of controls.querySelectorAll("input[type=radio]")) {
        input.checked = saved[input.name] === input.value;
      }
      render();
    } else {
      clearSelections();
      if (history.state?.atlasLookup) rememberBands();
    }
  });
  controls.addEventListener("change", render);
  reset.addEventListener("click", () => {
    clearSelections();
    controls.querySelector("input").focus();
  });
  clearSelections();
  controls.hidden = false;
})();
