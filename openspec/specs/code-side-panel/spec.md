# code-side-panel Specification

## Purpose

Defines the right-side code panel that displays the current Mermaid source alongside the diagram canvas, including its collapsible behavior and copy-to-clipboard affordance.
## Requirements
### Requirement: Right-side code panel
The system SHALL display the editable Mermaid source to the right of the canvas or below it on narrow screens. The panel SHALL use a Cloudscape Header and the Cloudscape monospace token. The panel content MUST update in real time when the diagram changes.

#### Scenario: Diagram updates flow to panel
- **WHEN** the current Mermaid source changes via any tool call
- **THEN** the side panel updates to display the new source immediately, with no manual refresh required

#### Scenario: Edit source
- **WHEN** the user attempts to edit the source in the panel
- **THEN** the panel accepts input and updates the diagram source

#### Scenario: Panel chrome uses Cloudscape tokens
- **WHEN** a developer inspects the rendered panel in DevTools
- **THEN** the panel background, header typography, and code typography all resolve from Cloudscape token references — no hard-coded colors, fonts, or radii appear in the component

### Requirement: Collapsible panel with persisted state
The panel SHALL provide a visible Cloudscape icon button to collapse or expand the editor. When collapsed, the diagram canvas MUST expand to fill the freed space. The state SHALL persist under `ui:codePanel` in localStorage and be restored on mount.

#### Scenario: Collapse expands canvas
- **WHEN** the user clicks the toggle while the panel is expanded
- **THEN** the panel collapses, the canvas grows to fill the freed horizontal space, and `localStorage.setItem("ui:codePanel", "collapsed")` is invoked

#### Scenario: Expand restores panel
- **WHEN** the user clicks the toggle while the panel is collapsed
- **THEN** the panel expands to its default width, the canvas resizes accordingly, and `localStorage.setItem("ui:codePanel", "expanded")` is invoked

#### Scenario: State restored on mount
- **WHEN** the app mounts and `localStorage` key `ui:codePanel` is `"collapsed"`
- **THEN** the panel renders in collapsed state from first paint

#### Scenario: Toggle is a Cloudscape icon button
- **WHEN** the user inspects the toggle DOM element
- **THEN** it is a Cloudscape Button with the appropriate directional icon

### Requirement: Copy-code button
The header SHALL provide a Cloudscape Button with a `copy` icon that calls `navigator.clipboard.writeText()` with the current source. It MUST be disabled when the source is empty.

#### Scenario: Successful copy
- **WHEN** the user clicks "Copy code" with a non-empty current source and the Clipboard API succeeds
- **THEN** the source is copied and the button displays `status-positive` and "Copied!" for approximately two seconds before reverting to "Copy code"

#### Scenario: No source yet
- **WHEN** the current Mermaid source is empty
- **THEN** the Cloudscape button's `disabled` attribute is set and the button is not clickable

#### Scenario: Clipboard API failure fallback
- **WHEN** `navigator.clipboard.writeText()` rejects (denied, unavailable, or insecure context)
- **THEN** a Cloudscape warning Alert explains how to select and copy the source manually

### Requirement: Two-way binding between textarea and diagram store
Edits in the panel's textarea SHALL flow into `diagramStore.commit()` on every change event so the canvas re-renders live as the user types. Updates to the diagram store from any other source (tool calls, hydration from `localStorage`) SHALL flow back into the textarea via the existing `useDiagramCode()` subscription, making the textarea a fully controlled input whose value is always equal to the store's current source.

#### Scenario: Typing re-renders the canvas live
- **WHEN** the user types a character into the textarea and the resulting source is valid Mermaid
- **THEN** within the canvas's existing render-debounce window, the canvas re-renders to reflect the typed change, with no other interaction required

#### Scenario: Manual edits persist across reload
- **WHEN** the user types into the textarea and then reloads the page
- **THEN** the textarea is rehydrated with the user's last-typed value from `localStorage` under the existing `mermaid:last` key

#### Scenario: Tool-call edit overwrites in-flight typed text
- **WHEN** the user is mid-typing in the textarea and a tool call (`set_diagram` or `patch_diagram`) commits a new value to the store
- **THEN** the textarea's value snaps to the tool call's value on the next render; this overwrite is the accepted contention behavior

### Requirement: Invalid intermediate states do not clobber the textarea
Manual keystrokes SHALL be committed to the diagram store unconditionally — they are NOT gated on `parseMermaid` success. While the typed source is unparseable, the textarea MUST continue to show the user's exact typed characters; the canvas surfaces the existing render-error indicator until the source becomes valid again, at which point the canvas re-renders.

#### Scenario: Mid-typing parse failure preserves user text
- **WHEN** the user has typed a partial token that does not parse as Mermaid
- **THEN** the textarea continues to show the partial token verbatim, the diagram store holds that same partial source, and the canvas displays the existing invalid-syntax indicator without the textarea reverting

#### Scenario: Recovery on next valid keystroke
- **WHEN** the user, while in an unparseable state, types additional characters that complete a valid Mermaid source
- **THEN** the canvas re-renders the new diagram and the invalid-syntax indicator clears, with no manual refresh required

### Requirement: Native textarea editing affordances are preserved
The textarea SHALL support the browser's native undo (`Cmd/Ctrl+Z`) and redo (`Cmd/Ctrl+Shift+Z`) for the textarea content, native selection, and native paste. Spellcheck, autocomplete, autocorrect, autocapitalize, and Grammarly-style DOM injection MUST be disabled on the textarea so that Mermaid identifiers are not flagged or rewritten.

#### Scenario: Native undo restores prior text
- **WHEN** the user types, then presses `Cmd/Ctrl+Z` while focused in the textarea
- **THEN** the textarea reverts to its prior content using the browser's native undo stack, and the resulting `change` event commits that prior content to the diagram store

#### Scenario: Spellcheck and autocorrect are off
- **WHEN** the user types Mermaid identifiers like `flowchart` or `sequenceDiagram`
- **THEN** the browser does not underline them as misspellings and does not autocorrect or autocapitalize them

### Requirement: Line-number gutter
The panel SHALL render a left-side gutter showing 1-based line numbers for the current source, in the same monospace font, font size, and line-height as the textarea. The gutter MUST scroll vertically in lockstep with the textarea so that each gutter number stays visually aligned with its corresponding source line. The gutter MUST NOT show a horizontal scrollbar regardless of source line length. When the source is empty, the gutter SHALL render the single number `1`.

#### Scenario: Gutter shows one number per source line
- **WHEN** the source contains N newline-separated lines
- **THEN** the gutter renders the integers 1 through N, each on its own visual row, right-aligned

#### Scenario: Vertical scroll stays in sync
- **WHEN** the user scrolls the textarea vertically (via wheel, keyboard, or touchpad)
- **THEN** the gutter's `scrollTop` updates to match the textarea's `scrollTop` so each visible line number stays aligned with its source line

#### Scenario: Gutter ignores horizontal overflow
- **WHEN** a source line is wider than the textarea's content area and produces a horizontal scrollbar in the textarea
- **THEN** the gutter does not show a horizontal scrollbar and its line numbers stay fixed at the left edge of the panel

### Requirement: Source lines do not soft-wrap
Long source lines SHALL NOT soft-wrap inside the textarea. The textarea MUST display its content with `white-space: pre` semantics and SHALL provide both horizontal and vertical scrollbars (or equivalent overflow affordances) when content exceeds the visible area. Each newline character in the source MUST correspond to exactly one visual row, so that gutter line numbers remain trustworthy.

#### Scenario: Long line scrolls horizontally
- **WHEN** the user types or pastes a single line wider than the textarea content area
- **THEN** the textarea exposes a horizontal scrollbar and the line is not split across two visual rows

#### Scenario: Newlines map 1:1 to visual rows
- **WHEN** the source has N lines separated by newline characters
- **THEN** the textarea renders exactly N visual rows, matching the gutter's count

### Requirement: User-resizable panel width with persistence
The panel SHALL provide a draggable handle on its left edge that lets the user resize the panel's width by clicking, holding, and moving horizontally. The width MUST be clamped to a sensible range (no narrower than the panel header would allow, no wider than a reasonable fraction of the viewport). The committed width SHALL be persisted to `localStorage` under the key `ui:codePanel:width` and restored on mount. While the user is actively dragging the handle, the canvas MUST resize live (no animated transition lag), and any width-change CSS transition MUST be suppressed for the duration of the drag.

#### Scenario: Drag widens or narrows the panel
- **WHEN** the user clicks and holds the resize handle on the panel's left edge and moves the pointer left or right
- **THEN** the panel's width changes live to follow the pointer (clamped to the configured min/max bounds), and the canvas's right edge tracks the panel's new left edge with no animation lag

#### Scenario: Released width persists across reload
- **WHEN** the user releases the resize handle at a given width and then reloads the page
- **THEN** the panel re-mounts at that same width, restored from `localStorage` key `ui:codePanel:width`

#### Scenario: Width is clamped to a sensible range
- **WHEN** the user drags the handle past the configured min or max bound
- **THEN** the panel width stops at the bound and the pointer can continue moving without the panel shrinking below or growing beyond it

#### Scenario: Resize handle is hidden while collapsed
- **WHEN** the panel is in the collapsed state
- **THEN** the resize handle is not rendered and the only width control is the existing collapse/expand toggle

