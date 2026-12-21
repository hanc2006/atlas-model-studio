import { createServerFn } from '@tanstack/react-start'
import {
  githubTreeSchema,
  hfApiProxySchema,
  hfRepoFileSchema,
  testGithubTokenSchema,
  testHfTokenSchema,
} from '../server/schemas'

function resolveToken(incoming?: string, envFallback?: string): string {
  if (typeof incoming === 'string' && incoming.trim() && !incoming.includes('••••')) {
    return incoming.trim()
  }
  return (envFallback || '').trim()
}

function buildHfHeaders(token: string, accept = 'application/json'): Record<string, string> {
  const headers: Record<string, string> = { Accept: accept }
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

/**
 * 1. Validates a Hugging Face API token via /api/whoami-v2.
 * Replaces POST /api/settings/test-token
 */
export const testHfTokenFn = createServerFn({ method: 'POST' })
  .inputValidator(testHfTokenSchema)
  .handler(async ({ data }) => {
    const token = resolveToken(data.hfToken, process.env.HF_TOKEN)
    if (!token) {
      return { valid: false as const, error: 'No HF_TOKEN configured.' }
    }

    const upstream = await fetch('https://huggingface.co', {
      headers: buildHfHeaders(token),
      signal: AbortSignal.timeout(15_000),
    })

    if (!upstream.ok) {
      return {
        valid: false as const,
        error: `Hugging Face rejected token (HTTP ${upstream.status}).`,
      }
    }

    const info = (await upstream.json()) as {
      name?: string
      fullname?: string
      type?: string
    }

    return {
      valid: true as const,
      name: info.name || info.fullname || 'Authenticated',
      type: info.type || 'user',
    }
  })

/**
 * 2. Validates a GitHub personal access token and returns remaining rate limit.
 * Replaces POST /api/settings/test-github-token
 */
export const testGithubTokenFn = createServerFn({ method: 'POST' })
  .inputValidator(testGithubTokenSchema)
  .handler(async ({ data }) => {
    const token = resolveToken(data.githubToken, process.env.GITHUB_TOKEN)
    if (!token) {
      return { valid: false as const, error: 'No GitHub token configured.' }
    }

    const upstream = await fetch('https://github.com', {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'HF-Model-Atlas',
      },
      signal: AbortSignal.timeout(15_000),
    })

    if (!upstream.ok) {
      return {
        valid: false as const,
        error: `GitHub rejected token (HTTP ${upstream.status}).`,
      }
    }

    const info = (await upstream.json()) as { login?: string; name?: string }
    const remaining = upstream.headers.get('x-ratelimit-remaining') || ''
    const limit = upstream.headers.get('x-ratelimit-limit') || ''

    return {
      valid: true as const,
      name: info.login || info.name || 'Authenticated',
      rateLimit: remaining && limit ? `${remaining}/${limit} req/hr` : '',
    }
  })

/**
 * 3. Fetches a text/config file from a Hugging Face repo (max 512 KB).
 * Replaces GET /hf-file
 */
export const fetchHfRepoFileFn = createServerFn({ method: 'POST' })
  .inputValidator(hfRepoFileSchema)
  .handler(async ({ data }) => {
    if (data.allowedRepos?.length) {
      const allowed = new Set(data.allowedRepos.map((id) => id.toLowerCase()))
      if (!allowed.has(data.repoId.toLowerCase())) {
        throw new Error('Repository is not in the configured catalogue.')
      }
    }

    const token = resolveToken(data.hfToken, process.env.HF_TOKEN)
    const encodedPath = data.filePath.split('/').map(encodeURIComponent).join('/')
    const upstreamUrl = `https://huggingface.co{data.repoId}/resolve/main/${encodedPath}`

    const upstream = await fetch(upstreamUrl, {
      method: 'GET',
      headers: buildHfHeaders(token, 'text/plain, application/json'),
      signal: AbortSignal.timeout(30_000),
    })

    if (!upstream.ok) {
      throw new Error(`Could not read repository file (HTTP ${upstream.status}).`)
    }

    const bytes = Buffer.from(await upstream.arrayBuffer())
    if (bytes.byteLength > 512 * 1024) {
      throw new Error('Tooltip file exceeds the 512 KB preview limit.')
    }

    return {
      content: bytes.toString('utf8'),
      contentType: upstream.headers.get('content-type') || 'text/plain; charset=utf-8',
    }
  })

/**
 * 4. Proxies allowed Hugging Face /api/models & /tree/main requests with Link pagination header.
 * Replaces GET /hf-api/*
 */
export const proxyHfApiFn = createServerFn({ method: 'POST' })
  .inputValidator(hfApiProxySchema)
  .handler(async ({ data }) => {
    const ownerEscaped = data.owner.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const isAccountList =
      data.apiPath === '/models' && data.searchParams?.author === data.owner
    const isOwnerTree = new RegExp(
      `^/models/${ownerEscaped}/[A-Za-z0-9._-]+/tree/main$`,
      'i',
    ).test(data.apiPath)
    const isAllowedTree = (data.allowedRepos || []).some(
      (id) => data.apiPath.toLowerCase() === `/models/${id.toLowerCase()}/tree/main`,
    )

    if (!isAccountList && !isOwnerTree && !isAllowedTree) {
      throw new Error('This proxy only allows configured catalogue requests.')
    }

    const upstreamUrl = new URL(`https://huggingface.co{data.apiPath}`)
    if (data.searchParams) {
      for (const [k, v] of Object.entries(data.searchParams)) {
        upstreamUrl.searchParams.set(k, v)
      }
    }

    const token = resolveToken(data.hfToken, process.env.HF_TOKEN)
    const upstream = await fetch(upstreamUrl, {
      method: 'GET',
      headers: buildHfHeaders(token),
      signal: AbortSignal.timeout(45_000),
    })

    if (!upstream.ok) {
      throw new Error(`Hugging Face API returned HTTP ${upstream.status}.`)
    }

    const payload = await upstream.json()
    return {
      data: payload,
      linkHeader: upstream.headers.get('link') || null,
    }
  })

/**
 * 5. Fetches the recursive .json workflow tree from a GitHub repository.
 * Replaces GET /gh-api/tree
 */
export const fetchGithubWorkflowTreeFn = createServerFn({ method: 'POST' })
  .inputValidator(githubTreeSchema)
  .handler(async ({ data }) => {
    const token = resolveToken(data.githubToken, process.env.GITHUB_TOKEN)
    const prefix = data.path.trim().replace(/^\/+|\/+$/g, '')
    const upstreamUrl = `https://github.com{data.repo}/git/trees/${encodeURIComponent(data.branch)}?recursive=1`

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'HF-Model-Atlas',
    }
    if (token) headers.Authorization = `Bearer ${token}`

    const upstream = await fetch(upstreamUrl, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(30_000),
    })

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '')
      const hint =
        upstream.status === 403
          ? token
            ? ' (rate limit or insufficient repo scope)'
            : ' (rate limit exceeded — add a GitHub Token in Settings → Authentication)'
          : ''
      throw new Error(
        `GitHub API returned HTTP ${upstream.status}${hint}: ${errText.slice(0, 240)}`,
      )
    }

    const treeJson = (await upstream.json()) as {
      truncated?: boolean
      tree?: Array<{ type?: string; path?: string; size?: number }>
    }

    const prefixSlash = prefix ? `${prefix}/` : ''
    const files = (treeJson.tree || [])
      .filter((item) => item.type === 'blob' && typeof item.path === 'string')
      .filter((item) => !prefixSlash || item.path!.startsWith(prefixSlash))
      .filter((item) => item.path!.toLowerCase().endsWith('.json'))
      .map((item) => ({
        path: item.path!,
        size: Number(item.size || 0),
        type: 'file' as const,
        provider: 'github' as const,
        repoId: data.repo,
        branch: data.branch,
        catalogId: data.catalogId || data.repo.replace(/[^A-Za-z0-9_-]+/g, '-').toLowerCase(),
        catalogTitle: data.catalogTitle || data.repo,
      }))

    return {
      ok: true as const,
      repo: data.repo,
      branch: data.branch,
      path: prefix,
      truncated: Boolean(treeJson.truncated),
      files,
    }
  })
