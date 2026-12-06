(() => {
  "use strict";
  const oldStops = new Set(JSON.parse(document.getElementById("mca-bookmarks").textContent));
  function followBookmark() {
    const current = new URL(location.href);
    const hash = current.hash.slice(1);
    if (!oldStops.has(hash) && (hash || !["flight","read"].includes(current.searchParams.get("view")))) return;
    const flight = new URL("major-capability.html",current);
    flight.search = current.search;
    flight.hash = current.hash;
    location.replace(flight.href);
  }
  followBookmark();
  window.addEventListener("hashchange",followBookmark);
})();
