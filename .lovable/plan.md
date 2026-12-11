# Atlas interactive redesign

## Goal
Recreate all screens shown in the twelve screenshots as a cohesive, working front-end prototype for Model Atlas. Preserve the product's remote ComfyUI and model-management workflows while making the interface cleaner, easier to scan, and more polished.

## Confirmed starting point
- The supplied README describes the original SSH proxy, single-file interface, and remote setup script.
- This project's home screen is currently the template placeholder. The original Atlas implementation is not present in the inspected project structure, so this is a self-contained recreation, not an edit to the original application.
- The screenshots establish the dashboard, model workspace, recipes, recipe editor, import logs, three configuration tabs, server connection dialog, setup wizard, and selective export dialog.
- Use local demo data only. Real SSH, Hugging Face, GitHub, GPU probing, and embedded remote ComfyUI remain outside this prototype.

## Visual direction
Use a refined dark technical workspace: charcoal backgrounds, subtly elevated surfaces, crisp borders, a restrained electric-blue accent, and clear green/amber/red status indicators. Keep the UI compact without tiny text or crowded controls.

- A slim Atlas header with server selector, connection state, ComfyUI launch action, and utility menu.
- A spacious dashboard with balanced server, storage, ComfyUI, and installed-model summaries.
- A full-height model workspace with a collapsible model rail and a clear content toolbar.
- Consistent dialogs with readable titles, grouped fields, anchored action rows, and predictable close behavior.
- Monospace for paths, versions, filenames, and log output; clean sans-serif typography elsewhere.
- No decorative stock imagery: the interface and its data are the visual focus.
- Desktop-first, with layouts and dialogs adapting to narrower screens.

## Screens and interactions

### 1. Dashboard and model workspace
Recreate the server hardware, disk usage, ComfyUI revision/path/port, and installed base-model summaries. Seed representative data from the references, clearly marked as demo.

Include the shown base-model families and separate versions: Qwen Image 2.1 and 2511, Krea 2 and 3, FLUX 2 KLINE, MOSS, Minimax H3, Wan 2.2, and LTX 2.3 and 2.5.

- Model selection and All / Image / Video filtering.
- Installed and not-installed states, including the install call to action from the screenshot.
- For installed models, asset categories for LoRAs, checkpoints, characters, workflows, and nodes.
- Search and All / Installed / Available status filtering.
- Select-all and individual selection, with matching counts and clear empty states.
- Separate installed and available assets; show external-asset badges.
- Simulated installation and download dependency trees with per-file progress, completion, and cancel states.
- Confirmed demo uninstall, updating assets and summary counts.
- Refresh and catalog-sync actions with visible demo feedback.

### 2. Recipes and recipe editor
Recreate the H3, LTX, and WAN groups, recipe cards, dependency lists, and inherited/custom badges.

- Create, edit, duplicate, and delete recipes within the demo session.
- Edit name, parent model, description, HF model lines, and custom-node URLs.
- Validate required fields and dependency-line format before saving.
- Deploy opens the simulated dependency/progress view; it never contacts a server.

### 3. Import logs
Recreate the imported/skipped/error summaries and detailed workflow entries.

- Filter All / Skipped / Errors.
- Copy visible logs, clear demo logs, and open the related workflow-token configuration.
- Use a representative dataset with counts derived from that dataset, rather than displaying unsupported large totals.

### 4. Configuration
Recreate Installation, Catalog, and Authentication tabs.

- Installation: ComfyUI path, port, setup-script path, base-model JSON editor, demo-cache reset, and JSON import.
- Catalog: Hugging Face and GitHub source tabs, add/remove source, name/URL fields, and schema editor.
- Authentication: masked demo-token fields, clear controls, and explicitly simulated verification states. Warn users not to enter real credentials.
- Save, cancel, reset defaults, field validation, and invalid-JSON feedback.

### 5. Remote GPU server dialog
Recreate saved-pod selection, New Pod, optional name, SSH quick-paste input, host, port, user, key path, and remote base directory.

- Parse supported SSH command fields into the form.
- Validate host and port, save a demo pod, switch active pods, and show a simulated checking/connected outcome.
- Never execute SSH commands or expose real connection claims.

### 6. ComfyUI setup wizard
Recreate the three-step flow: Check Environment → Review Summary → Install & Live Log.

- Show the reference hardware/runtime/storage checks with demo status indicators.
- Re-check, continue, back, and install controls.
- Summary of planned changes followed by simulated progress/logs and success state.
- Keep an explicit demo indicator throughout the wizard.

### 7. Selective export and import
Recreate all six export sections, selected-section count, Select all / None, and the sensitive-token warning.

- Tokens are unselected by default.
- Export downloads an actual JSON file containing only selected demo sections.
- Import validates the file and merges supplied sections without deleting sections omitted from it.
- Export/import concerns demo configuration only, never real credentials or remote files.

### 8. ComfyUI viewport
Provide a clearly labeled mock ComfyUI window with open, close, maximize, drag, and resize controls. Do not load an external instance or imply generation is functional. The window is a visual placeholder for later remote integration.

## Implementation order
1. Establish design tokens, typography, shared controls, Atlas branding, and the application shell.
2. Add typed demo data and shared session state; build the dashboard and model workspace.
3. Implement asset selection, install/download simulation, and confirmed removal.
4. Add recipes, editor, and deployment simulation.
5. Add settings, server dialog, import logs, and setup wizard.
6. Add selective JSON export/import and the mock ComfyUI viewport.
7. Check every navigation path, interaction, narrow-screen layout, and keyboard-accessible dialog flow.

## Technical details
- Keep the existing React / TanStack Start stack and file-based routing.
- Put shared UI, demo fixtures, state, and pure helpers outside route files. Use URL state for model selection, workspace tabs, search, and filters where appropriate.
- Use semantic color, spacing, typography, and surface tokens in `src/styles.css`; avoid component-specific hard-coded colors.
- Keep mutable demo data in React session state. Refresh resets the prototype; JSON export/import provides explicit transfer. No Cloud database or browser persistence is needed for this scope.
- Use cancellable, browser-local progress simulation only; nothing continues after the tab closes and no durable workflow is implied.
- Apply the project's download guidance for actual JSON exports and its browser-boundary guidance for clipboard, files, drag/resize, and simulation controls.
- Add Atlas page metadata and a matching favicon.
- Leave source organization documented in AGENTS.md and track implementation tasks during build mode.

## Verification and acceptance
- Every referenced screen is reachable from an obvious control; no dead-end navigation or inert primary action.
- Model versions remain distinct, and search/status/media filters show the correct demo assets.
- Selection counts, installation completion, uninstall, and server summaries agree with shared state.
- Recipe changes survive navigation within the session; cancel does not save edits.
- Settings and server forms show meaningful validation errors.
- Setup wizard steps, logs, and cancellation behave consistently and are visibly simulated.
- Export downloads valid JSON containing only selected sections; partial imports preserve omitted sections.
- Add focused tests for filtering/version separation, selection, recipe validation, SSH parsing, and selective export/partial import rules.
- Run the relevant tests, inspect the latest build checks, and exercise the prototype in Chromium at 1280×1800 plus a narrower viewport.
- Confirm keyboard operation, visible focus, readable contrast, dialog close controls, and reduced-motion behavior.

## Out of scope
Real SSH/proxy wiring, remote disk operations, actual installs or downloads, provider token verification, live catalog synchronization, real generation, and persistent account/data storage. These require the original source and a separate integration phase.
