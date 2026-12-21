import { z } from 'zod'

export const sshConfigSchema = z.object({
  sshHost: z.string().regex(/^[a-zA-Z0-9._:-]+$/),
  sshPort: z.number().int().min(1).max(65535).default(22),
  sshUser: z.string().regex(/^[a-zA-Z0-9._-]+$/).default('root'),
  sshKeyPath: z.string().optional(),
  remoteBaseDir: z.string().default('/workspace'),
  comfyPort: z.number().int().min(1).max(65535).default(8188),
})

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
})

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
