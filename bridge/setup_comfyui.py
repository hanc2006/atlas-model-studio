#!/usr/bin/env python3
"""
setup_comfyui.py — Installation-only ComfyUI provisioner (stdlib-only Python 3).

Usage:
  python3 -u setup_comfyui.py --config setup_config.json
  python3 -u setup_comfyui.py                 # uses built-in defaults
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path
from typing import Any

DEFAULT_CUSTOM_NODES: list[str] = [
    "https://github.com/ltdrdata/ComfyUI-Manager.git",
    "https://github.com/crystian/ComfyUI-Crystools.git",
    "https://github.com/kijai/ComfyUI-KJNodes.git",
    "https://github.com/rgthree/rgthree-comfy.git",
    "https://github.com/chrisgoringe/cg-use-everywhere.git",
    "https://github.com/lonecatone23/ComfyUI_LC123_nodes.git",
    "https://github.com/lonecatone23/ComfyUI_LC_Vision_nodes.git",
    "https://github.com/kantan-kanto/ComfyUI-MultiModal-Prompt-Nodes.git",
    "https://github.com/1038lab/ComfyUI-QwenVL.git",
    "https://github.com/kijai/ComfyUI-Florence2.git",
    "https://github.com/Maxed-Out-99/ComfyUI-SmartModelLoaders-MXD.git",
    "https://github.com/ChrisColeTech/ComfyUI-GGUF-Loader.git",
    "https://github.com/calcuis/gguf.git",
    "https://github.com/Comfy-Org/ComfyUI_Nvidia_VFX_Nodes.git",
    "https://github.com/Winnougan/Nougan_Nodes.git",
    "https://github.com/yjitiu/ComfyUI-Binyuan-Sampler.git",
    "https://github.com/StoneZol/comfyui-ultimate-lora-loader-civitai-toolkit-supported.git",
    "https://github.com/BAIKEMARK/ComfyUI-Civitai-Toolkit.git",
    "https://github.com/pythongosssss/ComfyUI-Custom-Scripts.git",
    "https://github.com/Adudeguyman/comfyui_fantastic-loras.git",
    "https://github.com/BenjaMITM/Enhanced-Civicomfy.git",
    "https://github.com/jnxmx/ComfyUI_HuggingFace_Downloader.git",
    "https://github.com/Azornes/Comfyui-Model-Resolver.git",
]

DEFAULT_CONFIG: dict[str, Any] = {
    "action": "install",  # "install" | "update"
    "paths": {
        "baseDir": "/workspace",
        "comfyPort": 8188,
        "comfyArgs": "",
        "pythonBin": "python3.12",
        "pytorchCudaIndex": "https://download.pytorch.org/whl/cu132",
    },
    "tokens": {
        "hfToken": "",
    },
    "components": {
        "sageAttention": True,
        "xformers": False,
        "flashAttn": False,
        "allowAttentionSourceBuild": False,
        "jamepengLlamaCpp": True,
        "customNodes": True,
        "bootstrapModels": False,
    },
    "customNodes": DEFAULT_CUSTOM_NODES,
    "hfModels": [],
}

PROTECTED_PACKAGES = {
    "torch",
    "torchvision",
    "torchaudio",
    "xformers",
    "mslk",
    "flash-attn",
    "sageattention",
    "transformers",
    "llama-cpp-python",
    "numpy",
}


def emit_progress(pct: int, stage: int, label: str, detail: str = "") -> None:
    payload = {
        "pct": max(0, min(100, int(pct))),
        "stage": stage,
        "total": 4,
        "label": label,
        "detail": detail,
    }
    print(f"@@PROGRESS:{json.dumps(payload, separators=(',', ':'))}", flush=True)


def log(msg: str) -> None:
    print(msg, flush=True)


def deep_merge(base: dict[str, Any], override: dict[str, Any]) -> dict[str, Any]:
    out = dict(base)
    for key, value in override.items():
        if isinstance(value, dict) and isinstance(out.get(key), dict):
            out[key] = deep_merge(out[key], value)
        elif value is not None:
            out[key] = value
    return out


def load_config(path: str | None) -> dict[str, Any]:
    if not path:
        return json.loads(json.dumps(DEFAULT_CONFIG))
    raw = json.loads(Path(path).read_text(encoding="utf-8"))
    if not isinstance(raw, dict):
        raise ValueError("Configuration file must contain a JSON object.")
    return deep_merge(DEFAULT_CONFIG, raw)


def run_cmd(
    cmd: list[str],
    *,
    cwd: Path | None = None,
    env: dict[str, str] | None = None,
    check: bool = True,
) -> int:
    proc = subprocess.run(cmd, cwd=str(cwd) if cwd else None, env=env)
    if check and proc.returncode != 0:
        raise RuntimeError(f"Command exited with code {proc.returncode}: {' '.join(cmd)}")
    return proc.returncode


def resolve_python_bin(requested: str) -> str:
    if shutil.which(requested):
        return requested
    if shutil.which("python3"):
        log(f"[Warn] {requested} not found; falling back to python3.")
        return "python3"
    raise RuntimeError(f"Neither {requested} nor python3 is available on PATH.")


def fix_cuda_compat_linker() -> None:
    if hasattr(os, "geteuid") and os.geteuid() != 0:
        return
    conf_dir = Path("/etc/ld.so.conf.d")
    if not conf_dir.is_dir():
        return
    changed = False
    for conf in conf_dir.glob("*.conf"):
        try:
            text = conf.read_text(encoding="utf-8", errors="ignore")
            if "compat" in text:
                filtered = "\n".join(line for line in text.splitlines() if "compat" not in line) + "\n"
                conf.write_text(filtered, encoding="utf-8")
                changed = True
        except OSError:
            continue
    if changed and shutil.which("ldconfig"):
        run_cmd(["ldconfig"], check=False)


def stage_core(cfg: dict[str, Any], env: dict[str, str]) -> tuple[Path, Path, Path]:
    paths = cfg["paths"]
    action = str(cfg.get("action") or "install").lower()
    base_dir = Path(paths["baseDir"]).expanduser()
    comfy_dir = base_dir / "ComfyUI"
    venv_dir = comfy_dir / ".venv"
    venv_python = venv_dir / "bin" / "python"
    cuda_index = paths["pytorchCudaIndex"]
    cuda_tag = cuda_index.rstrip("/").split("/")[-1]

    emit_progress(2, 1, "Core ComfyUI & Venv", f"Preparing directories & CUDA linker ({cuda_tag})")
    fix_cuda_compat_linker()

    for cache_dir in (env["HF_HOME"], env["PIP_CACHE_DIR"], env["TMPDIR"]):
        Path(cache_dir).mkdir(parents=True, exist_ok=True)
    base_dir.mkdir(parents=True, exist_ok=True)

    emit_progress(6, 1, "Core ComfyUI & Venv", "Cloning / updating ComfyUI repository")
    if not (comfy_dir / ".git").is_dir():
        log(f"-> Cloning ComfyUI into {comfy_dir}")
        run_cmd(["git", "clone", "--depth", "1", "https://github.com/comfyanonymous/ComfyUI.git", str(comfy_dir)], env=env)
    else:
        log(f"-> Updating existing ComfyUI at {comfy_dir}")
        run_cmd(["git", "-C", str(comfy_dir), "pull", "--ff-only"], env=env, check=False)

    if action == "update" and venv_python.exists():
        uv_bin = str(venv_dir / "bin" / "uv")
        emit_progress(20, 1, "Core ComfyUI & Venv", "Updating ComfyUI requirements (update mode)")
        if Path(uv_bin).exists():
            run_cmd([uv_bin, "pip", "install", "--python", str(venv_python), "-r", str(comfy_dir / "requirements.txt")], env=env)
        else:
            run_cmd([str(venv_python), "-m", "pip", "install", "-r", str(comfy_dir / "requirements.txt")], env=env)
        emit_progress(30, 1, "Core ComfyUI & Venv", "Core ComfyUI updated")
        return base_dir, comfy_dir, venv_python

    emit_progress(10, 1, "Core ComfyUI & Venv", "Creating isolated Python venv & uv")
    if not venv_python.exists():
        py_bin = resolve_python_bin(paths["pythonBin"])
        run_cmd([py_bin, "-m", "venv", str(venv_dir)], env=env)
    run_cmd([str(venv_python), "-m", "pip", "install", "--upgrade", "pip", "wheel", "setuptools", "uv"], env=env)

    uv_bin = str(venv_dir / "bin" / "uv")
    emit_progress(16, 1, "Core ComfyUI & Venv", f"Installing PyTorch ({cuda_tag})")
    run_cmd(
        [uv_bin, "pip", "install", "--python", str(venv_python), "torch", "torchvision", "torchaudio", "--index-url", cuda_index],
        env=env,
    )

    emit_progress(24, 1, "Core ComfyUI & Venv", "Installing ComfyUI requirements.txt")
    run_cmd([uv_bin, "pip", "install", "--python", str(venv_python), "-r", str(comfy_dir / "requirements.txt")], env=env)

    emit_progress(28, 1, "Core ComfyUI & Venv", "Installing huggingface_hub[hf_xet] & hf-xet")
    run_cmd([uv_bin, "pip", "install", "--python", str(venv_python), "huggingface_hub[hf_xet]", "hf-xet"], env=env)
    emit_progress(30, 1, "Core ComfyUI & Venv", "Core ComfyUI ready")
    return base_dir, comfy_dir, venv_python


def install_attention_pkg(
    venv_python: Path,
    enabled: bool,
    pkg_spec: str,
    label: str,
    allow_source_build: bool,
    env: dict[str, str],
) -> None:
    if not enabled:
        log(f"-> [Skip] {label} disabled.")
        return
    log(f"-> Installing {label}...")
    rc = run_cmd([str(venv_python), "-m", "pip", "install", "--only-binary", ":all:", pkg_spec], env=env, check=False)
    if rc == 0:
        log(f"   [OK] Installed {label} from prebuilt wheel.")
        return
    if allow_source_build:
        build_env = dict(env)
        cpu_count = os.cpu_count() or 8
        build_env.setdefault("MAX_JOBS", str(min(cpu_count, 12)))
        log(f"   [Build] Compiling {label} from source (MAX_JOBS={build_env['MAX_JOBS']})...")
        rc2 = run_cmd([str(venv_python), "-m", "pip", "install", "--no-build-isolation", pkg_spec], env=build_env, check=False)
        if rc2 != 0:
            log(f"   [Warn] Source build failed for {label}; continuing.")
    else:
        log(f"   [Skip] No prebuilt wheel for {label} (allowAttentionSourceBuild=false).")


def install_jamepeng_llama_cpp(venv_python: Path, cuda_tag: str, env: dict[str, str]) -> None:
    py_tag = subprocess.check_output(
        [str(venv_python), "-c", "import sys; print(f'cp{sys.version_info.major}{sys.version_info.minor}')"],
        text=True,
        env=env,
    ).strip()
    log(f"-> Looking up JamePeng llama-cpp-python wheel ({cuda_tag}, {py_tag}, linux_x86_64)...")
    req = urllib.request.Request(
        "https://api.github.com/repos/JamePeng/llama-cpp-python/releases?per_page=15",
        headers={"User-Agent": "ModelAtlas-Installer/3.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            releases = json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        log(f"   [Warn] Could not query GitHub releases: {exc}")
        return

    wheel_url = None
    for rel in releases:
        for asset in rel.get("assets", []):
            name = asset.get("name", "")
            if name.endswith(".whl") and cuda_tag in name and py_tag in name and "linux_x86_64" in name:
                wheel_url = asset.get("browser_download_url")
                break
        if wheel_url:
            break

    if not wheel_url:
        log(f"   [Warn] No matching {cuda_tag} {py_tag} linux_x86_64 wheel found; skipping.")
        return

    log(f"   [Wheel] {wheel_url}")
    run_cmd([str(venv_python), "-m", "pip", "uninstall", "-y", "llama-cpp-python"], env=env, check=False)
    run_cmd(
        [str(venv_python), "-m", "pip", "install", "--no-deps", "--force-reinstall", "--no-cache-dir", wheel_url],
        env=env,
    )
    run_cmd(
        [str(venv_python), "-m", "pip", "install", "diskcache>=5.6.1", "jinja2>=2.11.3", "typing-extensions>=4.5.0"],
        env=env,
    )
    verify_code = (
        "import os, llama_cpp, llama_cpp._ggml as ggml; "
        "lib_dir = os.path.join(os.path.dirname(llama_cpp.__file__), 'lib').encode(); "
        "ggml.ggml_backend_load_all_from_path(lib_dir); "
        "print('   [OK] llama_cpp:', llama_cpp.__version__, '| CUDA offload:', llama_cpp.llama_supports_gpu_offload())"
    )
    run_cmd([str(venv_python), "-c", verify_code], env=env, check=False)


def stage_attention_and_gguf(cfg: dict[str, Any], venv_python: Path, env: dict[str, str]) -> None:
    if str(cfg.get("action") or "install").lower() == "update":
        log("-> [Skip] Attention & GGUF stage skipped in update mode.")
        emit_progress(50, 2, "Attention & Vision GGUF", "Skipped (update mode)")
        return

    comp = cfg["components"]
    cuda_tag = cfg["paths"]["pytorchCudaIndex"].rstrip("/").split("/")[-1]
    uv_bin = str(venv_python.parent / "uv")

    emit_progress(32, 2, "Attention & Vision GGUF", "Installing triton, packaging & ninja")
    run_cmd([uv_bin, "pip", "install", "--python", str(venv_python), "triton", "packaging", "ninja"], env=env)

    allow_build = bool(comp.get("allowAttentionSourceBuild", False))
    emit_progress(36, 2, "Attention & Vision GGUF", "Configuring SageAttention")
    install_attention_pkg(venv_python, bool(comp.get("sageAttention")), "sageattention>=1.0.6,<2.0.0", "SageAttention", allow_build, env)

    emit_progress(40, 2, "Attention & Vision GGUF", "Configuring xFormers")
    install_attention_pkg(venv_python, bool(comp.get("xformers")), "xformers", "xFormers", allow_build, env)

    emit_progress(43, 2, "Attention & Vision GGUF", "Configuring Flash-Attention")
    install_attention_pkg(venv_python, bool(comp.get("flashAttn")), "flash-attn", "Flash-Attention", allow_build, env)

    if comp.get("jamepengLlamaCpp"):
        emit_progress(46, 2, "Attention & Vision GGUF", f"Installing JamePeng llama-cpp-python ({cuda_tag})")
        install_jamepeng_llama_cpp(venv_python, cuda_tag, env)
    else:
        log("-> [Skip] JamePeng llama-cpp-python disabled.")

    emit_progress(50, 2, "Attention & Vision GGUF", "Attention & GGUF stage complete")


def install_node_requirements(venv_python: Path, req_file: Path, env: dict[str, str]) -> None:
    checker = (
        "import json, re, sys\n"
        "from importlib.metadata import version, PackageNotFoundError\n"
        "from pathlib import Path\n"
        f"protected = {repr(sorted(PROTECTED_PACKAGES))}\n"
        "protected_set = set(protected)\n"
        "missing = []\n"
        "for raw in Path(sys.argv[1]).read_text(encoding='utf-8', errors='ignore').splitlines():\n"
        "    line = raw.split('#', 1)[0].strip()\n"
        "    if not line or line.startswith('-'):\n"
        "        continue\n"
        "    if line.startswith(('git+', 'http://', 'https://')):\n"
        "        missing.append(line)\n"
        "        continue\n"
        "    pkg = re.split(r'[<>=!~;\\[\\s]', line, maxsplit=1)[0].strip().lower()\n"
        "    if not pkg or pkg in protected_set:\n"
        "        continue\n"
        "    try:\n"
        "        version(pkg)\n"
        "    except PackageNotFoundError:\n"
        "        missing.append(line)\n"
        "print(json.dumps(missing))\n"
    )
    out = subprocess.check_output([str(venv_python), "-c", checker, str(req_file)], text=True, env=env).strip()
    missing = json.loads(out or "[]")
    if not missing:
        log("   All dependencies already satisfied.")
        return

    log(f"   Installing missing deps: {', '.join(missing)}")
    rc = run_cmd(
        [str(venv_python), "-m", "pip", "install", "--upgrade-strategy", "only-if-needed", *missing],
        env=env,
        check=False,
    )
    if rc != 0:
        log("   [Warn] Dependency conflict; installing remaining packages individually with --no-deps...")
        for pkg in missing:
            run_cmd([str(venv_python), "-m", "pip", "install", "--no-deps", pkg], env=env, check=False)


def stage_custom_nodes(cfg: dict[str, Any], comfy_dir: Path, venv_python: Path, env: dict[str, str]) -> None:
    comp = cfg["components"]
    if not comp.get("customNodes", True):
        log("-> [Skip] Custom nodes disabled.")
        emit_progress(90, 3, "Custom Nodes", "Skipped (disabled)")
        return

    nodes = [str(u).strip() for u in (cfg.get("customNodes") or []) if str(u).strip()]
    nodes_dir = comfy_dir / "custom_nodes"
    nodes_dir.mkdir(parents=True, exist_ok=True)
    total = len(nodes)

    if total == 0:
        log("-> [Skip] No custom nodes configured.")
        emit_progress(90, 3, "Custom Nodes", "No nodes to install")
        return

    for idx, repo in enumerate(nodes, start=1):
        repo_name = Path(repo.rstrip("/")).name
        if repo_name.endswith(".git"):
            repo_name = repo_name[:-4]
        target = nodes_dir / repo_name
        pct = 50 + int(((idx - 1) / total) * 38)
        emit_progress(pct, 3, "Custom Nodes", f"{repo_name} ({idx}/{total})")
        log(f"-> [{idx}/{total}] Processing {repo_name}...")

        if not (target / ".git").is_dir():
            run_cmd(["git", "clone", "--depth", "1", repo, str(target)], env=env)
        else:
            run_cmd(["git", "-C", str(target), "pull", "--ff-only"], env=env, check=False)

        req_file = target / "requirements.txt"
        if req_file.is_file():
            install_node_requirements(venv_python, req_file, env)

        if repo_name == "ComfyUI_LC_Vision_nodes" and comp.get("jamepengLlamaCpp"):
            log("   Skipping install.py (JamePeng wheel already configured).")
            continue

        install_py = target / "install.py"
        if install_py.is_file():
            log(f"   Running {repo_name}/install.py...")
            run_cmd([str(venv_python), "install.py"], cwd=target, env=env, check=False)

    cuda_index = cfg["paths"]["pytorchCudaIndex"]
    if comp.get("xformers"):
        has_xf = run_cmd([str(venv_python), "-c", "import xformers"], env=env, check=False) == 0
        if has_xf:
            ok_ops = run_cmd([str(venv_python), "-c", "import mslk, xformers.ops"], env=env, check=False) == 0
            if not ok_ops:
                log(f"-> Installing mslk from {cuda_index} for xformers...")
                rc = run_cmd(
                    [str(venv_python), "-m", "pip", "install", "--force-reinstall", "--no-deps", "--no-cache-dir", "mslk", "--index-url", cuda_index],
                    env=env,
                    check=False,
                )
                if rc != 0:
                    run_cmd([str(venv_python), "-m", "pip", "uninstall", "-y", "xformers", "mslk"], env=env, check=False)
    else:
        check_stub = "import importlib.util, sys; sys.exit(0 if importlib.util.find_spec('xformers') or importlib.util.find_spec('mslk') else 1)"
        if run_cmd([str(venv_python), "-c", check_stub], env=env, check=False) == 0:
            log("-> Removing unused xformers / mslk stubs...")
            run_cmd([str(venv_python), "-m", "pip", "uninstall", "-y", "xformers", "mslk"], env=env, check=False)

    emit_progress(90, 3, "Custom Nodes", f"Processed {total} custom node(s)")


def stage_models(cfg: dict[str, Any], comfy_dir: Path, venv_python: Path, env: dict[str, str]) -> None:
    comp = cfg["components"]
    entries = [str(e).strip() for e in (cfg.get("hfModels") or []) if str(e).strip()]

    if not comp.get("bootstrapModels", False) or not entries:
        log("-> [Skip] Model downloads disabled or empty.")
        emit_progress(100, 4, "HF Models", "Completed (no models queued)")
        return

    total = len(entries)
    dl_script = (
        "import os, shutil, sys\n"
        "from huggingface_hub import hf_hub_download\n"
        "repo_id, filename, dest_dir = sys.argv[1:4]\n"
        "token = os.environ.get('HF_TOKEN') or None\n"
        "downloaded = hf_hub_download(repo_id=repo_id, filename=filename, local_dir=dest_dir, token=token)\n"
        "target = os.path.join(dest_dir, os.path.basename(filename))\n"
        "if os.path.abspath(downloaded) != os.path.abspath(target):\n"
        "    shutil.move(downloaded, target)\n"
    )

    for idx, entry in enumerate(entries, start=1):
        parts = entry.split("|")
        if len(parts) != 3:
            log(f"-> [Warn] Skipping malformed entry (expected REPO|FILE|SUBFOLDER): {entry}")
            continue
        repo_id, filename, subfolder = [p.strip() for p in parts]
        dest_dir = comfy_dir / "models" / subfolder
        dest_dir.mkdir(parents=True, exist_ok=True)
        base_name = Path(filename).name

        pct = 90 + int(((idx - 1) / total) * 10)
        emit_progress(pct, 4, "HF Models", f"{base_name} ({idx}/{total})")

        if (dest_dir / base_name).is_file():
            log(f"-> [Skip] {base_name} already exists in models/{subfolder}")
            continue

        log(f"-> [{idx}/{total}] Downloading {repo_id}/{filename} -> models/{subfolder}/{base_name}")
        rc = run_cmd([str(venv_python), "-c", dl_script, repo_id, filename, str(dest_dir)], env=env, check=False)
        if rc != 0:
            log(f"   [Warn] Failed to download {repo_id}/{filename}")

    emit_progress(100, 4, "HF Models", f"Completed {total} model entry(s)")



def install_service_script(cfg: dict[str, Any], base_dir: Path, comfy_dir: Path, venv_python: Path) -> Path:
    port = int(cfg.get("paths", {}).get("comfyPort") or 8188)
    default_args = str(cfg.get("paths", {}).get("comfyArgs") or "").strip().replace('"', '').replace("'", "")
    script_path = base_dir / "comfyui.sh"
    log_path = base_dir / "comfyui.log"
    pid_path = base_dir / "comfyui.pid"

    script_body = f"""#!/usr/bin/env bash
set -euo pipefail

BASE_DIR="{base_dir}"
COMFY_DIR="{comfy_dir}"
VENV_PY="{venv_python}"
PORT="${{COMFY_PORT:-{port}}}"
LOG_FILE="${{COMFY_LOG:-{log_path}}}"
PID_FILE="${{COMFY_PID:-{pid_path}}}"
EXTRA_ARGS="${{COMFY_ARGS-{default_args}}}"

if [ ! -x "$VENV_PY" ]; then
  if [ -x "$COMFY_DIR/.venv/bin/python" ]; then
    VENV_PY="$COMFY_DIR/.venv/bin/python"
  elif [ -x "$COMFY_DIR/venv/bin/python" ]; then
    VENV_PY="$COMFY_DIR/venv/bin/python"
  elif [ -x "$BASE_DIR/.venv/bin/python" ]; then
    VENV_PY="$BASE_DIR/.venv/bin/python"
  elif [ -x "$BASE_DIR/venv/bin/python" ]; then
    VENV_PY="$BASE_DIR/venv/bin/python"
  else
    VENV_PY="$(command -v python3 || command -v python)"
  fi
fi

is_running() {{
  if [ -f "$PID_FILE" ]; then
    local pid
    pid="$(cat "$PID_FILE" 2>/dev/null || true)"
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      echo "$pid"
      return 0
    fi
  fi
  pgrep -f "$COMFY_DIR/main.py" | head -n 1 || true
}}

do_start() {{
  local existing
  existing="$(is_running)"
  if [ -n "$existing" ]; then
    echo "ComfyUI is already running (PID $existing, port $PORT)."
    return 0
  fi

  mkdir -p "$(dirname "$LOG_FILE")"
  echo "=== [$(date -u '+%Y-%m-%d %H:%M:%S UTC')] Starting ComfyUI on 0.0.0.0:$PORT $EXTRA_ARGS ===" >> "$LOG_FILE"
  cd "$COMFY_DIR"
  # shellcheck disable=SC2086
  nohup "$VENV_PY" -u "$COMFY_DIR/main.py" --listen 0.0.0.0 --port "$PORT" $EXTRA_ARGS >> "$LOG_FILE" 2>&1 < /dev/null &
  local new_pid=$!
  echo "$new_pid" > "$PID_FILE"
  sleep 1
  if kill -0 "$new_pid" 2>/dev/null; then
    echo "Started ComfyUI (PID $new_pid) on port $PORT. Log: $LOG_FILE"
  else
    echo "ComfyUI exited immediately. Check $LOG_FILE for details." >&2
    exit 1
  fi
}}

do_stop() {{
  local pid
  pid="$(is_running)"
  if [ -z "$pid" ]; then
    rm -f "$PID_FILE"
    echo "ComfyUI is not running."
    return 0
  fi
  echo "Stopping ComfyUI (PID $pid)..."
  kill "$pid" 2>/dev/null || true
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    if ! kill -0 "$pid" 2>/dev/null; then
      break
    fi
    sleep 0.5
  done
  if kill -0 "$pid" 2>/dev/null; then
    kill -9 "$pid" 2>/dev/null || true
  fi
  pkill -f "$COMFY_DIR/main.py" 2>/dev/null || true
  rm -f "$PID_FILE"
  echo "=== [$(date -u '+%Y-%m-%d %H:%M:%S UTC')] Stopped ComfyUI ===" >> "$LOG_FILE"
  echo "Stopped ComfyUI."
}}

do_status() {{
  local pid
  pid="$(is_running)"
  if [ -n "$pid" ]; then
    echo "RUNNING pid=$pid port=$PORT log=$LOG_FILE"
  else
    echo "STOPPED port=$PORT log=$LOG_FILE"
    return 1
  fi
}}

case "${{1:-status}}" in
  start) do_start ;;
  stop) do_stop ;;
  restart) do_stop; sleep 1; do_start ;;
  status) do_status ;;
  logs) touch "$LOG_FILE"; tail -n 200 -F "$LOG_FILE" ;;
  *) echo "Usage: $0 {{start|stop|restart|status|logs}}" >&2; exit 2 ;;
esac
"""
    script_path.write_text(script_body, encoding="utf-8")
    os.chmod(script_path, 0o755)
    log(f"-> Installed ComfyUI control script: {script_path} (log file: {log_path})")
    return script_path


def main() -> int:
    parser = argparse.ArgumentParser(description="ComfyUI installation-only provisioner")
    parser.add_argument("--config", help="Path to setup_config.json", default=None)
    args = parser.parse_args()

    cfg = load_config(args.config)
    base_dir = Path(cfg["paths"]["baseDir"]).expanduser()

    env = dict(os.environ)
    env["HF_HOME"] = str(base_dir / ".cache" / "huggingface")
    env["PIP_CACHE_DIR"] = str(base_dir / ".cache" / "pip")
    env["TMPDIR"] = str(base_dir / ".cache" / "tmp")
    env["PYTHONUNBUFFERED"] = "1"
    env.pop("HF_HUB_ENABLE_HF_TRANSFER", None)

    token = str(cfg.get("tokens", {}).get("hfToken") or "").strip()
    if token:
        env["HF_TOKEN"] = token

    emit_progress(0, 1, "Core ComfyUI & Venv", "Starting installation")
    _, comfy_dir, venv_python = stage_core(cfg, env)
    stage_attention_and_gguf(cfg, venv_python, env)
    stage_custom_nodes(cfg, comfy_dir, venv_python, env)
    stage_models(cfg, comfy_dir, venv_python, env)
    install_service_script(cfg, base_dir, comfy_dir, venv_python)

    log("=== ComfyUI installation completed successfully. ===")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        log(f"[Error] {exc}")
        sys.exit(1)
