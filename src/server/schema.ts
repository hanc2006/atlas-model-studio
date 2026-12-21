import { z } from 'zod'

export const testHfTokenSchema = z.object({
  hfToken: z.string().optional(),
})

export const testGithubTokenSchema = z.object({
  githubToken: z.string().optional(),
})

export const hfRepoFileSchema = z.object({
  repoId: z.string().regex(/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/),
  filePath: safeRepoFileSchema.refine(
    (p) => /\.(txt|md|rst|json|yaml|yml|toml)$/i.test(p),
    { message: 'Only text and configuration files can be previewed' },
  ),
  allowedRepos: z.array(z.string()).optional(),
  hfToken: z.string().optional(),
})

export const hfApiProxySchema = z.object({
  apiPath: z.string().startsWith('/'),
  searchParams: z.record(z.string(), z.string()).optional(),
  owner: z.string().regex(/^[A-Za-z0-9._-]+$/).default('EllaPriest45'),
  allowedRepos: z.array(z.string()).optional(),
  hfToken: z.string().optional(),
})

export const githubTreeSchema = z.object({
  repo: z.string().regex(/^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/),
  branch: z.string().regex(/^[A-Za-z0-9._/-]+$/).default('main'),
  path: z
    .string()
    .default('')
    .refine(
      (p) => !p || p.split('/').every((seg) => seg !== '.' && seg !== '..'),
      { message: 'Invalid repository path prefix' },
    ),
  catalogId: z.string().optional(),
  catalogTitle: z.string().optional(),
  githubToken: z.string().optional(),
})

const safeRepoFileSchema = z
  .string()
  .min(1)
  .max(800)
  .refine(
    (val) =>
      !val.startsWith('/') &&
      !val.includes('\\') &&
      !/[\u0000-\u001f\u007f]/.test(val) &&
      val
        .split('/')
        .every(
          (seg) =>
            seg.length > 0 &&
            seg !== '.' &&
            seg !== '..' &&
            !seg.startsWith('-') &&
            !/^[a-zA-Z]:/.test(seg),
        ),
    { message: 'Invalid relative repository file path' },
  )

const safeFolderNameSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/)
  .refine((val) => val !== '.' && val !== '..')

export const sshConfigSchema = z.object({
  sshHost: z.string().trim().regex(/^[a-zA-Z0-9._:-]+$/, 'Invalid SSH host'),
  sshPort: z.number().int().min(1).max(65535).default(22),
  sshUser: z.string().trim().regex(/^[a-zA-Z0-9._-]+$/, 'Invalid SSH username').default('root'),
  sshKeyPath: z.string().optional(),
  password: z.string().optional(),
  passphrase: z.string().optional(),
  remoteBaseDir: z.string().default('/workspace'),
  comfyPort: z.number().int().min(1).max(65535).default(8188),
})

export type SshConfig = z.infer<typeof sshConfigSchema>

export const installConfigSchema = sshConfigSchema.extend({
  action: z.enum(['install', 'update']).default('install'),
  pythonBin: z.string().default('python3.12'),
  pytorchCudaIndex: z.string().default('https://pytorch.org'),
  sageAttention: z.boolean().default(true),
  xformers: z.boolean().default(false),
  flashAttn: z.boolean().default(false),
  allowAttentionSourceBuild: z.boolean().default(false),
  jamepengLlamaCpp: z.boolean().default(true),
  customNodes: z.boolean().default(true),
  bootstrapModels: z.boolean().default(false),
  customNodesList: z.array(z.string()).optional(),
  hfModelsList: z.array(z.string()).optional(),
  hfToken: z.string().optional(),
})

export type InstallConfig = z.infer<typeof installConfigSchema>

export const downloadBundleSchema = z.object({
  assetType: z.enum(['LORA', 'MODEL', 'CHARACTER', 'WORKFLOW', 'NODE']).default('LORA'),
  kind: z.string().min(1),
  family: z.string().min(1),
  name: z.string().trim().min(1).max(240),
  sourceRole: z.enum(['BASE', 'STYLE', 'CHECKPOINTS', 'CHARACTERS', 'GITHUB']),
  provider: z.enum(['hf', 'github']).default('hf'),
  branch: z.string().regex(/^[A-Za-z0-9._/-]+$/).default('main'),
  repoId: z.string().min(1),
  folderName: safeFolderNameSchema,
  files: z.array(safeRepoFileSchema).min(1).max(500),
})

export type DownloadBundle = z.infer<typeof downloadBundleSchema>

export const downloadRequestSchema = sshConfigSchema.extend({
  comfyPath: z.string().optional(),
  hfToken: z.string().optional(),
  githubToken: z.string().optional(),
  bundles: z.array(downloadBundleSchema).min(1).max(50),
})

export type DownloadRequest = z.infer<typeof downloadRequestSchema>

export const deleteAssetsSchema = sshConfigSchema.extend({
  comfyPath: z.string().optional(),
  assetType: z.enum(['LORA', 'CHARACTER', 'CHECKPOINT', 'WORKFLOW', 'NODE']),
  paths: z.array(safeRepoFileSchema).min(1).max(50),
})

export type DeleteAssetsRequest = z.infer<typeof deleteAssetsSchema>

export type StreamEvent =
  | { type: 'log'; line: string }
  | {
      type: 'progress'
      pct: number
      stageIndex: number
      stageTotal: number
      stageLabel: string
      stageDetail: string
    }
  | {
      type: 'dl_progress'
      pct?: number
      completedSteps?: number
      bundleIndex?: number
      fileIndex?: number
      status?: string
      fileStatus?: string
      detail?: string
    }
  | { type: 'done'; success: boolean; error?: string }

export interface ProbeResult {
  ok: boolean
  host: string
  os: string
  pythonVersion: string
  pythonPath: string
  gpuName: string
  gpuVram: string
  cudaDriver: string
  cudaVersion: string
  cudaToolkit: string
  pytorchVersion: string
  pytorchCuda: string
  pytorchCudaAvailable: boolean
  diskFree: string
  diskTotal: string
  diskPct: string
  comfyInstalled: boolean
  comfyRunning: boolean
  comfyPort: number
  comfyVersion: string
  comfyPath: string
  customNodesCount: number
  remoteModelsCount: number
  remoteModels: string[]
  remoteModelSizes: Record<string, number>
  remoteCheckpoints: string[]
  remoteCheckpointSizes: Record<string, number>
  remoteLoras: string[]
  remoteLoraSizes: Record<string, number>
  remoteWorkflows: string[]
  remoteWorkflowSizes: Record<string, number>
  remoteNodes: string[]
  features: string[]
  probedAt: string
}
