<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Atlas architecture
- Keep Atlas demo fixtures and pure validation/transfer helpers in `src/lib/atlas.ts`, so rules are independently testable.
- Use a per-mounted-workspace Zustand vanilla store with React context in `src/lib/atlas-store.ts` for shared data, dialog drafts, logs, and UI state; keep shareable filters in the router, avoiding singleton SSR state and persistent browser storage.
- Keep workspace and dialog presentation in `src/components/atlas`; use the router's URL search state for shareable model/filter selections.
- Atlas downloads, deletion, model installation and catalog fetches remain simulated; the ComfyUI iframe, Online search and explicitly paired local SSH bridge are real-network exceptions, so never mix demo overview data with live probes.
- Keep the non-modal ComfyUI panel in `src/components/atlas/comfy-panel.tsx` with lifecycle, geometry, and fullscreen state in the workspace store; use pointer capture for bounded dragging/resizing and preserve the iframe and floating geometry through minimize/fullscreen transitions.
- Use semantic design tokens in `src/styles.css` for Atlas surfaces and status colors to keep the workspace and dialogs consistent.
- The catalog is derived, never hand-edited: `buildCatalog` in `src/lib/atlas.ts` resolves assets from per-server sources, the commit-keyed fetch cache and the server file scan; the store recomputes `assets` whenever one of those changes, so status and External flags cannot drift.
- Catalog source drafts live as JSON text in the dialog state; the form in `src/components/atlas/source-editor.tsx` and the JSON view both read and write that text, so the two views cannot disagree and the saved schema stays `{ name, repo, types?, models?, assets }`.
- `sourceRules` in `src/lib/atlas.ts` is the only place that decides which rules a source applies (source-level defaults, whole repository when it has no rules), so the engine and the form cannot disagree.
- Keep source editing and validation in the dedicated sources dialog; Configuration uses `catalog-summary.tsx` to render saved state only, so unsaved drafts never affect the summary. Preview visibility lives in the Zustand dialog state to preserve drafts while inspecting import results.
- Scope floating asset actions through `assetSelection` to visible results and server status; bulk removal updates the server scan atomically so catalog derivation stays consistent.
- Require a nonempty visible selection for the floating asset action bar; keep explicit dismissal in the workspace store so empty or filtered-out selections cannot leave orphaned actions.
- Handle asset selection on the card with keyboard support, excluding nested action controls so Delete and Download never toggle selection.
- Derive installed-only sidebar models and per-type installed asset counts from shared state using the pure Atlas helpers; keep uninstalled choices in the installation dialog so hiding them never removes installation access.
- Derive overview model-bar segments and tooltip counts from shared installed models and assets; size segments by model size and reuse modelAssetStats to avoid separate summary fixtures.
- Online search: pure normalisation, base-model term mapping, file recommendation and file-only source helpers live in `src/lib/atlas-online.ts`; network calls live in `src/lib/online-search.server.ts` behind the server functions in `online-search.functions.ts`, so the browser never calls the sites directly and each site can fail independently. Civitai uses the shared `udc_civitai` connector through its server-side gateway; return only connection status and public account name, never credentials.
- Online results reach the catalog only through `addCatalogFile` (sources plus the fetch cache) and the server only through a job's `files`, so the catalog stays derived by `buildCatalog`.
- Online tab filters, the open result and the active Catalog/Online tab live in the URL search state; the detail panel's file choice lives in the store's dialog state.
- Normalize generation-task metadata in `atlas-online.ts`, separately from asset types; use explicit task tags/pipeline metadata or unambiguous base-model task tokens, never free-text guesses, so LoRA filters stay strict.

- Keep the local Node.js/OpenSSH runtime under `bridge/`, never imported by the hosted application; browser calls pair with a loopback-only bearer-protected bridge, so private SSH keys stay on the owner's computer.
- Keep SSH installer state and logs durable on the GPU server and bridge job references on the bridge machine; stream observation belongs to the mounted workspace rather than Setup, so closing a dialog cannot cancel installation.
