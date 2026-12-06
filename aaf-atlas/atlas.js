(() => {
  "use strict";
  const $ = selector => document.querySelector(selector);
  const journey = $(".journey");
  const flight = $(".flight");
  const notes = $(".records");
  const stage = $(".stage");
  const dialog = $("#tool-dialog");
  const mode = $("#mode-button");
  const pinLayer = $(".pin-layer");
  const skip = $(".skip"), defaultSkipLabel = skip.textContent;
  let pinLabels = [];
  const allRecords = [...document.querySelectorAll(".stop-record")];
  const groups = [...document.querySelectorAll("[data-route]")];
  const branchLinks = [...document.querySelectorAll("[data-select]")];
  const navLinks = [...document.querySelectorAll(".stop-links a")];
  const beatLinks = [...document.querySelectorAll("[data-beat-link]")];
  const stepButtons = [...document.querySelectorAll("[data-step]")];
  const brief = $(".brief-copy"), stopNav = $(".stop-nav");
  const itineraryLink = $(".itinerary-open"), eventName = $(".event-name");
  const routeTools = $(".route-tools");
  const phone = matchMedia("(max-width: 760px), (pointer: coarse) and (max-height: 550px)");
  const stagePhase = $(".stage-phase");
  const locationLabel = $(".mouse-hint span");
  const stopBeats = new Map(allRecords.map(record => [record, [...record.querySelectorAll("[data-beat]")]]));
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const pathway = document.body.dataset.pathway || "mca";
  const initialRoute = pathway === "mta" ? "prototype" : pathway;
  let route, records = [], offsets = [], active = -1;
  let beatOffsets = [], activeBeat = -1, leadDistance = 0, maxScroll = 0;
  let measuredWidth = 0, measuredScroll = 0;
  let renderer, mountFrame = 0, mountedRoute, frame = 0, camera = 0, target = 0, lastFrame = 0;
  let sheet, sheetHome, sheetNext, savedPosition, expandedStart, hasScrolled = false;
  let cameraLeg, mapApproach = 0;
  const enteredFromMap = document.documentElement.hasAttribute("data-journey-entry");
  let addressView = new URL(location.href).searchParams.get("view");
  let userView = addressView;
  const isReading = () => document.body.dataset.view === "read";
  const hostPosition = () => isReading() ? window.scrollY : journey.scrollTop;
  const scrollToPosition = (position, smooth=false) => (isReading() ? window : journey).scrollTo({top:position,behavior:smooth && !motion.matches ? "smooth" : "instant"});
  const bounded = (v, max) => Math.max(0, Math.min(max, v));
  function handoffLanding() {
    const target = document.getElementById(location.hash.slice(1));
    return target?.closest("[data-handoff-landing]");
  }

  function rememberBrief(panel, link) {
    const openDetails = [...panel.querySelectorAll("details")].flatMap((d,i) => d.open ? [i] : []);
    const atlasBrief = {
      panel:panel.id, link:[...panel.querySelectorAll("a[href]")].indexOf(link), href:link.getAttribute("href"),
      top:link.getBoundingClientRect().top, width:innerWidth, height:innerHeight, openDetails
    };
    try { history.replaceState({...history.state,atlasBrief},""); } catch { /* Native links still work offline. */ }
  }
  function restoreBrief() {
    const saved = history.state?.atlasBrief, panel = handoffLanding();
    if (!saved || saved.panel !== panel?.id) return;
    // Native fragment navigation and the flight both lay out the receiver before this frame.
    requestAnimationFrame(() => {
      if (handoffLanding() !== panel) return;
      const link = panel.querySelectorAll("a[href]")[saved.link];
      if (!link || link.getAttribute("href") !== saved.href) return;
      panel.querySelectorAll("details").forEach((d,i) => { d.open = saved.openDetails.includes(i); });
      link.focus({preventScroll:true});
      const top = saved.width === innerWidth && saved.height === innerHeight ? saved.top
        : Math.max($(".topbar").offsetHeight, Math.min(saved.top, innerHeight-link.offsetHeight));
      (isReading() ? window : panel).scrollBy({top:link.getBoundingClientRect().top-top,behavior:"instant"});
    });
  }

  function applyMode() {
    const read = userView === "read" || (userView !== "flight" && motion.matches);
    document.body.dataset.view = read ? "read" : "flight";
    labelMode();
    mode.querySelector("img").src = read ? "icons/route.svg" : "icons/book-open.svg";
    mode.setAttribute("aria-label", read ? "Switch to flight view" : "Switch to reading view");
    mode.setAttribute("aria-pressed", String(read));
    journey.tabIndex = read ? -1 : 0;
    if (!read) { window.scrollTo(0, 0); requestRail(); }
  }
  function labelMode() {
    mode.querySelector("span").textContent = phone.matches
      ? (isReading() ? "Fly" : "Read")
      : (isReading() ? "Flight view" : "Reading view");
  }
  function labelStopsMenu() {
    if (!itineraryLink || !records.length) return;
    itineraryLink.querySelector("span").textContent = phone.matches ? "Stops & tools" : "All "+records.length+" stops";
    itineraryLink.setAttribute("aria-label", phone.matches
      ? "All "+records.length+" stops and route tools" : "All "+records.length+" stops");
  }
  function requestRail() {
    if (!route || isReading() || handoffLanding() || mountedRoute === route || mountFrame) return;
    mountFrame = requestAnimationFrame(() => {
      mountFrame = 0;
      if (!isReading() && !handoffLanding() && mountedRoute !== route) mountRail();
    });
  }
  function mountRail() {
    renderer?.destroy();
    renderer = null;
    mountedRoute = route;
    stage.classList.remove("is-rendered");
    camera = target = 0;
    // A fresh canvas can choose its own supported context on each branch.
    const current = $("#rail");
    const canvas = current.cloneNode(false);
    current.replaceWith(canvas);
    try {
      renderer = window.AtlasRail?.mount(canvas, (points, width, height) => {
        points.forEach((point, index) => {
          const pin = pinLabels[index];
          const y = point.y - 17;
          pin.style.left = point.x + "px";
          pin.style.top = y + "px";
          pin.classList.toggle("pin-edge", point.x<85 || point.x>width-85);
          const nearby = Math.abs(index-Math.max(0,active)) <= (width<480 ? 1 : 2);
          pin.hidden = !nearby || point.x < 18 || point.x > width-20 || y < (height<115 ? 20 : 39) || y > height-20;
        });
      }, {route,stopCount:records.length,
        stopKinds:records.map(record => record.dataset.kind || "checkpoint"),
        stopPhases:records.map(record => record.dataset.phaseNumber)});
      if (renderer) stage.classList.add("is-rendered");
    } catch { stage.classList.remove("is-rendered"); }
    update(true);
  }
  function setMapApproach(value) {
    mapApproach = value;
    renderer?.setMapApproach(value);
    stage.style.setProperty("--camera-detail-opacity",String(1-value));
  }
  function stopCameraLeg() {
    if (cameraLeg) {
      cancelAnimationFrame(cameraLeg.frame);
      cameraLeg.resolve();
      cameraLeg = null;
    }
    delete stage.dataset.mapCamera;
  }
  function resetMapCamera() {
    stopCameraLeg();
    setMapApproach(0);
    stage.style.removeProperty("--camera-detail-opacity");
  }
  function playCameraLeg(arriving) {
    const continuing = Boolean(cameraLeg);
    stopCameraLeg();
    if (motion.matches || isReading() || document.hidden || !route) {
      resetMapCamera();
      return Promise.resolve();
    }
    if (mountedRoute !== route) mountRail();
    if (!renderer) return Promise.resolve();
    stage.dataset.mapCamera = arriving ? "arriving" : "leaving";
    if (arriving && !continuing) setMapApproach(1);
    return new Promise(resolve => {
      const leg = cameraLeg = {arriving, resolve, start:performance.now(), from:mapApproach,
        to:arriving ? 0 : 1, duration:arriving ? 560 : 300, frame:0};
      function advance(now) {
        if (cameraLeg !== leg) return;
        const u = Math.max(0,Math.min(1,(now-leg.start)/leg.duration));
        // Ease both velocity and acceleration at the edges of the dock. A
        // reader taking over mid-move gets the short, front-loaded settle.
        const eased = leg.duration <= 100 ? 1-(1-u)**3 : u*u*u*(u*(6*u-15)+10);
        setMapApproach(leg.from+(leg.to-leg.from)*eased);
        if (u < 1) leg.frame = requestAnimationFrame(advance);
        else {
          cameraLeg = null;
          if (arriving) {
            delete stage.dataset.mapCamera;
            stage.style.removeProperty("--camera-detail-opacity");
          }
          resolve();
        }
      }
      leg.frame = requestAnimationFrame(advance);
    });
  }
  function takeCameraControl() {
    // Input already drives the normal scroll camera. Finish the independent
    // approach offset quickly without jumping away from the rail under it.
    if (!cameraLeg?.arriving || cameraLeg.duration <= 100) return;
    cameraLeg.from = mapApproach;
    cameraLeg.start = performance.now();
    cameraLeg.duration = 100;
  }
  window.atlasFlightCamera = {
    arrive() {return playCameraLeg(true);},
    leave() {return playCameraLeg(false);},
    closePanel() {if (dialog.open) closeSheet();},
    expandPanel() {
      if (!isReading() && !handoffLanding()) openSheet(journey);
    },
    reset:resetMapCamera,
    syncAddress
  };
  function selectBranch(next) {
    if (next === route) return;
    route = next;
    records = allRecords.filter(record => (record.dataset.route || "mca") === route);
    groups.forEach(el => { el.hidden = el.dataset.route !== route; });
    branchLinks.forEach(link => {
      if (link.dataset.select === route) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
    const branch = branchLinks.find(link => link.dataset.select === route);
    if (branch) $(".branch-name").textContent = branch.textContent;
    skip.href = "#" + records[0].id;
    pinLabels = records.map((record,i) => {
      const pin = document.createElement("span"), name = document.createElement("span");
      name.textContent = record.dataset.short;
      pin.append(String(i+1).padStart(2,"0"),name);
      return pin;
    });
    pinLayer.replaceChildren(...pinLabels);
    stopNav.style.setProperty("--station-count",String(records.length));
    if (itineraryLink) {
      const id = "itinerary-"+route;
      itineraryLink.href = "#"+id; itineraryLink.dataset.sheet = id;
      labelStopsMenu();
    }
    active = activeBeat = -1;
    stage.classList.toggle("is-rendered", Boolean(renderer && mountedRoute === route));
    requestRail();
  }
  function inset() {
    if (isReading()) return $(".topbar").offsetHeight + 10;
    const stacked = getComputedStyle(journey).display === "block";
    return stacked && getComputedStyle(flight).position === "sticky" ? flight.offsetHeight : 0;
  }
  function measure() {
    const origin = isReading() ? 0 : journey.getBoundingClientRect().top;
    const topInset = inset(), start = hostPosition() - origin - topInset;
    // Native fragment navigation can run after load. Align it with the same
    // unobscured notes area used by the stop controls.
    journey.style.setProperty("--rail-note-inset", topInset + "px");
    offsets = records.map(record => Math.max(0, record.getBoundingClientRect().top + start));
    beatOffsets = records.map(record => stopBeats.get(record).map(section => section.getBoundingClientRect().top + start));
    const height = isReading() ? innerHeight : journey.clientHeight;
    leadDistance = Math.min(85, Math.max(12, (height-topInset)*.16));
    // Leave just enough room to bring the final evidence section to the same
    // reading position as earlier sections, including on tall displays.
    const finalRecord = records.at(-1), verify = finalRecord && stopBeats.get(finalRecord).at(-1);
    if (verify) {
      const remaining = finalRecord.getBoundingClientRect().bottom - verify.getBoundingClientRect().top;
      const tail = Math.max(0, Math.ceil(height-topInset-remaining+3))+"px";
      if (notes.style.getPropertyValue("--flight-tail") !== tail) notes.style.setProperty("--flight-tail",tail);
    }
    maxScroll = (isReading() ? document.documentElement : journey).scrollHeight - height;
    measuredWidth = innerWidth;
  }
  function focusBeat(index, beat) {
    const record = records[index], section = stopBeats.get(record)[beat];
    if (!section || !brief) return;
    brief.textContent = section.dataset.cue;
    $(".beat-links").setAttribute("aria-label","Explore " + record.dataset.short);
    const old = journey.querySelector("[data-in-view]");
    if (old) old.removeAttribute("data-in-view");
    section.setAttribute("data-in-view","");
    stepButtons.forEach(button => {
      const offset = Number(button.dataset.step);
      const neighbor = records[index+offset];
      const direction = offset < 0 ? "Previous" : "Next";
      const label = neighbor
        ? direction + " event · " + neighbor.dataset.short + " · " + beatLinks[beat].textContent
        : direction + " event";
      button.disabled = !neighbor;
      button.title = label;
      button.setAttribute("aria-label",label);
    });
    beatLinks.forEach((link,i) => {
      const part = stopBeats.get(record)[i];
      link.href = "#" + part.id;
      if (i === beat) link.setAttribute("aria-current","location");
      else link.removeAttribute("aria-current");
    });
  }
  function update(snap = false) {
    if (!offsets.length) return;
    const y = hostPosition(), last = records.length-1;
    if (measuredWidth === innerWidth) measuredScroll = y;
    const atEnd = maxScroll > 0 && y >= maxScroll-2;
    const sight = y + leadDistance;
    let index = 0;
    while (index < last && sight >= offsets[index+1]) index++;
    if (atEnd) index = last;
    const anchors = beatOffsets[index];
    let beat = 0;
    while (beat < anchors.length-1 && sight >= anchors[beat+1]) beat++;
    if (atEnd) beat = Math.max(0,anchors.length-1);
    if (active !== index || activeBeat !== beat) focusBeat(index,beat);
    activeBeat = beat;
    if (active !== index) {
      active = index;
      skip.href = "#" + records[index].id;
      navLinks.forEach(link => {
        if (link.hash === "#" + records[index].id) link.setAttribute("aria-current","step");
        else link.removeAttribute("aria-current");
      });
      $(".stage-index").textContent = String(index+1).padStart(2,"0") + " / " + String(records.length).padStart(2,"0");
      pinLabels.forEach((pin,i) => {
        pin.classList.toggle("selected",i === index);
        pin.classList.toggle("next-pin",i === index+1);
      });
      if (eventName) eventName.textContent = records[index].dataset.short;
      if (stagePhase && records[index].dataset.phase) stagePhase.textContent = "Phase "+records[index].dataset.phaseNumber+" · "+records[index].dataset.phase;
      if (locationLabel) locationLabel.textContent = index === last ? "Final stop"
        : matchMedia("(pointer: coarse)").matches ? "Swipe up to fly" : "Scroll to " + records[index+1].dataset.short;
    }
    // Notes have measured positions so expanding policy detail changes the
    // available reading distance without assigning extra weight to that detail.
    let progress = index;
    if (index < last) {
      const from = beat === 0 ? offsets[index] : anchors[beat]-leadDistance;
      const to = beat+1 < anchors.length ? anchors[beat+1]-leadDistance : offsets[index+1]-leadDistance;
      const fraction = bounded((y-from)/Math.max(1,to-from),1);
      progress += (beat+fraction)/Math.max(1,anchors.length);
    }
    if (!isReading()) {
      stopNav.style.setProperty("--route-progress",String(progress/Math.max(1,last)));
    }
    target = motion.matches ? index : progress;
    if (!renderer || mountedRoute !== route || isReading()) return;
    if (snap || motion.matches) {
      camera = target; lastFrame = 0; renderer.setProgress(camera,true);
    }
  }
  function refresh() {
    if (handoffLanding()) return;
    // A rotated phone can reflow thousands of pixels of notes before the current
    // stop. Restore the analyst's place against the newly measured sections.
    const reflow = offsets.length && measuredWidth !== innerWidth;
    const mark = reflow && measuredScroll > 1 ? rememberPosition(measuredScroll) : null;
    measure();
    if (mark) restorePosition(mark);
    update(true);
  }
  function paint(now) {
    frame = 0;
    if (hasScrolled) { hasScrolled = false; update(); }
    if (!renderer || mountedRoute !== route || isReading() || camera === target) { lastFrame=0; return; }
    const dt = lastFrame ? Math.min(75,now-lastFrame) : 16;
    lastFrame = now;
    camera += (target-camera) * -Math.expm1(-dt/54);
    if (Math.abs(target-camera) < .0004) camera = target;
    renderer.setProgress(camera,true);
    if (camera !== target) frame = requestAnimationFrame(paint);
    else lastFrame = 0;
  }
  function onScroll() {
    hasScrolled = true;
    if (!frame) frame = requestAnimationFrame(paint);
  }
  function updateURL(url, replace = false) {
    try { history[replace ? "replaceState" : "pushState"](null,"",url); }
    catch { history.replaceState(null,"",url.hash || "#route-top"); }
  }
  function jump(node, {address=true, focus=true, smooth=false} = {}) {
    const record = node.closest(".stop-record");
    const sameRoute = (record.dataset.route || "mca") === route;
    if (dialog.open && sheet !== journey) closeSheet();
    selectBranch(record.dataset.route || "mca");
    measure();
    if (address && location.hash !== "#" + node.id) {
      const url = new URL(location.href); url.hash = node.id; updateURL(url);
    }
    const index = records.indexOf(record), beat = stopBeats.get(record).indexOf(node);
    const dest = beat < 0 ? offsets[index] : beatOffsets[index][beat];
    // Animate nearby moves. A direct lookup can span many screens of field notes.
    const travel = smooth && sameRoute && !motion.matches && !isReading()
      && Math.abs(dest-hostPosition()) < journey.clientHeight*1.75;
    scrollToPosition(Math.ceil(dest),travel);
    if (focus) (node === record ? record.querySelector("h2") : node).focus({preventScroll:true});
    if (!travel) update(true);
  }
  function readingBounds(index) {
    return [Math.max(0,offsets[index]-leadDistance),
      ...beatOffsets[index].slice(1).map(n => n-leadDistance),
      index+1 < records.length ? offsets[index+1]-leadDistance : maxScroll];
  }
  function rememberPosition(y = hostPosition()) {
    let index = 0;
    while (index+1 < offsets.length && offsets[index+1]-leadDistance <= y) index++;
    const bounds = readingBounds(index);
    let beat = 0;
    while (beat+2 < bounds.length && bounds[beat+1] <= y) beat++;
    const span = bounds[beat+1]-bounds[beat];
    const alignments = [offsets[index],...beatOffsets[index]];
    const aligned = alignments.findIndex(n => Math.abs(n-y) <= 2);
    return {record:records[index], beat, aligned, fraction:bounded((y-bounds[beat])/Math.max(1,span),1), y};
  }
  function restorePosition(mark) {
    const i = records.indexOf(mark.record);
    if (i < 0) return;
    const bounds = readingBounds(i), at = mark.beat;
    const alignments = [offsets[i],...beatOffsets[i]];
    scrollToPosition(mark.aligned >= 0 ? alignments[mark.aligned]
      : bounds[at]+mark.fraction*Math.max(0,bounds[at+1]-bounds[at]));
  }
  function openSheet(node) {
    if (!node || sheet === node) return;
    if (dialog.open) closeSheet();
    const expanded = node === journey;
    if (expanded) savedPosition = rememberPosition();
    if (node.matches(".itinerary")) {
      if (routeTools && !node.querySelector(".itinerary-tools")) {
        const shortcuts = routeTools.cloneNode(true);
        shortcuts.className = "itinerary-tools";
        node.querySelector("h2").after(shortcuts);
      }
      node.querySelectorAll(".schedule-event").forEach(link => {
        if (link.hash === "#"+records[Math.max(active,0)].id) link.setAttribute("aria-current","step");
        else link.removeAttribute("aria-current");
      });
    }
    sheet = node; sheetHome = node.parentNode; sheetNext = node.nextSibling;
    dialog.classList.toggle("scene-dialog", expanded);
    dialog.querySelector(".dialog-body").append(node);
    dialog.setAttribute("aria-label", expanded ? "Expanded pathway flight and notes" : node.querySelector("h2").textContent);
    dialog.showModal();
    stage.querySelector(".expand").setAttribute("aria-expanded",String(expanded));
    if (expanded) {
      measure(); restorePosition(savedPosition); update(true);
      expandedStart = hostPosition();
      journey.focus({preventScroll:true});
    }
  }
  function restoreSheet(mark) {
    if (!sheet) return;
    const wasExpanded = sheet === journey;
    sheetHome.insertBefore(sheet, sheetNext); sheet = null;
    dialog.classList.remove("scene-dialog");
    stage.querySelector(".expand").setAttribute("aria-expanded","false");
    if (wasExpanded) {
      measure();
      if (mark) restorePosition(mark);
      else scrollToPosition(savedPosition.y);
      stage.querySelector(".expand").focus({preventScroll:true});
    }
    refresh();
  }
  function closeSheet() {
    const changed = sheet === journey && Math.abs(hostPosition()-expandedStart) > 1;
    const mark = changed ? rememberPosition() : null;
    dialog.close(); restoreSheet(mark);
  }
  function syncAddress() {
    if (dialog.open) closeSheet();
    const node = document.getElementById(location.hash.slice(1));
    const landing = handoffLanding();
    if (landing) document.body.dataset.handoffBranch=landing.dataset.handoffLanding;
    else delete document.body.dataset.handoffBranch;
    // A local file can preserve the selected view even when the browser
    // only permits updating its fragment and refuses a new query string.
    const nextAddressView = new URL(location.href).searchParams.get("view");
    if (nextAddressView !== addressView) userView = addressView = nextAddressView;
    applyMode();
    if (landing) {
      selectBranch(landing.dataset.receivingRoute || initialRoute);
      skip.href="#"+landing.id;
      skip.textContent="Skip to receiving brief";
      if (node.matches("[data-handoff-work]")) {
        node.scrollIntoView({block:"start"});
        node.focus({preventScroll:true});
      } else if (document.activeElement === landing || !landing.contains(document.activeElement)) {
        (isReading() ? window : landing).scrollTo({top:0,behavior:"instant"});
        landing.querySelector("[data-handoff-title]")?.focus({preventScroll:true});
      }
      return;
    }
    skip.textContent=defaultSkipLabel;
    if (records.length) skip.href="#"+records[Math.max(active,0)].id;
    if (node?.matches("a[data-transfer-branch][id],[data-source-workpaper]")) {
      const record = node.closest(".stop-record");
      if (record) {
        jump(record,{address:false,focus:false});
        const origin = isReading() ? 0 : journey.getBoundingClientRect().top;
        scrollToPosition(Math.ceil(hostPosition()+node.getBoundingClientRect().top-origin-inset()-20));
        update(true);
        node.focus({preventScroll:true});
        return;
      }
    }
    const stopTarget = node?.closest("[data-beat],.stop-record");
    if (stopTarget) jump(stopTarget,{address:false,focus:false});
    else {
      selectBranch(node?.dataset.itineraryFor || initialRoute);
      scrollToPosition(0); refresh();
      if (node?.matches(".sheet-content")) openSheet(node);
    }
  }
  function switchMode(next, replace) {
    if (handoffLanding()) {
      userView = next;
      applyMode();
      if (replace) {
        const url = new URL(location.href);
        url.searchParams.set("view",userView);
        updateURL(url,true);
      }
      return;
    }
    const record = records[Math.max(active,0)], atStart = hostPosition() < 8;
    const subject = activeBeat > 0 ? stopBeats.get(record)[activeBeat] : record;
    userView = next; applyMode();
    if (replace) {
      const url = new URL(location.href);
      url.searchParams.set("view",userView);
      if (!atStart || route !== initialRoute || location.hash) url.hash = subject.id;
      updateURL(url,true);
    }
    if (atStart) { scrollToPosition(0); refresh(); }
    else jump(subject,{address:false,focus:false});
  }
  async function copyStop(button) {
    const url = new URL(location.href);
    url.hash = button.closest("article").id;
    try {
      if (!navigator.clipboard) throw Error("unavailable");
      await navigator.clipboard.writeText(url.href);
    } catch {
      const input = document.createElement("input");
      input.value = url.href;
      input.setAttribute("aria-label","Link to this stop");
      input.style.cssText = "position:fixed;left:12px;bottom:12px;width:min(90vw,42rem);z-index:10";
      document.body.append(input); input.select();
      const copied = document.execCommand("copy");
      if (!copied) {
        document.getElementById("notice").textContent = "Stop link selected. Copy it to share.";
        input.addEventListener("blur", () => input.remove(), {once:true}); return;
      }
      input.remove(); button.focus({preventScroll:true});
    }
    button.querySelector("img").src = "icons/check.svg";
    document.getElementById("notice").textContent = "Stop link copied.";
    setTimeout(() => { button.querySelector("img").src = "icons/copy.svg";document.getElementById("notice").textContent = ""; },1700);
  }
  document.addEventListener("click", event => {
    const control = event.target.closest("a,button");
    if (!control || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (control===skip && handoffLanding()) {
      event.preventDefault();
      const panel = handoffLanding();
      (isReading() ? window : panel).scrollTo({top:0,behavior:"instant"});
      panel.querySelector("[data-handoff-title]")?.focus({preventScroll:true});
      return;
    }
    const briefPanel = control.closest("[data-handoff-landing]");
    if (briefPanel && control.matches("a[href]") && (!control.target || control.target === "_self") && !control.hasAttribute("download")) {
      const target = control.getAttribute("href").startsWith("#") && document.getElementById(control.hash.slice(1));
      if (target && target.matches("[data-handoff-work]")) {
        event.preventDefault();
        target.scrollIntoView({block:"start"});
        target.focus({preventScroll:true});
        return;
      }
      rememberBrief(briefPanel,control);
      if (target && target.matches(".stop-record")) {
        event.preventDefault();
        updateURL(new URL(control.href));
        syncAddress();
        target.querySelector("h2")?.focus({preventScroll:true});
        return;
      }
    }
    if (control.matches("[data-step]")) {
      const nextIndex = active+Number(control.dataset.step);
      const neighbor = records[nextIndex];
      if (neighbor) {
        const section = stopBeats.get(neighbor)[Math.max(0,activeBeat)];
        jump(section,{focus:nextIndex === 0 || nextIndex === records.length-1});
      }
    } else if (control.matches("[data-stop],[data-select],[data-beat-link],[data-beat-jump],.skip")) {
      const record = document.getElementById(control.hash.slice(1));
      if (record) {
        event.preventDefault();
        jump(record,{focus:!control.matches("[data-select]"),smooth:control.matches("[data-stop],[data-beat-link],[data-beat-jump]")});
        if (control.matches("[data-select]")) $("#notice").textContent = control.textContent + " selected. " + records.length + " stops.";
      }
    } else if (control.matches("[data-sheet]") && dialog.showModal) {
      event.preventDefault(); openSheet(document.getElementById(control.dataset.sheet));
    } else if (control.matches("[href='#route-top']")) {
      event.preventDefault(); jump(records[0],{focus:false}); scrollToPosition(0);
    } else if (control === mode) switchMode(isReading() ? "flight" : "read",true);
    else if (control.matches(".expand")) openSheet(journey);
    else if (control.matches(".close-dialog")) closeSheet();
    else if (control.matches(".copy-stop")) copyStop(control);
  });
  dialog.addEventListener("cancel",event => { event.preventDefault(); closeSheet(); });
  dialog.addEventListener("close",() => { if (!dialog.open) restoreSheet(); });
  dialog.addEventListener("click",event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) closeSheet();
  });
  document.documentElement.classList.add("enhanced");
  history.scrollRestoration = "manual";
  // Disable native document scrolling before resolving a deep link to its internal position.
  syncAddress();
  window.addEventListener("hashchange",syncAddress);
  window.addEventListener("popstate",syncAddress);
  window.addEventListener("popstate",restoreBrief);
  window.addEventListener("pageshow",event => {
    if (event.persisted || performance.getEntriesByType("navigation")[0]?.type === "back_forward") restoreBrief();
  });
  journey.addEventListener("scroll",onScroll,{passive:true});
  window.addEventListener("scroll",onScroll,{passive:true});
  window.addEventListener("resize",refresh,{passive:true});
  phone.addEventListener("change",() => {labelStopsMenu(); labelMode();});
  window.addEventListener("load",() => {
    if (enteredFromMap && !location.hash) refresh();
    else syncAddress();
  },{once:true});
  for (const type of ["wheel","touchstart","pointerdown","keydown"]) {
    window.addEventListener(type,takeCameraControl,{passive:true,capture:true});
  }
  document.addEventListener("visibilitychange",() => {if (document.hidden) resetMapCamera();});
  // Opening a workpaper can resize both the record and the journey. Measure once
  // after the observer delivers those changes, before painting the next frame.
  let resizeFrame = 0;
  const observer = new ResizeObserver(() => {
    if (resizeFrame) return;
    resizeFrame = requestAnimationFrame(() => { resizeFrame = 0; refresh(); });
  });
  [journey, flight, ...allRecords].forEach(element => observer.observe(element));
  motion.addEventListener("change",() => {resetMapCamera();switchMode(userView,false);});
})();
