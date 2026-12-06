(() => {
  "use strict";
  // Native links remain the addresses readers copy, bookmark and open in new tabs.
  // A transient fragment carries the camera handoff even between isolated file: URLs.
  const marker = /^#atlas\/(flight|map)\/([a-z]+)\/(pin|list)(\/still)?$/.exec(location.hash);
  const transferDestinations = new Map([
    ["prototype", "mca"], ["fielding", "mca"], ["prototype-fielding", "mta"], ["urgent", "mca"],
    ["urgent-fielding", "mta"], ["software", "mca"],
    ["dbs", "software"], ["dbs-services", "services"], ["mca-services", "services"],
    ["software-services", "services"], ["urgent-services", "services"], ["fielding-services", "services"]
  ]);
  const transferPrefix = "#atlas/transfer/";
  const transfer = location.hash.startsWith(transferPrefix) ? location.hash.slice(transferPrefix.length) : "";
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const saved = history.state?.atlasJourney;
  const entry = transferDestinations.has(transfer) ? {side:"transfer", route:transferDestinations.get(transfer), branch:transfer, still:new URL(location.href).searchParams.get("view")==="read"}
    : marker ? {side:marker[1], route:marker[2], control:marker[3], still:Boolean(marker[4])} : null;
  let arriving = false, departing = false, cover = null;
  let coverCamera = null, crossing = false;
  let generation = 0;

  function saveJourney(trip, url = location.href) {
    try { history.replaceState({...history.state, atlasJourney:trip}, "", url); }
    catch { /* Navigation and the original controls still work without history storage. */ }
  }
  if (entry) {
    const canonical = new URL(location.href);
    // Apply the map's public fragment after initial layout. Otherwise native
    // fragment scrolling can take keyboard focus away from the selected rail.
    canonical.hash = entry.side === "transfer" ? "handoff-from-"+entry.branch : "";
    saveJourney(entry, canonical);
  }
  if (entry || saved?.side === "flight") document.documentElement.setAttribute("data-journey-entry", "");

  function removeCover() {
    coverCamera?.cancel();
    coverCamera = null;
    cover?.remove();
    cover = null;
  }
  function makeCover(route, progress=1) {
    removeCover();
    try {
      coverCamera = window.atlasJourneyFrame?.create(route);
      cover = coverCamera?.element;
      coverCamera?.draw(progress);
    } catch { removeCover(); }
  }
  function makeJunctionCover(branch, progress) {
    removeCover();
    try {
      coverCamera=window.atlasJourneyFrame?.junction(branch);
      if (coverCamera) {
        cover=coverCamera.element;
        coverCamera.draw(progress);
      }
    } catch { removeCover(); }
  }
  function landing() {
    const node = document.getElementById(location.hash.slice(1));
    return node?.closest("[data-handoff-landing]");
  }
  function dockCover(entering, duration) {
    if (!cover?.animate) return Promise.resolve();
    const viewport = landing()?.querySelector("[data-junction-stage]") || document.querySelector(".stage");
    if (!viewport) return Promise.resolve();
    const stage = viewport.getBoundingClientRect();
    const scale = Math.max(stage.width / innerWidth, stage.height / innerHeight, .01);
    const x = stage.left + (stage.width - innerWidth * scale) / 2;
    const y = stage.top + (stage.height - innerHeight * scale) / 2;
    const insetX = Math.max(0, (innerWidth - stage.width / scale) / 2);
    const insetY = Math.max(0, (innerHeight - stage.height / scale) / 2);
    const free = {transform:"translate(0px, 0px) scale(1)", clipPath:"inset(0px 0px)", opacity:1};
    const docked = {transform:`translate(${x}px, ${y}px) scale(${scale})`,
      clipPath:`inset(${insetY}px ${insetX}px)`, opacity:0};
    cover.style.transformOrigin = "0 0";
    // Keep the rail centered as the full map frame contracts into the actual
    // camera viewport. The underlying flight is already moving along its rail.
    const frames = entering ? [free, {offset:.48,opacity:.90}, docked]
                            : [docked, {offset:.58,opacity:.92}, free];
    return cover.animate(frames, {
      duration, easing:"cubic-bezier(.45,0,.28,1)", fill:"both"
    }).finished.catch(() => {});
  }
  // Cut when the map already fills the viewport. The incoming document resumes
  // the same pose and rate while its rail frame docks with the destination.
  const mapCut = .80, mapDuration = 900;
  const junctionCut = .60, junctionDuration = 930;
  function arriveAtJunction() {
    return Promise.all([coverCamera?.move(junctionCut,1,junctionDuration*(1-junctionCut)),dockCover(true,465)]);
  }
  if (entry && !entry.still && !motion.matches) {
    if (entry.side === "transfer") makeJunctionCover(entry.branch,junctionCut);
    else makeCover(entry.route, entry.side === "flight" ? mapCut : 1);
  }

  function installJunctions() {
    const scenes = new Map();
    const observer = new ResizeObserver(entries => {
      for (const {target,contentRect} of entries) {
        if (contentRect.width < 1 || contentRect.height < 1) continue;
        if (!scenes.has(target)) scenes.set(target,window.atlasJourneyFrame?.junction(target.closest("[data-handoff-landing]").dataset.handoffLanding,target));
        scenes.get(target)?.draw(1);
      }
    });
    for(const stage of document.querySelectorAll("[data-handoff-landing] [data-junction-stage]")) observer.observe(stage);
  }

  function restoreFocus(trip) {
    const attribute = trip.control === "list" ? "data-route-choice" : "data-map-route";
    document.querySelector(`[${attribute}="${CSS.escape(trip.route)}"]`)?.focus({preventScroll:true});
  }
  function rememberFlight(trip) {
    // A native Back from the overview should reopen the decision the reader
    // left, including when the browser discarded the old flight document.
    const section = document.querySelector(".stop-record [data-in-view]");
    const first = document.querySelector(".stop-record");
    const source = new URL(location.href);
    if (!landing() && section && (source.hash || section.closest(".stop-record") !== first || section.dataset.beat !== "estimate")) {
      source.hash = section.id;
    }
    saveJourney({...trip, side:"flight"}, source);
  }
  function transferScrollHost() {
    return document.body.dataset.view === "read" ? document.scrollingElement : document.querySelector(".journey");
  }
  function rememberTransfer(link, route, control, branch) {
    const isRail = link.matches(".transfer-rail-link");
    const note = isRail && document.querySelector(".stop-record [data-in-view]");
    const host = transferScrollHost();
    const source = new URL(location.href);
    source.hash = note?.id || "transfer-from-"+branch;
    // A cold Back rebuilds native disclosures in their initial closed state.
    // Earlier expanded content affects the scroll offset just as the current workpaper does.
    const openDetails = [...document.querySelectorAll(".stop-record details[open]")].map(detail => {
      const stop = detail.closest(".stop-record");
      return [stop.id, [...stop.querySelectorAll("details")].indexOf(detail)];
    });
    saveJourney({route, side:"flight", control, returnBranch:branch, returnNote:note?.id,
      returnExpanded:Boolean(link.closest("dialog.scene-dialog[open]")), openDetails,
      returnPosition:host && {top:host.scrollTop, width:host.clientWidth, height:host.clientHeight}
    }, source);
  }
  function finishMotion() {
    generation++;
    arriving = departing = crossing = false;
    removeCover();
    window.atlasCamera?.reset();
    window.atlasFlightCamera?.reset();
  }
  // Also guard navigation against a suspended renderer or a lost graphics context.
  async function boundedMove(move, limit) {
    let timer;
    try {
      await Promise.race([move(), new Promise(done => { timer = setTimeout(done, limit); })]);
    } catch { /* Continue to the chosen document even if animation is unavailable. */ }
    finally { clearTimeout(timer); }
  }
  function enter() {
    installJunctions();
    if (!entry) return;
    const trip = entry;
    arriving = true;
    const version = ++generation;
    if (trip.side === "map") {
      window.scrollTo({top:0, behavior:"instant"});
      restoreFocus(trip);
    } else if (trip.side === "transfer") {
      landing()?.querySelector("[data-handoff-title]")?.focus({preventScroll:true});
    } else {
      const reading = document.body.dataset.view === "read";
      const target = document.querySelector(reading ? ".stop-record:not([hidden]) h2" : ".journey");
      if (target) {
        if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
        target.focus({preventScroll:true});
      }
    }
    const move = () => {
      if (motion.matches || trip.still) return;
      if (trip.side === "transfer") return arriveAtJunction();
      if (trip.side === "map") {
        // returnToMap mounts its tracking layer synchronously underneath the cover.
        const retreat = window.atlasCamera?.returnToMap(trip.route);
        removeCover();
        return retreat;
      }
      return Promise.all([coverCamera?.move(mapCut,1,mapDuration*(1-mapCut)),
        window.atlasFlightCamera?.arrive(trip.route), dockCover(true, 500)]);
    };
    boundedMove(move, 1200).finally(() => {
      if (generation !== version) return;
      arriving = false;
      removeCover();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", enter, {once:true});
  else enter();

  const routeLinks = "[data-map-route],[data-route-choice]";
  const warm = new Set();
  function warmDestination(event) {
    const link = event.target.closest?.(routeLinks+",[data-transfer-branch]");
    if (!link || link.getAttribute("href").startsWith("#") || warm.has(link.href) || !/^https?:$/.test(location.protocol) || navigator.connection?.saveData) return;
    warm.add(link.href);
    const hint = document.createElement("link");
    hint.rel = "prefetch";
    hint.href = link.href;
    document.head.append(hint);
  }
  document.addEventListener("pointerover", warmDestination, {passive:true});
  document.addEventListener("focusin", warmDestination);

  document.addEventListener("click", async event => {
    const link = event.target.closest?.("a[href]");
    if (!link || event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey ||
        event.metaKey || event.shiftKey || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
    const leavingMap = link.matches(routeLinks);
    const branch = link.dataset.transferBranch;
    const transferring = transferDestinations.has(branch);
    const leavingFlight = link.matches("[data-full-map]") ||
      (document.querySelector(".journey") && link.matches('.brand,.directory a[href$="index.html"]'));
    if (!leavingMap && !leavingFlight && !transferring) {
      if (arriving || departing) finishMotion();
      return;
    }
    event.preventDefault();
    if (departing) return;
    if (arriving) finishMotion();
    departing = true;
    const version = ++generation;
    const route = leavingMap ? (link.dataset.mapRoute || link.dataset.routeChoice) : (document.body.dataset.pathway || "mca");
    const control = leavingMap ? (link.hasAttribute("data-route-choice") ? "list" : "pin") : (entry?.control || saved?.control || "pin");
    const trip = {route, control, side:leavingMap ? "flight" : "map"};
    if (transferring) rememberTransfer(link, route, control, branch);
    else if (leavingMap) saveJourney({...trip, side:"map"});
    else rememberFlight(trip);
    const destination = new URL(link.href);
    const still = !leavingMap && document.body.dataset.view === "read";
    const inPlace = transferring && destination.origin === location.origin &&
      destination.pathname === location.pathname && destination.search === location.search;
    if (transferring) {
      crossing = true;
      if (!inPlace) destination.hash = transferPrefix+branch;
      // Local files can reject a history update that changes the query. Carry
      // the view actually in use when the reader overrides its default.
      const view = document.body.dataset.view;
      const defaultView = motion.matches ? "read" : "flight";
      if (!inPlace && (view !== defaultView || new URL(location.href).searchParams.has("view"))) {
        destination.searchParams.set("view",view);
      }
    } else destination.hash = ["atlas", trip.side, route, control].join("/") + (still ? "/still" : "");
    const dialog = document.querySelector("dialog[open]");
    if (dialog?.id === "tool-dialog") window.atlasFlightCamera?.closePanel?.();
    if (dialog?.open) dialog.close();
    if (!motion.matches && !still) {
      await boundedMove(() => {
        if (leavingMap) return window.atlasCamera?.depart(route,{endPose:mapCut,duration:mapDuration*mapCut});
        if (transferring) {
          makeJunctionCover(branch,0);
          const expanding = dockCover(false,300);
          return Promise.all([expanding, coverCamera?.move(0,junctionCut,junctionDuration*junctionCut),
            window.atlasFlightCamera?.leave(route)]);
        }
        makeCover(route);
        return Promise.all([landing() ? undefined : window.atlasFlightCamera?.leave(route), dockCover(false, 300)]);
      }, leavingMap ? 1450 : transferring ? 1080 : 600);
    }
    if (generation !== version) return;
    if (!inPlace) { location.assign(destination.href); return; }

    // Keep both MTA branches in one document. Back restores the demonstration
    // workpaper, and a copied address opens the same receiving brief directly.
    const arrival = {route:transferDestinations.get(branch),side:"transfer",branch,control,still};
    try { history.pushState({atlasJourney:arrival},"",destination.hash); }
    catch { finishMotion(); location.assign(destination.href); return; }
    departing = crossing = false;
    arriving = true;
    window.atlasFlightCamera?.reset();
    window.atlasFlightCamera?.syncAddress();
    if (!motion.matches && !still) {
      makeJunctionCover(branch,junctionCut);
      await boundedMove(arriveAtJunction,800);
    }
    if (generation === version) {
      arriving = false;
      removeCover();
    }
  });

  // Return control immediately if the reader starts scrolling or using the controls.
  function takeControl(event) {
    if (crossing && departing && (event.type === "wheel" || event.type === "touchstart" ||
        event.type === "keydown" && event.key === "Escape")) {
      finishMotion();
      return;
    }
    if (!arriving) return;
    if (entry?.side === "map") finishMotion();
    else {
      // The scroll-driven flight eases the remaining camera offset itself.
      arriving = false;
      generation++;
      removeCover();
    }
  }
  for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
    document.addEventListener(type, takeControl, {capture:true, passive:true});
  }
  motion.addEventListener("change", () => {
    if (!motion.matches) return;
    if (crossing && departing) removeCover();
    if (arriving) takeControl({type:"change"});
  });
  window.addEventListener("pagehide", finishMotion);
  function focusTransferOrigin() {
    const trip=history.state?.atlasJourney;
    if (!trip?.returnBranch || !transferDestinations.has(trip.returnBranch)) return;
    const id=trip.returnNote || "transfer-from-"+trip.returnBranch;
    if (location.hash !== "#"+id) return;
    const anchor=document.getElementById(id);
    const control=trip.returnNote
      ? document.querySelector('.flight .transfer-rail-link[data-transfer-branch="'+trip.returnBranch+'"]') : anchor;
    if (!anchor || !control) return;
    if (Array.isArray(trip.openDetails)) {
      const open=new Set(trip.openDetails.map(([stopId,index])=>stopId+":"+index));
      for (const stop of document.querySelectorAll(".stop-record")) {
        stop.querySelectorAll("details").forEach((detail,index)=>{
          const wasOpen=open.has(stop.id+":"+index);
          if (detail.open!==wasOpen) detail.open=wasOpen;
        });
      }
    }
    if (trip.returnExpanded) window.atlasFlightCamera?.expandPanel?.();
    const host=transferScrollHost(), position=trip.returnPosition;
    if (position && host) {
      if (position.width===host.clientWidth && position.height===host.clientHeight) {
        host.scrollTo({top:position.top,behavior:"instant"});
      } else {
        // After rotation the old pixel offset can belong to an entirely different note.
        anchor.scrollIntoView({block:"start",behavior:"instant"});
      }
    }
    control.focus({preventScroll:true});
  }
  function scheduleTransferReturn() {
    if (history.state?.atlasJourney?.returnBranch) requestAnimationFrame(focusTransferOrigin);
  }
  window.addEventListener("popstate", () => {
    if (arriving || departing) finishMotion();
    scheduleTransferReturn();
  });
  // Some engines deliver the native fragment change after the traversal's first paint.
  // Reapply the return after the pathway has finished switching away from the receiving brief.
  window.addEventListener("hashchange", scheduleTransferReturn);
  window.addEventListener("pageshow", event => {
    const back = event.persisted || performance.getEntriesByType("navigation")[0]?.type === "back_forward";
    const previous = history.state?.atlasJourney;
    // Native fragment processing can focus the named section after load.
    // Leave a reader who already started interacting with a product alone.
    const receiving=landing();
    if (receiving) requestAnimationFrame(() => {
      if (landing()===receiving && (document.activeElement===receiving || document.activeElement===document.body)) {
        receiving.querySelector("[data-handoff-title]")?.focus({preventScroll:true});
      }
    });
    if (back && previous?.returnBranch) requestAnimationFrame(focusTransferOrigin);
    if (!document.querySelector(".map-scene")) return;
    if (!back && entry?.side === "map") {
      const canonical = new URL(location.href);
      canonical.hash = "pathways";
      saveJourney(entry, canonical);
      if (document.activeElement === document.body || document.activeElement?.id === "pathways") restoreFocus(entry);
    } else if (back && previous?.side === "map") restoreFocus(previous);
  });
})();
