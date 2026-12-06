(() => {
  "use strict";
  const finder = document.querySelector("#analyst-questions");
  if (!finder) return;
  const field = finder.querySelector("#home-question-search");
  const clear = finder.querySelector(".question-clear");
  const status = finder.querySelector(".question-status");
  const words = value => value.toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f’']/g,"")
    .replace(/\broll[\s‐‑–-]+out\b/g,"rollout")
    .replace(/\bcarr(?:y|ies|ied|ying)(?:[\s‐‑–-]*over)?\b/g,"carry")
    .match(/[a-z0-9]+/g) || [];
  const records = [...finder.querySelectorAll("[data-question]")].map(item => ({
    item,
    words: [...new Set(words(item.querySelector(".question-title").textContent+" "+item.dataset.terms))],
    featured: item.hasAttribute("data-featured")
  }));
  const commonWords = new Set("a an the do does did i we my our need to can how what which for is are".split(" "));
  const matching = query => records.filter(record =>
    query.every(term => record.words.some(word => word.startsWith(term))));

  function filter() {
    const query = words(field.value);
    let found = query.length ? matching(query) : records.filter(record => record.featured);
    let related = false;
    if (query.length && !found.length) {
      const topics = query.filter(term => !commonWords.has(term));
      if (topics.length && topics.length < query.length) {
        found = matching(topics);
        related = found.length > 0;
      }
    }
    const visible = new Set(found);
    for (const record of records) {
      record.item.hidden = !visible.has(record);
    }
    clear.hidden = !field.value;
    if (!query.length) status.textContent = "";
    else if (!found.length) status.textContent = "No matching questions. Try a shorter topic such as CSDR or a pathway name.";
    else status.textContent = found.length + (related ? " related question" : " matching question") + (found.length===1 ? "" : "s");
  }
  field.addEventListener("input",filter);
  field.addEventListener("keydown",event => {
    if (event.key==="Escape" && field.value) {
      event.preventDefault();
      field.value = "";
      filter();
    } else if (event.key==="ArrowDown") {
      const first = finder.querySelector("[data-question]:not([hidden]) a");
      if (first) {
        event.preventDefault();
        first.focus();
      }
    }
  });
  clear.addEventListener("click",() => { field.value=""; filter(); field.focus(); });
  const shortcut=document.querySelector('.home-shortcuts a[href="#analyst-questions"]');
  shortcut?.addEventListener("click",event=>{
    if (event.button===0 && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey)
      requestAnimationFrame(()=>field.focus({preventScroll:true}));
  });
  finder.addEventListener("click",event => {
    const link = event.target.closest("[data-question] a[href]");
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
        event.altKey || event.shiftKey || (link.target && link.target !== "_self")) return;
    // Keep the search with this history entry when Back reloads an offline file.
    try {
      history.replaceState({...history.state, atlasQuestion:{query:field.value, href:link.getAttribute("href")}}, "");
    } catch { /* A browser that restricts history still follows the native link. */ }
  });
  window.addEventListener("pageshow",event => {
    const previous = history.state?.atlasQuestion;
    const returning = event.persisted || performance.getEntriesByType("navigation")[0]?.type === "back_forward";
    if (!returning || !previous) { filter(); return; }
    const link = records.map(record=>record.item.querySelector("a")).find(item=>item.getAttribute("href")===previous.href);
    if (link) field.value = previous.query;
    filter();
    if (link && !link.closest("[hidden]")) link.focus();
    try {
      const state = {...history.state};
      delete state.atlasQuestion;
      history.replaceState(state, "");
    } catch { /* Search works without access to history state. */ }
  });
  finder.querySelector(".question-search").hidden = false;
  filter();
})();
