import { NodeSSH } from 'node-ssh'
import { randomUUID } from 'node:crypto'
import { writeFile, unlink, readFile } from 'node:fs/promises'
import { createServer as createNetServer, type Server as NetServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import type {
  DeleteAssetsRequest,
  DownloadRequest,
  InstallConfig,
  ProbeResult,
  SshConfig,
} from './schemas'

export async function connectSsh(cfg: SshConfig): Promise<NodeSSH> {
  const ssh = new NodeSSH()
  await ssh.connect({
    host: cfg.sshHost,
    port: cfg.sshPort || 22,
    username: cfg.sshUser || 'root',
    ...(cfg.sshKeyPath?.trim() ? { privateKeyPath: cfg.sshKeyPath.trim() } : {}),
    ...(cfg.password ? { password: cfg.password } : {}),
    ...(cfg.passphrase ? { passphrase: cfg.passphrase } : {}),
    tryKeyboard: true,
    readyTimeout: 10_000,
    keepaliveInterval: 15_000,
  })
  return ssh
}

/**
 * Core helper: uploads a Python script + JSON config via SFTP into a private remote temp dir,
 * streams stdout/stderr line-by-line as an AsyncGenerator, and cleans up on exit or abort.
 */
export async function* streamSftpPythonJob(
  cfg: SshConfig,
  options: {
    scriptFilename: string
    scriptContent: string | Buffer
    configPayload: unknown
    buildCommand: (remoteScriptPath: string, remoteConfigPath: string) => string
    signal?: AbortSignal
  },
): AsyncGenerator<string> {
  const ssh = await connectSsh(cfg)
  const runId = randomUUID()
  const remoteDir = `/tmp/atlas-${runId}`
  const localScript = join(tmpdir(), `atlas-${runId}-${options.scriptFilename}`)
  const localConfig = join(tmpdir(), `atlas-${runId}-config.json`)

  const queue: string[] = []
  let wake: (() => void) | null = null
  let finished = false
  let lineBuffer = ''

  const pushChunk = (chunk: Buffer) => {
    lineBuffer += chunk.toString('utf8')
    const parts = lineBuffer.split(/\r?\n/)
    lineBuffer = parts.pop() ?? ''
    for (const part of parts) {
      if (part.trim()) queue.push(part)
    }
    wake?.()
  }

  try {
    await writeFile(localScript, options.scriptContent, { mode: 0o600 })
    await writeFile(localConfig, JSON.stringify(options.configPayload), { mode: 0o600 })

    await ssh.execCommand(`mkdir -m 700 -p ${remoteDir}`)

    const remoteScriptPath = `${remoteDir}/${options.scriptFilename}`
    const remoteConfigPath = `${remoteDir}/config.json`

    await ssh.putFiles([
      { local: localScript, remote: remoteScriptPath },
      { local: localConfig, remote: remoteConfigPath },
    ])
    await ssh.execCommand(`chmod 600 ${remoteConfigPath}`)

    const cmd = options.buildCommand(remoteScriptPath, remoteConfigPath)
    const execPromise = ssh
      .execCommand(cmd, {
        signal: options.signal,
        onStdout: pushChunk,
        onStderr: pushChunk,
      })
      .finally(() => {
        if (lineBuffer.trim()) queue.push(lineBuffer.trim())
        finished = true
        wake?.()
      })

    while (!finished || queue.length > 0) {
      if (queue.length === 0) {
        await new Promise<void>((r) => {
          wake = r
        })
        wake = null
      }
      while (queue.length > 0) {
        yield queue.shift()!
      }
    }

    const result = await execPromise
    if (result.code !== 0 && !options.signal?.aborted) {
      throw new Error(result.stderr.trim() || `Remote process exited with code ${result.code}`)
    }
  } finally {
    await unlink(localScript).catch(() => {})
    await unlink(localConfig).catch(() => {})
    await ssh.execCommand(`rm -rf ${remoteDir}`).catch(() => {})
    ssh.dispose()
  }
}

/**
 * Streams setup_comfyui.py execution on the remote host.
 */
export async function* streamComfyInstaller(
  cfg: InstallConfig,
  signal?: AbortSignal,
): AsyncGenerator<string> {
  const scriptPath = resolve(process.cwd(), 'scripts/setup_comfyui.py')
  const scriptContent = await readFile(scriptPath, 'utf8')

  const setupConfig = {
    action: cfg.action,
    paths: {
      baseDir: cfg.remoteBaseDir || '/workspace',
      comfyPort: cfg.comfyPort || 8188,
      pythonBin: cfg.pythonBin || 'python3.12',
      pytorchCudaIndex: cfg.pytorchCudaIndex || 'https://pytorch.org',
    },
    tokens: {
      hfToken: (cfg.hfToken || process.env.HF_TOKEN || '').trim(),
    },
    components: {
      sageAttention: cfg.sageAttention,
      xformers: cfg.xformers,
      flashAttn: cfg.flashAttn,
      allowAttentionSourceBuild: cfg.allowAttentionSourceBuild,
      jamepengLlamaCpp: cfg.jamepengLlamaCpp,
      customNodes: cfg.customNodes,
      bootstrapModels: cfg.bootstrapModels,
    },
    customNodes: cfg.customNodesList,
    hfModels: cfg.hfModelsList ?? [],
  }

  yield* streamSftpPythonJob(cfg, {
    scriptFilename: 'setup_comfyui.py',
    scriptContent,
    configPayload: setupConfig,
    signal,
    buildCommand: (remoteScript, remoteConfig) =>
      `PY_CMD="$(command -v python3.12 2>/dev/null || command -v python3 2>/dev/null || command -v python)"; exec "$PY_CMD" -u "${remoteScript}" --config "${remoteConfig}"`,
  })
}

/**
 * Streams multi-bundle Hugging Face & GitHub downloads on the remote host.
 */
export async function* streamBundleDownload(
  req: DownloadRequest,
  downloaderPythonSource: string,
  signal?: AbortSignal,
): AsyncGenerator<string> {
  const baseDirClean = (req.remoteBaseDir || '/workspace').replace(/["'`$\\]/g, '')
  const comfyPath = (req.comfyPath?.trim() || `${baseDirClean}/ComfyUI`).replace(/["'`$\\]/g, '')

  const payload = {
    comfyPath,
    hfToken: (req.hfToken || process.env.HF_TOKEN || '').trim(),
    githubToken: (req.githubToken || process.env.GITHUB_TOKEN || '').trim(),
    bundles: req.bundles,
  }

  yield* streamSftpPythonJob(req, {
    scriptFilename: 'remote_download.py',
    scriptContent: downloaderPythonSource,
    configPayload: payload,
    signal,
    buildCommand: (remoteScript, remoteConfig) =>
      [
        `export HF_HOME="${baseDirClean}/.cache/huggingface"`,
        `mkdir -p "\${HF_HOME}"`,
        'ACTIVE_PY=""',
        `for py_cand in "${comfyPath}/.venv/bin/python" "${comfyPath}/venv/bin/python" "${baseDirClean}/.venv/bin/python" "/opt/conda/bin/python" "$(command -v python3.12 2>/dev/null || true)" "$(command -v python3 2>/dev/null || true)"; do`,
        '  [ -n "${py_cand}" ] && [ -x "${py_cand}" ] || continue',
        '  if "${py_cand}" -c "import huggingface_hub" 2>/dev/null; then ACTIVE_PY="${py_cand}"; break; fi',
        '  [ -z "${ACTIVE_PY}" ] && ACTIVE_PY="${py_cand}"',
        'done',
        'if [ -z "${ACTIVE_PY}" ]; then echo "[Error] No python3 found on remote server." >&2; exit 1; fi',
        'if ! "${ACTIVE_PY}" -c "import huggingface_hub" 2>/dev/null; then',
        '  "${ACTIVE_PY}" -m pip install -q "huggingface_hub[hf_xet]" hf-xet',
        'fi',
        `exec "\${ACTIVE_PY}" -u "${remoteScript}" "${remoteConfig}"`,
      ].join('\n'),
  })
}

/**
 * Deletes remote assets safely via SFTP-uploaded Python script.
 */
export async function deleteRemoteAssets(
  req: DeleteAssetsRequest,
  deletePythonSource: string,
): Promise<{ ok: true; deleted: string[] }> {
  const baseDir = (req.remoteBaseDir || '/workspace').replace(/["'`$\\]/g, '')
  const comfyPath = req.comfyPath?.trim() || `${baseDir}/ComfyUI`
  const lines: string[] = []

  for await (const line of streamSftpPythonJob(req, {
    scriptFilename: 'remote_delete.py',
    scriptContent: deletePythonSource,
    configPayload: {
      comfyPath,
      assetType: req.assetType,
      paths: req.paths,
    },
    buildCommand: (remoteScript, remoteConfig) =>
      `PY_CMD="$(command -v python3 || command -v python)"; exec "$PY_CMD" -u "${remoteScript}" "${remoteConfig}"`,
  })) {
    lines.push(line)
  }

  const marker = lines.find((l) => l.startsWith('@@DELETE_RESULT:'))
  if (!marker) {
    throw new Error('Remote delete did not return a valid result.')
  }
  const parsed = JSON.parse(marker.slice('@@DELETE_RESULT:'.length))
  return { ok: true, deleted: parsed.deleted || [] }
}

/**
 * Probes remote GPU, CUDA, Python, PyTorch, and installed ComfyUI models/nodes.
 */
export async function probeRemoteServer(cfg: SshConfig, signal?: AbortSignal): Promise<ProbeResult> {
  const ssh = await connectSsh(cfg)
  try {
    const baseDir = (cfg.remoteBaseDir || '/workspace').replace(/["'`$\\]/g, '')
    const port = cfg.comfyPort || 8188
    // Reuse your full probe bash script from server.mjs
    const probeScript = `
      BASE_DIR="${baseDir}"
      echo "ATLAS_PROBE_START=1"
      echo "HOST=$(hostname 2>/dev/null || echo unknown)"
      echo "OS=$(. /etc/os-release 2>/dev/null && echo "\${PRETTY_NAME:-Linux}" || uname -s)"
      GPU_INFO="$(nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv,noheader 2>/dev/null | head -n1 || true)"
      echo "GPU=\${GPU_INFO:-None}"
      echo "CUDA_DRIVER=$(nvidia-smi 2>/dev/null | sed -n 's/.*CUDA Version: \\([0-9.]*\\).*/\\1/p' | head -n1 || true)"
      echo "DISK=$(df -h "\${BASE_DIR}" 2>/dev/null | awk 'NR==2 {print $4 "|" $2 "|" $5}' || df -h / 2>/dev/null | awk 'NR==2 {print $4 "|" $2 "|" $5}')"
      COMFY_DIR=""
      for cand in "\${BASE_DIR}/ComfyUI" "/workspace/ComfyUI" "/root/ComfyUI" "/opt/ComfyUI"; do
        if [ -f "\${cand}/main.py" ] && [ -d "\${cand}/comfy" ]; then COMFY_DIR="\${cand}"; break; fi
      done
      if [ -n "\${COMFY_DIR}" ]; then
        echo "COMFY_INSTALLED=true"
        echo "COMFY_PATH=\${COMFY_DIR}"
        if curl -sf --max-time 2 "http://127.0.0.1:${port}/system_stats" >/dev/null 2>&1; then
          echo "COMFY_RUNNING=true"
        else
          echo "COMFY_RUNNING=false"
        fi
        echo "COMFY_PORT=${port}"
      else
        echo "COMFY_INSTALLED=false"
        echo "COMFY_RUNNING=false"
        echo "COMFY_PORT=${port}"
        echo "COMFY_PATH=\${BASE_DIR}/ComfyUI"
      fi
    `

    const { code, stdout, stderr } = await ssh.execCommand(probeScript, { signal })
    if (code !== 0) {
      throw new Error(stderr.trim() || `Probe exited with code ${code}`)
    }

    const kv: Record<string, string> = {}
    for (const line of stdout.split('\n')) {
      const idx = line.indexOf('=')
      if (idx > 0) kv[line.slice(0, idx).trim()] = line.slice(idx + 1).trim()
    }

    if (kv.ATLAS_PROBE_START !== '1') {
      throw new Error(stderr.trim() || 'Remote probe produced no output.')
    }

    const [diskFree = '—', diskTotal = '—', diskPct = '0%'] = (kv.DISK || '')
      .split('|')
      .map((s) => s.trim())
    const [gpuName = 'No NVIDIA GPU', gpuVram = '', cudaDriver = ''] = (
      kv.GPU && kv.GPU !== 'None' ? kv.GPU : ''
    )
      .split(',')
      .map((s) => s.trim())

    return {
      ok: true,
      host: kv.HOST || cfg.sshHost,
      os: kv.OS || 'Linux',
      pythonVersion: kv.PYTHON || 'unknown',
      pythonPath: kv.PYTHON_PATH || '',
      gpuName,
      gpuVram,
      cudaDriver,
      cudaVersion: kv.CUDA_DRIVER || '',
      cudaToolkit: kv.CUDA_TOOLKIT || '',
      pytorchVersion: '',
      pytorchCuda: '',
      pytorchCudaAvailable: false,
      diskFree,
      diskTotal,
      diskPct,
      comfyInstalled: kv.COMFY_INSTALLED === 'true',
      comfyRunning: kv.COMFY_RUNNING === 'true',
      comfyPort: Number(kv.COMFY_PORT || port),
      comfyVersion: kv.COMFY_VERSION || '',
      comfyPath: kv.COMFY_PATH || `${baseDir}/ComfyUI`,
      customNodesCount: Number(kv.CUSTOM_NODES_COUNT || 0),
      remoteModelsCount: 0,
      remoteModels: [],
      remoteModelSizes: {},
      remoteCheckpoints: [],
      remoteCheckpointSizes: {},
      remoteLoras: [],
      remoteLoraSizes: {},
      remoteWorkflows: [],
      remoteWorkflowSizes: {},
      remoteNodes: [],
      features: [],
      probedAt: new Date().toISOString(),
    }
  } finally {
    ssh.dispose()
  }
}

// --- Pure-JS Local TCP Port Forwarder via NodeSSH.forwardOut ---
let activeTunnel: {
  key: string
  localPort: number
  remotePort: number
  server: NetServer
  ssh: NodeSSH
} | null = null

export function closeComfyTunnel() {
  if (!activeTunnel) return
  try {
    activeTunnel.server.close()
    activeTunnel.ssh.dispose()
  } catch {}
  activeTunnel = null
}

export async function ensureComfyTunnel(cfg: SshConfig, remotePort = 8188) {
  const key = `${cfg.sshUser}@${cfg.sshHost}:${cfg.sshPort}->${remotePort}`
  if (activeTunnel && activeTunnel.key === key && activeTunnel.ssh.isConnected()) {
    return {
      ok: true,
      url: `http://127.0.0.1:${activeTunnel.localPort}`,
      localPort: activeTunnel.localPort,
      remotePort,
      reused: true,
    }
  }

  closeComfyTunnel()
  const ssh = await connectSsh(cfg)

  const server = createNetServer((socket) => {
    ssh
      .forwardOut(
        socket.remoteAddress || '127.0.0.1',
        socket.remotePort || 0,
        '127.0.0.1',
        remotePort,
      )
      .then((channel) => {
        socket.pipe(channel).pipe(socket)
        socket.on('error', () => channel.destroy())
        channel.on('error', () => socket.destroy())
      })
      .catch(() => socket.destroy())
  })

  const localPort = await new Promise<number>((resolvePort, rejectPort) => {
    server.unref()
    server.once('error', rejectPort)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      if (typeof addr === 'object' && addr) resolvePort(addr.port)
      else rejectPort(new Error('Failed to bind local tunnel port'))
    })
  })

  ssh.connection?.once('close', () => {
    if (activeTunnel?.ssh === ssh) closeComfyTunnel()
  })

  activeTunnel = { key, localPort, remotePort, server, ssh }
  return {
    ok: true,
    url: `http://127.0.0.1:${localPort}`,
    localPort,
    remotePort,
    reused: false,
  }
}
