# Online asset search (Catalog / Online tabs)

## Goal
Let you find new assets for the selected base model on Hugging Face and Civitai without leaving Atlas, then download a file or add that single file to the server's catalog.

## What you will see

### 1. Two tabs above the asset view
- **Catalog** — the asset view exactly as it is today (search, type and availability filters, card/list switch, floating action bar).
- **Online** — the new search view. The tab is remembered in the page address, so a link or refresh reopens the same tab and search.

### 2. Online search view
```text
[ Catalog ] [ Online ]
+--------------------------------------------------------------------------+
| (search) Search Hugging Face and Civitai...  | 38 results | All types v | All sites v |  [grid][list]
+--------------------------------------------------------------------------+
  Filtered for: Qwen Image 2.1  (x)            Sort: Most downloaded v

  +-----------------------------+  +-----------------------------+
  | [LR] Name of the asset      |  | [CK] Name of the asset      |
  |      author · CIVITAI       |  |      author · HUGGING FACE  |
  |      Short description...   |  |      Short description...   |
  |-----------------------------|  |-----------------------------|
  | 1.2 GB · 228k dl · 845 likes|  | 6.8 GB · 1.3M dl            |
  |          [In catalog] / [Download] |          [Download]     |
  +-----------------------------+  +-----------------------------+
                         [ Load more ]
```
- One unified result list from both sites, in the same card and list styles as the catalog (letter badges CK / LR / WF, same footer alignment). Each result carries a small site badge.
- **Automatic base-model filter**: searches are limited to the base model selected in the sidebar, shown as a removable "Filtered for" chip. Changing the model in the sidebar re-runs the search. An empty search box shows the most downloaded results for that base model.
- **Automatic type filters**: Civitai is limited to models of type Checkpoint, LoRA and Workflow; Hugging Face is limited to models (no datasets or spaces). The "All types" dropdown narrows further; "All sites" switches between both, Hugging Face only, or Civitai only.
- Results already on the server show **Installed**; results already listed by a catalog source show **In catalog**.
- Clear states: searching, no results (with "Clear base-model filter"), and one site failing — the other site's results still appear, with a message naming the site that failed.
- Only safe-for-work Civitai results and preview images are requested.

### 3. Detail view
Clicking a result opens a panel sliding in from the right, so the result list stays visible behind it.
```text
+------------------------------------------------+
| [LR] Name of the asset              CIVITAI [x]|
| by author · updated 3 weeks ago · Open on site |
|------------------------------------------------|
| [ preview image ] [ preview ] [ preview ]      |
| Description (cleaned text, expandable)         |
| Base model: Qwen Image 2.1 (matched)           |
| Type: LoRA · License · Trigger words · Tags    |
|------------------------------------------------|
| FILES                                          |
| (o) lightning-4steps.safetensors  1.2 GB  RECOMMENDED
| ( ) lightning-8steps.safetensors  1.2 GB       |
| ( ) lightning-4steps-fp8.gguf     640 MB       |
| Will be saved to  models/loras/                |
|------------------------------------------------|
|        [ Add source to catalog ] [ Smart Download ]
+------------------------------------------------+
```
- Versions (Civitai) and files (both sites) are listed with size and format; only model files are listed (weights and workflow files, not READMEs or images).
- **Smart Download** picks the recommended file for you: prefers safetensors, the latest version, a file matching the selected base model, and a size that fits the server's free disk space; detects the asset type and chooses the right ComfyUI folder; skips files already on the server. You can override the file choice before starting. It opens the existing progress dialog — the download itself stays simulated, and is labelled as such.
- **Add source to catalog** adds only the chosen file as a new source for the current server (never the whole repository or a folder), pre-filled with the detected type and base model. A short confirmation shows the name, file, type and base model before saving. Afterwards the file appears in the Catalog tab as an available asset and in Sources / Configuration like any other source.
- Smart Download can optionally tick "Also add to catalog" so the file stays tracked.

## Build order
1. Confirm what each site returns for every Atlas base model, and fix the per-model search terms (see technical details).
2. Add the Catalog / Online tabs; move the current view under Catalog unchanged.
3. Add the live search (both sites, unified list, filters, sorting, load more, error states).
4. Add the detail panel with versions, files and previews.
5. Add Smart Download (file recommendation, destination folder, existing progress dialog).
6. Add "Add source to catalog" (file-only) and the Installed / In catalog markers.
7. Check on desktop and phone, with real searches for several base models.

## Technical details
- **Verified now**: both public search endpoints answer without a key — Hugging Face `GET /api/models?search=…&full=true` (repo id, author, downloads, likes, tags including `base_model:…`, file list) and `GET /api/models/<repo>?blobs=true` (file sizes); Civitai `GET /api/v1/models?query=…&types=LORA&types=Checkpoint&types=Workflows` (name, description, versions, files).
- **To verify as step 1**: the exact Civitai `baseModels` values for each Atlas model. Where a site has no exact base-model filter, fall back to adding the model's search terms to the query and filtering results by tags / version base model.
- Requests go through server functions (outside `src/routes`), not from the browser, so site cross-origin rules do not apply; input validated with zod; results normalised to one `OnlineResult` shape `{ site, id, name, author, type, baseModels, downloads, likes, updated, url, previews, files[] }`. Errors name the site that failed.
- Loading via TanStack Query with the search text, base model, type, site and sort in the query key; search text debounced; "Load more" uses each site's own paging.
- URL search state on `/` gains optional `tab`, `oq` (online text), `site`, `sort`, and `result` (open detail), following the existing `validateSearch` pattern.
- Pure, testable helpers in `src/lib/atlas.ts`: per-model online search terms, result normalisation, `recommendFile`, `onlineStatus` (installed / in catalog), and `fileSource(result, file)` producing `{ name, repo, types, models, assets: [{ path: <file> }] }`.
- `validateSource` currently accepts only Hugging Face and GitHub URLs; it will also accept a Civitai model URL, restricted to file-only rules. The source editor shows Civitai sources with their single file.
- The catalog engine reads repository files from the commit-keyed cache; adding a file source stores that file (real name and size from the search result) in the cache so `buildCatalog` derives the asset — the catalog stays derived, never hand-edited.
- Presentation in new files under `src/components/atlas` (online view, result card, detail panel); detail panel open state from the URL, file choice in the workspace store.
- AGENTS.md: record that online search is a second real-network exception alongside the ComfyUI panel; downloads and catalog fetches remain simulated.
- Tests for: base-model term mapping, normalisation of both sites' responses, file recommendation, file-only source creation and validation, Installed / In catalog detection.

## Out of scope
Real downloads to the server, Civitai or Hugging Face sign-in and gated/private models, adult-content results, and adding whole repositories or folders from the Online tab (that stays in Sources).

## Optional ideas
- A "Recently viewed" row in the Online tab.
- Selecting several online results for a bulk Smart Download through the floating action bar.
