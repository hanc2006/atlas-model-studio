import { createServerFn } from '@tanstack/react-start'
import {
  deleteAssetsSchema,
  downloadRequestSchema,
  installConfigSchema,
  sshConfigSchema,
  type StreamEvent,
} from './schemas'
import {
  closeComfyTunnel,
  deleteRemoteAssets,
  ensureComfyTunnel,
  probeRemoteServer,
  streamBundleDownload,
  streamComfyInstaller,
} from '/ssh.server'

// Keep your buildRemoteDownloadScript & buildRemoteDeleteScript in src/server/ssh.scripts.server.ts
import {
  buildRemoteDeleteScript,
  buildRemoteDownloadScript,
} from './ssh.scripts.server'

/**
 * 1. Streams ComfyUI installation logs & @@PROGRESS events directly to React.
 */
export const installComfyUiFn = createServerFn({ method: 'POST' })
  .inputValidator(installConfigSchema)
  .handler(async function* ({ data, signal }): AsyncGenerator<StreamEvent> {
    yield {
      type: 'log',
      line: `Connecting via SSH to ${data.sshUser}@${data.sshHost}:${data.sshPort}...`,
    }

    try {
      for await (const rawLine of streamComfyInstaller(data, signal)) {
        const line = rawLine.trim()
        if (!line) continue

        if (line.startsWith('@@PROGRESS:')) {
          try {
            const parsed = JSON.parse(line.slice('@@PROGRESS:'.length))
            yield {
              type: 'progress',
              pct: Math.max(0, Math.min(100, Number(parsed.pct) || 0)),
              stageIndex: Number(parsed.stage) || 0,
              stageTotal: Number(parsed.total) || 4,
              stageLabel: String(parsed.label || ''),
              stageDetail: String(parsed.detail || ''),
            }
            continue
          } catch {}
        }

        yield { type: 'log', line: line.slice(0, 1200) }
      }

      yield { type: 'done', success: true }
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'AbortError') {
        yield { type: 'done', success: false, error: 'Cancelled by user.' }
        return
      }
      const message = err instanceof Error ? err.message : String(err)
      yield { type: 'log', line: `Installation failed: ${message}` }
      yield { type: 'done', success: false, error: message }
    }
  })

/**
 * 2. Streams multi-bundle Hugging Face & GitHub downloads with @@DL_PROGRESS updates.
 */
export const downloadBundlesFn = createServerFn({ method: 'POST' })
  .inputValidator(downloadRequestSchema)
  .handler(async function* ({ data, signal }): AsyncGenerator<StreamEvent> {
    yield {
      type: 'log',
      line: `Connecting via SSH to ${data.sshUser}@${data.sshHost}:${data.sshPort}...`,
    }

    try {
      const downloaderScript = buildRemoteDownloadScript()
      for await (const rawLine of streamBundleDownload(data, downloaderScript, signal)) {
        const line = rawLine.trim()
        if (!line) continue

        if (line.startsWith('@@DL_PROGRESS:')) {
          try {
            const p = JSON.parse(line.slice('@@DL_PROGRESS:'.length))
            yield {
              type: 'dl_progress',
              pct: Number.isFinite(Number(p.pct)) ? Number(p.pct) : undefined,
              completedSteps: Number.isFinite(Number(p.completedSteps))
                ? Number(p.completedSteps)
                : undefined,
              bundleIndex: Number.isFinite(Number(p.bundleIndex))
                ? Number(p.bundleIndex)
                : undefined,
              fileIndex: Number.isFinite(Number(p.fileIndex))
                ? Number(p.fileIndex)
                : undefined,
              status: p.status ? String(p.status) : undefined,
              fileStatus: p.fileStatus ? String(p.fileStatus) : undefined,
              detail: p.detail ? String(p.detail) : undefined,
            }
            continue
          } catch {}
        }

        yield { type: 'log', line: line.slice(0, 1200) }
      }

      yield { type: 'done', success: true }
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'AbortError') {
        yield { type: 'done', success: false, error: 'Cancelled by user.' }
        return
      }
      const message = err instanceof Error ? err.message : String(err)
      yield { type: 'log', line: `Remote download failed: ${message}` }
      yield { type: 'done', success: false, error: message }
    }
  })

/**
 * 3. Probes remote GPU, Python, PyTorch, and ComfyUI status.
 */
export const probeServerFn = createServerFn({ method: 'POST' })
  .inputValidator(sshConfigSchema)
  .handler(async ({ data, signal }) => {
    return probeRemoteServer(data, signal)
  })

/**
 * 4. Deletes selected remote LoRAs, checkpoints, workflows, or custom nodes.
 */
export const deleteRemoteAssetsFn = createServerFn({ method: 'POST' })
  .inputValidator(deleteAssetsSchema)
  .handler(async ({ data }) => {
    return deleteRemoteAssets(data, buildRemoteDeleteScript())
  })

/**
 * 5. Opens/reuses or closes the local SSH tunnel to ComfyUI.
 */
export const openComfyTunnelFn = createServerFn({ method: 'POST' })
  .inputValidator(sshConfigSchema)
  .handler(async ({ data }) => {
    return ensureComfyTunnel(data, data.comfyPort)
  })

export const closeComfyTunnelFn = createServerFn({ method: 'POST' }).handler(async () => {
  closeComfyTunnel()
  return { ok: true }
})
