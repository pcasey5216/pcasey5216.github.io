(() => {
  const filters = document.querySelector(".product-filters");
  const search = document.querySelector("#find-product");
  const route = document.querySelector("#product-route");
  const clear = document.querySelector("#clear-products");
  const normalize = text => text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g," ").trim();
  const groups = [...document.querySelectorAll(".product-group")].map(section => ({
    section,
    rows:[...section.querySelectorAll(".index-row")].map(row => ({
      row, terms:normalize([section.dataset.route,section.querySelector("h2").textContent,row.textContent,row.dataset.search].join(" "))
    }))
  }));
  function filter() {
    const words = normalize(search.value).split(" ").filter(Boolean);
    let count = 0;
    for (const {section,rows} of groups) {
      let visible = 0;
      for (const {row,terms} of rows) {
        row.hidden = Boolean(route.value && section.dataset.route !== route.value) || !words.every(word => terms.includes(word));
        if (!row.hidden) visible++;
      }
      section.hidden = !visible;
      count += visible;
    }
    document.querySelector(".product-count").textContent = count+" matching product"+(count === 1 ? "" : "s");
    document.querySelector("#no-products").hidden = count !== 0;
    clear.disabled = !route.value && !search.value;
  }
  search.addEventListener("input",filter); route.addEventListener("change",filter);
  clear.addEventListener("click",() => {search.value = route.value = "";filter();search.focus();});
  filters.hidden = false; filter();
})();
