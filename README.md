# Model Atlas

Model Atlas is a remote ComfyUI installer and model manager for AI image and video generation on GPU servers. Its dark workspace brings server information, base models, asset discovery, catalog sources and ComfyUI into one interface.

## Features

- **Server workspace:** server selector, hardware and environment overview, storage usage, ComfyUI revision and installed base-model distribution.
- **Model library:** installed model sidebar with versions and per-type asset counts; Install model dialog.
- **Catalog:** one composable catalog per server. Sources describe repositories, optional file/folder rules, asset types and base models; omitted metadata is auto-detected. A guided form and JSON editor share the same draft, with import previews and logs. Commit-keyed caching and server-file matching derive Installed and External status.
- **Asset management:** grid/list views, search and availability/type filters, whole-card selection and floating Download/Delete actions.
- **Online discovery:** live unified Hugging Face and Civitai search (minimum three characters), selected-base-model filtering, site/type/sort controls and paginated results. Detail panels show files, generation tasks and individually copyable triggers. Smart Download recommends a file; Add source adds that single file rather than a whole repository.
- **ComfyUI panel:** floating, draggable, resizable and minimizable; fullscreen and external-link fallback.
- **Configuration:** installation paths, catalog summary, shared Civitai connection verification, recipes, setup wizard, logs and selective JSON export/import.

## Current capabilities and boundaries

The UI is a working interactive prototype. Live online search, shared Civitai verification and the remote ComfyUI iframe are real network operations. Catalog fetches, asset downloads/deletions, model installation, SSH and ComfyUI setup are currently simulated and browser-local. Prototype state resets when the workspace is remounted; it is not saved in browser storage. Remote sites may restrict embedding, availability or search metadata.

**Planned next:** a separately run Atlas Bridge will handle real SSH probes and ComfyUI installation using the supplied Python installer. This section will be updated when that integration is present; it is not available yet.

## Architecture and backend

- **Frontend:** React 19, TypeScript, TanStack Router/Start, Tailwind CSS v4 and Radix UI controls.
- **Application state:** a per-mounted-workspace Zustand vanilla store exposed through React context. Shareable filters and selected online results live in URL search parameters.
- **Hosted server:** TanStack Start server functions provide live Hugging Face/Civitai search and result details. Each provider can fail independently. The shared Civitai connection uses Lovable's connector gateway; credentials never reach the browser.
- **Persistence:** no app database at present. Catalogs, configuration and demo server data are in workspace memory.
- **SSH reference:** the supplied legacy `server.mjs` ran Node.js and the system OpenSSH command outside the hosted app. The planned bridge keeps SSH keys on that local machine and transfers `setup_comfyui.py` plus configuration over SSH.

## Project structure

```text
src/components/atlas/   Workspace, dialogs, sources, online results, ComfyUI panel
src/lib/atlas.ts       Demo fixtures and pure catalog/validation helpers
src/lib/atlas-store.ts Per-workspace state and catalog derivation
src/lib/atlas-online.ts Online normalisation, task labels and file recommendations
src/lib/online-search.server.ts    Provider network calls (server only)
src/lib/online-search.functions.ts Server-function entry points
src/routes/            File-based pages
src/styles.css         Semantic design tokens and workspace styles
src/test/              Unit and interaction tests
.lovable/plan/         Approved implementation plans
roadmap.md             Current work and outstanding checks
```

## Development

Install [Bun](https://bun.sh), then:

```sh
bun install
bun run dev
```

Use the local URL printed by Vite. The Lovable preview runs the development server automatically.

```sh
bun run test -- --maxWorkers=2   # Vitest tests
bun run build                  # Production bundle
bun run lint                   # ESLint
```

Publish through Lovable's publishing controls. Publishing the web app does not install ComfyUI on a GPU server.

## Credentials

Do not put private tokens or SSH keys in the repository or browser configuration. The shared Civitai token is managed through the connected Civitai service. Hugging Face/GitHub token verification in the prototype is simulated. Future real installer credentials belong on the machine running the bridge.
