// renderer.mjs — the iframe shell. All the real UI lives in client.js / styles.css,
// which the loopback server serves statically. Keeping the shell tiny avoids
// template-escaping pain and lets us edit the app without touching wiring.

import { renderDropdownCaret, renderWorkspaceOverlays } from "./editor-workspace-renderer.mjs";

export function renderShell() {
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Design System</title>
    <link rel="stylesheet" href="/styles.css" />
    <link rel="stylesheet" href="/property-controls.css" />
    <link rel="stylesheet" href="/inspect-workspace.css" />
  </head>
  <body class="colophon-editor">
    <div class="topbar">
      <h1>Design System</h1>
      <span id="source-pill" class="source-pill">loading…</span>
      <span class="grow"></span>
      <div class="inspect-actions">
        <div id="canvas-navigation" role="group" aria-label="Canvas navigation" hidden>
          <button type="button" id="layers-undo-btn" class="btn" title="Undo" aria-label="Undo" disabled>↶</button>
          <button type="button" id="layers-redo-btn" class="btn" title="Redo" aria-label="Redo" disabled>↷</button>
          <button type="button" id="canvas-zoom-out" class="btn" aria-label="Zoom out" title="Zoom out (-)">-</button>
          <label class="inspect-sr-only" for="inspect-zoom">Canvas zoom</label>
          <div class="property-select">
            <select id="inspect-zoom" aria-label="Canvas zoom">
              <option value="0.1">10%</option><option value="0.25">25%</option>
              <option value="0.5">50%</option><option value="0.75">75%</option>
              <option value="1" selected>100%</option><option value="1.5">150%</option>
              <option value="2">200%</option><option value="4">400%</option>
            </select>
            ${renderDropdownCaret()}
          </div>
          <button type="button" id="canvas-zoom-in" class="btn" aria-label="Zoom in" title="Zoom in (+)">+</button>
          <button type="button" id="canvas-fit-btn" class="btn" title="Fit page (Shift+1)">Fit</button>
        </div>
        <button type="button" id="inspect-btn" class="btn" title="Inspect the current page on the canvas" aria-pressed="false">Inspect</button>
      </div>
      <button type="button" id="reload-btn" class="btn icon-btn" aria-label="Reload from disk" title="Reload from disk">↻</button>
      <div id="theme-switch" class="theme-switch" role="group" aria-label="Preview theme">
        <button type="button" class="theme-btn is-active" data-theme="light" aria-pressed="true" title="Light theme preview">Light</button>
        <button type="button" class="theme-btn" data-theme="dark" aria-pressed="false" title="Dark theme preview">Dark</button>
        <button type="button" class="theme-btn" data-theme="highContrast" aria-pressed="false" title="High-contrast theme preview">High&nbsp;contrast</button>
      </div>
      <button type="button" id="validate-btn" class="btn" title="Validate the design system for drift">Validate</button>
      <div class="split-button">
        <button type="button" id="export-btn" class="btn primary" title="Write a standalone HTML export">Export</button>
        <button type="button" id="export-menu-btn" class="btn primary split-toggle" aria-label="Export options" aria-expanded="false" aria-haspopup="menu">${renderDropdownCaret()}</button>
        <div id="export-menu" class="split-menu" role="menu" hidden>
          <button type="button" id="publish-btn" role="menuitem">Publish to GitHub Pages</button>
        </div>
      </div>
      <button type="button" id="save-btn" class="btn primary" disabled>Save to repo</button>
    </div>
    <div id="validation-slot" aria-live="polite"></div>
    <aside id="component-layers" class="component-layers" aria-label="Layers" hidden>
      <details id="inspect-pages" open>
        <summary class="inspector-section-heading"><strong>Pages</strong>${renderDropdownCaret()}</summary>
        <div id="inspect-page-navigation"></div>
      </details>
      <button type="button" id="layers-toggle-btn" class="inspector-section-heading" aria-expanded="true" aria-controls="inspect-layers-content">
        <strong>Layers</strong>${renderDropdownCaret()}
      </button>
      <div id="inspect-layers-content">
        <div id="component-layer-tree" class="component-layer-tree"></div>
        <div class="layer-actions">
          <button type="button" id="layers-duplicate-btn" class="btn" disabled>Duplicate</button>
          <button type="button" id="layers-delete-btn" class="btn danger" disabled>Delete</button>
        </div>
      </div>
    </aside>
    <div class="wrap"><div id="app"></div></div>
    <aside id="design-inspector" class="design-inspector" hidden>
      <div class="design-inspector-head inspector-section-heading">
        <strong id="inspect-title" class="inspect-title">No selection</strong>
        <button type="button" id="inspect-attach-btn" class="btn" disabled>Send to chat</button>
      </div>
      <div id="inspect-properties" class="inspector-panel" aria-label="Properties"></div>
      <div class="inspector-status">
        <span id="inspect-error" role="alert"></span>
      </div>
    </aside>
    <span id="canvas-navigation-help" class="inspect-sr-only">Scroll to pan. Pinch or Ctrl/Cmd+scroll to zoom at the pointer. Hold Space and drag, use the middle mouse button, or choose Hand to pan. Focus the canvas and use arrow keys to pan, plus or minus to zoom, Shift+1 to fit, and Shift+0 for 100%.</span>
    ${renderWorkspaceOverlays({ hand: true })}
    <link rel="stylesheet" href="/components-interactions.css" />
    <script src="/components-interactions.js"></script>
    <script src="/shape-geometry.js"></script>
    <script type="module" src="/components-render.mjs"></script>
    <script src="/property-controls.js"></script>
    <script src="/page-components.js"></script>
    <script src="/client.js"></script>
    <script src="/editor-geometry.js"></script>
    <script src="/editor-workspace.js"></script>
    <script src="/inspect-workspace.js"></script>
  </body>
</html>`;
}
