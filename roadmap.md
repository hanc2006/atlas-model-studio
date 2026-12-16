# Real SSH and ComfyUI setup
- [x] Replace the template README with project features, architecture, backend and current prototype boundaries.
- [ ] Add protected local Node.js bridge and supplied Python installer.
- [ ] Run detached remote installation with reconnect, cancel, logs and final health check.
- [ ] Connect Settings, Servers, overview and Setup to the bridge; keep disconnected operation clearly simulated.
- [ ] Verify bridge rules, mock-SSH integration and desktop/phone UI.
- [ ] Check a real GPU install: waiting for the owner to run the bridge with their SSH access.

# Online asset search
- [x] Show declared generation-task labels on LoRA cards and details without changing asset types; live Hugging Face checks passed on desktop and phone, with 49 tests passing.
- [x] Add the shared Civitai token to authenticated live searches and result details.
- [x] Add Civitai connection status, token verification and a civitai.red link to Authentication; verified with 12 live results, result details and phone layout.
- [x] Require at least 3 characters for online search and show an empty prompt below that limit.
- [x] Exclude checkpoint and LoRA results from the strict Workflows filter; verified with 12 live workflow-only results.
- [x] Catalog / Online tabs above the asset view.
- [x] Live unified Hugging Face + Civitai search filtered by base model, type and site.
- [x] Detail panel with files, Smart Download and file-only Add source to catalog.
- [x] Verified real searches, detail panel, Smart Download and Add source on desktop and phone; 43 tests pass.

# Asset card restyle
- [x] Clean up the installed model sidebar, add asset stats and the header Install model action; filtering and installation verified at desktop and phone sizes, with 34 tests passing.
- [x] Align card contents, enable whole-card selection, and move External beneath the icon; verified at 1280px, 1783px, and 390px with all 32 tests passing.
- [x] Replace icons and checkboxes with clickable letter badges.
- [x] Compact cards and show red Delete actions for installed assets.
- [x] Verify selection, deletion confirmation, grid and list layouts on desktop and phone; all 32 tests pass.

# Floating ComfyUI panel
- [x] Restore bounded title-bar dragging.
- [x] Add viewport-filling fullscreen and restore.
- [x] Add corner resizing and verify retained dimensions.
- [x] Verify floating controls on desktop and phone; all 32 tests pass.
- [x] Replace the mock modal with a non-modal iframe using the supplied URL.
- [x] Add close, minimize, and restore controls.
- [x] Verify panel controls on desktop and phone; all 31 tests pass.
- [ ] Confirm the remote interface loads: embedded requests returned HTTP 403 during browser checks. Waiting on the remote instance to allow embedded access; new-tab fallback is available.
