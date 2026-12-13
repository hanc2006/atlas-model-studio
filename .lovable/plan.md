# Real SSH connection and ComfyUI installation

## What I found in your old server

Your `server.mjs` ran on your own computer (127.0.0.1:8080) and used the system `ssh` command with your own key files. For an install it opened one SSH session, uploaded `setup_comfyui.py` and its config through that session, ran it, and streamed the log and the `@@PROGRESS` lines back to the page.

The hosted Atlas app cannot do that part itself: it has no `ssh` command and cannot hold a connection open for the length of an install. So the plan keeps your proven approach: a small Node.js server you run, and Atlas talks to it.

## Assumption to confirm

The bridge runs on your own computer, exactly like the old server, and Atlas in your browser connects to it. Your SSH keys never leave your machine and nothing secret is stored in Atlas. Only someone running the bridge can connect servers, so no sign-in is needed.

If you would rather host the bridge on a always-on machine so Atlas works from any device, reject the plan and say so; the bridge stays the same, only the connection and protection parts change.

## First step: README

Before any code changes, rewrite `README.md` (it is still the default template text) with:

- What Model Atlas is: a remote ComfyUI installer and model manager for AI image and video generation on GPU servers.
- Features as they exist today: server overview cards, installed base models, the per-server composable catalog and its sources, the Catalog and Online tabs with live Hugging Face and Civitai search, Smart Download, recipes, settings, export, logs and the floating ComfyUI panel.
- What is real and what is simulated today, stated plainly.
- Backend: the hosted app's own server part (online search, shared Civitai token) and the Atlas Bridge described below, with how to start it and why SSH runs there.
- How the project is organised and how to run it and its tests.

The bridge section is updated again at the end, once the bridge exists, so the README never describes something that is not there.

## What you will get

1. **Atlas Bridge**: one file, `bridge/atlas-bridge.mjs`, plus `bridge/setup_comfyui.py`. Start it with `node atlas-bridge.mjs`. It prints a pairing code on start.
2. **Settings > Bridge**: paste the address (default `http://127.0.0.1:8080`) and pairing code; a status shows Connected / Not running, with the start command to copy.
3. **Servers dialog, real**: "Test connection" opens SSH to the pod and fills the Remote Server, Environment and ComfyUI cards with real values (GPU, CUDA, vCPU, memory, disk, OS, Python, ComfyUI revision and port).
4. **Setup dialog, real**: "Install ComfyUI" uploads the script over SSH and runs it. The progress dialog shows the four real stages (Core, Attention and GGUF, Custom nodes, Models), the percentage, the current detail line and the live log. Cancel stops the remote installer.
5. **Install survives closing Atlas**: the installer runs detached on the GPU server and writes its log there. Reopening Atlas, or restarting the bridge, reattaches to the running install.
6. **Start and verify**: when the script ends, Atlas runs the generated `comfyui.sh start`, then checks that ComfyUI answers on its port before showing success. Warnings from optional parts (failed attention builds, failed nodes) are listed in the result instead of being hidden.
7. **Clear labels**: with the bridge connected, SSH and install are marked Live. Without it, the current demo behaviour stays, labelled Demo. Downloads, deletes and catalog fetches stay simulated in this step.

## Build order

0. README rewrite.
1. Bridge file, cut down from your `server.mjs` to the SSH parts only: connection test and probe, install job, live stream, cancel, job status, ComfyUI start/stop/status.
2. Protection for the bridge: pairing code required on every call, only Atlas addresses accepted, listens on 127.0.0.1 only.
3. Detached remote install with log and process files on the server, plus reattach.
4. Atlas: bridge settings and status, real connection test, real overview values.
5. Atlas: real install progress, log, cancel, final start and health check.
6. Tests and a dry run of the bridge against a stand-in SSH command.

## Technical details

- Bridge endpoints keep your old shapes: `POST /api/comfyui/probe`, `POST /api/comfyui/install` (202 + job id), `GET /api/comfyui/jobs/:id`, `GET /api/comfyui/jobs/:id/stream` (SSE: `init`, `log`, `progress`, `status`), `POST /api/comfyui/jobs/:id/cancel`, `POST /api/comfyui/service`. New: `GET /api/health`, `GET /api/comfyui/jobs/active?host=...` for reattach.
- No dependency on `./catalogs` or `./lib/adapters`; Node built-ins only, `spawn('ssh', ..., { shell: false })`, same `BatchMode`, `ConnectTimeout`, `accept-new` options and the same host/user validation.
- Auth: random token printed at start (or `ATLAS_BRIDGE_TOKEN`), sent as `Authorization: Bearer`; the stream is read with `fetch` so the token is never in a URL. CORS limited to the preview and published Atlas addresses plus `ATLAS_ALLOWED_ORIGINS`; answers the browser's local-network preflight.
- Remote run: script and config written to `<baseDir>/.atlas/install/` (config `chmod 600`, deleted at exit), started with `nohup python -u ... > install.log 2>&1 &` and a pid file; the bridge follows with `tail -n +1 -F --pid`. Cancel sends TERM to the remote process group. Exit code written to a status file so reattach can report the result.
- Config built from the Setup dialog with the same structure as `buildSetupConfigJson` (action, paths, tokens, components, customNodes, hfModels). The HF token is entered in the bridge's environment (`HF_TOKEN`), not sent from the page.
- Atlas side: `src/lib/atlas-bridge.ts` (pure: `@@PROGRESS` and SSE parsing, probe mapping, config builder, zod validation of bridge answers) and a browser-only client used from the store; new store state `bridge` (address, status), `install` (job id, stage, pct, log tail capped at 2,000 lines). Address and pairing code are kept in component memory for the session; AGENTS.md records the bridge as a third real-network exception and the memory note on simulated SSH is updated.
- The page calls the bridge directly from the browser, since the hosted app cannot reach 127.0.0.1.

## What I cannot check from here

- A real install on your GPU server; I will exercise the bridge with a stand-in SSH command and ask you to run the first real one.
- Browser behaviour: Chrome, Edge and Firefox allow a page to reach 127.0.0.1 (Chrome may ask permission once). It may be blocked inside the editor's preview frame, so use the preview in its own tab or the published site. Safari may refuse.

## Not in this step

Real downloads, real asset deletion, real file scan for the catalog and the SSH tunnel to ComfyUI. Your old server has all four and they can be moved into the bridge next.
