# mermaid-canvas Specification

## Purpose

Defines how the main canvas renders the current Mermaid source as inline SVG, validates candidates before commit, debounces re-renders, manages a delayed loading indicator, and prevents Mermaid errors from reaching the React error boundary.

## Requirements

### Requirement: Live Mermaid rendering on the main canvas
The system SHALL render the current Mermaid source as inline SVG using the `mermaid` npm package with `startOnLoad: false`. It SHALL render again when the source or system color scheme changes, using the matching Mermaid theme. The canvas surface and empty-state typography SHALL use Cloudscape tokens.

#### Scenario: Render valid diagram
- **WHEN** the current Mermaid source is non-empty and parses successfully
- **THEN** the canvas displays the diagram as inline SVG, centered with comfortable padding and a reasonable max-width, on a surface whose background resolves from `colorBackgroundLayoutMain`

#### Scenario: Empty state
- **WHEN** the current Mermaid source is empty
- **THEN** the canvas displays "Start speaking — describe a diagram or a system you want to visualize." in a Cloudscape Box with a `gen-ai` icon

### Requirement: Validation gate before commit
The system SHALL call `mermaid.parse(candidate)` before committing any candidate Mermaid source to the rendered state. Only sources that resolve from `parse()` MUST replace the previous valid render. The non-blocking error banner shown on parse failure SHALL render as a Cloudscape error Alert.

#### Scenario: Candidate parses successfully
- **WHEN** a tool call produces a candidate Mermaid source and `mermaid.parse(candidate)` resolves
- **THEN** the candidate becomes the current source, the canvas re-renders, and the tool result returned to the model contains `{ ok: true, mermaid_code: <candidate> }`

#### Scenario: Candidate fails to parse
- **WHEN** a tool call produces a candidate Mermaid source and `mermaid.parse(candidate)` rejects
- **THEN** the previous valid render remains visible, the previous valid source remains the current state, an inline non-blocking Cloudscape error Alert appears on the canvas reading "Invalid diagram syntax — asking the model to retry", and the tool result returned to the model contains `{ ok: false, error: <parse error message>, mermaid_code: <previous valid source> }`

### Requirement: Debounced re-render
The system SHALL debounce re-renders so that rapid back-to-back diagram changes do not cause visible flicker.

#### Scenario: Two tool calls land within the debounce window
- **WHEN** two successful diagram changes land within ~50ms of each other
- **THEN** the canvas renders only the most recent valid source once, with no intermediate flash of the first

### Requirement: Delayed loading indicator
The system SHALL display a loading indicator while a parse+render is in flight, but only when that work exceeds approximately 200ms. The indicator SHALL be implemented as a Cloudscape Spinner. The previous valid render MUST remain visible underneath the indicator until the new render is ready.

#### Scenario: Fast render
- **WHEN** parse and render complete in under 200ms
- **THEN** no loading indicator is displayed

#### Scenario: Slow render
- **WHEN** parse and render exceed 200ms
- **THEN** a Cloudscape Spinner appears centered over the previous render until the new SVG replaces it

### Requirement: No uncaught exceptions from invalid sources
The system SHALL ensure that no Mermaid parse or render error reaches the React error boundary.

#### Scenario: Model emits malformed Mermaid
- **WHEN** the model produces malformed Mermaid through any tool call
- **THEN** the failure is captured by the validation gate, surfaced via the error banner and tool result, and the React tree continues to render normally with no error boundary fallback shown
