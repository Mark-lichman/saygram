# cloudscape-tokens Specification

## Purpose

Keep the custom diagram and editor surfaces consistent with Cloudscape controls.

## Requirements

### Requirement: Cloudscape visual tokens
The app SHALL load `@cloudscape-design/global-styles` and use `@cloudscape-design/design-tokens` for workspace colors, typography, radii and shadows. Tailwind utilities SHALL support layout without resetting component styles.

#### Scenario: Code editing
- **WHEN** source code is visible
- **THEN** the editor and line numbers share the Cloudscape monospace font and line height

#### Scenario: OS scheme changes
- **WHEN** the system switches between light and dark modes
- **THEN** the workspace surfaces and Cloudscape controls change modes together without reloading
