# Saygram

[![MIT License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Cloudscape](https://img.shields.io/badge/UI-Cloudscape-0972d3)](https://cloudscape.design/)
![Built with Next.js](https://img.shields.io/badge/Built_with-Next.js_15-black?logo=nextdotjs)
![Powered by OpenAI Realtime API](https://img.shields.io/badge/Powered_by-OpenAI_Realtime_API-orange?logo=openai)
<a href="https://divinoborges.github.io/saygram/"><img src="https://img.shields.io/badge/demo-Try%20it%20live-ff69b4" alt="Try it Live" /></a>

Build Mermaid and draw.io diagrams by voice using the OpenAI Realtime API.

![screenshot](./public/screenshot.png)

Saygram connects your microphone to the [OpenAI Realtime API](https://platform.openai.com/docs/guides/realtime) over WebRTC. Choose **Mermaid** for source-based diagrams or **draw.io** for visual editing with AWS architecture shapes. Each engine keeps its own drawing locally. Stop the session before switching engines; switching does not convert or replace either drawing.

## AWS architecture discussions

Select **draw.io** and try **AWS example** on a blank canvas without a key, or start a voice session and describe a workload. For example: “In the São Paulo Region, put an ALB in front of Fargate tasks in private subnets across two AZs.” Then say “Add a DynamoDB table and show how the tasks reach it.” The assistant uses `edit_drawio` to update nodes and connectors by ID. It is prompted to distinguish agreed decisions from Well-Architected recommendations, not to certify compliance. General diagrams are supported too.

Ask “Move Lambda below API Gateway” for a targeted move, “Separate overlapping shapes” to preserve the existing layout where possible, or “Rearrange the entire diagram” for a fresh layout. Positions are relative to their containing group. Ask “Reroute the lines” or click **Route lines** to replace connector bends without moving shapes. Routing favors paths around obstacles with fewer crossings and shared segments. Self-loops and unattached lines are left alone.

Edit shapes directly or download the native `.drawio` file. The official embedded editor at `https://embed.diagrams.net/` receives the drawing, not your OpenAI key. To use a trusted self-hosted editor, set `NEXT_PUBLIC_DRAWIO_URL` before building. Voice edits target the first page. When voice is enabled the model receives diagram labels, relationships, positions and sizes.

## What you can do

- **Dictate diagrams in plain language.** Describe what you want, in any language; the assistant replies in the language you used.
- **Pick from any supported Mermaid type.** The model can produce `flowchart`, `sequence`, `class`, `state`, `er`, `gantt`, `mindmap`, `timeline`, `pie`, `journey`, `gitGraph`, `quadrantChart`, `requirement`, `c4`, `sankey`, and `block` diagrams.
- **Two model tools drive Mermaid changes.**
  - `set_diagram(mermaid_code, diagram_type)` — full replace, used for new diagrams, type switches, or large restructures.
  - `patch_diagram(find, replace)` — targeted edit; `find` must be a unique exact substring of the current code, otherwise the patch fails and the model retries or falls back to `set_diagram`.
- **Edit the source directly.** A collapsible side panel exposes the live Mermaid code; edits are committed back into the same store the model reads from, so the next voice instruction works against your hand edits.
- **Pan and zoom the canvas.** Viewport controls (pan, zoom in/out, reset) sit on the canvas itself.
- **Export the diagram.** PDF, SVG, and PNG export are available from the canvas controls.
- **Local persistence.** Your current diagram, the side panel layout, and your API key (if you supplied one in the UI) are kept in `localStorage` so a refresh doesn't lose state.
- **Cloudscape Design System.** The interface follows your OS light/dark preference automatically.

## Getting started

### 1. Set up the OpenAI API

- If you're new to the OpenAI API, [sign up for an account](https://platform.openai.com/signup).
- Follow the [Quickstart](https://platform.openai.com/docs/quickstart) to retrieve your API key.

### 2. Clone the repository

```bash
git clone <repo-url>
cd <repo-name>
```

> Replace `<repo-url>` with the URL shown on the project's GitHub page (top-right "Code" button).

### 3. Provide an OpenAI API key

You have three ways to provide an OpenAI API key. The first one that resolves wins:

1. **Per-visitor key in the UI (browser-only)** — click the key icon in the top-right corner and paste a key. It is stored only in your own browser's `localStorage`. When you start a session, the browser sends it to this app's `/api/session` route as `Authorization: Bearer …`; the server uses it once to mint a short-lived OpenAI Realtime client secret and discards it. The key is never persisted or logged server-side. This path takes precedence over any `.env` value, so a self-host operator who also has `OPENAI_API_KEY` set can still test their own personal key without changing the server config.
2. **Project `.env` file** — create a `.env` at the project root with `OPENAI_API_KEY=<your_api_key>`. Used as a fallback when no browser key is present.
3. **System-wide env var** — set `OPENAI_API_KEY` [globally in your system](https://platform.openai.com/docs/quickstart#create-and-export-an-api-key). Same fallback role as `.env`.

For a public deployment you can leave `OPENAI_API_KEY` unset — visitors will be prompted to provide their own key on first use.

Notes on the browser-key path:

- Storage is `localStorage` on the app's origin, which is plain text and readable by any script running on that origin. Use a [project-scoped key](https://platform.openai.com/api-keys) with a usage cap rather than a personal admin key.
- The key is sent over the network only as `Authorization: Bearer` to this app's `/api/session` route, only at the moment a session starts. If you operate the deployment, verify your host's request-logging redacts auth headers.

### 4. Install dependencies

```bash
npm install
```

### 5. Run the dev server

```bash
npm run dev
```

The app will be available at [http://localhost:3000](http://localhost:3000).

## Using Mermaid

1. **Start a session.** The status bar sits at the bottom-center of the canvas. Click the connect button — the status flips through `connecting` → `listening` once the WebRTC peer connection is established.
2. **Toggle the microphone.** The mic button next to the connect button mutes/unmutes you mid-session. Stopping the session resets the conversation.
3. **Dictate the diagram.** Describe what you want in any language. If your request is ambiguous about which Mermaid type fits best, the assistant will ask before generating.
4. **Iterate by voice.** "Rename node B to Auth Service", "add an arrow from Login to Session Store", "switch this to a sequence diagram" — each becomes a `patch_diagram` or `set_diagram` call and the canvas re-renders.
5. **Edit code directly.** Open the side panel (right edge) to tweak the Mermaid source by hand. Your edits become the new source of truth for the next voice instruction.
6. **Reset.** Say "reset", "clear", "start over", or the equivalent in any language to wipe the diagram.
7. **Export.** Use the export controls to download the current diagram as PDF, SVG, or PNG.

## Customization

Reach for these files when you want to change behavior:

- **Model behavior, voice, and prompt** — `lib/config.ts`. `BASE_INSTRUCTIONS` is the system prompt the model receives, and `VOICE` selects the Realtime voice (defaults to `coral`).
- **Tool surface** — `lib/diagram-tools.ts` for Mermaid, `lib/drawio-tools.ts` for draw.io instructions and tools, and `lib/drawio.ts` for AWS shapes, layout and XML edits.
- **Theming** — `lib/workspace-styles.ts` maps Cloudscape design tokens to workspace styles. `lib/theme-pref.ts` sets the initial mode and `lib/theme-mode.ts` follows OS changes.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
