(() => {
  "use strict";
  const panel = document.getElementById("atlas-about");
  const trigger = document.querySelector(".atlas-about-trigger");
  const dialog = document.createElement("dialog");
  if (!panel || !trigger || typeof dialog.showModal !== "function") return;

  const key = "aaf-atlas.introduction.v1";
  const sameTab = "AAF Atlas introduction dismissed";
  const heading = panel.querySelector("h2");
  const directions = document.createElement("div");
  directions.className = "intro-directions";
  const actions = panel.querySelector(".intro-actions");
  while (actions.parentNode.firstChild !== actions) {
    directions.append(actions.parentNode.firstChild);
  }
  actions.before(directions);

  // A short phone viewport can keep the actions visible while the directions scroll.
  const sizeObserver = new ResizeObserver(() => {
    if (directions.clientHeight && directions.scrollHeight > directions.clientHeight + 1) {
      directions.tabIndex = 0;
      directions.setAttribute("role", "region");
      directions.setAttribute("aria-label", "Introduction and instructions");
    } else {
      directions.removeAttribute("tabindex");
      directions.removeAttribute("role");
      directions.removeAttribute("aria-label");
    }
  });
  sizeObserver.observe(directions);
  let returnFocus;
  dialog.className = "atlas-intro-dialog";
  dialog.setAttribute("aria-labelledby",heading.id);
  dialog.setAttribute("aria-describedby","atlas-intro-lead");
  document.body.append(dialog);
  dialog.append(panel);
  trigger.setAttribute("aria-haspopup","dialog");
  dialog.id = "atlas-introduction";
  trigger.setAttribute("aria-controls",dialog.id);

  function seen() {
    try { if (localStorage.getItem(key) === "seen") return true; } catch {}
    return window.name === sameTab;
  }
  function remember() {
    let stored = false;
    try { localStorage.setItem(key,"seen"); stored = true; } catch {}
    // Browsers can isolate storage for each local file in an extracted Atlas.
    if ((location.protocol === "file:" || !stored) && !window.name) window.name = sameTab;
  }
  function open(opener) {
    if (dialog.open) return;
    returnFocus = opener;
    dialog.showModal();
    heading.focus({preventScroll:true});
  }
  function dismiss() {
    remember();
    dialog.close();
    if (location.hash === "#atlas-about") {
      const url = new URL(location.href);
      url.hash = "";
      try { history.replaceState(history.state,"",url); } catch {}
    }
    returnFocus.focus({preventScroll:true});
  }
  trigger.addEventListener("click",event => {
    if (event.button!==0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    open(trigger);
  });
  dialog.addEventListener("cancel",event => { event.preventDefault(); dismiss(); });
  dialog.addEventListener("click",event => {
    const control = event.target.closest("a,button");
    if (control?.matches(".intro-close,[data-intro-continue]")) {
      event.preventDefault();
      dismiss();
    } else if (control?.matches(".intro-secondary")) {
      remember();
      if (!(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) dialog.close();
    } else if (event.target === dialog) {
      const box = dialog.getBoundingClientRect();
      if (event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom) dismiss();
    }
  });
  function start() {
    // A direct link should land on the requested workpaper, question or ledger.
    const fromAtlas = document.documentElement.hasAttribute("data-journey-entry");
    if (location.hash === "#atlas-about" || (!location.hash && !fromAtlas && !seen() && !document.querySelector("dialog[open]"))) {
      const destination = document.querySelector("main h1");
      if (destination && !destination.hasAttribute("tabindex")) destination.tabIndex = -1;
      open(destination || trigger);
    }
  }
  window.addEventListener("hashchange",() => { if (location.hash === "#atlas-about") open(trigger); });
  if (document.readyState === "complete") start();
  else window.addEventListener("load",start,{once:true});
})();
