// Shared by the headless suite and an interactive browser when diagnosing failures.
export async function propertyPickerBehavior(slot) {
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const tick = () => new Promise((resolve) => setTimeout(resolve, 30));
  const key = (node, value) => node.dispatchEvent(new KeyboardEvent("keydown", {
    key: value, bubbles: true, cancelable: true,
  }));
  const headings = [...slot.querySelectorAll(".property-section-title")].map((node) => node.textContent);
  const ordered = ["Position", "Layout", "Appearance", "Typography", "Fill", "Stroke", "Effects"].filter((title) => headings.includes(title));
  check(JSON.stringify(headings.filter((title) => ordered.includes(title))) === JSON.stringify(ordered), "properties follow the Figma section order");
  const sectionFor = (label) => slot.querySelector(`[aria-label="${label}"]`)?.closest(".property-section").querySelector("h3").textContent;
  for (const [label, title] of [["Width", "Layout"], ["Margin All", "Layout"], ["Text style", "Typography"],
    ["Text color", "Typography"], ["Background", "Fill"], ["Border thickness (px)", "Stroke"], ["Shadow", "Effects"]]) {
    check(sectionFor(label) === title, `${label} belongs in ${title}`);
  }
  check(!slot.querySelector(".property-help"), "inspector has no explanatory paragraphs");
  const widthInput = slot.querySelector('[aria-label="Width"]');
  const ink = getComputedStyle(slot).color;
  check(ink === "rgb(0, 0, 0)", "default inspector chrome stays black instead of inheriting preview colors");
  const subtitle = slot.querySelector(".property-section-title");
  const muted = getComputedStyle(subtitle).color;
  const alignment = slot.querySelector(".layout-icon-group");
  const border = alignment ? getComputedStyle(alignment).borderTopColor
    : getComputedStyle(subtitle.closest(".property-section")).borderBottomColor;
  check(muted !== ink && getComputedStyle(widthInput).borderTopColor === border, "property borders match the lighter Align and Justify outlines");
  check(getComputedStyle(widthInput).color === ink, "property values retain neutral ink");
  check(getComputedStyle(slot.querySelector(".property-field > label")).color === muted, "field labels use muted gray");
  check(widthInput.getBoundingClientRect().height <= 28, "compact field height");
  for (const label of ["Text style", "Font family"]) {
    const select = slot.querySelector(`select[aria-label="${label}"]`);
    check(select, `${label} uses a native selector`);
    select.focus({ preventScroll: true });
    check(getComputedStyle(select).borderTopColor === border && getComputedStyle(select).outlineColor === muted,
      `${label} matches alignment borders and retains visible gray focus`);
  }
  const fixture = document.createElement("div");
  slot.prepend(fixture);
  const scale = Array.from({ length: 40 }, (_, index) => ({ name: `option-${index}`, size: "16px", value: `${index * 4}px` }));
  const controls = window.PropertyControls.create({ tokens: {
    typography: { scale }, colors: scale.map((token) => ({ name: token.name, value: "#1c1a17" })),
    spacing: { scale },
  } });
  let selected = null;
  const choose = (value) => { selected = value; };
  const style = controls.choicePicker("Test choices", "", [
    { value: "", label: "Inherit / class" }, ...scale.map((token) => ({ value: token.name, label: token.name })),
  ], choose);
  const color = controls.colorPicker("Test color", "", choose);
  const spacing = controls.spacingCombo("Test spacing", "", choose);
  fixture.append(style, color, spacing);
  const pointer = (node) => node.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
  try {
    for (const field of [style, color, spacing]) {
      const details = field.querySelector("details");
      const trigger = field.querySelector("summary, input");
      const menu = field.querySelector(".property-picker-menu, .color-palette, .spacing-option-menu");
      const isOpen = () => details ? details.open : menu.classList.contains("is-open");
      trigger.scrollIntoView({ block: "center" });
      await tick();
      trigger.focus({ preventScroll: true });
      trigger.click();
      await tick();
      check(isOpen(), "picker opens");
      if (details) {
        check(getComputedStyle(details).borderTopColor === border && getComputedStyle(trigger).outlineColor === muted,
          "open dropdown borders match alignment controls and focus stays gray");
      }
      check(getComputedStyle(menu).borderTopColor === border, "flyout border matches alignment controls");
      menu.style.maxHeight = "80px";
      check(menu.scrollHeight > menu.clientHeight, "fixture has scrollable options");
      pointer(menu);
      menu.scrollTop = menu.scrollHeight;
      menu.dispatchEvent(new Event("scroll"));
      await tick();
      check(isOpen() && menu.scrollTop > 0,
        `internal scrolling and scrollbar interaction keep picker open: ${trigger.getAttribute("aria-label")}, open=${isOpen()}, scroll=${menu.scrollTop}`);
      document.querySelector("#app, .stage").dispatchEvent(new Event("scroll"));
      check(isOpen(), "unrelated preview scrolling does not dismiss a property picker");
      const last = menu.querySelectorAll("button");
      last[last.length - 1].focus({ preventScroll: true });
      await tick();
      check(isOpen(), "option focus keeps picker open");
      key(document.activeElement, "Escape");
      await tick();
      check(!isOpen() && document.activeElement === trigger, "Escape closes and restores trigger focus");
      if (details) {
        key(trigger, "ArrowDown");
        await tick();
        key(document.activeElement, "End");
        await tick();
        check(isOpen() && menu.contains(document.activeElement) && menu.scrollTop > 0,
          `keyboard can reach offscreen options: ${trigger.getAttribute("aria-label")}, open=${isOpen()}, active=${document.activeElement?.outerHTML}, scroll=${menu.scrollTop}`);
        check(document.activeElement.getBoundingClientRect().bottom <= menu.getBoundingClientRect().bottom + 1, "focused option is visible");
        key(document.activeElement, "Escape");
      }
      trigger.click();
      await tick();
      selected = null;
      menu.querySelectorAll("button")[1].click();
      await tick();
      check(selected !== null && !isOpen(), "option selection applies and closes");
      trigger.click();
      await tick();
      slot.dispatchEvent(new Event("scroll"));
      check(!isOpen(), "surrounding inspector scroll dismisses picker");
      trigger.click();
      await tick();
      pointer(slot);
      check(!isOpen(), "outside pointer dismisses picker");
      if (details) {
        trigger.click();
        await tick();
        slot.querySelector('input[aria-label="Stable ID"]').focus({ preventScroll: true });
        await tick();
        check(!isOpen(), "leaving the disclosure with keyboard focus dismisses it");
      }
    }
  } finally {
    fixture.remove();
  }
}

async function inspectCanvasNavigationBehavior() {
  const q = (selector) => document.querySelector(selector);
  const check = (value, message) => { if (!value) throw new Error(`Canvas navigation: ${message}`); };
  const near = (a, b, message) => check(Math.abs(a - b) < 1, `${message}: ${a} != ${b}`);
  const savedPages = state.tokens.pages;
  const original = JSON.stringify(state.componentsDoc), history = state.componentPast.length;
  const dirty = state.dirty, componentsDirty = state.componentsDirty;
  try {
    await setInspectMode(true);
    check(state.page === "brand" && q("#brand-name") && !q(".preview"), "Brand never jumps to the component gallery");
    check(!q("#component-layers").hidden && q("#component-layer-tree") && !q("#inspect-json"),
      "Layers remains available while JSON is absent");
    check(!q("#creation-toolbar-position").hidden && q('[data-tool="frame"]').disabled &&
      q('[data-tool="frame"]').getBoundingClientRect().width > 0,
      "foundation pages keep the full toolbar with unavailable creation tools disabled, not hidden");
    q("#move-menu-btn").click();
    q('[data-move="hand"]').click();
    check(InspectWorkspace.tool() === "hand" && InspectCanvas.panning(), "Hand also works on Brand");
    q("#canvas-fit-btn").click();
    check(InspectWorkspace.tool() === "hand", "Fit preserves Hand on foundation pages");
    await setInspectMode(false);
    state.tokens.pages = [
      { id: "components", components: ["Badge"] },
      { id: "canvas-test", name: "Canvas test", components: ["InspectFixture", "Button"], sections: ["colors"] },
      { id: "empty-test", name: "Empty test", components: [] },
    ];
    await selectPage("canvas-test");
    const width = q(".page-content").getBoundingClientRect().width;
    await setInspectMode(true);
    const navigation = q("#canvas-navigation"), inspect = q("#inspect-btn");
    check(navigation.closest(".topbar") && navigation.nextElementSibling === inspect,
      "zoom and Fit sit immediately before Inspect in the top bar");
    const navigationBounds = navigation.getBoundingClientRect(), inspectBounds = inspect.getBoundingClientRect();
    check(navigationBounds.right <= inspectBounds.left && Math.abs(navigationBounds.top + navigationBounds.height / 2 - inspectBounds.top - inspectBounds.height / 2) < 1,
      "zoom and Fit remain on the same row to the left of Inspect at every viewport size");
    check(navigationBounds.bottom <= q("#inspect-viewport").getBoundingClientRect().top,
      "navigation controls do not float over the artboards");
    const undo = q("#layers-undo-btn"), redo = q("#layers-redo-btn"), zoomOut = q("#canvas-zoom-out");
    check(undo.parentElement === navigation && redo.parentElement === navigation &&
      undo.nextElementSibling === redo && redo.nextElementSibling === zoomOut,
      "Undo and Redo precede the zoom controls, not the Layers heading");
    check(undo.getBoundingClientRect().right <= redo.getBoundingClientRect().left &&
      redo.getBoundingClientRect().right <= zoomOut.getBoundingClientRect().left, "history controls stay left of zoom on narrow and wide toolbars");
    check(undo.disabled && redo.disabled, "empty history keeps both buttons disabled");
    for (const button of [undo, redo]) {
      for (const property of ["height", "borderTopStyle", "borderTopWidth", "borderTopColor", "borderRadius", "backgroundColor"]) {
        check(getComputedStyle(button)[property] === getComputedStyle(zoomOut)[property],
          `history buttons share zoom's ${property}`);
      }
    }
    const zoomCaret = q("#inspect-zoom").parentElement.querySelector(".property-picker-chevron");
    check(zoomCaret && getComputedStyle(q("#inspect-zoom")).appearance === "none", "Zoom uses the shared caret instead of its native arrow");
    for (const selector of ["#inspect-pages > summary", "#layers-toggle-btn", "#move-menu-btn", "#shape-menu-btn", "#export-menu-btn"]) {
      const caret = q(`${selector} .property-picker-chevron`);
      check(caret && caret.getAttribute("aria-hidden") === "true", `${selector} reuses the decorative zoom caret`);
      for (const property of ["width", "height", "borderRightWidth", "borderBottomWidth", "transform"]) {
        check(getComputedStyle(caret, "::before")[property] === getComputedStyle(zoomCaret, "::before")[property],
          `${selector} matches zoom caret ${property}`);
      }
    }
    const pagesHeading = q("#inspect-pages > summary");
    const pagesCaret = q("#inspect-pages .property-picker-chevron");
    check(pagesCaret.getBoundingClientRect().left > pagesHeading.querySelector("strong").getBoundingClientRect().right &&
      pagesCaret.getBoundingClientRect().right <= pagesHeading.getBoundingClientRect().right &&
      getComputedStyle(pagesHeading).listStyleType === "none", "Pages has one right-aligned caret, without the native leading triangle");
    const layersHeading = q("#layers-toggle-btn");
    for (const label of [q("#inspect-pages summary strong"), q("#inspect-title")]) {
      for (const property of ["fontFamily", "fontSize", "fontWeight", "lineHeight"]) {
        check(getComputedStyle(label)[property] === getComputedStyle(layersHeading.querySelector("strong"))[property],
          `Pages and selected-component headings match Layers ${property}`);
      }
    }
    for (const heading of [pagesHeading, q(".design-inspector-head")]) {
      check(getComputedStyle(heading).borderBottomStyle === "solid" &&
        getComputedStyle(heading).borderBottomWidth === getComputedStyle(layersHeading).borderBottomWidth &&
        getComputedStyle(heading).borderBottomColor === getComputedStyle(layersHeading).borderBottomColor,
        "Pages and the selected-component heading share the Layers divider");
    }
    check(!q("#select-parent-btn") && !q("#design-inspector .inspect-view-controls"), "Colophon omits the Parent button and its empty row");
    check(!q("#canvas-pan-btn"), "the floating text Hand button is removed");
    check(state.page === "canvas-test" && q('[data-foundation-section="colors"]'), "custom page and foundations stay visible");
    check([...document.querySelectorAll(".preview .cname")].map((node) => node.textContent).join("|") === "InspectFixture|Button", "page order and filtering are unchanged");
    check([...document.querySelectorAll(".component-layer-name")].map((node) => node.textContent).join("|") === "InspectFixture|Button",
      "Layers follows only the current page's ordered previews");
    const layersBounds = q("#component-layers").getBoundingClientRect();
    check(layersBounds.left === 0 && layersBounds.right <= q("#inspect-viewport").getBoundingClientRect().left,
      "Layers stays to the left of the canvas");
    q("#inspect-pages").open = false;
    check(getComputedStyle(pagesCaret).rotate === "-90deg", "collapsed Pages points its caret right");
    check(q("#component-layer-tree").getBoundingClientRect().height > 0, "Layers remains visible when Pages collapses");
    q("#inspect-pages").open = true;
    check(getComputedStyle(pagesCaret).rotate === "none", "expanded Pages restores the downward caret");
    near(q(".page-content").getBoundingClientRect().width, width, "entry preserves the page layout width");
    check([...document.querySelectorAll(".src")].every((node) => getComputedStyle(node).display === "none"), "definitions are not part of the artboard");
    const target = () => q('[data-ds-node-id="inspect-board"]');
    window.InspectCanvas.reveal(target());
    state.suppressInspectClickUntil = 0;
    target().click();
    check(state.page === "canvas-test" && selectedComponentNode()?.id === "inspect-board", "canvas selection never changes page");
    const port = () => q("#inspect-viewport");
    const wheel = (extra) => port().dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, ...extra }));
    let before = target().getBoundingClientRect();
    wheel({ deltaX: 37, deltaY: 61 });
    let after = target().getBoundingClientRect();
    near(after.left, before.left - 37, "horizontal wheel pan");
    near(after.top, before.top - 61, "vertical wheel pan");
    const rect = port().getBoundingClientRect(), anchor = { clientX: rect.left + 130, clientY: rect.top + 180 };
    before = after;
    const point = { x: (anchor.clientX - before.left) / before.width, y: (anchor.clientY - before.top) / before.height };
    wheel({ ...anchor, deltaY: -120, ctrlKey: true });
    after = target().getBoundingClientRect();
    check(after.width > before.width, "Ctrl wheel zooms in");
    near(after.left + point.x * after.width, anchor.clientX, "pointer-anchored zoom x");
    near(after.top + point.y * after.height, anchor.clientY, "pointer-anchored zoom y");
    near(q("#inspect-selection-box").getBoundingClientRect().left, after.left, "selection follows the camera");
    near(q("#component-layers").getBoundingClientRect().left, layersBounds.left, "panning and zooming do not move Layers");
    const rowFor = (id) => [...document.querySelectorAll("[data-component-layer-path]")]
      .find((row) => valueAtPath(state.componentsDoc, JSON.parse(row.dataset.componentLayerPath))?.id === id);
    rowFor("inspect-flow").querySelector("button").click();
    check(state.page === "canvas-test" && selectedComponentNode()?.id === "inspect-flow",
      "left-panel selection reveals a layer without switching pages");
    check(rowFor("inspect-flow").querySelector("button").getAttribute("aria-pressed") === "true",
      "Layers selection is exposed accessibly");
    near(q("#inspect-selection-box").getBoundingClientRect().left,
      q('[data-ds-node-id="inspect-flow"]').getBoundingClientRect().left, "layer-list selection tracks zoomed canvas geometry");
    rowFor("inspect-board").querySelector("button").click();
    const fixedWidth = getComputedStyle(target()).width;
    q("#canvas-zoom-out").click();
    check(target().getBoundingClientRect().width < after.width && getComputedStyle(target()).width === fixedWidth, "zoom changes the view, not layout geometry");
    for (const zoom of [.1, 4, 1]) {
      q("#inspect-zoom").value = String(zoom);
      q("#inspect-zoom").dispatchEvent(new Event("change"));
      near(target().getBoundingClientRect().width, 560 * zoom, `${zoom}x zoom`);
    }
    window.InspectCanvas.reveal(target());
    port().setPointerCapture = () => {};
    const key = (key, extra = {}) => port().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...extra }));
    const pointer = (type, x, y, extra = {}) => target().dispatchEvent(new PointerEvent(type, {
      pointerId: 55, button: 0, bubbles: true, cancelable: true, clientX: x, clientY: y, ...extra,
    }));
    const pan = (cancel = false, button = 0) => {
      before = target().getBoundingClientRect();
      pointer("pointerdown", before.left + 20, before.top + 20, { button });
      pointer("pointermove", before.left + 100, before.top + 65, { button });
      near(target().getBoundingClientRect().left, before.left + 80, "drag pans over a layer without moving it");
      if (cancel) key("Escape");
      else pointer("pointerup", before.left + 100, before.top + 65, { button });
      near(target().getBoundingClientRect().left, before.left + (cancel ? 0 : 80), "pan completion or cancellation");
    };
    key(" ", { code: "Space" });
    pan();
    port().dispatchEvent(new KeyboardEvent("keyup", { key: " ", code: "Space", bubbles: true }));
    check(!window.InspectCanvas.panning(), "Space releases the hand");
    q("#move-menu-btn").click();
    q('[data-move="hand"]').click();
    check(q("#move-tool-btn").querySelector("svg") && !q("#move-tool-btn").textContent.trim() &&
      q("#move-tool-btn").getAttribute("aria-label") === "Hand", "Hand is an accessible icon in Move's slot");
    q("#canvas-zoom-in").click();
    check(InspectWorkspace.tool() === "hand", "zoom keeps Hand selected");
    q("#inspect-zoom").value = "1";
    q("#inspect-zoom").dispatchEvent(new Event("change"));
    check(InspectWorkspace.tool() === "hand", "percentage changes also keep Hand selected");
    key("Enter");
    check(state.componentPast.length === history && !InspectWorkspace.wantsCreate(), "Hand never inserts a layer on Enter");
    pan(true);
    check(q("#move-tool-btn").getAttribute("aria-label") === "Move" && !InspectCanvas.panning(), "Escape restores Move");
    pan(false, 1);
    key(" ", { code: "Space" });
    window.dispatchEvent(new Event("blur"));
    check(!window.InspectCanvas.panning(), "blur releases Space");
    before = target().getBoundingClientRect();
    key("ArrowDown");
    check(target().getBoundingClientRect().top < before.top, "focused canvas has keyboard panning");
    const input = q('#inspect-properties input[aria-label="Stable ID"]');
    const previousZoom = q("#inspect-zoom").value;
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "+", bubbles: true, cancelable: true }));
    check(q("#inspect-zoom").value === previousZoom, "typing does not zoom");
    q("#canvas-fit-btn").click();
    const pageBounds = q(".page-content").getBoundingClientRect(), viewportBounds = port().getBoundingClientRect();
    check(pageBounds.left >= viewportBounds.left && pageBounds.right <= viewportBounds.right + 1 &&
      pageBounds.top >= viewportBounds.top && pageBounds.bottom <= viewportBounds.bottom, "Fit contains the full page");
    await render();
    near(q(".page-content").getBoundingClientRect().left, pageBounds.left, "rerender retains pan");
    near(q(".page-content").getBoundingClientRect().width, pageBounds.width, "rerender retains zoom");
    await selectPage("empty-test");
    check(!q(".preview") && !state.selection && q("#inspect-selection-box").hidden, "empty page stays empty and clears stale geometry");
    check(!q(".component-layer-group") && q("#component-layer-tree").textContent.includes("No component layers"),
      "empty pages do not expose unrelated layers");
    await selectPage("components");
    check(document.querySelectorAll(".preview").length === 1 && q(".preview .cname").textContent === "Badge", "built-in filtering survives Inspect");
    check(document.querySelectorAll(".component-layer-group").length === 1 && q(".component-layer-name").textContent === "Badge",
      "the built-in page also scopes Layers to its previews");
    await setInspectMode(false);
    check(!q("#inspect-viewport") && q("#canvas-navigation").hidden, "leaving Inspect restores the normal page");
    check(JSON.stringify(state.componentsDoc) === original && state.componentPast.length === history &&
      state.dirty === dirty && state.componentsDirty === componentsDirty, "camera navigation does not edit or dirty documents");
  } finally {
    state.tokens.pages = savedPages;
    await setInspectMode(false);
    await selectPage("components");
  }
}

async function reviewedInspectRegressions() {
  const q = (selector) => document.querySelector(selector);
  const check = (condition, message) => { if (!condition) throw new Error(`Review regression: ${message}`); };
  const saved = { page: state.page, pages: state.tokens.pages, doc: state.componentsDoc, past: state.componentPast, future: state.componentFuture, dirty: state.componentsDirty };
  try {
    state.componentsDoc = structuredClone(saved.doc);
    state.design.componentsDoc = state.componentsDoc;
    state.componentPast = []; state.componentFuture = [];
    state.tokens.pages = [{ id: "components", components: ["ExampleScreen"] }];
    await selectPage("components");
    await setInspectMode(true);
    await render();
    const titles = () => [...document.querySelectorAll('#inspect-viewport [data-ds-node-id="card-title"]')];
    const chooseSecond = () => { state.suppressInspectClickUntil = 0; titles()[1].click(); };
    setComponentLayersExpanded(false);
    chooseSecond();
    const secondKey = state.selection.instanceKey;
    check(!q("#inspect-layers-content").hidden, "nested canvas selection expands Layers");
    const matchingRows = () => [...document.querySelectorAll("[data-component-layer-path]")]
      .filter(row => row.dataset.componentLayerPath === JSON.stringify(state.selection.path));
    check(matchingRows().length === 2 && matchingRows().filter(row => row.classList.contains("is-selected")).length === 1,
      "both referenced titles have rows, but only the clicked instance is selected");
    check(matchingRows()[1].dataset.componentInstanceKey === secondKey, "second Card title reveals its own row");
    matchingRows()[0].querySelector("button").click();
    check(state.selection.instanceKey !== secondKey, "choosing the first row selects the first instance");
    check(Math.abs(q("#inspect-selection-box").getBoundingClientRect().left - titles()[0].getBoundingClientRect().left) < 1,
      "Layers selection outlines the corresponding rendered instance");
    chooseSecond();
    const beforeEdit = JSON.stringify(state.componentsDoc);
    await commitComponentMutation(() => { (selectedComponentNode().appearance ||= {}).color = "accent"; });
    check(state.selection.instanceKey === secondKey && matchingRows()[1].classList.contains("is-selected"),
      "definition property edits retain the selected instance after rerender");
    check(titles().every(title => title.style.color === "var(--color-accent)"),
      "nested child edits keep the existing shared-definition semantics");
    await restoreComponentHistory("undo");
    check(JSON.stringify(state.componentsDoc) === beforeEdit && state.selection.instanceKey === secondKey,
      "undo restores the definition without losing instance context");
    document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "Enter", shiftKey: true, bubbles: true, cancelable: true}));
    check(selectedComponentNode()?.id === "example-screen-reviews", "Parent selects the visible Card reference rather than an absent definition root");

    state.componentsDoc.components.push(
      {name: "ReviewAlias", root: {id: "review-alias-root", component: "Card"}},
      {name: "ReviewInstances", root: {id: "review-instances-root", el: "div", children: [
        {id: "review-instance-a", component: "ReviewAlias"}, {id: "review-instance-b", component: "ReviewAlias"},
      ]}},
      {name: "ReviewWide", root: {id: "review-wide-root", el: "div", layout: {mode: "freeform", width: 2000, height: 100}, children: [
        {id: "review-negative", el: "div", position: {mode: "absolute", x: -350, y: -400}, layout: {width: 60, height: 60}},
      ]}},
    );
    state.tokens.pages[0].components = ["ReviewInstances"];
    state.selection = null; await render();
    chooseSecond();
    check(matchingRows().length === 2 && matchingRows()[1].classList.contains("is-selected"), "nested aliases retain separate instance identities");
    document.body.dispatchEvent(new KeyboardEvent("keydown", {key: "Enter", shiftKey: true, bubbles: true, cancelable: true}));
    check(selectedComponentNode()?.id === "review-instance-b", "Parent crosses an alias to the correct visible reference");

    state.tokens.pages[0].components = ["ReviewWide"];
    state.selection = null; await render();
    const beforeViewChanges = JSON.stringify(state.componentsDoc);
    for (const zoom of [.5, 1, 2]) {
      InspectCanvas.zoomTo(zoom);
      q("#canvas-fit-btn").click();
      const viewport = q("#inspect-viewport").getBoundingClientRect(), toolbar = q("#creation-toolbar").getBoundingClientRect();
      for (const id of ["review-wide-root", "review-negative"]) {
        const rect = q(`[data-ds-node-id="${id}"]`).getBoundingClientRect();
        check(rect.left >= viewport.left && rect.right <= viewport.right && rect.top >= viewport.top && rect.bottom <= toolbar.top,
          `Fit contains wide and negative-positioned geometry from ${zoom}x`);
      }
    }
    for (const kind of ["frame", "rectangle", "text"]) {
      InspectWorkspace.setTool(kind);
      q("#inspect-viewport").dispatchEvent(new WheelEvent("wheel", {bubbles: true, cancelable: true, ctrlKey: true, deltaY: -100}));
      check(InspectWorkspace.tool() === kind, "wheel zoom preserves the armed creation tool");
      q("#canvas-fit-btn").click();
      check(InspectWorkspace.tool() === kind, "Fit preserves the armed creation tool");
    }
    q('[data-tool="frame"]').focus();
    await selectPage("brand");
    const tabStops = [...document.querySelectorAll("#creation-toolbar [data-toolbar-control]")].filter(button => !button.disabled && button.tabIndex === 0);
    check(tabStops.length === 1 && tabStops[0] === q("#move-tool-btn"), "foundation pages retain one enabled toolbar Tab stop");
    check(JSON.stringify(state.componentsDoc) === beforeViewChanges, "camera and toolbar fixes do not change geometry");
  } finally {
    state.tokens.pages = saved.pages; state.componentsDoc = saved.doc; state.design.componentsDoc = saved.doc;
    state.componentPast = saved.past; state.componentFuture = saved.future; state.componentsDirty = saved.dirty;
    state.selection = null;
    await setInspectMode(false);
    await selectPage(saved.page); await render();
  }
}

export async function inspectWorkspaceBehavior() {
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const wait = async (predicate, message) => {
    for (let count = 0; count < 200; count++) {
      if (predicate()) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error(message);
  };
  const query = (selector) => document.querySelector(selector);
  const ds = (id) => query(`[data-ds-node-id="${id}"]`);
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  await wait(() => query(".page-nav-link"), "design did not load");
  await reviewedInspectRegressions();
  await inspectCanvasNavigationBehavior();
  await selectPage("components");
  await setInspectMode(true);
  await wait(() => ds("inspect-board"), "Inspect did not render");
  const index = state.componentsDoc.components.findIndex((component) => component.name === "InspectFixture");
  const pathFor = (id) => window.DSComp.findComponentNodePath(state.componentsDoc, index, id);
  const choose = (id) => {
    const row = [...document.querySelectorAll("[data-component-layer-path]")]
      .find((row) => row.dataset.componentLayerPath === JSON.stringify(pathFor(id)));
    row.querySelector("button").click();
    window.InspectWorkspace.refreshBounds();
  };
  const node = () => selectedComponentNode();
  choose("inspect-board");
  const original = JSON.stringify(state.componentsDoc);
  check(query("#component-layers").getBoundingClientRect().left === 0, "Layers stays on the left");
  if (innerWidth > 896) check(query("#design-inspector").getBoundingClientRect().left >= query("#inspect-viewport").getBoundingClientRect().right, "Properties stays on the right");
  else check(query("#component-layers").getBoundingClientRect().bottom <= query("#design-inspector").getBoundingClientRect().top + 1, "narrow panels stack without overlap");
  check(JSON.stringify(state.componentsDoc) === original && !state.componentsDirty, "layer selection does not dirty the graph");
  const { creationToolbarBehavior } = await import("/creation-toolbar-scenario.mjs");
  await creationToolbarBehavior({ schema: "component", choose, node, doc: () => state.componentsDoc,
    history: () => state.componentPast.length, byId: ds, boardId: "inspect-board", flowId: "inspect-flow",
    zoomSelector: "#inspect-zoom", previewSelector: "#app", errorSelector: "#inspect-error" });
  const componentItem = (name) => {
    if (query("#component-tools-menu").hidden) query("#component-menu-btn").click();
    return query(`#component-search-results [data-insert-kind="component:${name}"]`);
  };
  const add = async (kind) => {
    const count = state.componentPast.length;
    if (kind.startsWith("component:")) componentItem(kind.slice("component:".length)).click();
    else {
      document.activeElement?.blur();
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: { frame: "f", rectangle: "r", text: "t" }[kind], bubbles: true }));
      document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    }
    await tick();
    check(state.componentPast.length === count + 1, `${kind} adds one undo step: ${query("#inspect-error").textContent}`);
  };
  await add("frame");
  check(node().el === "div" && node().layout.mode === "freeform", "frame inserted");
  const frameId = node().id;
  await add("rectangle");
  check(node().layout.width === 96 && node().position.mode === "absolute", "rectangle inserted in freeform parent");
  choose(frameId);
  await add("text");
  const textId = node().id;
  const content = query('[aria-label="Text content"]');
  content.value = "A field note";
  content.dispatchEvent(new Event("change"));
  await tick();
  check(node().children[0] === "A field note", "literal text editable");
  const beforePendingText = JSON.stringify(node()), beforePendingHistory = state.componentPast.length;
  const pendingText = query('[aria-label="Text content"]');
  pendingText.focus();
  pendingText.value = "A pending edit with a different measured width";
  pendingText.dispatchEvent(new Event("input", { bubbles: true }));
  const pendingHandle = query('[data-resize="e"]');
  pendingHandle.setPointerCapture = () => {};
  const pendingRect = pendingHandle.getBoundingClientRect();
  const pendingPointer = (target, type, extra = {}) => target.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, pointerId: 42, button: 0, clientX: pendingRect.x, clientY: pendingRect.y, ...extra,
  }));
  pendingPointer(pendingHandle, "pointerdown");
  await tick();
  const freshWidth = parseFloat(getComputedStyle(ds(textId)).width);
  check(node().children[0] === pendingText.value, "resize flushes pending text before measuring");
  pendingPointer(window, "pointermove", { clientX: pendingRect.x + 20 });
  pendingPointer(window, "pointerup", { clientX: pendingRect.x + 20 });
  await tick();
  check(Math.abs(node().layout.width - freshWidth - 20) < .1, "resize measures freshly rendered text");
  check(state.componentPast.length === beforePendingHistory + 2, "text and resize are distinct undoable edits");
  query("#layers-undo-btn").click();
  await tick();
  check(node().children[0] === pendingText.value && node().layout.width === "hug", "resize undo retains committed text");
  query("#layers-undo-btn").click();
  await tick();
  check(JSON.stringify(node()) === beforePendingText, "text edit has its own undo entry");
  const invalidId = query('#inspect-properties input');
  invalidId.focus();
  invalidId.value = "inspect-board";
  invalidId.dispatchEvent(new Event("input", { bubbles: true }));
  pendingPointer(pendingHandle, "pointerdown");
  await tick();
  pendingPointer(window, "pointermove", { clientX: pendingRect.x + 20 });
  pendingPointer(window, "pointerup", { clientX: pendingRect.x + 20 });
  await tick();
  check(JSON.stringify(node()) === beforePendingText && state.componentPast.length === beforePendingHistory, "invalid pending edits block resize without history");
  check(query("#inspect-error").textContent && !window.InspectWorkspace.busy(), "pending edit validation remains visible");
  for (const ending of ["pointerup", "pointercancel", "Escape"]) {
    const input = query('[aria-label="Text content"]');
    input.focus(); input.value = "Keep text even if resize ends early";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    pendingPointer(pendingHandle, "pointerdown");
    if (ending === "Escape") document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    else pendingPointer(window, ending);
    await tick();
    check(node().children[0] === input.value && node().layout.width === "hug" && !window.InspectWorkspace.busy(), `${ending} cannot start a late resize`);
    query("#layers-undo-btn").click();
    await tick();
  }
  await add("rectangle");
  check(pathFor(textId).slice(0, -1).join() === state.selection.path.slice(0, -1).join(), "click insert next to a text leaf, not inside it");
  const snap = query(".snap-toggle");
  snap.click();
  await tick();
  check(query(".snap-toggle").textContent === "Free" && !state.spacingSnap, "no-op graph change still refreshes snap controls");
  choose("inspect-board");
  await add("component:Card");
  check(node().component === "Card", "component inserted as reference");
  choose("inspect-board");
  const beforeCycle = JSON.stringify(state.componentsDoc);
  componentItem("InspectFixture").click();
  await tick();
  check(query("#inspect-error").textContent.includes("recursive"), "recursive insert reports error");
  check(JSON.stringify(state.componentsDoc) === beforeCycle, "recursive insert rolls back");

  // Synthetic pointer events do not establish browser pointer capture.
  const resize = async (zoom, axes = "se", cancel = false, shiftKey = false) => {
    choose(frameId);
    query("#inspect-zoom").value = String(zoom);
    query("#inspect-zoom").dispatchEvent(new Event("change"));
    const handle = query(`[data-resize="${axes}"]`);
    handle.setPointerCapture = () => {};
    const rect = ds(frameId).getBoundingClientRect();
    const before = structuredClone(node());
    const history = state.componentPast.length;
    const fire = (target, type, options = {}) => target.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 9, button: 0, clientX: rect.right, clientY: rect.bottom, ...options,
    }));
    fire(handle, "pointerdown");
    fire(window, "pointermove", { clientX: rect.right + 20 * zoom, clientY: rect.bottom + 10 * zoom, shiftKey });
    check(JSON.stringify(node()) === JSON.stringify(before), "resize preview does not mutate draft");
    if (cancel === "blur") window.dispatchEvent(new Event("blur"));
    else if (cancel === "pointercancel") fire(window, "pointercancel");
    else if (cancel === "capture") handle.dispatchEvent(new PointerEvent("lostpointercapture", { pointerId: 9 }));
    else if (cancel) document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    else fire(window, "pointerup");
    await tick();
    if (cancel) {
      check(JSON.stringify(node()) === JSON.stringify(before) && state.componentPast.length === history, "Escape restores resize with no history");
    } else {
      check(state.componentPast.length === history + 1, "one resize gesture is one history entry");
      if (axes.includes("e")) check(Math.abs(node().layout.width - before.layout.width - 20) < .1, `width delta at ${zoom} zoom`);
      if (axes.includes("s") && !shiftKey) check(Math.abs(node().layout.height - before.layout.height - 10) < .1, `height delta at ${zoom} zoom`);
      if (axes === "e") check(node().layout.height === before.layout.height, "width-only resize preserves height");
      if (shiftKey) check(Math.abs(node().layout.width / node().layout.height - before.layout.width / before.layout.height) < .001, "Shift preserves ratio");
      check(JSON.stringify(node().children) === JSON.stringify(before.children), "resize preserves child geometry and typography");
      query("#layers-undo-btn").click();
      await tick();
      check(JSON.stringify(node()) === JSON.stringify(before), "resize undo restores exact node");
      query("#layers-redo-btn").click();
      await tick();
      check(node().layout.width !== before.layout.width, "resize redo restores dimensions");
    }
  };
  for (const zoom of [.5, 1, 2]) await resize(zoom);
  await resize(1, "e");
  await resize(1, "se", true);
  for (const cancellation of ["blur", "pointercancel", "capture"]) await resize(1, "se", cancellation);
  await resize(1, "se", false, true);
  const beforeScale = structuredClone(node());
  query('[aria-label="Geometry scale multiplier"]').value = "2";
  [...document.querySelectorAll(".geometry-scale button")][0].click();
  await tick();
  check(node().layout.width === beforeScale.layout.width * 2, "scale geometry applies multiplier");
  check(JSON.stringify(node().appearance) === JSON.stringify(beforeScale.appearance), "scale preserves appearance tokens");
  query('[aria-label="Geometry scale multiplier"]').value = "0";
  [...document.querySelectorAll(".geometry-scale button")][0].click();
  await tick();
  check(query("#inspect-error").textContent.includes("multiplier"), "invalid multiplier reports error");

  choose("inspect-board");
  const sourcePath = pathFor(textId);
  const transfer = new DataTransfer();
  const sourceRow = [...document.querySelectorAll("[data-component-layer-path]")]
    .find((row) => row.dataset.componentLayerPath === JSON.stringify(sourcePath));
  sourceRow.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: transfer }));
  const target = ds("inspect-flow");
  const rect = target.getBoundingClientRect();
  const drag = (type, targetNode = target, extra = {}) => targetNode.dispatchEvent(new DragEvent(type, {
    bubbles: true, cancelable: true, dataTransfer: transfer,
    clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2, ...extra,
  }));
  drag("dragover");
  check(!query("#inspect-drop-box").hidden && query("#inspect-drop-label").textContent === "Inside inspect-flow", "canvas shows valid containment destination");
  const beforeInvalidDrop = JSON.stringify(state.componentsDoc);
  drag("dragover", ds("card-root"));
  check(query("#inspect-drop-box").hidden, "cross-definition target clears valid-drop preview");
  drag("drop", ds("card-root"));
  await tick();
  check(JSON.stringify(state.componentsDoc) === beforeInvalidDrop && query("#inspect-error").textContent.includes("same component"), "invalid canvas drop reports error without changing graph");
  sourceRow.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: transfer }));
  drag("dragover");
  drag("drop");
  await tick();
  check(node().id === textId && !node().position, "freeform-to-flow reparent preserves ID and removes absolute position");
  check(state.selection.path.slice(0, -2).join() === pathFor("inspect-flow").join(), "layer moved into intended parent");

  const palette = componentItem("Card");
  palette.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: transfer }));
  const board = ds("inspect-board");
  const boardRect = board.getBoundingClientRect();
  drag("dragover", board, { clientX: boardRect.left + 40, clientY: boardRect.top + 50 });
  check(!query("#inspect-drop-box").hidden, "palette drop preview");
  drag("drop", board, { clientX: boardRect.left + 40, clientY: boardRect.top + 50 });
  await tick();
  check(Math.abs(node().position.x - 40) <= 1 && Math.abs(node().position.y - 50) <= 1,
    "palette drop converts integer DragEvent coordinates on a fractionally panned artboard to parent space");
  const history = state.componentPast.length;
  palette.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: transfer }));
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  drag("drop", board);
  check(state.componentPast.length === history && query("#inspect-drop-box").hidden, "cancelled palette drag cannot commit");

  choose(textId);
  document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true, cancelable: true }));
  check(node().id === "inspect-flow", "parent navigation follows reparented graph");
  for (const theme of ["dark", "highContrast", "light"]) {
    query(`[data-theme="${theme}"]`).click();
    await tick();
    choose(frameId);
    check(!query("#inspect-selection-box").hidden, `selection available in ${theme}`);
    check(getComputedStyle(query("#inspect-selection-box")).borderTopColor !== "rgba(0, 0, 0, 0)", `visible geometry cue in ${theme}`);
    check(getComputedStyle(query(".preview .head")).color === getComputedStyle(query("#canvas-fit-btn")).color,
      `artboard labels keep host ink on the neutral canvas in ${theme}`);
  }
  const repeatedTitle = [...document.querySelectorAll('[data-ds-node-id="card-title"]')].at(-1);
  window.InspectCanvas.reveal(repeatedTitle);
  state.suppressInspectClickUntil = 0;
  repeatedTitle.click();
  const actualBounds = repeatedTitle.getBoundingClientRect();
  const selectionBounds = query("#inspect-selection-box").getBoundingClientRect();
  check(Math.abs(actualBounds.left - selectionBounds.left) < 1 && Math.abs(actualBounds.top - selectionBounds.top) < 1,
    "selection bounds follow the clicked instance, not the first shared definition preview");

  choose(frameId);
  const beforeMotionEdit = JSON.stringify(node());
  await commitComponentMutation(() => { selectedComponentNode().geometry = { width: 120, height: 80, translateX: 3 }; });
  await tick();
  const sizes = [...document.querySelectorAll('#inspect-properties input[placeholder="Unset, hug, fill, or px"]')];
  check(sizes[0].value === "120" && sizes[1].value === "80", "size properties show effective motion geometry");
  sizes[0].value = "140";
  sizes[0].dispatchEvent(new Event("change"));
  await tick();
  check(node().layout.width === 140 && node().geometry.width === undefined && node().geometry.height === 80,
    "width edit replaces only its competing geometry override");
  check(getComputedStyle(ds(frameId)).width === "140px", "edited base geometry width is visible");
  query("#layers-undo-btn").click();
  await tick();
  check(node().geometry.width === 120, "width undo restores the authored geometry field");
  query("#inspect-zoom").value = "1";
  query("#inspect-zoom").dispatchEvent(new Event("change"));
  choose(frameId);
  const motionHandle = query('[data-resize="e"]');
  motionHandle.setPointerCapture = () => {};
  const motionBounds = ds(frameId).getBoundingClientRect();
  const motionPointer = (target, type, x) => target.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, pointerId: 49, button: 0, clientX: x, clientY: motionBounds.top + motionBounds.height / 2,
  }));
  motionPointer(motionHandle, "pointerdown", motionBounds.right);
  motionPointer(window, "pointermove", motionBounds.right + 20);
  motionPointer(window, "pointerup", motionBounds.right + 20);
  await tick();
  check(node().layout.width === 140 && node().geometry.height === 80 && node().geometry.translateX === 3 &&
    node().geometry.width === undefined,
    `resize handles replace competing size overrides while preserving translation: ${JSON.stringify({ layout: node().layout, geometry: node().geometry, error: query("#inspect-error").textContent })}`);
  check(getComputedStyle(ds(frameId)).width === "140px", "resizing authored geometry changes the rendered width");
  query("#layers-undo-btn").click();
  await tick();
  query('[aria-label="Geometry scale multiplier"]').value = "2";
  query(".geometry-scale button").click();
  await tick();
  check(node().layout.width === 240 && node().layout.height === 160 && node().geometry.translateX === 6 &&
    node().geometry.width === undefined, "Scale geometry normalizes base size and scales translation");
  query("#layers-undo-btn").click();
  await tick();
  query("#layers-undo-btn").click();
  await tick();
  check(JSON.stringify(node()) === beforeMotionEdit, "motion geometry edits remain independently undoable");

  const savedDoc = JSON.stringify(state.componentsDoc);
  query("#save-btn").click();
  await wait(() => !state.componentsDirty, "save did not complete");
  query("#reload-btn").click();
  await wait(() => !state.selection, "reload did not clear selection");
  check(JSON.stringify(state.componentsDoc) === savedDoc, "all completed edits survive save and reload");
  query("#inspect-btn").click();
  check(query("#inspect-overlays").hidden, "leaving Inspect hides editing overlays");
  check(window.DSComp.validateComponentsDoc(state.componentsDoc, { tokens: state.tokens }).ok, "saved graph validates");
  await legacyComponentEditingBehavior();
  return "PASS";
}

async function legacyComponentEditingBehavior() {
  const check = (value, message) => { if (!value) throw new Error(`legacy editing: ${message}`); };
  const q = (selector) => document.querySelector(selector);
  const tick = () => new Promise((resolve) => setTimeout(resolve, 30));
  const saved = { doc: state.componentsDoc, past: state.componentPast, future: state.componentFuture, dirty: state.componentsDirty };
  try {
    state.componentsDoc = { meta: { version: 1 }, components: [
      { name: "Container", root: { el: "div", children: [] } },
      { name: "Label", root: { el: "span", children: ["Legacy label"] } },
    ] };
    state.design.componentsDoc = state.componentsDoc;
    state.componentPast = []; state.componentFuture = []; state.componentsDirty = false;
    if (!state.inspectMode) q("#inspect-btn").click();
    await render();
    selectDesignPath("components.jsonc", ["components", 0, "root"], "Container");
    q("#component-menu-btn").click();
    q('#component-search-results [data-insert-kind="component:Label"]').click();
    await tick();
    check(selectedComponentNode().component === "Label" && state.componentPast.length === 1, "picker inserts a reference without upgrading");
    check(state.componentsDoc.meta.version === 1 && !state.componentsDoc.components[1].root.id, "unrelated legacy definitions stay untouched");
    q("#layers-undo-btn").click(); await tick();
    check(state.componentsDoc.components[0].root.children.length === 0, "legacy insertion undoes");
    q("#layers-redo-btn").click(); await tick();
    check(state.componentsDoc.components[0].root.children[0].component === "Label", "legacy insertion redoes");
    selectDesignPath("components.jsonc", ["components", 0, "root"], "Container");
    q('[data-tool="text"]').click();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    await tick();
    check(selectedComponentNode().el === "p" && state.componentsDoc.meta.version === 1, "default text insertion is compatible with v1");
    q("#layers-undo-btn").click(); await tick();
    selectDesignPath("components.jsonc", ["components", 0, "root"], "Container");
    const root = [...document.querySelectorAll("[data-ds-node-path]")].find((element) => element.dataset.dsNodePath === JSON.stringify(state.selection.path));
    const rect = root.getBoundingClientRect(), transfer = new DataTransfer();
    q("#component-menu-btn").click();
    q('#component-search-results [data-insert-kind="component:Label"]').dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer: transfer }));
    const drag = (type) => root.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer,
      clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2 }));
    drag("dragover");
    check(!q("#inspect-drop-box").hidden, "compatible legacy drop previews validate");
    drag("drop"); await tick();
    check(state.componentsDoc.components[0].root.children.length === 2 && state.componentsDoc.meta.version === 1, "legacy canvas drop preserves the version");
    q("#layers-undo-btn").click(); await tick();
    selectDesignPath("components.jsonc", ["components", 0, "root"], "Container");
    const before = JSON.stringify(state.componentsDoc), history = state.componentPast.length;
    q('[data-tool="frame"]').click();
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    await tick();
    check(q("#inspect-error").textContent.includes("requires components.jsonc v3"), "unsupported geometry has an explicit version error");
    check(JSON.stringify(state.componentsDoc) === before && state.componentPast.length === history, "unsupported geometry never migrates or dirties the document");
    check(window.DSComp.validateComponentsDoc(state.componentsDoc).ok, "legacy document still validates");
  } finally {
    window.InspectWorkspace.cancel();
    state.componentsDoc = saved.doc; state.design.componentsDoc = saved.doc;
    state.componentPast = saved.past; state.componentFuture = saved.future; state.componentsDirty = saved.dirty;
    state.selection = null;
    await render();
    if (state.inspectMode) q("#inspect-btn").click();
  }
}
