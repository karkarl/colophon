---
version: alpha
name: Northlight
description: Northlight is a writing and publishing tool for engineers who document their work in public — a calm, editorial space for long-form field notes, changelogs, and technical essays. It favors readable typography and a quiet, unhurried interface over dashboard clutter.
colors:
  ink: "#1c1a17"
  paper: "#f7f4ee"
  surface: "#ffffff"
  muted: "#6b6459"
  line: "#e4ddd0"
  accent: "#b5502a"
  accentInk: "#fbf7f0"
  positive: "#3f6b4c"
  warning: "#a8791f"
  critical: "#8f2f2a"
  selection: "#0969da"
typography:
  display:
    fontFamily: '"Fraunces", "Iowan Old Style", Georgia, serif'
    fontSize: 44px
    fontWeight: 600
    lineHeight: 48px
    letterSpacing: -0.02em
  title:
    fontFamily: '"Fraunces", "Iowan Old Style", Georgia, serif'
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.01em
  heading:
    fontFamily: '"Söhne", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
  body:
    fontFamily: '"Söhne", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: 16px
    fontWeight: 400
    lineHeight: 25px
  small:
    fontFamily: '"Söhne", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
  caption:
    fontFamily: '"Berkeley Mono", "SFMono-Regular", Consolas, monospace'
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.04em
spacing:
  "1": 4px
  "2": 8px
  "3": 12px
  "4": 16px
  "5": 24px
  "6": 32px
  "7": 48px
  "8": 64px
rounded:
  sm: 4px
  md: 8px
  lg: 14px
  pill: 999px
x-colophon:
  version: 1
  tokens:
    $schema: https://agents.design/schema/v1
    meta:
      version: 1
      updatedBy: starter
      note: Edit this in the Design System canvas or directly. Devs + designers share this file.
    authority:
      designSource: self
      port: null
      portOverrides: []
    shadows:
      - name: sm
        value: 0 1px 2px rgba(28,26,23,0.06)
      - name: md
        value: 0 4px 16px rgba(28,26,23,0.08)
      - name: lg
        value: 0 12px 40px rgba(28,26,23,0.12)
    principles:
      - Hierarchy over decoration — size, weight, and space do the work before color does.
      - One accent. Reach for `accent` sparingly so it always means "act here".
      - "Never gray text on a colored background. Tint neutrals toward the brand, never pure #000/#888."
      - "Motion is a cue, not a garnish: 120-200ms ease-out, no bounce/elastic."
      - Prefer one confident element over three tentative ones.
    brand:
      tagline: Field notes for people who build in the open.
      surface: product
      voice: Plain-spoken, exact, quietly confident. Short sentences. No hype words.
      personality:
        - editorial
        - precise
        - warm
        - unhurried
      antiReferences:
        - generic SaaS landing pages
        - purple-to-blue gradients
        - Inter for everything
        - cards nested inside cards
    colors:
      ink:
        usage: Primary text, headings
        themes:
          dark: "#f2ede3"
          highContrast: "#ffffff"
      paper:
        usage: App / page background
        themes:
          dark: "#1a1714"
          highContrast: "#000000"
      surface:
        usage: Raised surfaces, inputs
        themes:
          dark: "#221e1a"
          highContrast: "#000000"
      muted:
        usage: Secondary text, captions
        themes:
          dark: "#a89f90"
          highContrast: "#ffffff"
      line:
        usage: Borders, dividers
        themes:
          dark: "#3a342c"
          highContrast: "#ffffff"
      accent:
        usage: Primary actions, links, focus
        themes:
          dark: "#e0794f"
          highContrast: "#ffd60a"
      accentInk:
        usage: Text on accent
        themes:
          dark: "#1a1714"
          highContrast: "#000000"
      positive:
        usage: Success states
        themes:
          dark: "#5c9b70"
          highContrast: "#3ff07a"
      warning:
        usage: Warnings
        themes:
          dark: "#d0a54e"
          highContrast: "#ffb000"
      critical:
        usage: Errors, destructive
        themes:
          dark: "#d1554e"
          highContrast: "#ff5449"
      selection:
        usage: Editor-only geometry selection, hover bounds, resize handles, and valid drop targets
        themes:
          dark: "#79c0ff"
          highContrast: "#58e1ff"
    typography:
      display:
        weights:
          - 400
          - 600
        usage: Headlines, hero, section titles. Used with restraint.
      body:
        weights:
          - 400
          - 500
        usage: Body copy, UI labels, buttons
      mono:
        weights:
          - 400
        usage: Code, data, timestamps
      scale:
        display:
          role: display
        title:
          role: display
        heading:
          role: body
        body:
          role: body
        small:
          role: body
        caption:
          role: mono
    spacing:
      unit: 4
---

## Overview

Northlight is a writing and publishing tool for engineers who document their work in public — a calm, editorial space for long-form field notes, changelogs, and technical essays. It favors readable typography and a quiet, unhurried interface over dashboard clutter.

<!-- colophon:note -->
Edit and preview this design with the **Colophon** canvas in the GitHub Copilot app.
Install the optional plugin with `copilot plugin install karkarl/colophon`.
Agents without Colophon can read and edit this file directly.
[Colophon documentation](https://github.com/karkarl/colophon).
<!-- colophon:note -->

This file owns the design tokens and rationale. `x-colophon` preserves preview
themes, production resource mappings, and other Colophon-specific metadata.

Voice: Plain-spoken, exact, quietly confident. Short sentences. No hype words.

Personality: editorial, precise, warm, unhurried.

## Colors

- **ink** {colors.ink}: Primary text, headings
- **paper** {colors.paper}: App / page background
- **surface** {colors.surface}: Raised surfaces, inputs
- **muted** {colors.muted}: Secondary text, captions
- **line** {colors.line}: Borders, dividers
- **accent** {colors.accent}: Primary actions, links, focus
- **accentInk** {colors.accentInk}: Text on accent
- **positive** {colors.positive}: Success states
- **warning** {colors.warning}: Warnings
- **critical** {colors.critical}: Errors, destructive
- **selection** {colors.selection}: Editor geometry feedback only. Never a
  component fill or secondary action accent. Pair blue outlines with handles,
  insertion lines, and destination text; invalid targets get no valid-drop cue.

## Typography

- **display**: {typography.display} - Headlines, hero, section titles. Used with restraint.
- **title**: {typography.title} - Headlines, hero, section titles. Used with restraint.
- **heading**: {typography.heading} - Body copy, UI labels, buttons
- **body**: {typography.body} - Body copy, UI labels, buttons
- **small**: {typography.small} - Body copy, UI labels, buttons
- **caption**: {typography.caption} - Code, data, timestamps

## Layout

Use the named spacing tokens rather than ad-hoc values.

### Editor navigation

The Colophon Pages sidebar is editor chrome, not a preview of this design.
Use the host's generic surface, text, muted-text, and border tokens. Selected and
hovered rows use the same soft gray backplate with ink text. Mark selection with
a small ink pill at the leading edge, not a solid ink row; retain ink focus rings
(black in the default light theme).
The preview theme and authored tokens must not recolor or resize this navigation.
Reuse the generic editor's compact spacing: 4px gaps/radii, 8px list padding,
and 12px heading/action padding. The selection indicator uses
`--page-nav-indicator-width` (4px) and `--page-nav-indicator-height` (20px), with
fully rounded ends and a 4px leading inset. Reserve 16px of leading row padding
in every state so labels do not shift on selection.
Keep Northlight tokens in the authored preview.

Configuration is a fixed page at the bottom of the Pages list, after custom
pages and Unassigned when organizing. Keep design authority, default port
targets, implementation ownership, sync process, and per-area overrides here,
not on Brand. Reuse the authority fields and inline pencil editing pattern.
Configuration is not a component placement destination; selecting it leaves
organization mode. Its `configuration` page ID is reserved, like `brand`.

### Brand hero and foundation pages

Hero content and foundation placement are optional template metadata, authored
in the design document, not configuration forms on Brand or custom pages.
Do not add a Brand page-edit action for these options. Keep the hero above the identity
text, with spacing `5` below it and `md` corners. Its editable height defaults
to 240 document pixels (80-1200), content geometry rather than a spacing token.
The hero is optional: no HTML means no banner or empty placeholder.

Render authored HTML, CSS, SVG, media, and inline scripts in a sandboxed iframe
without same-origin permission, editor access, forms, popups, or top navigation.
Pass the active preview's CSS variables into the frame, never host credentials
or editor state. HTTPS media, styles, fonts, and child embeds are allowed;
network requests and external scripts are not. Provide an accessible iframe
name and a Hide hero/Show hero control that unloads/reloads the frame, stopping
motion and scripts when hidden. CSS honors reduced motion; authored scripts
must honor `prefers-reduced-motion` too. Reuse a subtle Button for Hide/Show.
Persist it as `brand.hero: { html, title, height }` in Colophon metadata.

Color, Typography, Spacing, Radii, Shadows, and Principles each have one page
home. Unassigned sections stay on Brand; moving one never copies or changes
its tokens. Author placement with `pages[].sections` in the design document;
omit a section from custom pages to leave it on Brand. Foundation-only
pages should set `components: []`. Custom pages may combine ordered
`sections` IDs with component previews; deleting a page returns its sections
to Brand. Components and Configuration are not foundation destinations.
Token saves must preserve hero and placement metadata in DESIGN.md and legacy
JSON without changing authored prose.

### Page preview selection

The built-in Components page and custom pages show a title and previews by
default. Use the `title` typography and spacing `5` below the heading. Reveal a
subtle pencil icon beside the title on hover or keyboard focus, reusing the
Brand page's `panel-icon-btn` and `inline-text-edit`; keep it visible on touch
devices. Use the same spacing-4 SVG size for the pencil and the checkmark that
finishes editing. Center the button and its SVG vertically on the title's line
box, rather than aligning the icon to the text baseline or top edge.
Keep accessible labels and tooltips for both actions.
Edit reveals a Re-organize components button and, for custom pages, the title field,
description, notes, and Delete page action. These controls are absent in viewing
mode. Editing page text does not open the organizer. Keep the heading and sidebar
label in sync with the title draft while typing.

Re-organize components switches the canvas into organization mode, not a
modal. Reuse the existing Pages sidebar as the destination list. Select a page
to show only its ordered components in the main area; drag a row onto another
page in the sidebar to move it there. Keep the source page selected so several
components can be moved in succession. Add Unassigned and per-page preview
counts to the sidebar while organizing. Brand is not a drop destination.
Keep the sidebar on the left even on narrow canvases, capped at 35% of the
viewport and its usual 208px width, with a single column of page links.
Retain the sidebar's neutral chrome; valid drops alone use a `selection` outline
and textual destination feedback.
When a repository omits these editor tokens, retain Northlight's documented
spacing, small type, radii, and semantic colors as CSS fallbacks; selection
feedback falls back to `selection` blue (#0969da), never an invisible outline.

Show coverage and duplicate counts above the selected page's ordered list.
Use `small` typography, spacing `1`-`3` for rows and controls, `sm` control radii, and `line`
dividers rather than nested cards. Reuse subtle Button and Field patterns for
Move to and Up/Down. Render Up/Down as spacing-4 arrow icons centered in
spacing-6 square buttons, retaining accessible names, tooltips, and disabled
states at the ends of the list. Pair `warning` text with explicit missing/duplicate labels.
Show all existing homes for duplicates; never silently choose one.

Dropping onto a different sidebar page appends and chooses one standalone home.
Dropping on the current sidebar page does nothing. Dragging within a page
only reorders; it does not resolve duplicates elsewhere. Move to includes
Keep only on this page for explicit resolution, plus Unassigned for removing
standalone placement without deleting the definition. Use `selection` insertion
lines with textual destination feedback. Escape cancels a drag. Move to and
Up/Down are keyboard and touch alternatives. Focus follows a reordered row or
the destination's sidebar link after a cross-page move; an aria-live status
announces the destination. A visible checkmark labeled Finish organizing
returns to page editing and restores focus to Re-organize components, keeping
all drafts. Escape only cancels an active drag; it does not leave organization.

Placement changes update page previews without altering nested references or
flyouts. The checkmark returns to viewing without discarding drafts; Save to repo is still the
persistence action and remains available while organizing. Notifications for the
just-saved content retain the current page and editing mode; external document
changes still reload when there is no local draft. Page navigation
stays in organization mode. Brand, reload, and Inspect leave it; adding a page
leaves Inspect and focuses text editing for the new page. No organization state is persisted.
New pages start empty in edit mode, avoiding automatic duplicates. Deleting a
page leaves components Unassigned if they have no other home. The built-in page
retains its fixed title and has no delete action.
The `brand` page ID is reserved, not a configurable preview destination; report
collisions without changing their content. Inspect keeps the current page, its
ordered preview selection, foundation sections, and empty states. It never
navigates to Components or substitutes the full registry.

### Inspect workspace

Colophon Inspect keeps a Layers rail of four spacing-8 units on the left,
with Pages navigation in a collapsible section above the layer list. Properties
stays on the right in a five-spacing-8-unit rail. The Layers list follows the
current page's ordered previews, not the full registry; selecting a layer reveals
it on the canvas without changing pages. Show referenced component descendants
under each visible instance, retaining their shared definition paths and a
separate instance identity for selection and geometry feedback. Edits still
update the shared definition; selecting, hovering, and returning to a layer
must identify the clicked occurrence, including through component aliases.
Parent navigation follows the visible instance hierarchy.
Retain tree drag/reparent, selection
feedback, duplicate/delete, and undo/redo. There is no JSON panel or expanded
component definition. Pages, Layers, and the selected-component heading share
bold `caption`-size text in the body font, `small` line height, spacing `3`
insets, and a host-border bottom divider. Pages and Layers both have a
right-aligned caret to collapse their contents. Preserve the Layers scroll
position while collapsed; selecting a canvas layer expands Layers to reveal it.
Both headers use the sidebar's neutral `--page-nav-hover` backplate on hover,
expanded or collapsed, keeping ink text, carets, and dividers unchanged.
Keep the selected-component title and Send to chat together above Properties;
omit the Parent button and its empty control row. Shift+Enter still selects
the container. Select layers in Layers or directly on the artboards.
Selecting an artboard element reveals its
matching row in Layers, scrolling only that list as far as necessary. Keep the
current page, canvas pan/zoom, and keyboard focus unchanged. Property edits and
ordinary rerenders must not pull the Layers list away from where it was scrolled.
Pointer-origin focus must not move the camera before selection completes.
Keyboard Tab focus may reveal a control using only the smallest required pan;
an oversized control already intersecting the viewport should not jump.
Component backplates become square artboards on the host's neutral canvas,
with a host border and `sm` shadow. The current page's layout width is retained
when entering Inspect, independent of the camera zoom.
Page and artboard labels use host ink on the neutral canvas. Brand, Configuration,
and foundation content retain an authored `paper` backplate so their text remains
legible when the preview theme differs from the host.

Scroll pans; Ctrl/Cmd+scroll or trackpad pinch zooms at the pointer. Space+drag,
middle-button drag, or Hand pans without moving layers. Put zoom out/in,
percentage, and Fit in the top bar immediately to the left of Inspect, keeping
them together when the bar wraps. Reuse Button/SubtlePicker styling, caption
text, spacing `1` gaps, spacing `2` horizontal padding, and `sm` control radii.
Undo and Redo precede the zoom controls, using the same bordered Button treatment
and height, not the borderless Layers-header actions. Retain their tooltips,
accessible names, and disabled history states.
Do not put a floating surface, outer border, or shadow around this group.
Zoom, Move, Shape, Export, Pages, and Layers reuse the shared property-picker chevron.
Hide Zoom's native select arrow and Pages' native disclosure marker instead of
displaying two indicators. Place Pages' caret at the far right: down when open,
right when collapsed. Keep native select and details keyboard behavior.
Move and Hand share the first icon tool in the bottom toolbar. Its adjacent
chevron opens a Move/Hand menu, reusing the Shape tools menu's structure,
tokens, keyboard navigation, and focus return. Show the chosen tool's icon
instead of a text label on the toolbar; retain names, tooltips, shortcuts,
and checked menu states. H selects Hand and V returns to Move. Hand cannot
create or resize layers; changing zoom keeps Hand selected. Keep the full
toolbar visible on every page; foundation-only pages disable unavailable
creation tools instead of hiding them. Render Move, Shape, and Components menus
as siblings of the scrollable toolbar strip so their options are not clipped.
Focus moving between menu options must not dismiss the menu before a click completes.
Use neutral host colors and ink focus rings. Zoom spans 10-400%; Fit includes
the actual content bounds, including fixed-width overflow and negative-positioned
layers, and leaves room for the bottom toolbar. Use those same bounds for both
scaling and centering. Zoom and Fit cancel active geometry gestures without
changing the armed tool. Keep an enabled toolbar Tab stop when changing pages
disables the previously focused creation control.
These are transient camera values, never document
geometry or undo entries. Escape cancels a pan; blur releases Space. With canvas
focus, arrows pan, +/- zoom, Shift+1 fits, and Shift+0 restores 100%.
Keep overlays and drawing, movement, and resizing aligned at every camera
position. Page changes clear stale selections. At narrow widths, keep Pages and
Layers in the upper half-height rail on the left, with Properties below them;
cap the rail at 40% of the viewport.

Prototype Inspect retains a Layers rail of four spacing-8 units and a Properties
rail of five spacing-8 units. Below their combined width plus five spacing-8
units of canvas, stack the rails into one column. Editor controls reuse the
small/caption type styles, spacing 1-4, and radius sm/md. Pointer hit areas use
spacing 4; resize-handle glyphs use spacing 2.

Group properties in reading order: Layer/content, Position when applicable,
Layout, Appearance, Typography, Fill, Stroke, and Effects. Keep width/height,
padding, and margin together in Layout; radius belongs in Appearance, text
style/family/color/alignment in Typography, background in Fill, border controls
in Stroke, and shadow in Effects. Omit inapplicable sections for lines and
arrows. Use muted, sentence-case caption headings, spacing `2` below headings and
around sections, with `line` dividers rather than nested cards.
Text style, font family, and background fill pickers span the property grid so
token names and family previews have room to read.
Inspector chrome follows the neutral text and focus treatment of
the seeded Fluent Flex reference, not the authored preview's orange accent.
Resolve ink/surface/dividers through host text/background/border tokens, with
black/white/neutral-line fallbacks. Keep authored swatches and preview typography
unchanged. Use host border gray for control and flyout borders, matching the
Align and Justify groups even when dropdowns are open. Use host muted text for
section subtitles and field labels; retain ink values. Dropdown keyboard focus
uses a two-pixel muted-gray outline, distinct from the lighter resting border.
Use spacing `2` for rail insets, spacing `1` for field-row gaps, and
spacing `5 + 1` for field height. Keep the panel concise: no explanatory paragraphs;
retain field labels, tooltips, empty states, and validation errors.
Text style and font family use native selects backed by design tokens, with the
style metrics and actual font stack in option labels. Font choices must update
the rendered layer, not just the control's label.
Keep keyboard focus on typography selectors after a change. Show removed token
references as explicit missing options so Inherit can clear them.
Prototype inspector buttons retain the toolbar's shared foreground and surface
styling. Component inspector buttons use paired host foreground/surface tokens.
Property flyouts keep focus and remain open while their own options scroll.
Scrolling the surrounding inspector dismisses them. Escape dismisses and returns
focus to the trigger; editable spacing/color fields also cancel their pending
edit with the same Escape. Typography and color choices support arrow-key navigation.

Prototype keeps device framing and Fit zoom. In Inspect, its existing Screens
navigation lives in a collapsible section of the Layers rail; leaving Inspect
restores the full screen menu. Reuse the same selection overlays, insertion
component palette, geometry controls, and panel docking across both editors.

Primitive creation belongs in one floating bottom toolbar, centered in the
editing viewport rather than over either rail. Reuse the Button/SubtlePicker
patterns: `surface` background, `line` border, `ink` icons, `lg` outer radius,
`md` shadow, spacing `2` padding and `1` gaps. Tool targets use spacing `5 + 4`
with icons at `4 + 1`; the shape-menu toggle uses `5`. Keep spacing `4` clear
below the toolbar. App-selected buttons use neutral black chrome, independent of
the sample system: `--editor-control-ink` is #1c1a17 and
`--editor-control-surface` is #ffffff, matching Prototype's existing controls.
Do not bind selected editor buttons or their focus rings to the preview's orange
`accent`. Keep those sample tokens unchanged for rendered design components.
Blue `selection` remains reserved for geometry feedback.

Move selects and repositions. Frame, Rectangle, Ellipse, Line, Arrow, and Text are modes:
click creates default geometry; dragging sets bounds, including reverse
directions. Shift constrains frames and area shapes to a square/circle; for lines
and arrows it snaps the direction to 45-degree increments. Enter inserts
into the selected container without a pointer; Escape cancels. Completion
returns to Move, and Text focuses the literal-text property. Retain flow layout
when drawing into a flow container. Prototype keeps component instances in the Layers
rail's Components picker; Colophon uses the toolbar instead. Do not duplicate primitive tools there. Add components
in the toolbar opens a searchable dropdown of the same live component names,
not a second library. It uses the SubtlePicker/Field patterns, spacing `2`,
radius `md`, shadow `md`, and a four-spacing-8-unit width bounded by the viewport.
Search and result text use the same `small` typography as the Components header.
Result rows are borderless subtle buttons: transparent at rest, `line` on hover,
and `paper` when pressed, with a visible neutral keyboard focus outline.
Show an explicit empty-search message. Selecting an item inserts a reference
into the selected container, or beside a leaf; Escape closes and restores focus.

New freeform frames default to 160 by 96 document pixels; rectangles and ellipses
to 96 by 64. Text defaults to hug sizing, or fixed bounds when drawn.
Lines and arrows default to a horizontal 96 by 16 box, with a 2-pixel stroke
and an arrowhead up to 8 pixels long. Stroke color defaults to `ink`.
These are editable object geometry, not UI spacing tokens. Geometry scaling
preserves typography, spacing, radius, and shadow token references.

## Elevation & Depth

Use the named shadows in `x-colophon.tokens.shadows` when elevation is needed.

## Shapes

Use the `rounded` tokens for corner radii.
Layer `shape: "ellipse"` is geometric, not a radius token: a 50% border radius
preserves a true ellipse at any aspect ratio and takes precedence over appearance
radii. All shape primitives are leaves; Frame is the container tool.
Line/arrow `endpoints` store start/end normalized x/y coordinates in their fixed
pixel bounds. The arrowhead is at the drag's release point, including reverse
drags. Shared SVG geometry drives both previews, exports, and generated code.
Use `appearance.borderColor` and `borderWidth` for the labeled stroke controls;
these shapes have no background fill or rectangular border.
Apply instance appearance overrides before resolving shape geometry, so ellipse
radii and line/arrow stroke behavior remain consistent without modifying the
referenced component definition.

## Components

Reuse [component patterns](.agents/design/components.jsonc); these describe design intent, not shipping code.
Optional click-through flows live in `.agents/design/prototypes.jsonc`.

### ToggleSwitch geometry and motion

The switch uses Northlight's `paper`, `line`, `muted`, `accent`, and `accentInk`
colors, `pill` radius, and an `accent` focus outline. Its 42 by 22 track contains
a centered thumb in a 20 by 20 carrier. These are control geometry, not spacing
tokens. The carrier travels 20px; the thumb is 12 by 12 at rest, 14 by 14 on
hover, and 17 by 14 while pressed in either position.

This platform-reference pattern deliberately differs from the general 120-200ms
motion guidance: width and height resize over 83ms with cubic-bezier(0,0,0,1),
or 250ms when becoming disabled. Slide the carrier independently over 367ms with
cubic-bezier(0.1,0.9,0.2,1), matching the WinUI RepositionThemeAnimation reference.
Do not apply the resize duration to the slide. Reduced motion removes both
transitions. State belongs to each rendered instance, never the design document.

## Do's and Don'ts

- Hierarchy over decoration — size, weight, and space do the work before color does.
- One accent. Reach for `accent` sparingly so it always means "act here".
- Never gray text on a colored background. Tint neutrals toward the brand, never pure #000/#888.
- Motion is a cue, not a garnish: 120-200ms ease-out, no bounce/elastic.
- Prefer one confident element over three tentative ones.
- Avoid generic SaaS landing pages.
- Avoid purple-to-blue gradients.
- Avoid Inter for everything.
- Avoid cards nested inside cards.
