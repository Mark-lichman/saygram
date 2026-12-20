# cloudscape-components Specification

## Purpose

Provide consistent, accessible controls across the workspace.

## Requirements

### Requirement: Cloudscape controls
The app SHALL use `@cloudscape-design/components` for buttons, icons, menus, dialogs, status indicators and feedback. The Mermaid editor MAY use a native textarea for synchronized line numbering.

#### Scenario: Keyboard navigation
- **WHEN** a user opens the export menu or API key dialog by keyboard
- **THEN** the Cloudscape component manages keyboard navigation and Escape dismissal

#### Scenario: Icon-only controls
- **WHEN** a control has no visible text
- **THEN** it uses a Cloudscape icon and an accessible action label

### Requirement: Toast feedback
The app SHALL stack transient Cloudscape Alerts at the bottom end of the viewport and preserve the severity and automatic dismissal of each notification.

#### Scenario: Warning toast
- **WHEN** a warning is emitted
- **THEN** a warning Alert appears and dismisses automatically
