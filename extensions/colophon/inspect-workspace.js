/* View-only camera: document geometry stays independent of pan and zoom. */
window.InspectCanvas = (() => {
  const views = new Map();
  let space = false, drag = null, scroll = null, initial = null;
  let keyboardFocus = false;
  const viewport = () => $("#inspect-viewport");
  const content = () => $("#inspect-viewport .page-content");
  const camera = () => views.get(state.page);
  const editable = (target) => target?.closest?.("input, textarea, select, [contenteditable], [role=menu], #component-tools-menu");
  const gutter = () => parseFloat(getComputedStyle(document.body).getPropertyValue("--space-5")) || 24;
  const active = () => state.inspectMode && !!viewport() && !!camera();
  const hand = () => window.InspectWorkspace?.tool() === "hand";
  const panning = () => active() && (hand() || space || !!drag);

  function apply() {
    if (!active()) return;
    const view = camera();
    Object.assign(content().style, {
      width: `${view.width}px`,
      transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`,
    });
    const select = $("#inspect-zoom");
    const value = String(view.zoom);
    select.querySelector("[data-custom-zoom]")?.remove();
    if (![...select.options].some((option) => option.value === value)) {
      select.append(el("option", { value, "data-custom-zoom": "" }, `${Math.round(view.zoom * 100)}%`));
    }
    select.value = value;
    $("#canvas-zoom-out").disabled = view.zoom <= .1;
    $("#canvas-zoom-in").disabled = view.zoom >= 4;
    document.body.classList.toggle("canvas-hand", hand() || space);
    document.body.classList.toggle("canvas-panning", !!drag);
    window.InspectWorkspace?.refreshBounds();
  }

  function zoomTo(value, point) {
    if (!active() || !Number.isFinite(value)) return;
    endPan(true);
    window.InspectWorkspace?.cancel({ preserveTool: true });
    cancelFreeformDrag();
    const view = camera(), rect = viewport().getBoundingClientRect();
    const anchor = point || { x: rect.width / 2, y: rect.height / 2 };
    const zoom = Math.max(.1, Math.min(4, value));
    const ratio = zoom / view.zoom;
    view.x = anchor.x - (anchor.x - view.x) * ratio;
    view.y = anchor.y - (anchor.y - view.y) * ratio;
    view.zoom = zoom;
    apply();
  }

  function fit() {
    if (!active()) return;
    endPan(true);
    window.InspectWorkspace?.cancel({ preserveTool: true });
    cancelFreeformDrag();
    const rect = viewport().getBoundingClientRect(), view = camera(), gap = gutter();
    const tools = $("#creation-toolbar").getBoundingClientRect().height + gap * 2;
    const page = content(), origin = page.getBoundingClientRect();
    const bounds = { left: 0, top: 0, right: Math.max(page.offsetWidth, page.scrollWidth), bottom: Math.max(page.offsetHeight, page.scrollHeight) };
    for (const element of page.querySelectorAll("[data-ds-node-path]")) {
      if (!element.getClientRects().length) continue;
      const box = element.getBoundingClientRect();
      bounds.left = Math.min(bounds.left, (box.left - origin.left) / view.zoom);
      bounds.top = Math.min(bounds.top, (box.top - origin.top) / view.zoom);
      bounds.right = Math.max(bounds.right, (box.right - origin.left) / view.zoom);
      bounds.bottom = Math.max(bounds.bottom, (box.bottom - origin.top) / view.zoom);
    }
    const width = Math.max(1, bounds.right - bounds.left), height = Math.max(1, bounds.bottom - bounds.top);
    view.zoom = Math.max(.1, Math.min(1, (rect.width - gap * 2) / width, (rect.height - gap - tools) / height));
    view.x = (rect.width - width * view.zoom) / 2 - bounds.left * view.zoom;
    view.y = gap - bounds.top * view.zoom;
    apply();
    window.InspectWorkspace?.announce(`Page fitted at ${Math.round(view.zoom * 100)} percent.`);
  }

  function endPan(cancelled = false) {
    const gesture = drag;
    if (!gesture) return;
    drag = null;
    if (cancelled) Object.assign(gesture.view, { x: gesture.x, y: gesture.y });
    if (gesture.element.hasPointerCapture(gesture.pointerId)) gesture.element.releasePointerCapture(gesture.pointerId);
    state.suppressInspectClickUntil = Date.now() + 500;
    apply();
  }

  function resetGesture() {
    endPan(true);
    space = false;
    apply();
  }

  function refresh() {
    $("#canvas-navigation").hidden = !state.inspectMode;
    if (!state.inspectMode) {
      document.body.classList.remove("canvas-hand", "canvas-panning");
      return;
    }
    if (!viewport()) return;
    if (!camera()) {
      const gap = gutter();
      const width = initial?.width || Math.min(1160, Math.max(320, innerWidth - 208 - gap * 2));
      views.set(state.page, { width, zoom: 1, x: gap, y: initial?.y ?? gap });
      initial = null;
    }
    apply();
  }

  function reveal(element, { keyboard = false } = {}) {
    if (!active() || !content().contains(element)) return;
    const rect = element.getBoundingClientRect(), port = viewport().getBoundingClientRect();
    const gap = gutter(), view = camera();
    const top = port.top + gap;
    const bottom = $("#creation-toolbar-position").hidden ? port.bottom - gap
      : $("#creation-toolbar").getBoundingClientRect().top - gap;
    const offset = (start, end, min, max) => {
      if (end - start > max - min) return !keyboard || end <= min || start >= max ? min - start : 0;
      return start < min ? min - start : end > max ? max - end : 0;
    };
    view.x += offset(rect.left, rect.right, port.left + gap, port.right - gap);
    view.y += offset(rect.top, rect.bottom, top, bottom);
    apply();
  }

  window.addEventListener("DOMContentLoaded", () => {
    $("#canvas-zoom-in").addEventListener("click", () => zoomTo(camera().zoom * 1.25));
    $("#canvas-zoom-out").addEventListener("click", () => zoomTo(camera().zoom / 1.25));
    $("#canvas-fit-btn").addEventListener("click", fit);
    window.addEventListener("pointerdown", (event) => {
      keyboardFocus = false;
      if (!active() || !event.target.closest?.("#inspect-viewport, #inspect-overlays")) return;
      const background = event.target === viewport();
      if (event.button !== 1 && !(event.button === 0 && (hand() || space || background))) return;
      if (drag || window.InspectWorkspace?.busy() || state.freeformDrag) return;
      event.preventDefault(); event.stopImmediatePropagation();
      const view = camera(), element = viewport();
      element.focus({ preventScroll: true });
      drag = { pointerId: event.pointerId, element, view, startX: event.clientX, startY: event.clientY, x: view.x, y: view.y };
      element.setPointerCapture(event.pointerId);
      apply();
    }, true);
    window.addEventListener("pointermove", (event) => {
      if (!drag || drag.pointerId !== event.pointerId) return;
      event.preventDefault(); event.stopImmediatePropagation();
      Object.assign(camera(), { x: drag.x + event.clientX - drag.startX, y: drag.y + event.clientY - drag.startY });
      apply();
    }, true);
    window.addEventListener("pointerup", (event) => {
      if (drag?.pointerId !== event.pointerId) return;
      event.preventDefault(); event.stopImmediatePropagation(); endPan();
    }, true);
    window.addEventListener("pointercancel", (event) => { if (drag?.pointerId === event.pointerId) endPan(true); }, true);
    document.addEventListener("lostpointercapture", (event) => { if (drag?.pointerId === event.pointerId) endPan(true); }, true);
    document.addEventListener("wheel", (event) => {
      if (!active() || !event.target.closest?.("#inspect-viewport")) return;
      event.preventDefault();
      if (drag || window.InspectWorkspace?.busy() || state.freeformDrag) return;
      const rect = viewport().getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      if (event.ctrlKey || event.metaKey) {
        zoomTo(camera().zoom * Math.exp(-event.deltaY * unit * .002), { x: event.clientX - rect.left, y: event.clientY - rect.top });
      } else {
        camera().x -= (event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX) * unit;
        if (!event.shiftKey || event.deltaX) camera().y -= event.deltaY * unit;
        apply();
      }
    }, { passive: false });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Tab") keyboardFocus = true;
      if (!active() || editable(event.target)) return;
      if (event.key === "Escape" && (drag || hand() || space)) {
        event.preventDefault(); event.stopImmediatePropagation();
        resetGesture(); window.InspectWorkspace.setTool("move"); return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || drag || window.InspectWorkspace?.busy() || state.freeformDrag) return;
      const onCanvas = event.target === document.body || event.target.closest?.("#inspect-viewport");
      if (!onCanvas) return;
      if (event.code === "Space" && (!event.target.closest?.("button, a") || event.target.closest?.("[data-ds-node-path]"))) {
        event.preventDefault(); space = true; apply();
      } else if (["h", "v"].includes(event.key.toLowerCase())) {
        event.preventDefault(); event.stopImmediatePropagation();
        window.InspectWorkspace.setTool(event.key.toLowerCase() === "h" ? "hand" : "move");
      } else if (["+", "=", "-"].includes(event.key)) {
        event.preventDefault(); zoomTo(camera().zoom * (event.key === "-" ? .8 : 1.25));
      } else if (event.shiftKey && (event.code === "Digit1" || event.key === "1")) {
        event.preventDefault(); fit();
      } else if (event.shiftKey && (event.code === "Digit0" || event.key === "0")) {
        event.preventDefault(); zoomTo(1);
      } else if (event.target === viewport() && ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
        event.preventDefault();
        const distance = gutter() * (event.shiftKey ? 4 : 1);
        camera().x += event.key === "ArrowLeft" ? distance : event.key === "ArrowRight" ? -distance : 0;
        camera().y += event.key === "ArrowUp" ? distance : event.key === "ArrowDown" ? -distance : 0;
        apply();
      }
    }, true);
    document.addEventListener("keyup", (event) => { if (event.code === "Space") { space = false; apply(); } });
    document.addEventListener("focusin", (event) => { if (active() && keyboardFocus) reveal(event.target, { keyboard: true }); });
    window.addEventListener("blur", resetGesture);
    document.addEventListener("visibilitychange", () => { if (document.hidden) resetGesture(); });
    window.addEventListener("resize", apply);
    new ResizeObserver(apply).observe($(".topbar"));
  });

  return {
    refresh, zoomTo, reveal, panning, cancel: resetGesture,
    gesturing: () => !!drag || space,
    toolChanged: apply,
    enter(enabled) {
      resetGesture();
      if (enabled) {
        const rect = $("#app .page-content")?.getBoundingClientRect();
        scroll = { x: window.scrollX, y: window.scrollY, page: state.page };
        initial = rect ? { width: rect.width, y: Math.min(gutter(), rect.top - $(".topbar").getBoundingClientRect().bottom) } : null;
        views.clear();
      }
    },
    restoreScroll(enabled) {
      if (enabled) window.scrollTo(0, 0);
      else if (scroll?.page === state.page) window.scrollTo(scroll.x, scroll.y);
    },
  };
})();

/* Component document adapter for the shared editor workspace. */
window.InspectWorkspace = window.EditorWorkspace.create({
  schema: "component",
  navigationEnabled: () => state.inspectMode,
  enabled: () => {
    if (!state.inspectMode || ["brand", "configuration"].includes(state.page)) return false;
    const names = (Array.isArray(state.tokens.pages) ? state.tokens.pages : []).find((page) => page.id === state.page)?.components;
    return state.componentsDoc?.components?.some((component) => names === undefined || (Array.isArray(names) && names.includes(component.name)));
  },
  doc: () => state.componentsDoc,
  tokens: () => state.tokens,
  selection: () => selectedComponentNode() ? state.selection.path : null,
  locate: (path) => findRenderedComponent(path, state.selection?.instanceKey),
  selectParent: selectComponentParent,
  matchesDefinition: (element, path) => element.dataset?.dsDefinitionPath === pathKey(path),
  select: (path) => selectDesignPath("components.jsonc", path, componentLayerLabel(valueAtPath(state.componentsDoc, path)).detail),
  value: valueAtPath,
  nodeSelector: "[data-ds-node-path]",
  nodePath: renderedNodePath,
  preview: () => $("#app"),
  viewport: () => $("#inspect-viewport") || $("#app"),
  zoomChanged: (zoom) => window.InspectCanvas.zoomTo(zoom),
  names: availableComponentNames,
  label: (node) => componentLayerLabel(node).detail,
  layout: (node) => node?.layout?.mode,
  canContain: (node) => window.DSComp.canContainComponentChildren(node) && !(typeof node.children === "string"
    || (Array.isArray(node.children) && node.children.length && node.children.every((child) => typeof child === "string"))),
  prepare: (doc, { kind, geometry = false } = {}) => {
    if ((geometry || ["frame", "rectangle", "ellipse", "line", "arrow"].includes(kind)) && Number(doc.meta?.version || 0) < 3) {
      throw new Error("Geometry editing requires components.jsonc v3. Upgrade the document explicitly before creating or resizing fixed geometry.");
    }
  },
  destination: (...args) => window.DSComp.componentDropDestination(...args),
  insert: (...args) => window.DSComp.insertComponentNode(...args),
  move: (...args) => window.DSComp.moveComponentNode(...args),
  validate: (doc) => {
    const validation = window.DSComp.validateComponentsDoc(doc, { tokens: state.tokens });
    if (!validation.ok) throw new Error(validation.errors.join(" "));
  },
  commit: commitComponentMutation,
  beforeGesture: commitComponentPropertyEdit,
  dragPath: () => state.dragPath,
  setDragPath: (path) => { state.dragPath = path; },
  moving: () => !!state.freeformDrag || window.InspectCanvas.gesturing(),
  cancelMove: cancelFreeformDrag,
  clearTreeDrop: clearDropClasses,
  suppressClick: () => { state.suppressInspectClickUntil = Date.now() + 500; },
  report: (error) => { $("#inspect-error").textContent = error.message; },
  focusText: () => {
    const input = $('[aria-label="Text content"]');
    input?.focus(); input?.select();
  },
  refresh: () => window.InspectCanvas.refresh(),
  toolChanged: () => window.InspectCanvas.toolChanged(),
});
