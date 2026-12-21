import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

/**
 * Loads the local setup_comfyui.py provisioner script from disk.
 */
export async function loadSetupComfyScript(): Promise<string> {
  const scriptPath = resolve(process.cwd(), 'scripts/setup_comfyui.py')
  return readFile(scriptPath, 'utf8')
}

/**
 * Returns the Python script uploaded to the remote server to download
 * Hugging Face & GitHub bundles into ComfyUI folders with @@DL_PROGRESS markers.
 */
export function buildRemoteDownloadScript(): string {
  return String.raw`#!/usr/bin/env python3
import json, os, re, shutil, sys, urllib.parse, urllib.request, zipfile
from pathlib import Path

cfg = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
comfy_dir = Path(cfg["comfyPath"]).expanduser()
bundles = cfg.get("bundles") or []
token = (cfg.get("hfToken") or "").strip() or None
github_token = (cfg.get("githubToken") or "").strip() or None

os.environ.pop("HF_HUB_ENABLE_HF_TRANSFER", None)
if token:
    os.environ["HF_TOKEN"] = token

from huggingface_hub import hf_hub_download

def emit(payload):
    print("@@DL_PROGRESS:" + json.dumps(payload, separators=(",", ":")), flush=True)

def base_weight_subdir(filename):
    stem = Path(filename).stem.lower()
    if re.search(r"(^|[^a-z0-9])vae([^a-z0-9]|$)|hdr.?vae|variational.?auto.?encoder", stem):
        return "models/vae"
    if re.search(r"text[\s_.-]*encoder|textencoder|qwen.?3.?vl|qwen.?vl|(^|[^a-z0-9])clip([^a-z0-9]|$)|(^|[^a-z0-9])umt5?([^a-z0-9]|$)|(^|[^a-z0-9])t5([^a-z0-9]|$)|gemma", stem):
        return "models/text_encoders"
    return "models/diffusion_models"

def target_for_file(bundle, rel_path):
    atype = bundle["assetType"]
    role = bundle["sourceRole"]
    family = bundle["family"]
    folder = bundle["folderName"]
    ext = Path(rel_path).suffix.lower()

    if atype == "WORKFLOW":
        return comfy_dir / "user" / "default" / "workflows" / family, True
    if atype == "NODE":
        return comfy_dir / "custom_nodes", True
    if atype == "LORA":
        return comfy_dir / "models" / "loras" / family / folder, False
    if atype == "CHARACTER":
        return comfy_dir / "models" / "loras" / family / "characters" / folder, False
    if atype == "MODEL" and role == "CHECKPOINTS":
        return comfy_dir / "models" / "checkpoints" / folder, False
    if ext in (".safetensors", ".gguf", ".ckpt", ".pt", ".pth", ".bin", ".onnx"):
        return comfy_dir / base_weight_subdir(rel_path), True
    if ext == ".json":
        return comfy_dir / "user" / "default" / "workflows" / family, True
    if ext == ".zip":
        return comfy_dir / "custom_nodes", True
    return comfy_dir / "models" / "diffusion_models" / folder, False

total_files = sum(max(1, len(b.get("files") or [])) for b in bundles)
done_files = 0

for b_idx, bundle in enumerate(bundles):
    files = bundle.get("files") or []
    repo_id = bundle["repoId"]
    b_name = bundle["name"]
    emit({"bundleIndex": b_idx, "status": "running", "pct": int((done_files / max(1, total_files)) * 100), "completedSteps": done_files, "detail": f"Starting {b_name}"})
    print(f"\n[{b_idx + 1}/{len(bundles)}] {bundle['assetType']}: {b_name} ({repo_id}, {len(files)} file(s))", flush=True)

    cur_f_idx = 0
    try:
        for f_idx, rel_path in enumerate(files, start=1):
            cur_f_idx = f_idx - 1
            dest_dir, flatten = target_for_file(bundle, rel_path)
            dest_dir.mkdir(parents=True, exist_ok=True)
            base_name = Path(rel_path).name
            final_path = (dest_dir / base_name) if flatten else (dest_dir / rel_path)

            emit({
                "bundleIndex": b_idx,
                "fileIndex": cur_f_idx,
                "status": "running",
                "fileStatus": "running",
                "pct": min(99, int((done_files / max(1, total_files)) * 100)),
                "completedSteps": done_files,
                "detail": f"{base_name} ({f_idx}/{len(files)})"
            })

            if final_path.is_file() and final_path.suffix.lower() != ".zip":
                print(f"  -> [Skip] Already exists: {final_path}", flush=True)
                done_files += 1
                emit({
                    "bundleIndex": b_idx,
                    "fileIndex": cur_f_idx,
                    "status": "running",
                    "fileStatus": "skipped",
                    "pct": min(99, int((done_files / max(1, total_files)) * 100)),
                    "completedSteps": done_files,
                    "detail": f"Skipped {base_name} (exists)"
                })
                continue

            provider = (bundle.get("provider") or "hf").lower()
            if provider == "github":
                branch = bundle.get("branch") or "main"
                encoded_rel = "/".join(urllib.parse.quote(seg) for seg in rel_path.split("/"))
                raw_url = f"https://githubusercontent.com{repo_id}/{branch}/{encoded_rel}"
                print(f"  -> Downloading GitHub {raw_url} -> {final_path}", flush=True)
                gh_headers = {"User-Agent": "HF-Model-Atlas"}
                if github_token:
                    gh_headers["Authorization"] = f"Bearer {github_token}"
                req = urllib.request.Request(raw_url, headers=gh_headers)
                with urllib.request.urlopen(req, timeout=60) as resp:
                    final_path.parent.mkdir(parents=True, exist_ok=True)
                    final_path.write_bytes(resp.read())
                downloaded = str(final_path)
            else:
                print(f"  -> Downloading {repo_id}/{rel_path} -> {dest_dir}", flush=True)
                downloaded = hf_hub_download(
                    repo_id=repo_id,
                    filename=rel_path,
                    local_dir=str(dest_dir),
                    token=token,
                )
            dl_path = Path(downloaded).resolve()
            if flatten:
                target_file = (dest_dir / base_name).resolve()
                if dl_path != target_file:
                    target_file.parent.mkdir(parents=True, exist_ok=True)
                    shutil.move(str(dl_path), str(target_file))
                dl_path = target_file

            if dl_path.suffix.lower() == ".zip" and dest_dir.name == "custom_nodes":
                print(f"  -> Extracting node archive {dl_path.name} into {dest_dir}", flush=True)
                with zipfile.ZipFile(dl_path, "r") as zf:
                    zf.extractall(dest_dir)
                dl_path.unlink(missing_ok=True)

            done_files += 1
            emit({
                "bundleIndex": b_idx,
                "fileIndex": cur_f_idx,
                "status": "running",
                "fileStatus": "completed",
                "pct": min(99, int((done_files / max(1, total_files)) * 100)),
                "completedSteps": done_files,
                "detail": f"Downloaded {base_name}"
            })

        emit({"bundleIndex": b_idx, "status": "completed", "pct": min(99, int((done_files / max(1, total_files)) * 100)), "completedSteps": done_files, "detail": f"Completed {b_name}"})
        print(f"  [OK] Completed bundle: {b_name}", flush=True)
    except Exception as exc:
        emit({"bundleIndex": b_idx, "fileIndex": cur_f_idx, "status": "failed", "fileStatus": "failed", "detail": str(exc)})
        print(f"  [Error] Bundle {b_name} failed: {exc}", flush=True)
        sys.exit(1)

emit({"pct": 100, "completedSteps": total_files, "detail": "All downloads completed on remote server."})
print("\nAll selected bundles downloaded directly on remote ComfyUI server.", flush=True)
`
}

/**
 * Returns the Python script uploaded to safely delete remote LoRAs, checkpoints,
 * workflows, or custom node directories without path-traversal risks.
 */
export function buildRemoteDeleteScript(): string {
  return String.raw`#!/usr/bin/env python3
import json, shutil, sys
from pathlib import Path

cfg = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
comfy_dir = Path(cfg["comfyPath"]).expanduser().resolve()
asset_type = str(cfg.get("assetType") or "").upper()
paths = cfg.get("paths") or []

sub_map = {
    "LORA": comfy_dir / "models" / "loras",
    "CHARACTER": comfy_dir / "models" / "loras",
    "CHECKPOINT": comfy_dir / "models" / "checkpoints",
    "WORKFLOW": comfy_dir / "user" / "default" / "workflows",
    "NODE": comfy_dir / "custom_nodes",
}
root = sub_map.get(asset_type)
if root is None:
    print(json.dumps({"ok": False, "error": f"Unsupported assetType: {asset_type}"}))
    sys.exit(1)

root_resolved = root.resolve()
weight_exts = {".safetensors", ".gguf", ".ckpt", ".pt", ".pth", ".bin", ".onnx"}
deleted = []

for rel in paths:
    rel_clean = str(rel).strip().lstrip("/")
    if not rel_clean or ".." in Path(rel_clean).parts:
        continue
    target = (root_resolved / rel_clean).resolve()
    if target == root_resolved or root_resolved not in target.parents:
        continue
    if not target.exists() and not target.is_symlink():
        continue

    if asset_type == "NODE" and target.is_dir():
        shutil.rmtree(target)
        deleted.append(rel_clean)
        continue

    if target.is_file() or target.is_symlink():
        parent_dir = target.parent
        target.unlink()
        deleted.append(rel_clean)

        if asset_type in ("LORA", "CHARACTER", "CHECKPOINT") and parent_dir != root_resolved and root_resolved in parent_dir.parents:
            rel_parent_parts = parent_dir.relative_to(root_resolved).parts
            is_bundle_dir = (
                (asset_type == "CHECKPOINT" and len(rel_parent_parts) >= 1) or
                (asset_type == "LORA" and len(rel_parent_parts) >= 2) or
                (asset_type == "CHARACTER" and len(rel_parent_parts) >= 3)
            )
            if is_bundle_dir and parent_dir.is_dir():
                has_weights = any(
                    p.is_file() and p.suffix.lower() in weight_exts
                    for p in parent_dir.rglob("*")
                )
                if not has_weights:
                    shutil.rmtree(parent_dir, ignore_errors=True)
    elif target.is_dir():
        shutil.rmtree(target)
        deleted.append(rel_clean)

print("@@DELETE_RESULT:" + json.dumps({"ok": True, "deleted": deleted}, separators=(",", ":")), flush=True)
`
}
