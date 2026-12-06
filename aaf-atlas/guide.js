(() => {
  "use strict";

  const items = [...document.querySelectorAll("details.answer")];
  const groups = [...document.querySelectorAll(".answer-group")];
  const query = document.querySelector("#search");
  const scope = document.querySelector("#route-filter");
  const clear = document.querySelector("#reset");
  const result = document.querySelector("#result-count");
  const empty = document.querySelector("#empty-state");
  const normalize = value => value.toLowerCase().normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const corpus = new Map(items.map(item => [
    item, normalize(item.dataset.keywords + " " + item.textContent),
  ]));

  // Keep questions within reach on phones while retaining each pathway's stop links.
  const compact = window.matchMedia("(max-width: 760px)");
  const stopLists = groups.flatMap(group => {
    const label = group.querySelector(":scope > .route-jumps");
    const links = group.querySelector(":scope > .flight-links");
    if (!label || !links) return [];
    const disclosure = document.createElement("details");
    disclosure.className = "mobile-stop-links";
    const summary = document.createElement("summary");
    summary.textContent = label.textContent.trim();
    disclosure.append(summary);
    return [{label, links, disclosure}];
  });
  function arrangeStopLinks() {
    for (const {label, links, disclosure} of stopLists) {
      if (compact.matches && !disclosure.isConnected) {
        label.replaceWith(disclosure);
        disclosure.append(links);
      } else if (!compact.matches && disclosure.isConnected) {
        disclosure.replaceWith(label, links);
      }
    }
  }
  arrangeStopLinks();
  compact.addEventListener("change", arrangeStopLinks);

  function filter() {
    const words = normalize(query.value).split(" ").filter(Boolean);
    let found = 0;
    let notes = 0;
    for (const item of items) {
      const inScope = !scope.value || scope.value === item.dataset.group;
      item.hidden = !inScope || !words.every(word => corpus.get(item).includes(word));
      if (!item.hidden) {
        if (item.dataset.kind === "note") notes++;
        else found++;
      }
    }
    for (const group of groups) group.hidden = !group.querySelector(".answer:not([hidden])");
    result.textContent = found + (found === 1 ? " analyst question" : " analyst questions") +
      (notes ? " · " + notes + (notes === 1 ? " policy note" : " policy notes") : "");
    empty.hidden = found + notes > 0;
    clear.hidden = !scope.value && !query.value;
  }

  function clearFilters() {
    query.value = "";
    scope.value = "";
    filter();
  }

  function revealFragment(scroll) {
    const fragment = location.hash.slice(1);
    if (!fragment) return;
    const target = document.getElementById(fragment);
    if (!target) return;
    if (target.hidden) clearFilters();
    const isAnswer = target.matches(".answer");
    if (isAnswer) target.open = true;
    if (scroll) requestAnimationFrame(() => {
      target.scrollIntoView({block: "start"});
      if (isAnswer) target.querySelector("summary").focus({preventScroll:true});
    });
  }

  items.forEach(item => { item.open = false; });
  if (!location.hash) items[0].open = true;
  query.addEventListener("input", filter);
  scope.addEventListener("change", filter);
  clear.addEventListener("click", () => { clearFilters(); query.focus(); });
  window.addEventListener("hashchange", () => revealFragment(true));

  // When clicking the same link twice, hashchange does not fire the second time.
  document.addEventListener("click", event => {
    const link = event.target.closest("a[href^='#']");
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;
    if (target.hidden) clearFilters();
    if (target.matches(".answer")) target.open = true;
    if (link.hash === location.hash) revealFragment(true);
  });
  document.querySelector(".controls").hidden = false;
  document.documentElement.classList.add("local-search");
  filter();
  // On entry, the browser resolves its native fragment after deferred scripts.
  // Open the content now and place keyboard focus once that navigation finishes.
  revealFragment(false);
  window.addEventListener("pageshow",event => { if (!event.persisted) revealFragment(true); });
})();
