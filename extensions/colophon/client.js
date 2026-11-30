/* client.js — the Design System inspector that runs inside the canvas iframe.
   Loads /api/design, renders the system, supports inline token editing + save,
   and live-renders the pseudocode-React component patterns. */

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") n.className = v;
    else if (k === "style") n.setAttribute("style", v);
    else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined) n.setAttribute(k, v);
  }
  for (const kid of kids.flat()) n.append(kid?.nodeType ? kid : document.createTextNode(String(kid ?? "")));
  return n;
};

let state = {
  design: null, tokens: null, componentsDoc: null,
  dirty: false, componentsDirty: false, mode: "normal", proposal: null,
  theme: "light", validation: null, page: "brand", pageNavScrollTop: 0, editingPage: null, organization: null,
  inspectMode: false, selection: null,
  componentPast: [], componentFuture: [], dragPath: null,
  freeformDrag: null, suppressInspectClickUntil: 0,
  spacingSnap: true,
};

async function api(path, opts) {
  const res = await fetch(path, opts);
  const payload = res.headers.get("content-type")?.includes("json") ? await res.json() : await res.text();
  if (!res.ok) throw new Error(payload?.error || `${path} -> ${res.status}`);
  return payload;
}

const THEMES = ["light", "dark", "highContrast"];
const THEME_LABEL = { light: "Light", dark: "Dark", highContrast: "High contrast" };
const APPEARANCE_NONE = "$none";
let BrandLayout;
const brandLayoutReady = import("/brand-layout.mjs").then((module) => { BrandLayout = module; });
let heroHidden = false;

function colorList(tokens) {
  const c = tokens?.colors;
  if (Array.isArray(c)) return c;
  if (c && typeof c === "object") return Object.entries(c).map(([name, value]) => ({ name, value, usage: "" }));
  return [];
}

// The base (light) preview value of a color, tolerating a flat `value` or a
// { themes: { light } } shape. Mirrors designio.baseColorValue.
function baseColorValue(c) {
  if (!c) return "";
  if (typeof c.value === "string" && c.value) return c.value;
  const th = c.themes;
  if (th && typeof th === "object") return th.light || th.dark || th.highContrast || "";
  return "";
}

// Preview value for a theme, falling back theme → light → base.
function colorValueForTheme(c, theme = "light") {
  const th = c?.themes;
  if (th && typeof th === "object" && typeof th[theme] === "string" && th[theme]) return th[theme];
  if (theme !== "light" && th && typeof th.light === "string" && th.light) return th.light;
  return baseColorValue(c);
}

// Write a preview value for the active theme. Light writes the flat `value` (unless
// the color already uses a themes map); dark/highContrast write into themes.
function setColorValueForTheme(c, theme, hex) {
  if (theme === "light" && !(c.themes && typeof c.themes === "object")) { c.value = hex; return; }
  c.themes = (c.themes && typeof c.themes === "object") ? c.themes : {};
  if (theme === "light" && typeof c.value === "string" && !c.themes.light) c.themes.light = c.value;
  c.themes[theme] = hex;
  // Keep the canonical `value` aligned with themes.light so readers that prefer
  // `value` (baseColorValue, summaries, validation) don't report a stale hex.
  if (theme === "light" && typeof c.value === "string") c.value = hex;
}

// A port target only "counts" once it names a source/owner. An all-empty object is
// normalized away server-side (designio.normPortTarget / readAuthority), so mirror that
// rule here — otherwise toggling a port on but leaving every field blank would flip the
// canvas into preview-only mode yet silently drop the port on save.
function portTargetFilled(p) {
  if (!p || typeof p !== "object") return false;
  const s = (v) => (typeof v === "string" ? v.trim() : "");
  return !!(s(p.authoritySource) || s(p.syncSource) || s(p.helperAgent) || s(p.owner));
}
function portOverrideFilled(o) {
  if (!o || typeof o !== "object") return false;
  const s = (v) => (typeof v === "string" ? v.trim() : "");
  const comps = Array.isArray(o.components) && o.components.some(s);
  return !!(s(o.area) || comps || portTargetFilled(o));
}

// Does this system have a real port target? Then colors are preview-only.
function hasPort(t) {
  const a = t?.authority;
  if (!a || typeof a !== "object") return false;
  if (portTargetFilled(a.port)) return true;
  return Array.isArray(a.portOverrides) && a.portOverrides.some(portOverrideFilled);
}

function cssVarsFromTokens(tokens, theme = "light") {
  const lines = [];
  for (const c of colorList(tokens)) lines.push(`--color-${c.name}: ${colorValueForTheme(c, theme)};`);
  const ty = tokens?.typography || {};
  if (ty.display?.family) lines.push(`--font-display: ${ty.display.family};`);
  if (ty.body?.family) lines.push(`--font-body: ${ty.body.family};`);
  if (ty.mono?.family) lines.push(`--font-mono: ${ty.mono.family};`);
  for (const style of ty.scale || []) {
    if (!style?.name) continue;
    const role = style.role || "body";
    lines.push(`--text-${style.name}-family: ${style.family || `var(--font-${role})`};`);
    if (style.size) lines.push(`--text-${style.name}-size: ${style.size};`);
    if (style.lineHeight) lines.push(`--text-${style.name}-line-height: ${style.lineHeight};`);
    if (style.weight != null) lines.push(`--text-${style.name}-weight: ${style.weight};`);
    lines.push(`--text-${style.name}-tracking: ${style.tracking || "normal"};`);
  }
  for (const s of tokens?.spacing?.scale || []) lines.push(`--space-${s.name}: ${s.value};`);
  for (const r of tokens?.radii || []) lines.push(`--radius-${r.name}: ${r.value};`);
  for (const sh of tokens?.shadows || []) lines.push(`--shadow-${sh.name}: ${sh.value};`);
  return `:root{\n  ${lines.join("\n  ")}\n}`;
}

function applyVars() {
  let tag = $("#ds-vars");
  if (!tag) { tag = el("style", { id: "ds-vars" }); document.head.append(tag); }
  tag.textContent = cssVarsFromTokens(state.tokens, state.theme);
  document.body.setAttribute("data-ds-theme", state.theme);
}

function updateSaveButton() {
  const save = $("#save-btn");
  if (save) {
    save.disabled = !!state.design?.parseError || !(state.dirty || state.componentsDirty);
    save.textContent = state.dirty || state.componentsDirty ? "Save changes" : (state.design?.source === "repo" ? "Saved" : "Save to repo");
  }
}

function markDirty() {
  state.dirty = true;
  updateSaveButton();
}

function markComponentsDirty() {
  state.componentsDirty = true;
  updateSaveButton();
}

function pointerFor(path) {
  return "/" + path.map((part) => String(part).replace(/~/g, "~0").replace(/\//g, "~1")).join("/");
}

function valueAtPath(root, path) {
  let value = root;
  for (const part of path) {
    if (value == null || !(part in value)) return undefined;
    value = value[part];
  }
  return value;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function pathKey(path) {
  return JSON.stringify(path || []);
}

function isPathPrefix(parent, child) {
  return parent.length <= child.length && parent.every((part, index) => part === child[index]);
}

function selectedComponentNode() {
  if (state.selection?.file !== "components.jsonc") return null;
  const node = valueAtPath(state.componentsDoc, state.selection.path);
  return node && typeof node === "object" && ("el" in node || "component" in node) ? node : null;
}

function selectedComponentDescriptor() {
  const node = selectedComponentNode();
  return node ? { componentIndex: state.selection.path[1], id: node.id || null, path: state.selection.path.slice(), instanceKey: state.selection.instanceKey } : null;
}

function restoreComponentSelection(descriptor) {
  if (!descriptor) {
    state.selection = null;
    return;
  }
  let path = descriptor.id
    ? window.DSComp?.findComponentNodePath?.(state.componentsDoc, descriptor.componentIndex, descriptor.id)
    : descriptor.path;
  if (!path) path = ["components", descriptor.componentIndex, "root"];
  const node = path && valueAtPath(state.componentsDoc, path);
  if (!node) {
    state.selection = null;
    return;
  }
  state.selection = {
    file: "components.jsonc",
    path,
    label: componentLayerLabel(node).detail,
    value: node,
    instanceKey: descriptor.instanceKey,
  };
}

function updateHistoryButtons() {
  const undo = $("#layers-undo-btn");
  const redo = $("#layers-redo-btn");
  if (undo) undo.disabled = state.componentPast.length === 0;
  if (redo) redo.disabled = state.componentFuture.length === 0;
}

let pendingComponentMutation = null, pendingComponentField = null;

function commitComponentMutation(mutator, options) {
  const mutation = applyComponentMutation(mutator, options);
  pendingComponentMutation = mutation;
  mutation.then(() => { if (pendingComponentMutation === mutation) pendingComponentMutation = null; });
  return mutation;
}

function commitComponentPropertyEdit() {
  const field = pendingComponentField;
  if (field?.isConnected) {
    if (!field.checkValidity()) { field.reportValidity(); return false; }
    pendingComponentField = null;
    $("#inspect-error").textContent = "";
    field.dispatchEvent(new Event("change", { bubbles: true }));
    if ($("#inspect-error").textContent) {
      if (field.isConnected) pendingComponentField = field;
      return false;
    }
  }
  return pendingComponentMutation || true;
}

async function applyComponentMutation(mutator, { selectPath = null } = {}) {
  const before = clone(state.componentsDoc);
  const beforeSelection = selectedComponentDescriptor();
  try {
    const resultPath = mutator();
    const validation = window.DSComp?.validateComponentsDoc?.(state.componentsDoc, { tokens: state.tokens });
    if (validation && !validation.ok) throw new Error(validation.errors.join(" "));
    if (JSON.stringify(before) === JSON.stringify(state.componentsDoc)) {
      renderInspector();
      return true;
    }
    state.componentPast.push(before);
    if (state.componentPast.length > 50) state.componentPast.shift();
    state.componentFuture = [];
    state.design.componentsDoc = state.componentsDoc;
    const nextPath = selectPath || resultPath;
    if (nextPath) {
      const node = valueAtPath(state.componentsDoc, nextPath);
      state.selection = node === undefined ? null : {
        file: "components.jsonc",
        path: nextPath.slice(),
        label: componentLayerLabel(node).detail,
        value: node,
        instanceKey: beforeSelection?.instanceKey,
      };
    } else if (beforeSelection && valueAtPath(state.componentsDoc, beforeSelection.path)) {
      const node = valueAtPath(state.componentsDoc, beforeSelection.path);
      state.selection = {
        file: "components.jsonc",
        path: beforeSelection.path.slice(),
        label: componentLayerLabel(node).detail,
        value: node,
        instanceKey: beforeSelection.instanceKey,
      };
    } else {
      restoreComponentSelection(beforeSelection);
    }
    markComponentsDirty();
    $("#inspect-error").textContent = "";
    await render();
    postDesignSelection();
    return true;
  } catch (error) {
    state.componentsDoc = before;
    state.design.componentsDoc = state.componentsDoc;
    restoreComponentSelection(beforeSelection);
    renderInspector();
    $("#inspect-error").textContent = error.message || String(error);
    return false;
  }
}

async function restoreComponentHistory(direction) {
  const from = direction === "undo" ? state.componentPast : state.componentFuture;
  const to = direction === "undo" ? state.componentFuture : state.componentPast;
  if (!from.length) return;
  const descriptor = selectedComponentDescriptor();
  to.push(clone(state.componentsDoc));
  state.componentsDoc = from.pop();
  state.design.componentsDoc = state.componentsDoc;
  restoreComponentSelection(descriptor);
  markComponentsDirty();
  await render();
  postDesignSelection();
}

function inspectable(node, file, path, label) {
  if (!node?.dataset) return node;
  if (file === "design.json" && state.design?.format === "markdown") file = "DESIGN.md";
  node.dataset.designInspect = "true";
  node.dataset.designFile = file;
  node.dataset.designPath = JSON.stringify(path);
  node.dataset.designLabel = label;
  return node;
}

function selectionRoot(file) {
  return file === "components.jsonc" ? state.componentsDoc : state.tokens;
}

function selectDesignElement(target) {
  const file = target.dataset.designFile;
  const path = JSON.parse(target.dataset.designPath || "[]");
  if (file === "components.jsonc" && path.length === 2) path.push("root");
  const element = file === "components.jsonc" ? target.querySelector("[data-ds-node-path]") : null;
  selectDesignPath(file, path, target.dataset.designLabel || path.at(-1), element ? componentInstanceKey(element) : null);
}

function selectDesignPath(file, path, label, instanceKey = null) {
  const value = valueAtPath(selectionRoot(file), path);
  if (value === undefined) return;
  state.selection = { file, path, label, value, instanceKey };
  renderInspector();
  applyInspectHighlight();
  revealSelectedComponentLayer();
  postDesignSelection();
}

function componentLayerLabel(node) {
  if (typeof node === "string") return { icon: "T", detail: node.length > 24 ? `${node.slice(0, 24)}…` : node };
  if (!node || typeof node !== "object") return { icon: "?", detail: "Unknown layer" };
  if (node.component) return { icon: "◇", detail: node.id || node.component };
  return { icon: "<>", detail: node.id || node.el || "Element" };
}

const {
  propertyField, propertySelect, typographyPicker, colorPicker, spacingCombo, pixelNumberbox,
  convertSpacingValue, convertBoxSpacing, updateBoxValue, boxEditor: boxControl,
  inheritedOptions, alignmentControl, closeFloatingPickers, closeSpacingMenus,
} = window.PropertyControls.create({
  tokens: () => state.tokens,
  theme: () => state.theme,
  spacingSnap: () => state.spacingSnap,
  onError: (message) => { $("#inspect-error").textContent = message; },
});

async function toggleSpacingSnap() {
  const next = !state.spacingSnap;
  state.spacingSnap = next;
  const committed = await commitComponentMutation(() => {
    const node = selectedComponentNode();
    if (node.layout?.gap != null) node.layout.gap = convertSpacingValue(node.layout.gap, next);
    if (node.layout?.padding != null) node.layout.padding = convertBoxSpacing(node.layout.padding, next);
    if (node.margin != null) node.margin = convertBoxSpacing(node.margin, next);
  });
  if (!committed) {
    state.spacingSnap = !next;
    renderComponentProperties();
  }
}

function setAppearanceOverride(key, value) {
  const node = selectedComponentNode();
  node.appearance ||= {};
  if (value !== "" && value != null) node.appearance[key] = value;
  else delete node.appearance[key];
  if (!Object.keys(node.appearance).length) delete node.appearance;
}

function ensureComponentSchemaV3() {
  state.componentsDoc.meta ||= {};
  state.componentsDoc.meta.version = Math.max(3, Number(state.componentsDoc.meta.version) || 0);
}

function boxEditor(title, owner, key, { allowAuto = false } = {}) {
  return boxControl(title, owner[key], (edge, value) => {
    commitComponentMutation(() => {
      const node = selectedComponentNode();
      const target = node === owner ? node : (node.layout ||= {});
      updateBoxValue(target, key, edge, value);
    });
  }, { allowAuto });
}

function renderComponentProperties() {
  const slot = $("#inspect-properties");
  if (!slot) return;
  slot.textContent = "";
  const node = selectedComponentNode();
  if (!node) {
    slot.append(el("div", { class: "properties-empty" },
      state.selection?.file === "components.jsonc"
        ? "Select a layer on the artboard or in Layers to edit its properties."
        : "Select a component layer to edit its properties. Design tokens use the controls on the page."));
    return;
  }

  const identity = el("section", { class: "property-section" },
    el("h3", { class: "property-section-title" }, "Layer"),
    el("div", { class: "property-grid" }));
  const identityGrid = $(".property-grid", identity);
  const idInput = el("input", {
    type: "text",
    value: node.id || "",
    onchange: (event) => commitComponentMutation(() => { selectedComponentNode().id = event.target.value.trim(); }),
  });
  identityGrid.append(propertyField("Stable ID", idInput, { wide: true }));
  if (node.el) {
    const elementInput = el("input", {
      type: "text",
      value: node.el,
      onchange: (event) => commitComponentMutation(() => { selectedComponentNode().el = event.target.value.trim(); }),
    });
    const classInput = el("input", {
      type: "text",
      value: node.class || "",
      onchange: (event) => commitComponentMutation(() => {
        const selected = selectedComponentNode();
        if (event.target.value.trim()) selected.class = event.target.value.trim();
        else delete selected.class;
      }),
    });
    identityGrid.append(propertyField("Element", elementInput), propertyField("Class", classInput));
    if (Array.isArray(node.children) && node.children.length && node.children.every((child) => typeof child === "string")) {
      identityGrid.append(propertyField("Text content", el("textarea", {
        "aria-label": "Text content",
        onchange: (event) => commitComponentMutation(() => { selectedComponentNode().children = [event.target.value]; }),
      }, node.children.join("")), { wide: true }));
    }
  } else {
    identityGrid.append(propertySelect(
      "Component",
      node.component,
      availableComponentNames().map((name) => [name, name]),
      (event) => commitComponentMutation(() => { selectedComponentNode().component = event.target.value; }),
      { wide: true },
    ));
  }

  const layout = node.layout || {};
  const layoutSection = el("section", { class: "property-section" },
    el("div", { class: "property-section-heading" },
      el("h3", { class: "property-section-title" }, "Layout"),
      el("button", {
        type: "button",
        class: `snap-toggle${state.spacingSnap ? " is-active" : ""}`,
        "aria-pressed": String(state.spacingSnap),
        title: state.spacingSnap ? "Unsnap spacing from design tokens" : "Snap spacing to the nearest design token",
        onclick: toggleSpacingSnap,
      }, state.spacingSnap ? "Snapped" : "Free"),
    ),
    el("div", { class: "property-grid" }));
  const layoutGrid = $(".property-grid", layoutSection);
  layoutGrid.append(
    propertySelect("Direction", layout.mode || "", [
      ["", "Unset"], ["none", "None"], ["vertical", "Vertical"], ["horizontal", "Horizontal"], ["grid", "Grid"], ["freeform", "Freeform"],
    ], (event) => commitComponentMutation(() => {
      const selected = selectedComponentNode();
      if (event.target.value === "freeform") ensureComponentSchemaV3();
      selected.layout ||= {};
      if (event.target.value) selected.layout.mode = event.target.value;
      else delete selected.layout.mode;
      if (event.target.value !== "grid") delete selected.layout.columns;
      if (!Object.keys(selected.layout).length) delete selected.layout;
    })),
    spacingCombo("Gap", layout.gap ?? "", (value) => commitComponentMutation(() => {
      const selected = selectedComponentNode();
      selected.layout ||= {};
      if (value !== "") selected.layout.gap = value;
      else delete selected.layout.gap;
      if (!Object.keys(selected.layout).length) delete selected.layout;
    })),
    alignmentControl("Align", "align", layout.align || "", [
      ["", "Unset"], ["start", "Start"], ["center", "Center"], ["end", "End"], ["stretch", "Stretch"], ["baseline", "Baseline"],
    ], (value) => commitComponentMutation(() => {
      const selected = selectedComponentNode();
      selected.layout ||= {};
      if (value) selected.layout.align = value;
      else delete selected.layout.align;
    })),
    alignmentControl("Justify", "justify", layout.justify || "", [
      ["", "Unset"], ["start", "Start"], ["center", "Center"], ["end", "End"], ["space-between", "Space between"],
      ["space-around", "Space around"], ["space-evenly", "Space evenly"],
    ], (value) => commitComponentMutation(() => {
      const selected = selectedComponentNode();
      selected.layout ||= {};
      if (value) selected.layout.justify = value;
      else delete selected.layout.justify;
    })),
    propertyField("Width", el("input", {
      type: "text",
      inputmode: "decimal",
      placeholder: "Unset, hug, fill, or px",
      value: node.geometry?.width ?? layout.width ?? "",
      onchange: (event) => commitComponentMutation(() => {
        const raw = event.target.value.trim();
        const selected = selectedComponentNode();
        window.EditorGeometry.setDimensions(selected, { width: !raw ? undefined : raw === "hug" || raw === "fill" ? raw : Number(raw) }, "component");
        if (typeof selected.layout.width === "number" && Number.isFinite(selected.layout.width)) ensureComponentSchemaV3();
      }),
    })),
    propertyField("Height", el("input", {
      type: "text",
      inputmode: "decimal",
      placeholder: "Unset, hug, fill, or px",
      value: node.geometry?.height ?? layout.height ?? "",
      onchange: (event) => commitComponentMutation(() => {
        const raw = event.target.value.trim();
        const selected = selectedComponentNode();
        window.EditorGeometry.setDimensions(selected, { height: !raw ? undefined : raw === "hug" || raw === "fill" ? raw : Number(raw) }, "component");
        if (typeof selected.layout.height === "number" && Number.isFinite(selected.layout.height)) ensureComponentSchemaV3();
      }),
    })),
  );
  if (layout.mode === "grid") {
    const columns = el("input", {
      type: "number", min: "1", step: "1", value: String(layout.columns || 1),
      onchange: (event) => commitComponentMutation(() => { (selectedComponentNode().layout ||= {}).columns = Math.max(1, Number.parseInt(event.target.value, 10) || 1); }),
    });
    layoutGrid.append(propertyField("Columns", columns));
  }
  const checks = el("div", { class: "property-checks property-field is-wide" });
  for (const [key, label] of [["wrap", "Wrap"], ["grow", "Grow"]]) {
    const input = el("input", {
      type: "checkbox",
      checked: layout[key] ? "checked" : undefined,
      onchange: (event) => commitComponentMutation(() => {
        const selected = selectedComponentNode();
        selected.layout ||= {};
        if (event.target.checked) selected.layout[key] = true;
        else delete selected.layout[key];
      }),
    });
    checks.append(el("label", {}, input, label));
  }
  layoutGrid.append(checks);
  layoutGrid.append(boxEditor("Padding", layout, "padding"));
  window.InspectWorkspace?.appendScaleControl(layoutSection, propertyField);

  const parentPath = state.selection?.path?.slice(0, -2);
  const parentNode = parentPath ? valueAtPath(state.componentsDoc, parentPath) : null;
  const canPosition = parentNode?.layout?.mode === "freeform" || node.position;
  let positionSection = null;
  if (canPosition) {
    const position = node.position || {};
    const coordinate = (axis) => propertyField(axis.toUpperCase(), el("input", {
      type: "number",
      step: "any",
      value: position[axis] ?? 0,
      "data-position-axis": axis,
      onchange: (event) => commitComponentMutation(() => {
        const selected = selectedComponentNode();
        selected.position ||= { mode: "absolute", x: 0, y: 0 };
        selected.position[axis] = event.target.valueAsNumber;
      }),
    }));
    positionSection = el("section", { class: "property-section" },
      el("h3", { class: "property-section-title" }, "Position"),
      el("div", { class: "property-grid" },
        propertySelect("Mode", position.mode || "", [["", "Flow"], ["absolute", "Absolute"]], (event) => commitComponentMutation(() => {
          const selected = selectedComponentNode();
          if (event.target.value === "absolute") {
            ensureComponentSchemaV3();
            selected.position = { mode: "absolute", x: position.x ?? 0, y: position.y ?? 0 };
          }
          else delete selected.position;
        }), { wide: true }),
        ...(position.mode === "absolute" ? [coordinate("x"), coordinate("y")] : [])));
  }

  const appearance = node.appearance || {};
  const linearShape = window.ShapeGeometry.linear(node);
  const radii = (state.tokens?.radii || []).map((token) => token?.name).filter(Boolean);
  const shadows = (state.tokens?.shadows || []).map((token) => token?.name).filter(Boolean);
  const section = (title) => el("section", { class: "property-section" },
    el("h3", { class: "property-section-title" }, title), el("div", { class: "property-grid" }));
  const appearanceSection = section("Appearance");
  const typographySection = section("Typography");
  const fillSection = section("Fill");
  const strokeSection = section("Stroke");
  const effectsSection = section("Effects");
  const appearanceGrid = $(".property-grid", appearanceSection);
  const typographyGrid = $(".property-grid", typographySection);
  const appearanceField = (label, key, options) => propertySelect(
    label,
    appearance[key] || "",
    options,
    (event) => commitComponentMutation(() => setAppearanceOverride(key, event.target.value)),
  );
  if (!linearShape) typographyGrid.append(
    typographyPicker("Text style", appearance.textStyle || "", "textStyle",
      (value) => commitComponentMutation(() => setAppearanceOverride("textStyle", value))),
    typographyPicker("Font family", appearance.fontFamily || "", "fontFamily",
      (value) => commitComponentMutation(() => setAppearanceOverride("fontFamily", value))),
    colorPicker("Text color", appearance.color || "",
      (value) => commitComponentMutation(() => setAppearanceOverride("color", value))),
    appearanceField("Text align", "textAlign", inheritedOptions(["start", "center", "end", "left", "right"], (value) => value[0].toUpperCase() + value.slice(1))));
  if (!linearShape) $(".property-grid", fillSection).append(
    colorPicker("Background", appearance.background || "",
      (value) => commitComponentMutation(() => setAppearanceOverride("background", value)), { wide: true }));
  $(".property-grid", strokeSection).append(
    colorPicker(linearShape ? "Stroke color" : "Border color", appearance.borderColor || "",
      (value) => commitComponentMutation(() => setAppearanceOverride("borderColor", value))),
    pixelNumberbox(linearShape ? "Stroke thickness (px)" : "Border thickness (px)", appearance.borderWidth,
      (value) => commitComponentMutation(() => setAppearanceOverride("borderWidth", value))));
  if (!linearShape && node.shape !== "ellipse") appearanceGrid.append(
    appearanceField("Radius", "radius", [...inheritedOptions(radii), [APPEARANCE_NONE, "None"]]));
  if (!linearShape) $(".property-grid", effectsSection).append(
    appearanceField("Shadow", "shadow", [...inheritedOptions(shadows), [APPEARANCE_NONE, "None"]]));

  layoutGrid.append(boxEditor("Margin", node, "margin", { allowAuto: true }));
  slot.append(identity, ...(positionSection ? [positionSection] : []), layoutSection,
    ...(!linearShape ? [...(node.shape !== "ellipse" ? [appearanceSection] : []), typographySection, fillSection] : []), strokeSection,
    ...(!linearShape ? [effectsSection] : []));
}

function clearDropClasses() {
  window.InspectWorkspace?.clearDrop();
  for (const row of document.querySelectorAll(".component-layer-row")) {
    row.classList.remove("is-drop-before", "is-drop-after", "is-drop-inside");
    delete row.dataset.dropPlacement;
  }
}

function renderComponentLayerNode(node, path, depth, root = false, element = null, parentKey = null, parentPath = null) {
  const label = componentLayerLabel(node);
  const instanceKey = element ? componentInstanceKey(element) : pathKey([parentKey, path]);
  const selected = state.selection?.file === "components.jsonc" && pathKey(path) === pathKey(state.selection.path)
    && state.selection.instanceKey === instanceKey;
  const row = el("div", {
    class: `component-layer-row${selected ? " is-selected" : ""}`,
    draggable: !root && node && typeof node === "object" ? "true" : "false",
    style: `--layer-depth:${depth}`,
    "data-component-layer-path": pathKey(path),
    "data-component-instance-key": instanceKey,
    "data-component-parent-key": parentKey,
    "data-component-parent-path": parentPath ? pathKey(parentPath) : null,
  });
  row.append(el("button", { type: "button", title: label.detail, "aria-pressed": String(selected) },
    el("span", { class: "layer-icon" }, label.icon),
    label.detail,
    node?.id ? el("span", { class: "layer-id" }, ` · ${node.el || node.component || ""}`) : ""));
  row.querySelector("button").addEventListener("click", () => {
    if (element) {
      window.InspectWorkspace?.rememberSelection(element);
      window.InspectCanvas?.reveal(element);
    }
    selectDesignPath("components.jsonc", path, label.detail, instanceKey);
    [...document.querySelectorAll("[data-component-layer-path]")]
      .find((row) => row.dataset.componentInstanceKey === instanceKey)?.querySelector("button")?.focus({ preventScroll: true });
  });
  if (!root && node && typeof node === "object") {
    row.addEventListener("dragstart", (event) => {
      state.dragPath = path.slice();
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", pathKey(path));
    });
    row.addEventListener("dragend", () => {
      state.dragPath = null;
      clearDropClasses();
    });
  }
  if (node && typeof node === "object") {
    row.addEventListener("dragover", (event) => {
      clearDropClasses();
      if (!state.dragPath || state.dragPath[1] !== path[1] || isPathPrefix(state.dragPath, path)) return;
      const ratio = (event.clientY - row.getBoundingClientRect().top) / row.getBoundingClientRect().height;
      const placement = !root && ratio < .28 ? "before" : !root && ratio > .72 ? "after" : (window.DSComp.canContainComponentChildren(node) ? "inside" : "before");
      try { window.DSComp.componentDropDestination(state.componentsDoc, path, placement, state.dragPath); }
      catch (error) { window.InspectWorkspace?.announce(error.message); return; }
      event.preventDefault();
      event.stopPropagation();
      row.dataset.dropPlacement = placement;
      row.classList.add(`is-drop-${placement}`);
      window.InspectWorkspace?.showTreeDrop(path, placement, element);
      event.dataTransfer.dropEffect = "move";
    });
    row.addEventListener("drop", (event) => {
      if (!state.dragPath || !row.dataset.dropPlacement) return;
      event.preventDefault();
      event.stopPropagation();
      const source = state.dragPath.slice();
      const placement = row.dataset.dropPlacement;
      state.dragPath = null;
      clearDropClasses();
      commitComponentMutation(() => window.DSComp.moveComponentNode(state.componentsDoc, source, path, placement));
    });
  }
  row.addEventListener("pointerenter", () => window.InspectWorkspace?.hoverPath(path, element));
  row.addEventListener("pointerleave", () => window.InspectWorkspace?.hoverPath(null));
  const fragment = document.createDocumentFragment();
  fragment.append(row);
  if (element) {
    const definitionPath = element.dataset.dsDefinitionPath ? JSON.parse(element.dataset.dsDefinitionPath) : path;
    const children = valueAtPath(state.componentsDoc, definitionPath)?.children;
    for (const [index, child] of [...element.childNodes].entries()) {
      const childPath = child.nodeType === Node.ELEMENT_NODE ? renderedNodePath(child)
        : child.nodeType === Node.TEXT_NODE && Array.isArray(children) && typeof children[index] === "string"
          ? [...definitionPath, "children", index] : null;
      if (!childPath) continue;
      const childNode = valueAtPath(state.componentsDoc, childPath);
      if (childNode === undefined) continue;
      fragment.append(renderComponentLayerNode(childNode, childPath, depth + 1, false,
        child.nodeType === Node.ELEMENT_NODE ? child : null, instanceKey, path));
    }
  } else if (node && typeof node === "object") {
    for (const [index, child] of (Array.isArray(node.children) ? node.children : []).entries()) {
      fragment.append(renderComponentLayerNode(child, [...path, "children", index], depth + 1, false, null, instanceKey, path));
    }
  }
  return fragment;
}

let componentLayerScrollTop = 0;

function setComponentLayersExpanded(expanded) {
  const content = $("#inspect-layers-content");
  const list = $("#component-layer-tree");
  if (!content.hidden) componentLayerScrollTop = list.scrollTop;
  content.hidden = !expanded;
  $("#layers-toggle-btn").setAttribute("aria-expanded", String(expanded));
  if (expanded) list.scrollTop = componentLayerScrollTop;
}

function renderComponentLayers() {
  const slot = $("#component-layer-tree");
  if (!$("#inspect-layers-content").hidden) componentLayerScrollTop = slot.scrollTop;
  const scrollLeft = slot.scrollLeft;
  slot.replaceChildren();
  for (const preview of document.querySelectorAll("#inspect-viewport .preview[data-design-path]")) {
    const path = JSON.parse(preview.dataset.designPath);
    const component = valueAtPath(state.componentsDoc, path);
    if (!component?.root) continue;
    const group = el("section", { class: "component-layer-group" },
      el("div", { class: "component-layer-name" }, component.name));
    group.append(renderComponentLayerNode(component.root, [...path, "root"], 0, true, preview.querySelector("[data-ds-node-path]")));
    slot.append(group);
  }
  if (!slot.childNodes.length) slot.append(el("div", { class: "properties-empty" }, "No component layers on this page."));
  if (!$("#inspect-layers-content").hidden) slot.scrollTop = componentLayerScrollTop;
  slot.scrollLeft = scrollLeft;
}

function revealSelectedComponentLayer() {
  if (!state.inspectMode || state.selection?.file !== "components.jsonc") return;
  const list = $("#component-layer-tree");
  const row = [...list.querySelectorAll("[data-component-layer-path]")]
    .find((row) => row.dataset.componentInstanceKey === state.selection.instanceKey);
  if (!row) return;
  if ($("#inspect-layers-content").hidden) setComponentLayersExpanded(true);
  const bounds = list.getBoundingClientRect();
  const selected = row.getBoundingClientRect();
  if (selected.top < bounds.top) list.scrollTop += selected.top - bounds.top;
  else if (selected.bottom > bounds.bottom) list.scrollTop += selected.bottom - bounds.bottom;
}

function renderInspector() {
  const selection = state.selection;
  if (selection?.file === "components.jsonc") {
    const element = findRenderedComponent(selection.path, selection.instanceKey);
    if (element) {
      selection.instanceKey = componentInstanceKey(element);
      window.InspectWorkspace?.rememberSelection(element);
    }
  }
  const valid = !!selection;
  $("#inspect-title").textContent = valid ? selection.label : "No selection";
  $("#inspect-attach-btn").disabled = !valid;
  $("#inspect-error").textContent = "";
  renderComponentProperties();
  renderComponentLayers();
  const editable = !!selectedComponentNode() && state.selection.path.at(-2) === "children";
  $("#layers-duplicate-btn").disabled = !editable;
  $("#layers-delete-btn").disabled = !editable;
  updateHistoryButtons();
  window.InspectWorkspace?.refresh();
}

function applyInspectHighlight() {
  for (const node of document.querySelectorAll("[data-design-inspect], [data-ds-node-path]")) {
    const file = node.dataset.designFile || (node.dataset.dsNodePath ? "components.jsonc" : "");
    const path = node.dataset.designPath || node.dataset.dsNodePath;
    const selected = state.selection && file === state.selection.file && path === JSON.stringify(state.selection.path)
      && (!node.dataset.dsNodePath || componentInstanceKey(node) === state.selection.instanceKey);
    node.classList.toggle("is-inspected", !!selected);
    if (node.dataset.dsNodePath) {
      const nodePath = renderedNodePath(node);
      if (!nodePath) continue;
      const componentNode = valueAtPath(state.componentsDoc, nodePath);
      const parentNode = valueAtPath(state.componentsDoc, nodePath.slice(0, -2));
      node.classList.toggle("is-freeform-movable",
        componentNode?.position?.mode === "absolute" && parentNode?.layout?.mode === "freeform");
    }
  }
}

function renderedNodePath(element) {
  try {
    const path = JSON.parse(element?.dataset?.dsNodePath || "");
    return Array.isArray(path) ? path : null;
  } catch {
    return null;
  }
}

function componentInstanceKey(element) {
  const preview = element.closest(".preview");
  const parts = [];
  for (let node = element; node && node !== preview; node = node.parentElement) {
    if (node.dataset.dsNodePath) parts.unshift([node.dataset.dsComponent, node.dataset.dsNodeId || node.dataset.dsNodePath]);
  }
  return pathKey([preview?.dataset.designPath, ...parts]);
}

function findRenderedComponent(path, instanceKey = null) {
  const candidates = [...document.querySelectorAll("#inspect-viewport [data-ds-node-path]")]
    .filter((element) => element.dataset.dsNodePath === pathKey(path));
  if (!instanceKey) return candidates[0];
  const previous = JSON.parse(instanceKey);
  // Keep the same reference branch when an edit changes the leaf's ID or path.
  const score = (element) => {
    const key = JSON.parse(componentInstanceKey(element));
    let length = 0;
    while (length < previous.length && length < key.length && pathKey(previous[length]) === pathKey(key[length])) length++;
    return length;
  };
  return candidates.sort((a, b) => score(b) - score(a))[0];
}

function selectComponentParent() {
  const row = [...document.querySelectorAll("[data-component-instance-key]")]
    .find((row) => row.dataset.componentInstanceKey === state.selection?.instanceKey);
  if (row?.dataset.componentParentPath) {
    const path = JSON.parse(row.dataset.componentParentPath);
    selectDesignPath("components.jsonc", path, componentLayerLabel(valueAtPath(state.componentsDoc, path)).detail, row.dataset.componentParentKey);
  }
}

function freeformDragTarget(start) {
  let element = start?.closest?.("[data-ds-node-path]");
  while (element && $("#app").contains(element)) {
    const path = renderedNodePath(element);
    if (!path) {
      element = element.parentElement?.closest?.("[data-ds-node-path]");
      continue;
    }
    const node = valueAtPath(state.componentsDoc, path);
    const parentPath = path.slice(0, -2);
    const parent = valueAtPath(state.componentsDoc, parentPath);
    if (node?.position?.mode === "absolute" && parent?.layout?.mode === "freeform") {
      return { element, path, node, parentElement: element.offsetParent || element.parentElement };
    }
    element = element.parentElement?.closest?.("[data-ds-node-path]");
  }
  return null;
}

function updateFreeformPosition(path, x, y) {
  const key = pathKey(path);
  for (const element of document.querySelectorAll("[data-ds-node-path]")) {
    if (element.dataset.dsNodePath !== key) continue;
    element.style.left = `${x}px`;
    element.style.top = `${y}px`;
  }
  for (const axis of ["x", "y"]) {
    const input = $(`[data-position-axis="${axis}"]`);
    if (input) input.value = String(axis === "x" ? x : y);
  }
}

function beginFreeformDrag(event) {
  if (!state.inspectMode || event.button !== 0 || state.freeformDrag || window.InspectCanvas?.panning() || window.InspectWorkspace?.busy() || window.InspectWorkspace?.wantsCreate()) return;
  const target = freeformDragTarget(event.target);
  if (!target) return;
  const parentRect = target.parentElement?.getBoundingClientRect();
  const scaleX = parentRect && target.parentElement.offsetWidth ? parentRect.width / target.parentElement.offsetWidth : 1;
  const scaleY = parentRect && target.parentElement.offsetHeight ? parentRect.height / target.parentElement.offsetHeight : 1;
  state.freeformDrag = {
    ...target,
    pointerId: event.pointerId,
    before: clone(state.componentsDoc),
    startX: event.clientX,
    startY: event.clientY,
    originX: target.node.position.x,
    originY: target.node.position.y,
    scaleX: scaleX || 1,
    scaleY: scaleY || 1,
    active: false,
    moved: false,
  };
}

function moveFreeformDrag(event) {
  const drag = state.freeformDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  const deltaX = event.clientX - drag.startX;
  const deltaY = event.clientY - drag.startY;
  if (!drag.active) {
    if (Math.hypot(deltaX, deltaY) < 4) return;
    drag.active = true;
    selectDesignPath("components.jsonc", drag.path, componentLayerLabel(drag.node).detail, componentInstanceKey(drag.element));
    drag.element.classList.add("is-freeform-dragging");
    document.body.classList.add("freeform-drag-active");
    drag.element.setPointerCapture?.(event.pointerId);
  }
  const x = Math.round(drag.originX + deltaX / drag.scaleX);
  const y = Math.round(drag.originY + deltaY / drag.scaleY);
  if (x === drag.node.position.x && y === drag.node.position.y) return;
  drag.moved = true;
  drag.node.position.x = x;
  drag.node.position.y = y;
  updateFreeformPosition(drag.path, x, y);
  window.InspectWorkspace?.refreshBounds();
  event.preventDefault();
}

function finishFreeformDrag(event, cancelled = false) {
  const drag = state.freeformDrag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  state.freeformDrag = null;
  if (!drag.active) return;
  drag.element.releasePointerCapture?.(event.pointerId);
  drag.element.classList.remove("is-freeform-dragging");
  document.body.classList.remove("freeform-drag-active");
  state.suppressInspectClickUntil = Date.now() + 500;
  if (cancelled) {
    drag.node.position.x = drag.originX;
    drag.node.position.y = drag.originY;
    updateFreeformPosition(drag.path, drag.originX, drag.originY);
  } else if (drag.moved && (drag.node.position.x !== drag.originX || drag.node.position.y !== drag.originY)) {
    state.componentPast.push(drag.before);
    if (state.componentPast.length > 50) state.componentPast.shift();
    state.componentFuture = [];
    state.design.componentsDoc = state.componentsDoc;
    markComponentsDirty();
    renderInspector();
    applyInspectHighlight();
    postDesignSelection();
  }
  window.InspectWorkspace?.refreshBounds();
  event.preventDefault();
  event.stopImmediatePropagation();
}

function cancelFreeformDrag() {
  const drag = state.freeformDrag;
  if (!drag) return;
  finishFreeformDrag({
    pointerId: drag.pointerId,
    preventDefault() {},
    stopImmediatePropagation() {},
  }, true);
}

function selectionPayload() {
  if (!state.selection) return null;
  const value = valueAtPath(selectionRoot(state.selection.file), state.selection.path);
  return {
    file: state.selection.file,
    path: state.selection.path,
    jsonPointer: pointerFor(state.selection.path),
    label: state.selection.label,
    value,
    draft: state.selection.file === "components.jsonc" ? state.componentsDirty : state.dirty,
  };
}

function postDesignSelection() {
  const selection = selectionPayload();
  if (!selection) return;
  api("/api/design/select", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(selection),
  }).catch(() => {});
}

async function attachDesignSelection() {
  const selection = selectionPayload();
  if (!selection) return;
  const button = $("#inspect-attach-btn");
  try {
    button.disabled = true;
    const result = await api("/api/design/attach", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(selection),
    });
    button.textContent = "Sent";
    setTimeout(() => { button.textContent = "Send to chat"; button.disabled = false; }, 1400);
    return result;
  } catch (error) {
    button.disabled = false;
    $("#inspect-error").textContent = error.message || String(error);
  }
}

/* ---------- section renderers ---------- */

function pageActionIcon(action = "edit") {
  const paths = {
    edit: "m16 3 5 5-12 12-6 1 1-6ZM14 5l5 5",
    done: "m5 12 4 4L19 6",
    up: "M12 19V5m-7 7 7-7 7 7",
    down: "M12 5v14m-7-7 7 7 7-7",
  };
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", paths[action]);
  icon.append(path);
  return icon;
}

function inlineTextField(label, input, { preview, showLabel = true } = {}) {
  const value = preview || el("div", { class: "inline-text-value" });
  const updatePreview = () => {
    if (!preview) value.textContent = input.value || "Not set";
  };
  updatePreview();
  input.classList.add("inline-text-input");
  input.setAttribute("aria-label", label);
  input.hidden = true;
  input.readOnly = true;
  const edit = el("button", {
    type: "button", class: "panel-icon-btn inline-text-edit",
    "aria-label": `Edit ${label}`, title: `Edit ${label}`,
    onmousedown: (event) => {
      // Keep the previous editor from collapsing under this click before mouseup.
      if (event.button === 0 && document.activeElement?.matches(".inline-text-input")) event.preventDefault();
    },
    onclick: () => {
      if (state.inspectMode) return;
      value.hidden = true;
      edit.hidden = true;
      input.hidden = false;
      input.readOnly = false;
      input.focus();
    },
  });
  edit.append(pageActionIcon());
  const finish = () => {
    updatePreview();
    input.readOnly = true;
    input.hidden = true;
    value.hidden = false;
    edit.hidden = false;
  };
  input.addEventListener("input", updatePreview);
  input.addEventListener("blur", finish);
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Escape" || (event.key === "Enter" && (input.tagName !== "TEXTAREA" || event.ctrlKey || event.metaKey))) {
      event.preventDefault();
      finish();
      edit.focus();
    }
  });
  return el("div", { class: "editable inline-text-field" },
    showLabel ? el("label", {}, label) : "",
    el("div", { class: "inline-text-row" }, value, input, edit));
}

function portFields(obj, { withScope = false } = {}) {
  const rows = [];
  if (withScope) {
    const areaIn = el("input", { type: "text", value: obj.area || "", placeholder: "e.g. chat",
      oninput: (e) => { obj.area = e.target.value; markDirty(); } });
    const compIn = el("input", { type: "text", value: (obj.components || []).join(", "), placeholder: "e.g. ChatBubble, ChatComposer",
      oninput: (e) => { obj.components = e.target.value.split(",").map((s) => s.trim()).filter(Boolean); markDirty(); } });
    rows.push(
      inlineTextField("Area", areaIn),
      inlineTextField("Components (comma-separated)", compIn),
    );
  }
  const shipsIn = el("input", { type: "text", value: obj.authoritySource || "", placeholder: "ships as — e.g. Native WinUI 3 / C#",
    oninput: (e) => { obj.authoritySource = e.target.value; markDirty(); } });
  const syncIn = el("input", { type: "text", value: obj.syncSource || "", placeholder: "sync source — e.g. https://github.com/microsoft/win-dev-skills",
    oninput: (e) => { obj.syncSource = e.target.value; markDirty(); } });
  const helperIn = el("input", { type: "text", value: obj.helperAgent || "", placeholder: "helper agent (optional) — e.g. win-dev-skills",
    oninput: (e) => { obj.helperAgent = e.target.value; markDirty(); } });
  const ownerIn = el("input", { type: "text", value: obj.owner || "", placeholder: "owner (optional) — who owns the canonical implementation",
    oninput: (e) => { obj.owner = e.target.value; markDirty(); } });
  rows.push(
    inlineTextField("Authority source (ships as)", shipsIn),
    inlineTextField("Sync source (port reference/skill)", syncIn),
    inlineTextField("Helper agent (optional)", helperIn),
    inlineTextField("Owner (optional)", ownerIn),
  );
  return rows;
}

function renderAuthority(t) {
  const a = (t.authority && typeof t.authority === "object") ? t.authority : (t.authority = {});
  if (typeof a.designSource !== "string" || !a.designSource) a.designSource = "self";
  if (!Array.isArray(a.portOverrides)) a.portOverrides = [];

  const wrap = el("div", { class: "authority", style: "margin-top:14px" }, el("label", {}, "Authority — design vs. port"));
  wrap.append(el("div", { class: "muted", style: "margin-top:4px" },
    "These files are the source of truth for design (framework-agnostic). Port targets say what each surface ships as and which reference/skill to port the design with — leave empty for web/JSX repos where these files are also the implementation."));

  // Default port target (app-wide). The checkbox/fields track whether the object
  // exists so they appear the moment you toggle it on; whether it actually "counts"
  // as a port (preview-only mode, validation) is decided by hasPort() once filled.
  const hasDefaultPort = !!a.port && typeof a.port === "object";
  const defBody = el("div", { class: "authority-port", style: hasDefaultPort ? "" : "display:none" });
  if (hasDefaultPort) defBody.append(...portFields(a.port));
  const defToggle = el("label", { class: "authority-toggle", style: "margin-top:10px;display:block" },
    el("input", { type: "checkbox", checked: hasDefaultPort ? "checked" : undefined,
      onchange: (e) => {
        if (e.target.checked) { a.port = a.port || { authoritySource: "", syncSource: "", helperAgent: "" }; }
        else { a.port = null; }
        markDirty(); render();
      } }),
    " This app has a default port target (ships as native/other, not the JSX itself)");
  wrap.append(defToggle, defBody);

  // App-wide ownership + sync process for the canonical implementation. Most
  // relevant when a port target exists (native/other is canonical), but harmless
  // to record either way — it names who keeps the derived examples aligned.
  const ownerIn = el("input", { type: "text", value: a.owner || "", placeholder: "e.g. @openclaw/windows-ui",
    oninput: (e) => { a.owner = e.target.value; markDirty(); } });
  const syncProcIn = el("input", { type: "text", value: a.syncProcess || "", placeholder: "e.g. Regenerated from XAML each release; see docs/design-sync.md",
    oninput: (e) => { a.syncProcess = e.target.value; markDirty(); } });
  wrap.append(el("div", { class: "faces", style: "margin-top:10px;grid-template-columns:1fr 1fr;display:grid;gap:12px" },
    inlineTextField("Implementation owner (optional)", ownerIn),
    inlineTextField("Sync process (optional)", syncProcIn)));

  // Per-area overrides.
  wrap.append(el("div", { class: "muted", style: "margin-top:12px;font-weight:600" }, "Per-area overrides"));
  a.portOverrides.forEach((o, i) => {
    const card = el("div", { class: "authority-override" }, ...portFields(o, { withScope: true }));
    card.append(el("button", { class: "btn", style: "margin-top:8px",
      onclick: () => { a.portOverrides.splice(i, 1); markDirty(); render(); } }, "Remove override"));
    wrap.append(card);
  });
  wrap.append(el("button", { class: "btn", style: "margin-top:8px",
    onclick: () => { a.portOverrides.push({ area: "", components: [], authoritySource: "", syncSource: "", helperAgent: "" }); markDirty(); render(); } },
    "Add area override"));

  return wrap;
}

function renderBrand(t) {
  const b = t.brand || (t.brand = {});
  const text = (key, label, className, { multiline = false, list = false, id } = {}) => {
    const preview = el("div", { class: className, id });
    const update = () => {
      if (key === "personality") preview.replaceChildren(...(b[key] || []).map((item) => el("span", { class: "chip" }, item)));
      else preview.textContent = list ? (b[key] || []).join("; ") : b[key] || "";
      if (!preview.textContent) preview.textContent = key === "name" ? "Untitled" : "Not set";
    };
    const input = el(multiline ? "textarea" : "input", {
      ...(multiline ? { rows: "3" } : { type: "text" }),
      oninput: (event) => {
        b[key] = list ? event.target.value.split("\n").map((item) => item.trim()).filter(Boolean) : event.target.value;
        update();
        markDirty();
      },
    });
    input.value = list ? (b[key] || []).join("\n") : b[key] || "";
    update();
    return inlineTextField(label, input, { preview, showLabel: !id });
  };
  return inspectable(el("section", { class: "block" },
    renderBrandHero(t),
    el("div", { class: "brand" },
      text("name", "Brand name", "name", { id: "brand-name" }),
      text("tagline", "Tagline", "tagline", { id: "brand-tag" }),
      text("description", "Description (app / project context for codegen)", "brand-desc", { id: "brand-desc", multiline: true }),
      text("personality", "Personality (one per line)", "chips", { multiline: true, list: true }),
      text("voice", "Voice", "muted", { multiline: true }),
      text("antiReferences", "Avoid (one per line)", "muted", { multiline: true, list: true }),
    ),
  ), "design.json", ["brand"], "Brand");
}

function renderConfigurationPage(t) {
  return inspectable(el("section", { class: "block" },
    el("h2", { class: "page-title" }, "Configuration"),
    renderAuthority(t),
  ), "design.json", ["authority"], "Authority");
}

function renderColors(t) {
  const list = colorList(t);
  const previewOnly = hasPort(t);
  const section = inspectable(el("section", { class: "block" }, el("h2", {}, "Color")), "design.json", ["colors"], "Colors");
  section.append(el("div", { class: "muted", style: "margin:-6px 0 12px" },
    previewOnly
      ? el("span", {}, "Previewing ", el("strong", {}, THEME_LABEL[state.theme]),
          " — these hex values are preview-only swatches. Bind each color's ",
          el("span", { class: "mono" }, "resource"), " key in code, never the raw hex.")
      : el("span", {}, "Previewing ", el("strong", {}, THEME_LABEL[state.theme]), " theme.")));
  const grid = el("div", { class: "swatches" });
  list.forEach((c, i) => {
    const shown = colorValueForTheme(c, state.theme);
    const colorIn = el("input", { type: "color", value: /^#([0-9a-f]{6})$/i.test(shown) ? shown : "#000000",
      oninput: (e) => {
        setColorValueForTheme(list[i], state.theme, e.target.value);
        if (Array.isArray(t.colors)) setColorValueForTheme(t.colors[i], state.theme, e.target.value);
        fill.style.background = e.target.value; valEl.textContent = e.target.value; applyVars(); markDirty();
      } });
    const fill = el("div", { class: "chipfill", style: `background:${shown}` });
    const valEl = el("span", { class: "val mono" }, shown);
    const themeChips = el("div", { class: "theme-chips" });
    if (c.themes && typeof c.themes === "object") {
      for (const th of THEMES) {
        const v = c.themes[th];
        if (!v) continue;
        themeChips.append(el("span", { class: "theme-chip" + (th === state.theme ? " is-active" : ""), title: `${THEME_LABEL[th]}: ${v}` },
          el("span", { class: "dot", style: `background:${v}` }), th === "highContrast" ? "HC" : THEME_LABEL[th]));
      }
    }
    grid.append(inspectable(el("div", { class: "swatch" }, fill,
      el("div", { class: "meta" },
        el("div", { class: "row" }, el("span", { class: "name" }, c.name), colorIn),
        el("div", { class: "row" }, valEl),
        c.resource ? el("div", { class: "resource mono", title: "Canonical implementation resource key" }, "→ " + c.resource) : "",
        themeChips.childNodes.length ? themeChips : "",
        c.usage ? el("div", { class: "usage" }, c.usage) : "",
      )), "design.json", Array.isArray(t.colors) ? ["colors", i] : ["colors", c.name], `Color: ${c.name}`));
  });
  section.append(grid);
  return section;
}

function renderTypography(t) {
  const ty = t.typography || {};
  const facesWrap = el("div", { class: "faces" });
  for (const role of ["display", "body", "mono"]) {
    const f = ty[role];
    if (!f) continue;
    const input = el("input", { type: "text", value: f.family || "",
      oninput: (e) => { f.family = e.target.value; applyVars(); markDirty(); sample.style.fontFamily = e.target.value; } });
    const sample = el("div", { style: `font-family:${f.family};font-size:20px` }, role === "mono" ? "0123 const x = 42;" : "The quick brown fox");
    facesWrap.append(el("div", { class: "face" }, el("div", { class: "k" }, role), el("div", { class: "editable" }, sample, input)));
  }
  const scaleWrap = el("div", {});
  for (const [index, s] of (ty.scale || []).entries()) {
    const fam = s.family || (s.role === "display" ? "var(--font-display)" : s.role === "mono" ? "var(--font-mono)" : "var(--font-body)");
    scaleWrap.append(inspectable(el("div", { class: "type-row" },
      el("div", { class: "tag mono" }, `${s.name} · ${s.size}/${s.lineHeight} · ${s.weight}`),
      el("div", { style: `font-family:${fam};font-size:${s.size};line-height:${s.lineHeight};font-weight:${s.weight};letter-spacing:${s.tracking || "normal"}` }, "Design is how it works"),
    ), "design.json", ["typography", "scale", index], `Type style: ${s.name}`));
  }
  return inspectable(el("section", { class: "block" }, el("h2", {}, "Typography"), facesWrap, scaleWrap), "design.json", ["typography"], "Typography");
}

function renderScales(t, kind) {
  const sp = el("div", { class: "scale-strip" });
  for (const [index, s] of (t.spacing?.scale || []).entries()) sp.append(inspectable(el("div", { class: "space-demo" }, el("div", { class: "bar", style: `width:${s.value}` }), el("span", { class: "tag mono" }, `${s.name}·${s.value}`)), "design.json", ["spacing", "scale", index], `Spacing: ${s.name}`));
  const rad = el("div", { class: "scale-strip" });
  for (const [index, r] of (t.radii || []).entries()) rad.append(inspectable(el("div", { class: "radius-demo" }, el("div", { class: "box", style: `border-radius:${r.value}` }), el("span", { class: "tag mono" }, `${r.name}·${r.value}`)), "design.json", ["radii", index], `Radius: ${r.name}`));
  const sh = el("div", { class: "scale-strip" });
  for (const [index, s] of (t.shadows || []).entries()) sh.append(inspectable(el("div", { class: "shadow-demo" }, el("div", { class: "box", style: `box-shadow:${s.value}` }), el("span", { class: "tag mono" }, s.name)), "design.json", ["shadows", index], `Shadow: ${s.name}`));
  const sections = {
    spacing: ["Spacing", sp],
    radii: ["Radii", rad],
    shadows: ["Shadows", sh],
  };
  const [label, strip] = sections[kind];
  return inspectable(el("section", { class: "block" }, el("h2", {}, label), strip), "design.json", [kind], label);
}

function renderPrinciples(t) {
  if (!(t.principles || []).length) return "";
  return inspectable(el("section", { class: "block" }, el("h2", {}, "Principles"),
    el("ul", { class: "principles" }, ...t.principles.map((p, index) => inspectable(el("li", {}, p), "design.json", ["principles", index], `Principle ${index + 1}`)))),
    "design.json", ["principles"], "Principles");
}

/* ---------- component previews (pure JSON interpreter, no React/Babel) ---------- */

// The interpreter (components-render.mjs) loads as a deferred ESM module and sets
// window.DSComp; briefly wait for it in case a render races the module load.
function whenDSComp(timeoutMs = 3000) {
  if (window.DSComp) return Promise.resolve(true);
  return new Promise((resolve) => {
    const t0 = Date.now();
    const iv = setInterval(() => {
      if (window.DSComp || Date.now() - t0 > timeoutMs) { clearInterval(iv); resolve(!!window.DSComp); }
    }, 15);
  });
}

function renderComponents(t, doc, { names, heading = "Components" } = {}) {
  const section = el("section", { class: "block" });
  if (heading) section.append(el("h2", {}, heading));
  if (names !== undefined && (!Array.isArray(names) || names.some((name) => typeof name !== "string" || !name.trim()))) {
    section.append(el("div", { class: "err" }, "Page components must be an array of component names."));
    return section;
  }
  const DS = window.DSComp;
  const availableNames = DS && doc ? DS.componentNames(doc) : [];
  const unknown = (names || []).filter((name) => !availableNames.includes(name));
  if (unknown.length) {
    section.append(el("div", { class: "banner warn" }, "Components not defined in components.jsonc: " + unknown.join(", ") + "."));
  }
  if (!doc || !availableNames.length) {
    section.append(el("div", { class: "muted" }, "No components.jsonc yet."));
    return section;
  }
  const previewNames = Array.isArray(names)
    ? names.filter((name) => availableNames.includes(name))
    : availableNames;
  if (!previewNames.length) {
    section.append(el("div", { class: "muted" }, "No components selected for this page."));
    return section;
  }

  for (const name of previewNames) {
    const componentIndex = doc.components.findIndex((component) => component?.name === name);
    const card = inspectable(el("div", { class: "preview" }), "components.jsonc", ["components", componentIndex], `Component: ${name}`);
    const head = el("div", { class: "head" }, el("span", { class: "cname" }, name));
    card.append(head);
    const stage = el("div", { class: "stage" });
    const surface = el("div", { class: "ds-preview-surface", style: "padding:20px" });
    stage.append(surface);
    card.append(stage);

    try {
      const dom = DS.renderComponent(doc, name, {});
      if (dom) surface.append(dom);
      if (dom?.matches?.("[data-ds-states]") || dom?.querySelector?.("[data-ds-states]")) {
        const select = el("select", { "aria-label": `${name} preview state` },
          ...[["live", "Live"], ["rest", "Rest"], ["hover", "Hover"], ["pressed", "Pressed"], ["hoverPressed", "Hover + pressed"], ["disabled", "Disabled"]]
            .map(([value, label]) => el("option", { value }, label)));
        select.disabled = state.inspectMode;
        select.addEventListener("change", () => window.DSInteractions.forceState(dom, select.value));
        head.append(el("label", { class: "preview-state" }, "State", select));
      }
    } catch (e) {
      const msg = String(e && e.message ? e.message : e);
      surface.append(el("div", { class: "err" }, "Render error: " + msg));
    }

    card.append(el("details", { class: "src" },
      el("summary", {}, "Definition"),
      el("pre", { class: "mono" }, el("code", {}, componentDefJson(doc, name)))));
    section.append(card);
  }
  return section;
}

function checkComponentPreviews(doc) {
  state.componentBuildError = null;
  const DS = window.DSComp;
  if (!DS || !doc) return;
  for (const name of DS.componentNames(doc)) {
    try { window.DSInteractions.disposeTree(DS.renderComponent(doc, name, {})); }
    catch (error) {
      state.componentBuildError = String(error && error.message ? error.message : error);
      return;
    }
  }
}

function renderBrandPage(t) {
  const page = document.createDocumentFragment();
  if (state.design.parseError) {
    page.append(el("div", { class: "banner warn" }, "The design system could not be loaded. Saving is blocked until this is resolved: " + state.design.parseError));
    return page;
  }
  for (const warning of state.design.warnings || []) page.append(el("div", { class: "banner warn" }, warning));
  if (state.mode === "proposal") page.append(proposalBar());
  else if (state.design.source === "sample") page.append(onboarding());
  page.append(renderBrand(t), renderFoundationSections(t, "brand"));
  if (state.design.format === "markdown" && state.design.principlesMarkdown) {
    page.append(el("details", { class: "src" },
      el("summary", {}, "DESIGN.md rationale (edit in the file; preserved when saving tokens)"),
      el("pre", {}, state.design.principlesMarkdown)));
  }
  return page;
}

function renderFoundationSections(t, pageId) {
  const content = el("div", { class: "foundation-sections" });
  const errors = BrandLayout.validateBrandLayout(t);
  if (errors.length) {
    content.append(el("div", { class: "err", role: "alert" }, errors.join(" ")));
    return content;
  }
  for (const id of BrandLayout.foundationSectionsForPage(t, pageId)) {
    const renderers = { colors: renderColors, typography: renderTypography, principles: renderPrinciples };
    content.append(el("div", { "data-foundation-section": id },
      renderers[id] ? renderers[id](t) : renderScales(t, id)));
  }
  return content;
}

function renderBrandHero(t) {
  const hero = t.brand?.hero;
  if (!hero || typeof hero.html !== "string" || !hero.html.trim()) return "";
  const errors = BrandLayout.validateBrandLayout({ brand: { hero } });
  if (errors.length) return el("div", { class: "err", role: "alert" }, errors.join(" "));
  const wrap = el("div", { class: "brand-hero" });
  const preview = el("div", { class: "brand-hero-preview" });
  const update = () => {
    preview.replaceChildren();
    if (heroHidden) preview.append(el("p", { class: "muted" }, "Hero hidden. Animation and scripts are stopped."));
    else preview.append(el("iframe", {
      class: "brand-hero-frame", title: hero.title || "Brand hero banner",
      sandbox: "allow-scripts", referrerpolicy: "no-referrer",
      style: `height:${hero.height ?? 240}px`,
      srcdoc: BrandLayout.heroDocument(hero.html, cssVarsFromTokens(t, state.theme)),
    }));
  };
  const toggle = el("button", {
    type: "button", class: "btn hero-visibility", "aria-pressed": String(heroHidden),
    onclick: () => {
      heroHidden = !heroHidden;
      toggle.textContent = heroHidden ? "Show hero" : "Hide hero";
      toggle.setAttribute("aria-pressed", String(heroHidden));
      update();
    },
  }, heroHidden ? "Show hero" : "Hide hero");
  update();
  wrap.append(toggle, preview);
  return wrap;
}

const BUILTIN_PAGES = Object.freeze([
  {
    id: "brand",
    label: "Brand",
    description: "Identity, tokens, and principles",
    render: (tokens) => renderBrandPage(tokens),
  },
  {
    id: "components",
    label: "Components",
    description: "Live patterns and definitions",
    render: (tokens) => renderComponentsPage(tokens),
  },
  {
    id: "configuration",
    label: "Configuration",
    description: "Design authority and port targets",
    render: (tokens) => renderConfigurationPage(tokens),
  },
]);

function userPages() {
  return Array.isArray(state.tokens?.pages)
    ? state.tokens.pages.filter((page) => page && typeof page === "object" && typeof page.id === "string" && page.id && !BUILTIN_PAGES.some((builtin) => builtin.id === page.id) && typeof page.name === "string")
    : [];
}

function pageRegistry() {
  return [
    ...BUILTIN_PAGES.filter((page) => page.id !== "configuration"),
    ...userPages().map((page) => ({
      id: page.id,
      label: page.name || "Untitled page",
      description: page.description || "Custom design-system page",
      render: (tokens) => renderUserPage(tokens, page),
    })),
    BUILTIN_PAGES.find((page) => page.id === "configuration"),
  ];
}

function activePage() {
  return pageRegistry().find((page) => page.id === state.page) || BUILTIN_PAGES[0];
}

function pageNavigationButton(id) {
  return [...document.querySelectorAll(".page-nav-link")].find((node) => node.dataset.pageId === (id ?? ""));
}

async function selectPage(id) {
  if (id === null ? !state.organization : !pageRegistry().some((page) => page.id === id)) return;
  if ((state.organization ? state.organization.pageId : state.page) === id) return;
  if (id !== null) state.page = id;
  if (state.inspectMode) state.selection = null;
  if (id === "brand" || id === "configuration") state.organization = null;
  if (state.organization) state.organization.pageId = id;
  state.editingPage = state.organization ? state.page : null;
  await render();
  pageNavigationButton(id)?.focus({ preventScroll: true });
}

function renderPageHeader(page) {
  const editing = state.editingPage === page.id && !state.inspectMode;
  return el("header", { class: "page-header inline-text-field inline-text-row" },
    el("h2", { class: "page-title" }, page.id === "components" ? "Components" : page.name || "Untitled page"),
    el("button", {
      type: "button",
      class: `panel-icon-btn page-edit-toggle${editing ? "" : " inline-text-edit"}`,
      "aria-label": editing ? "Finish editing page" : "Edit page",
      title: editing ? "Finish editing page" : "Edit page",
      "aria-expanded": String(editing),
      onclick: async () => {
        if (state.inspectMode) return;
        state.editingPage = editing ? null : page.id;
        await render();
        const focus = editing ? $(".page-edit-toggle")
          : $(".page-title-input") || $(".page-organize-btn") || $(".page-edit-toggle");
        focus?.focus({ preventScroll: true });
      },
    }, pageActionIcon(editing ? "done" : "edit")),
    editing && page.id !== "brand" ? el("button", {
      type: "button", class: "btn page-organize-btn",
      onclick: openPageComponentOrganization,
    }, "Re-organize components") : null,
  );
}

function availableComponentNames() {
  const DS = window.DSComp;
  const doc = state.componentsDoc;
  return DS && doc ? DS.componentNames(doc) : [];
}

async function openPageComponentOrganization() {
  if (state.organization || state.editingPage !== state.page || state.inspectMode) return;
  state.organization = { pageId: state.page };
  await render();
  $(".page-component-move")?.focus({ preventScroll: true });
  if (!$(".page-component-move")) $(".page-organization-finish")?.focus({ preventScroll: true });
}

async function closePageComponentOrganization() {
  if (!state.organization) return;
  state.organization = null;
  await render();
  $(".page-organize-btn")?.focus({ preventScroll: true });
}

function renderPageComponentOrganization() {
  const names = availableComponentNames();
  const section = el("section", { class: "page-organization", "aria-label": "Organize component previews" },
    el("header", { class: "page-header inline-text-row" },
      el("h2", { class: "page-title" }, state.organization.pageId === null ? "Unassigned" : activePage().label),
      el("button", {
        type: "button", class: "panel-icon-btn page-organization-finish",
        "aria-label": "Finish organizing", title: "Finish organizing",
        onclick: closePageComponentOrganization,
      }, pageActionIcon("done"))),
    el("p", { class: "muted" }, "Drag components onto a page in the left sidebar to move them. Select a page to see its components; drag within this list to reorder. Move to and Up/Down work without dragging. Nested uses stay unchanged. Save to repo to keep changes."));
  let board;
  try { board = PageComponents.snapshot(state.tokens, names); }
  catch (error) {
    section.append(el("div", { class: "err", role: "alert" }, "Cannot organize previews: " + error.message));
    return { content: section, navigation: renderPageNavigation() };
  }
  const groups = [...board.groups, { id: null, name: "Unassigned", components: board.unassigned }];
  section.append(el("p", { class: "page-coverage" },
    `${names.length - board.unassigned.length} of ${names.length} components on pages. ${board.unassigned.length} unassigned. ${board.duplicates.length} on multiple pages.`));
  if (board.duplicates.length) section.append(el("p", { class: "page-placement-warning" },
    "Existing duplicates are kept until you choose a single home. Reordering alone does not remove other placements."));
  const status = el("div", { class: "page-organizer-status muted", role: "status", "aria-live": "polite" });
  const errorBox = el("div", { class: "err", role: "alert" });
  section.append(status, errorBox);
  let drag = null;
  const clearDrop = () => {
    for (const node of document.querySelectorAll(".page-organization [data-drop], .page-nav-link[data-drop]")) node.removeAttribute("data-drop");
  };
  const cancelDrag = () => { drag = null; clearDrop(); status.textContent = ""; };
  const cancelActiveDrag = (event) => {
    if (!drag) return;
    event.preventDefault();
    event.stopPropagation();
    cancelDrag();
  };

  const commit = async (name, targetId, before = null, orderOnly = false) => {
    try {
      const changed = orderOnly
        ? PageComponents.reorder(state.tokens, names, name, targetId, before)
        : PageComponents.assign(state.tokens, names, name, targetId, before);
      cancelDrag();
      if (changed) markDirty();
      await render();
      const row = [...document.querySelectorAll(".page-component-row")].find((node) =>
        node.dataset.component === name && node.dataset.pageId === (targetId ?? ""));
      const focus = row ? $(".page-component-move", row) : pageNavigationButton(targetId);
      focus?.focus({ preventScroll: true });
      const target = groups.find((group) => group.id === targetId);
      const message = targetId === null ? `${name} has no standalone page placement.`
        : `${name} ${orderOnly ? "reordered on" : "now placed only on"} ${target.name}.`;
      const live = $(".page-organizer-status");
      if (live) live.textContent = message;
    } catch (error) {
      cancelDrag();
      errorBox.textContent = "Cannot move preview: " + error.message;
    }
  };

  const bindDrop = (node, group, destination, sidebar = false) => {
    const canDrop = () => drag && !(sidebar && drag.pageId === group.id);
    node.addEventListener("dragover", (event) => {
      if (!canDrop()) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      clearDrop();
      const target = destination(event);
      target.node.dataset.drop = target.edge;
      status.textContent = `${drag.name}: ${group.name}${group.id === null ? ", no standalone placement" : target.before ? `, before ${target.before}` : ", at end"}.`;
    });
    node.addEventListener("dragleave", (event) => {
      if (!node.contains(event.relatedTarget)) clearDrop();
    });
    node.addEventListener("drop", (event) => {
      if (!canDrop()) return;
      event.preventDefault();
      const { name, pageId } = drag;
      commit(name, group.id, destination(event).before, pageId === group.id && group.id !== null);
    });
  };
  const group = groups.find((group) => group.id === state.organization.pageId);
  if (group) {
    const heading = el("h3", {}, `${group.name} (${group.components.length})`);
    const list = el("ol", { class: "page-component-list", "aria-label": `${group.name} previews` });
    const column = el("section", { class: "page-component-group", "data-page-id": group.id ?? "" }, heading, list);
    if (group.id === null) column.append(el("p", { class: "muted" }, "Not shown on any page. Definitions and nested uses are retained."));
    section.append(column);
    if (!group.components.length) list.append(el("li", { class: "page-component-empty muted" },
      group.id === null ? "Every component has a page." : "No components on this page. Move components here from another page or Unassigned."));
    for (const [index, name] of group.components.entries()) {
      const homes = board.homes.get(name) || [];
      const missing = !names.includes(name);
      const row = el("li", {
        class: "page-component-row", draggable: "true",
        "data-component": name, "data-page-id": group.id ?? "",
        ondragstart: (event) => {
          if (event.target.closest("select, button")) { event.preventDefault(); return; }
          drag = { name, pageId: group.id };
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("application/x-colophon-preview", name);
          status.textContent = `Moving ${name}. Drop on a page in the sidebar or press Escape to cancel.`;
        },
        ondragend: cancelDrag,
      });
      row.append(el("div", { class: "page-component-label" },
        el("span", { class: "page-component-grip", "aria-hidden": "true" }, "::"),
        el("strong", { class: "page-component-name" }, name)));
      if (homes.length > 1) row.append(el("span", { class: "page-placement-warning" },
        "On multiple pages: " + homes.map((id) => board.groups.find((page) => page.id === id).name).join(", ")));
      if (missing) row.append(el("span", { class: "page-placement-warning" }, "Missing from components.jsonc"));
      const move = el("select", {
        class: "page-component-move", "aria-label": `Move ${name} from ${group.name}`,
        onchange: (event) => {
          const targetId = JSON.parse(event.target.value);
          commit(name, targetId, targetId === group.id ? name : null);
        },
      }, el("option", { value: "", disabled: "", selected: "" }, "Move to..."));
      for (const target of groups) {
        if (target.id === group.id && homes.length < 2) continue;
        move.append(el("option", { value: JSON.stringify(target.id) },
          target.id === group.id ? `Keep only on ${target.name}`
            : target.id === null && missing ? "Remove missing reference" : target.name));
      }
      const controls = el("div", { class: "page-component-controls" }, move);
      if (group.id !== null) {
        controls.append(
          el("button", {
            type: "button", class: "btn page-component-order",
            "aria-label": `Move ${name} up on ${group.name}`, title: "Move up",
            disabled: index === 0 ? "" : undefined,
            onclick: () => commit(name, group.id, group.components[index - 1], true),
          }, pageActionIcon("up")),
          el("button", {
            type: "button", class: "btn page-component-order",
            "aria-label": `Move ${name} down on ${group.name}`, title: "Move down",
            disabled: index === group.components.length - 1 ? "" : undefined,
            onclick: () => commit(name, group.id, group.components[index + 2] ?? null, true),
          }, pageActionIcon("down")),
        );
      }
      row.append(controls);
      list.append(row);
    }
    const destination = (event) => {
      const row = event.target.closest(".page-component-row");
      if (!row || !list.contains(row) || group.id === null) return { before: null, node: list, edge: "inside" };
      const after = event.clientY >= row.getBoundingClientRect().top + row.getBoundingClientRect().height / 2;
      const index = group.components.indexOf(row.dataset.component);
      return {
        before: after ? group.components[index + 1] ?? null : row.dataset.component,
        node: row, edge: after ? "after" : "before",
      };
    };
    if (group.id !== null) bindDrop(list, group, destination);
  } else {
    section.append(el("div", { class: "err", role: "alert" }, "This page no longer exists. Select another page in the sidebar."));
  }
  return {
    content: section,
    navigation: renderPageNavigation({ groups, bindDrop }),
    onkeydown: (event) => { if (event.key === "Escape") cancelActiveDrag(event); },
  };
}

function renderComponentsPage(t) {
  const pages = t.pages ?? [];
  if (!Array.isArray(pages)) return el("div", { class: "err" }, "pages must be an array when provided.");
  const page = pages.find((page) => page?.id === "components") || { id: "components", name: "Components" };
  const content = document.createDocumentFragment();
  const editing = state.editingPage === page.id && !state.inspectMode;
  content.append(renderPageHeader(page));
  content.append(renderComponents(t, state.componentsDoc || null, {
    names: page.components,
    heading: editing ? "Selected previews" : null,
  }));
  return content;
}

function pageId() {
  const suffix = window.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return `page-${suffix}`;
}

async function createPage() {
  if (state.inspectMode) await setInspectMode(false);
  const pages = Array.isArray(state.tokens.pages) ? state.tokens.pages : (state.tokens.pages = []);
  const existing = new Set(pages.map((page) => page?.id));
  let id = pageId();
  while (existing.has(id)) id = pageId();
  const number = pages.length + 1;
  pages.push({
    id,
    name: `Untitled page ${number}`,
    description: "",
    content: "",
    components: [],
  });
  state.page = id;
  state.organization = null;
  state.editingPage = id;
  markDirty();
  await render();
  $(".page-title-input")?.focus({ preventScroll: true });
}

function deletePage(page) {
  if (!window.confirm(`Delete "${page.name || "this page"}"? Previews with no other page will become Unassigned; definitions are kept. This change will be saved with your next save.`)) return;
  const pages = Array.isArray(state.tokens.pages) ? state.tokens.pages : [];
  const index = pages.indexOf(page);
  if (index < 0) return;
  pages.splice(index, 1);
  state.page = "brand";
  state.editingPage = null;
  markDirty();
  render();
}

function updateCurrentPageLabels(page) {
  const link = $(".page-nav-link.is-active");
  const label = $(".page-nav-label", link);
  const description = $(".page-nav-description", link);
  const heading = $(".page-header .page-title");
  if (heading) heading.textContent = page.name || "Untitled page";
  if (label) label.textContent = page.name || "Untitled page";
  if (description) description.textContent = page.description || "Custom design-system page";
}

function renderPageNavigation(organization = null) {
  const nav = el("nav", { class: "page-nav", "aria-label": "Design system pages" },
    el("div", { class: "page-nav-title" }, "Pages"),
    el("div", { class: "page-nav-list" }));
  const list = $(".page-nav-list", nav);
  const pages = pageRegistry();
  if (state.organization) pages.splice(pages.length - 1, 0, { id: null, label: "Unassigned", description: "No standalone page placement" });
  for (const page of pages) {
    const active = page.id === (state.organization ? state.organization.pageId : state.page);
    const group = organization?.groups.find((group) => group.id === page.id);
    const link = el("button", {
      type: "button",
      class: "page-nav-link" + (active ? " is-active" : ""),
      "data-page-id": page.id ?? "",
      "aria-current": active ? "page" : undefined,
      onclick: () => selectPage(page.id),
    },
    el("span", { class: "page-nav-label" }, page.label),
    el("span", { class: "page-nav-description" }, group ? `${group.components.length} previews` : page.description));
    if (group && page.id !== "brand") {
      link.dataset.pageDropTarget = "";
      organization.bindDrop(link, group, () => ({ before: null, node: link, edge: "inside" }), true);
    }
    list.append(link);
  }
  nav.append(el("button", {
    type: "button",
    class: "page-add",
    onclick: createPage,
  }, "+ Add page"));
  return nav;
}

function renderUserPage(t, page) {
  const content = document.createDocumentFragment();
  const editing = state.editingPage === page.id && !state.inspectMode;
  content.append(renderPageHeader(page));
  if (editing) {
    content.append(renderUserPageEditor(page));
  }
  content.append(renderFoundationSections(t, page.id));
  if (editing || !page.sections?.length || page.components?.length || page.components === undefined) {
    content.append(renderComponents(t, state.componentsDoc || null, {
      names: page.components,
      heading: editing ? "Selected previews" : null,
    }));
  }
  return content;
}

function renderUserPageEditor(page) {
  const title = el("input", {
    type: "text",
    class: "page-title-input",
    value: page.name || "",
    "aria-label": "Page title",
    oninput: (event) => { page.name = event.target.value; updateCurrentPageLabels(page); markDirty(); },
  });
  const description = el("textarea", {
    class: "page-description-input",
    rows: "2",
    "aria-label": "Page description",
    placeholder: "Describe what this page helps the team understand.",
    oninput: (event) => { page.description = event.target.value; updateCurrentPageLabels(page); markDirty(); },
  });
  description.value = page.description || "";
  const notes = el("textarea", {
    class: "page-notes-input",
    rows: "8",
    "aria-label": "Page notes",
    placeholder: "Add decisions, guidance, links, or other working notes for this page.",
    oninput: (event) => { page.content = event.target.value; markDirty(); },
  });
  notes.value = page.content || "";
  return el("section", { class: "page-editor" },
    el("div", { class: "page-editor-head" },
      el("div", { class: "page-editor-heading" }, title),
      el("button", { type: "button", class: "btn page-delete", onclick: () => deletePage(page) }, "Delete page"),
    ),
    el("div", { class: "editable" }, el("label", {}, "Description"), description),
    el("div", { class: "editable" }, el("label", {}, "Notes"), notes),
  );
}

// Pretty-print just one component's JSON definition for the collapsible source view.
function componentDefJson(doc, name) {
  const list = (doc && Array.isArray(doc.components)) ? doc.components : [];
  const one = list.find((c) => c && c.name === name);
  try { return JSON.stringify(one ?? {}, null, 2); }
  catch { return ""; }
}

/* ---------- onboarding + proposal ---------- */

function onboarding() {
  // Collapsible: once you've seen the setup options you rarely need them again,
  // and this block only shows pre-setup (source === "sample"). Remember the
  // open/closed choice best-effort; default open so first-run is guided.
  let open = true;
  try { const s = localStorage.getItem("colophon.onboardOpen"); if (s !== null) open = s === "1"; } catch { /* no storage */ }

  const wrap = el("details", open ? { class: "onboard", open: "" } : { class: "onboard" });
  wrap.addEventListener("toggle", () => { try { localStorage.setItem("colophon.onboardOpen", wrap.open ? "1" : "0"); } catch { /* no storage */ } });

  wrap.append(el("summary", { class: "onboard-summary" },
    el("span", { class: "chev", "aria-hidden": "true" }, "▸"),
    el("div", { class: "onboard-head" },
      el("h2", {}, "Set up a design system"),
      el("div", { class: "muted" }, "This repo has no design system yet — the starter below is a preview. Choose how to seed ", el("span", { class: "mono" }, "DESIGN.md"), "; refine everything in the canvas afterward."))));

  const body = el("div", { class: "onboard-body" });
  body.append(el("div", { class: "muted" }, "Seeding also adds an ", el("span", { class: "mono" }, "AGENTS.md"), " pointer so every agent reads the system before UI work."));

  const cards = el("div", { class: "onboard-cards" });

  // 1) Start fresh
  cards.append(el("div", { class: "ocard" },
    el("div", { class: "otitle" }, "Start fresh"),
    el("div", { class: "muted" }, "Generate a new system and refine it here."),
    el("div", { class: "orow" },
      el("button", { class: "btn primary", onclick: () => doInit("starter") }, "Use bundled starter"),
      el("button", { class: "btn", onclick: () => doInit("scratch") }, "Blank skeleton")),
  ));

  // 2) Import tokens
  const pathIn = el("input", { type: "text", placeholder: "path/to/tokens.json (repo-relative)", class: "otext" });
  const jsonIn = el("textarea", { placeholder: "…or paste token JSON here", class: "otextarea", rows: "3" });
  cards.append(el("div", { class: "ocard" },
    el("div", { class: "otitle" }, "Import tokens"),
    el("div", { class: "muted" }, "Inherit an existing token set, then refine."),
    el("div", { class: "orow" }, pathIn, el("button", { class: "btn", onclick: () => doImport({ path: pathIn.value.trim() }) }, "Import file")),
    jsonIn,
    el("div", { class: "orow" }, el("button", { class: "btn", onclick: () => doImport({ json: jsonIn.value }) }, "Import JSON")),
  ));

  // 3) Scan codebase
  const scanBtn = el("button", { class: "btn", onclick: () => doScan(scanBtn) }, "Scan this repo");
  cards.append(el("div", { class: "ocard" },
    el("div", { class: "otitle" }, "Scan existing UI"),
    el("div", { class: "muted" }, "Extract colors, type & spacing from current code."),
    el("div", { class: "orow" }, scanBtn),
  ));

  body.append(cards);
  wrap.append(body);
  return wrap;
}

function proposalBar() {
  const p = state.proposal || {};
  const bar = el("section", { class: "banner proposal" });
  bar.append(el("div", { class: "prow" },
    el("div", {},
      el("strong", {}, "Proposed from " + (p.label || "import")),
      el("span", { class: "muted", style: "margin-left:8px" }, "Not saved yet — refine below, then save."),
    ),
    el("div", { class: "pactions" },
      el("button", { class: "btn primary", onclick: doSaveProposal }, "Save to repo"),
      el("button", { class: "btn", onclick: discardProposal }, "Discard"),
    )));
  if (p.evidence) {
    const ev = p.evidence;
    bar.append(el("div", { class: "muted", style: "margin-top:6px" },
      `Scanned ${ev.fileCount} files · ${(ev.topColors || []).length} colors · ${(ev.fonts || []).length} font(s)${ev.hasTailwind ? " · Tailwind detected" : ""}`));
  }
  if (state.tokens?.authority?.port || (state.tokens?.authority?.portOverrides || []).length) {
    bar.append(el("div", { class: "muted", style: "margin-top:6px" },
      "Little/no web styling was found, so this looks like a native app. These tokens are a design starting point — set the ",
      el("strong", {}, "port target"),
      " (what it ships as + the sync source/skill to port with) in Brand → Authority before saving."));
  }
  if ((p.warnings || []).length) {
    bar.append(el("ul", { class: "warnlist" }, ...p.warnings.map((w) => el("li", {}, w))));
  }
  return bar;
}

function enterProposal(data, label) {
  state.tokens = JSON.parse(JSON.stringify(data.tokens || {}));
  state.mode = "proposal";
  state.proposal = { label, warnings: data.warnings || [], evidence: data.evidence || null };
  state.dirty = true;
  applyVars();
  render();
  const save = $("#save-btn"); if (save) { save.disabled = false; save.textContent = "Save to repo"; }
}

async function doImport(body) {
  if (!body.path && !(body.json && body.json.trim())) { alert("Enter a file path or paste JSON."); return; }
  try {
    const out = await api("/api/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    enterProposal(out, body.path ? body.path : "pasted JSON");
  } catch (e) { alert("Import failed: " + e.message); }
}

async function doScan(btn) {
  if (btn) { btn.disabled = true; btn.textContent = "Scanning…"; }
  try {
    const out = await api("/api/scan", { method: "POST" });
    enterProposal(out, "codebase scan");
  } catch (e) { alert("Scan failed: " + e.message); if (btn) { btn.disabled = false; btn.textContent = "Scan this repo"; } }
}

async function doSaveProposal() {
  try {
    const out = await api("/api/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tokens: state.tokens, revision: state.design.revision }) });
    reportPointer(out);
    state.design.source = "repo"; state.design.dir = out.dir;
    state.mode = "normal"; state.proposal = null;
    await load();
  } catch (e) { alert("Save failed: " + e.message); }
}

function discardProposal() {
  state.mode = "normal"; state.proposal = null;
  load();
}

/* ---------- validation ---------- */

function checksDescription() {
  const ported = hasPort(state.tokens);
  const nodes = [
    el("p", { class: "vdesc-line" },
      el("strong", {}, "What this checks: "),
      "that ", el("code", {}, state.design?.file || "the design document"), " parses and defines valid design tokens, and that ",
      el("code", {}, "components.jsonc"), " is valid JSON where every component has a root and all component references resolve — the same definitions rendered live here in the canvas."),
  ];
  if (ported) {
    nodes.push(el("p", { class: "vdesc-line" },
      "A native port is declared, so the shipping implementation — not this preview — is the source of truth. It also requires every color to carry a ",
      el("code", {}, "resource"), " key and the authority to name an ",
      el("code", {}, "owner"), " and a ", el("code", {}, "syncProcess"),
      ". Those are the breadcrumbs that keep the design files and the shipping code from silently drifting apart."));
  } else {
    nodes.push(el("p", { class: "vdesc-line muted" },
      "No port is declared, so the design files are canonical (there is no second copy to drift against) — the drift checks for ",
      el("code", {}, "resource"), " keys, ", el("code", {}, "owner"), ", and ", el("code", {}, "syncProcess"), " don't apply here."));
  }
  return nodes;
}

function validationPanel() {
  const v = state.validation;
  if (!v) return "";
  const errors = [...(v.errors || [])];
  const warnings = [...(v.warnings || [])];
  if (state.componentBuildError) errors.push("components.jsonc failed to render in the live preview: " + state.componentBuildError);
  const ok = errors.length === 0;
  const bar = el("section", { class: "banner validation " + (ok ? "vok" : "vbad"), role: "status" });
  bar.append(el("div", { class: "prow" },
    el("div", {},
      el("strong", {}, ok ? "✓ Design system valid" : "✗ Validation found issues"),
      el("span", { class: "muted", style: "margin-left:8px" }, `${errors.length} error(s), ${warnings.length} warning(s)`),
      (state.dirty || state.componentsDirty) ? el("span", { class: "muted", style: "margin-left:8px" }, "· validates the saved system — save to include unsaved edits") : "",
    ),
    el("button", {
      class: "validation-close",
      type: "button",
      "aria-label": "Dismiss validation results",
      title: "Dismiss",
      onclick: () => { state.validation = null; renderValidation(); },
    }, "×")));
  bar.append(el("div", { class: "vdesc" }, ...checksDescription()));
  if (errors.length) bar.append(el("ul", { class: "warnlist err" }, ...errors.map((e) => el("li", {}, e))));
  if (warnings.length) bar.append(el("ul", { class: "warnlist" }, ...warnings.map((w) => el("li", {}, w))));
  return bar;
}

// The validation result floats below the sticky topbar without shifting page content.
function positionValidationSlot() {
  const slot = $("#validation-slot");
  const bar = $(".topbar");
  if (!bar) return;
  const barBottom = `${bar.offsetHeight}px`;
  document.documentElement.style.setProperty("--canvas-topbar-offset", barBottom);
  if (slot) slot.style.top = `${bar.offsetHeight + 14}px`;
}

function renderValidation() {
  const slot = $("#validation-slot");
  if (!slot) return;
  slot.textContent = "";
  const panel = validationPanel();
  if (panel) { slot.append(panel); positionValidationSlot(); }
}

async function doValidate() {
  const btn = $("#validate-btn");
  if (btn) { btn.disabled = true; btn.textContent = "Validating…"; }
  try {
    state.validation = await api("/api/validate");
    renderValidation();
  } catch (e) { alert("Validate failed: " + e.message); }
  finally { if (btn) { btn.disabled = false; btn.textContent = "Validate"; } }
}

/* ---------- theme preview ---------- */

function setTheme(theme) {
  if (!THEMES.includes(theme)) return;
  state.theme = theme;
  for (const b of document.querySelectorAll("#theme-switch .theme-btn")) {
    const active = b.dataset.theme === theme;
    b.classList.toggle("is-active", active);
    b.setAttribute("aria-pressed", active ? "true" : "false");
  }
  applyVars();
  render();
}

/* ---------- top-level render ---------- */

// Guards against overlapping async renders: render() is async (it may await other
// work), so a theme switch mid-render could start a second pass and both would append
// their component section. Only the newest render is allowed to append after its await.
let renderSeq = 0;

async function render() {
  window.InspectCanvas?.cancel();
  window.InspectWorkspace?.cancel();
  cancelFreeformDrag();
  const gen = ++renderSeq;
  const t = state.tokens;
  const root = $("#app");
  const previousList = $(".page-nav-list");
  if (previousList) state.pageNavScrollTop = previousList.scrollTop;
  window.DSInteractions?.disposeTree(root);
  root.textContent = "";

  renderValidation();
  const page = activePage();
  state.page = page.id;
  if (state.editingPage !== page.id) state.editingPage = null;
  document.body.classList.toggle("organizing-components", !!state.organization);
  const content = el("div", { class: "page-content", tabindex: "-1" });
  const organization = state.organization ? renderPageComponentOrganization() : null;
  const pageContent = organization ? organization.content : await page.render(t);
  if (gen !== renderSeq) { window.DSInteractions?.disposeTree(pageContent); return; }
  content.append(pageContent);
  const viewport = state.inspectMode ? el("div", {
    id: "inspect-viewport", tabindex: "0", role: "region", "aria-label": `${page.label} canvas`,
    "aria-describedby": "canvas-navigation-help",
  }, content) : content;
  const navigation = organization?.navigation || renderPageNavigation();
  $("#inspect-page-navigation").replaceChildren(...(state.inspectMode ? [navigation] : []));
  root.append(el("div", { class: "canvas-layout", onkeydown: organization?.onkeydown },
    ...(!state.inspectMode ? [navigation] : []), viewport));
  applyInspectHighlight();
  positionValidationSlot();
  const list = $(".page-nav-list");
  list.scrollTop = state.pageNavScrollTop;
  const selected = $(".page-nav-link.is-active", list).getBoundingClientRect();
  const bounds = list.getBoundingClientRect();
  if (selected.top < bounds.top) list.scrollTop += selected.top - bounds.top;
  else if (selected.bottom > bounds.bottom) list.scrollTop += selected.bottom - bounds.bottom;
  state.pageNavScrollTop = list.scrollTop;
  renderInspector();
}

async function doInit(mode) {
  try { const result = await api("/api/init", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode: mode || "starter" }) }); reportPointer(result); await load(); }
  catch (e) { alert("Init failed: " + e.message); }
}

function reportPointer(result) {
  if (result.agents && !["created", "updated", "unchanged"].includes(result.agents.action)) {
    alert(`The design was saved, but AGENTS.md was not updated (${result.agents.action}). ${result.agents.error || "Review the existing file and add the design pointer manually."}`);
  }
}

async function doSave() {
  window.InspectWorkspace?.cancel();
  cancelFreeformDrag();
  const btn = $("#save-btn");
  btn.disabled = true; btn.textContent = "Saving…";
  try {
    let out = null;
    if (state.dirty || state.design.source !== "repo") {
      out = await api("/api/save", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tokens: state.tokens, revision: state.design.revision }) });
      Object.assign(state.design, { source: "repo", dir: out.dir, file: out.file, format: out.format, revision: out.revision });
      state.tokens = out.tokens;
      state.dirty = false;
      await render();
      reportPointer(out);
    }
    if (state.componentsDirty) {
      await api("/api/components/save", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ doc: state.componentsDoc }),
      });
    }
    state.design.source = "repo";
    if (out?.dir) state.design.dir = out.dir;
    state.dirty = false;
    state.componentsDirty = false;
    btn.textContent = "Saved ✓";
    btn.disabled = true;
    updateSourcePill();
  } catch (e) { btn.disabled = false; btn.textContent = "Save changes"; alert("Save failed: " + e.message); }
}

async function doExport() {
  const button = $("#export-btn");
  if (button) { button.disabled = true; button.textContent = "Exporting…"; }
  try {
    const result = await api("/api/prototypes/export", { method: "POST" });
    alert(`Exported prototype:\n${result.path}`);
  } catch (error) {
    alert("Export failed: " + error.message);
  } finally {
    if (button) { button.disabled = false; button.textContent = "Export"; }
  }
}

async function doPublish() {
  if (!window.confirm("Publish this prototype to GitHub Pages? This creates a commit on the gh-pages branch.")) return;
  try {
    const result = await api("/api/prototypes/publish", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    window.open(result.published.url, "_blank", "noopener");
  } catch (error) {
    alert("Publish failed: " + error.message);
  }
}

function updateSourcePill() {
  const pill = $("#source-pill");
  if (!pill) return;
  pill.className = "source-pill " + state.design.source;
  pill.textContent = state.design.source === "repo" ? (state.design.file || ".agents/design/") : "starter (not saved)";
}

async function load({ onlyIfChanged = false } = {}) {
  if (!onlyIfChanged) {
    window.InspectWorkspace?.cancel();
    cancelFreeformDrag();
  }
  const data = await api("/api/design");
  await Promise.all([whenDSComp(), brandLayoutReady]);
  const componentsDoc = data.design.componentsDoc || { meta: { version: 1 }, components: [] };
  if (onlyIfChanged) {
    if (state.dirty || state.componentsDirty) return;
    if (state.design?.revision === data.design.revision &&
        state.design?.componentsError === data.design.componentsError &&
        JSON.stringify(state.componentsDoc) === JSON.stringify(componentsDoc)) {
      state.design = data.design;
      return;
    }
  }
  if (onlyIfChanged) {
    window.InspectWorkspace?.cancel();
    cancelFreeformDrag();
  }
  state.design = data.design;
  state.tokens = JSON.parse(JSON.stringify(data.design.tokens || {}));
  state.componentsDoc = JSON.parse(JSON.stringify(componentsDoc));
  if (!pageRegistry().some((page) => page.id === state.page)) state.page = "brand";
  state.dirty = false;
  state.componentsDirty = false;
  state.editingPage = null;
  state.organization = null;
  state.selection = null;
  state.componentPast = [];
  state.componentFuture = [];
  checkComponentPreviews(state.componentsDoc);
  applyVars();
  updateSourcePill();
  await render();
  const save = $("#save-btn"); if (save) { save.disabled = true; save.textContent = state.design.source === "repo" ? "Saved" : "Save to repo"; }
}

function connectEvents() {
  try {
    const es = new EventSource("/events");
    es.addEventListener("changed", () => {
      if (!state.dirty && !state.componentsDirty) {
        return load({ onlyIfChanged: true }).catch((error) => alert("Reload failed: " + error.message));
      }
    });
  } catch { /* SSE optional */ }
}

async function setInspectMode(enabled) {
  if (enabled === state.inspectMode) return;
  window.InspectCanvas?.enter(enabled);
  window.InspectWorkspace?.cancel();
  cancelFreeformDrag();
  state.inspectMode = enabled;
  if (enabled) { state.editingPage = null; state.organization = null; }
  if (enabled && document.activeElement?.matches(".inline-text-input")) document.activeElement.blur();
  window.DSInteractions?.resetTree($("#app"));
  for (const select of document.querySelectorAll(".preview-state select")) {
    select.value = "live";
    select.disabled = enabled;
  }
  $("#inspect-btn").classList.toggle("is-active", enabled);
  $("#inspect-btn").setAttribute("aria-pressed", String(enabled));
  $("#design-inspector").hidden = !enabled;
  $("#component-layers").hidden = !enabled;
  document.body.classList.toggle("inspect-mode", enabled);
  document.body.classList.toggle("inspect-open", enabled);
  window.InspectWorkspace?.refresh();
  state.selection = null;
  await render();
  window.InspectCanvas?.restoreScroll(enabled);
  positionValidationSlot();
}

window.addEventListener("DOMContentLoaded", () => {
  $("#inspect-properties").addEventListener("input", (event) => {
    if (event.target.matches("input, textarea, select")) pendingComponentField = event.target;
  });
  $("#inspect-properties").addEventListener("change", (event) => {
    if (event.target === pendingComponentField && !$("#inspect-error").textContent) pendingComponentField = null;
  });
  $("#save-btn").addEventListener("click", doSave);
  $("#reload-btn").addEventListener("click", () => load());
  $("#validate-btn")?.addEventListener("click", doValidate);
  $("#inspect-btn")?.addEventListener("click", () => setInspectMode(!state.inspectMode));
  const app = $("#app");
  app.addEventListener("pointerdown", beginFreeformDrag, true);
  window.addEventListener("pointermove", moveFreeformDrag, true);
  window.addEventListener("pointerup", (event) => finishFreeformDrag(event), true);
  window.addEventListener("pointercancel", (event) => finishFreeformDrag(event, true), true);
  app.addEventListener("lostpointercapture", (event) => finishFreeformDrag(event, true), true);
  window.addEventListener("blur", cancelFreeformDrag);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelFreeformDrag();
  });
  app.addEventListener("click", (event) => {
    if (!state.inspectMode) return;
    if (Date.now() < state.suppressInspectClickUntil || window.InspectWorkspace?.wantsCreate()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const renderedNode = event.target.closest("[data-ds-node-path]");
    if (renderedNode) {
      event.preventDefault();
      event.stopImmediatePropagation();
      const path = renderedNodePath(renderedNode);
      if (!path) return;
      window.InspectWorkspace?.rememberSelection(renderedNode);
      selectDesignPath("components.jsonc", path, `Layer: ${renderedNode.dataset.dsNodeId || renderedNode.localName}`, componentInstanceKey(renderedNode));
      return;
    }
    const target = event.target.closest("[data-design-inspect]");
    if (!target) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    selectDesignElement(target);
  }, true);
  $("#inspect-attach-btn")?.addEventListener("click", attachDesignSelection);
  $("#layers-toggle-btn").addEventListener("click", (event) => {
    setComponentLayersExpanded(event.currentTarget.getAttribute("aria-expanded") !== "true");
  });
  $("#layers-undo-btn")?.addEventListener("click", () => restoreComponentHistory("undo"));
  $("#layers-redo-btn")?.addEventListener("click", () => restoreComponentHistory("redo"));
  $("#layers-duplicate-btn")?.addEventListener("click", () => {
    if (!state.selection?.path) return;
    commitComponentMutation(() => window.DSComp.duplicateComponentNode(state.componentsDoc, state.selection.path));
  });
  $("#layers-delete-btn")?.addEventListener("click", () => {
    if (!state.selection?.path || !window.confirm("Delete this layer? You can undo this change until the canvas reloads.")) return;
    commitComponentMutation(() => window.DSComp.removeComponentNode(state.componentsDoc, state.selection.path));
  });
  $("#export-btn")?.addEventListener("click", doExport);
  $("#publish-btn")?.addEventListener("click", () => {
    $("#export-menu").hidden = true;
    $("#export-menu-btn").setAttribute("aria-expanded", "false");
    doPublish();
  });
  $("#export-menu-btn")?.addEventListener("click", () => {
    const menu = $("#export-menu");
    const open = menu.hidden;
    menu.hidden = !open;
    $("#export-menu-btn").setAttribute("aria-expanded", String(open));
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".split-button")) {
      const menu = $("#export-menu");
      if (menu) menu.hidden = true;
      $("#export-menu-btn")?.setAttribute("aria-expanded", "false");
    }
  });
  document.addEventListener("keydown", (event) => {
    if (state.freeformDrag || window.InspectWorkspace?.busy()) return;
    if (!state.inspectMode || !(event.ctrlKey || event.metaKey) || event.altKey) return;
    if (event.target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key.toLowerCase();
    if (key === "z" && !event.shiftKey) {
      event.preventDefault();
      restoreComponentHistory("undo");
    } else if (key === "y" || (key === "z" && event.shiftKey)) {
      event.preventDefault();
      restoreComponentHistory("redo");
    }
  });
  for (const b of document.querySelectorAll("#theme-switch .theme-btn")) {
    b.addEventListener("click", () => setTheme(b.dataset.theme));
  }
  window.addEventListener("resize", positionValidationSlot);
  new ResizeObserver(positionValidationSlot).observe($(".topbar"));
  load().catch((e) => { $("#app").textContent = "Failed to load design system: " + e.message; });
  connectEvents();
});
