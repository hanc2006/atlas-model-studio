export type Model = {
  id: string;
  name: string;
  version: string;
  media: "Image" | "Video";
  size: number;
  installed: boolean;
};
export const models: Model[] = [
  { id: "qwen21", name: "Qwen Image", version: "2.1", media: "Image", size: 6.8, installed: true },
  { id: "krea2", name: "Krea", version: "2", media: "Image", size: 4.8, installed: true },
  {
    id: "qwen2511",
    name: "Qwen Image",
    version: "2511",
    media: "Image",
    size: 12.4,
    installed: false,
  },
  { id: "krea3", name: "Krea", version: "3", media: "Image", size: 9.2, installed: false },
  { id: "flux", name: "FLUX 2", version: "KLINE", media: "Image", size: 8.6, installed: false },
  { id: "moss", name: "MOSS", version: "1", media: "Image", size: 7.2, installed: false },
  { id: "h3", name: "Minimax", version: "H3", media: "Video", size: 14.2, installed: false },
  { id: "wan", name: "Wan", version: "2.2", media: "Video", size: 10.8, installed: false },
  { id: "ltx23", name: "LTX", version: "2.3", media: "Video", size: 8.2, installed: false },
  { id: "ltx25", name: "LTX", version: "2.5", media: "Video", size: 11.2, installed: false },
];
export type Asset = {
  id: string;
  model: string;
  name: string;
  repo: string;
  type: string;
  size: string;
  installed: boolean;
  external: boolean;
  description: string;
};
const assetSeeds = [
  [
    "Qwen Image Lightning",
    "lightx2v/Qwen-Image-Lightning",
    "LoRAs",
    "1.2 GB",
    true,
    false,
    "Fast, distilled image generation in just 4 steps.",
  ],
  [
    "Qwen Image Edit",
    "Qwen/Qwen-Image-Edit",
    "Checkpoints",
    "6.8 GB",
    true,
    false,
    "Precise image editing with natural language instructions.",
  ],
  [
    "Portrait Studio",
    "atlas-community/portrait-studio",
    "Workflows",
    "24 KB",
    true,
    true,
    "A complete portrait workflow, ready to make your own.",
  ],
  [
    "Film Photography",
    "prithivMLmods/Qwen-Film-Photography",
    "LoRAs",
    "342 MB",
    false,
    false,
    "Organic grain, soft tones, and an authentic analog feel.",
  ],
  [
    "Product Photography",
    "ostris/qwen-product-photography",
    "LoRAs",
    "256 MB",
    false,
    false,
    "Studio-quality lighting for product and commercial images.",
  ],
  [
    "Anime Style",
    "alvdansen/qwen-anime",
    "LoRAs",
    "418 MB",
    false,
    false,
    "Expressive characters with a hand-drawn anime aesthetic.",
  ],
  [
    "ComfyUI Essentials",
    "cubiq/ComfyUI_essentials",
    "Nodes",
    "12 MB",
    true,
    false,
    "Useful utility nodes for your everyday workflows.",
  ],
  [
    "Cinematic Portrait",
    "atlas-community/cinematic-portrait",
    "Workflows",
    "32 KB",
    false,
    false,
    "Rich cinematic lighting with a simple, reusable workflow.",
  ],
  [
    "Character Reference",
    "atlas-community/character-reference",
    "Characters",
    "168 MB",
    false,
    false,
    "Consistent character references across different scenes.",
  ],
] as const;
export const assets: Asset[] = models.flatMap((m) =>
  assetSeeds.map((a, i) => ({
    id: `${m.id}-${i}`,
    model: m.id,
    name: m.id === "qwen21" ? a[0] : `${m.name} ${a[0].replace("Qwen Image ", "")}`,
    repo: a[1],
    type: a[2],
    size: a[3],
    installed: m.installed && a[4],
    external: a[5],
    description: a[6],
  })),
);
export function filterAssets(
  list: Asset[],
  model: string,
  category: string,
  status: string,
  q: string,
) {
  return list.filter(
    (a) =>
      a.model === model &&
      (category === "All assets" || a.type === category) &&
      (status === "All" || (status === "Installed" ? a.installed : !a.installed)) &&
      `${a.name} ${a.repo}`.toLowerCase().includes(q.toLowerCase()),
  );
}
export function toggleSelection(ids: string[], id: string) {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}
export type Recipe = {
  id: string;
  name: string;
  parent: string;
  description: string;
  files: string;
  nodes: string;
};
export const recipes: Recipe[] = [
  {
    id: "pi",
    name: "Pi-H3 1.5",
    parent: "H3",
    description: "A 2-step distilled adapter for fast image-to-video drafts.",
    files:
      "EllaPriest45/MinimaxH3_base|minimax_h3_base_fp8.safetensors|diffusion_models\nLakonik/pi-H3|pi_h3_adapter.safetensors|loras\nEllaPriest45/MinimaxH3_base|minimax_video_vae_bf16.safetensors|vae",
    nodes:
      "https://github.com/Lakonik/ComfyUI-piFlow.git\nhttps://github.com/kijai/ComfyUI-KJNodes.git",
  },
  {
    id: "fast",
    name: "FastH3 Omni (8-Step I2V)",
    parent: "H3",
    description: "Single-image reference-to-video with synchronized audio.",
    files: "FastVideo/FastH3-Omni-Comfy|fasth3_omniref.safetensors|diffusion_models",
    nodes: "https://github.com/kijai/ComfyUI-KJNodes.git",
  },
  {
    id: "ltx",
    name: "LTX Creative",
    parent: "LTX",
    description: "A lightweight stack for cinematic video experiments.",
    files: "Lightricks/LTX-Video|ltx-video.safetensors|diffusion_models",
    nodes: "https://github.com/kijai/ComfyUI-KJNodes.git",
  },
];
export function validateRecipe(r: Recipe) {
  if (!r.name.trim()) return "Enter a recipe name.";
  if (
    !r.files.trim() ||
    r.files
      .split("\n")
      .some((l) => l.split("|").length !== 3 || l.split("|").some((v) => !v.trim()))
  )
    return "Use REPO | FILE | SUBFOLDER for each model line.";
  if (r.nodes.trim() && r.nodes.split("\n").some((l) => !/^https:\/\/github\.com\/[^\s]+$/.test(l)))
    return "Use one valid GitHub HTTPS URL per node.";
  return "";
}
export type Pod = {
  id: string;
  name: string;
  host: string;
  port: string;
  user: string;
  key: string;
  base: string;
};
export const pods: Pod[] = [1, 2, 3, 4].map((i) => ({
  id: `pod${i}`,
  name: `Pod ${i}`,
  host: `gpu-${i}.example.com`,
  port: "22",
  user: "root",
  key: "~/.ssh/id_ed25519",
  base: "/workspace",
}));
export function parseSSH(command: string): Partial<Pod> {
  const host = command.match(/(?:^|\s)([\w.-]+)@([\w.-]+)/);
  const port = command.match(/(?:^|\s)-p\s+(\d+)/);
  const key = command.match(/(?:^|\s)-i\s+(\S+)/);
  return {
    ...(host ? { user: host[1] ?? "root", host: host[2] ?? "" } : {}),
    ...(port ? { port: port[1] ?? "22" } : {}),
    ...(key ? { key: key[1] ?? "" } : {}),
  };
}
export type Source = { id: string; name: string; url: string; schema: string };
export type Settings = {
  path: string;
  port: string;
  script: string;
  stacks: string;
  hf: string;
  github: string;
  sources: Source[];
};
export const settings: Settings = {
  path: "/workspace/ComfyUI",
  port: "8188",
  script: "./setup_comfyui.py",
  stacks: JSON.stringify(
    {
      H3: {
        label: "Minimax H3",
        hfModels: ["EllaPriest45/MinimaxH3_base|minimax_h3_base_fp8.safetensors|diffusion_models"],
      },
      LTX: { label: "LTX 2" },
      WAN: { label: "Wan 2.2" },
    },
    null,
    2,
  ),
  hf: "",
  github: "",
  sources: [
    {
      id: "hf",
      name: "Hugging Face",
      url: "https://huggingface.co",
      schema: JSON.stringify({ account: "atlas", catalog: [], aliases: {} }, null, 2),
    },
    {
      id: "gh",
      name: "Ganloss Latent Space",
      url: "https://github.com/amao2001/ganloss-latent-space/tree/main/workflow",
      schema: JSON.stringify(
        {
          id: "ganloss-workflows",
          provider: "github",
          baseModelTokens: { Qwen: ["qwenimage2.1", "qwen2.1"], LTX: ["ltx2.3"] },
        },
        null,
        2,
      ),
    },
  ],
};
export const sections = ["pods", "catalogs", "stacks", "recipes", "paths", "tokens"] as const;
export type Section = (typeof sections)[number];
export type Backup = {
  pods: Pod[];
  catalogs: Source[];
  stacks: string;
  recipes: Recipe[];
  paths: { path: string; port: string; script: string };
  tokens: { hf: string; github: string };
};
export function selectiveExport(data: Backup, selected: Section[]) {
  return Object.fromEntries(selected.map((k) => [k, data[k]]));
}
export function partialImport(current: Backup, input: unknown): Backup {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("Choose a valid Atlas JSON object.");
  const d = input as Record<string, unknown>;
  if (!sections.some((k) => k in d)) throw Error("No Atlas configuration sections found.");
  for (const key of ["pods", "catalogs", "recipes"] as const) {
    if (key in d) {
      if (!Array.isArray(d[key])) throw Error(`Invalid ${key} section.`);
      const fields =
        key === "pods"
          ? ["id", "name", "host", "port", "user", "key", "base"]
          : key === "recipes"
            ? ["id", "name", "parent", "description", "files", "nodes"]
            : ["id", "name", "url", "schema"];
      if (
        (d[key] as unknown[]).some(
          (row) =>
            !row ||
            typeof row !== "object" ||
            fields.some((f) => typeof (row as Record<string, unknown>)[f] !== "string"),
        )
      )
        throw Error(`Invalid ${key} entries.`);
    }
  }
  if ("stacks" in d) {
    if (typeof d["stacks"] !== "string") throw Error("Invalid stacks.");
    JSON.parse(d["stacks"]);
  }
  for (const [key, fields] of [
    ["paths", ["path", "port", "script"]],
    ["tokens", ["hf", "github"]],
  ] as const) {
    if (
      key in d &&
      (!d[key] ||
        typeof d[key] !== "object" ||
        fields.some((f) => typeof (d[key] as Record<string, unknown>)[f] !== "string"))
    )
      throw Error(`Invalid ${key}.`);
  }
  return {
    ...current,
    ...Object.fromEntries(sections.filter((k) => k in d).map((k) => [k, d[k]])),
  };
}
export const logEntries = [
  { name: "qwen_image_2.1_portrait.json", status: "Imported", reason: "Matched Qwen Image 2.1." },
  { name: "ltx_2.3_cinematic_video.json", status: "Imported", reason: "Matched LTX 2.3." },
  {
    name: "layer_diffusion_cond_example.json",
    status: "Skipped",
    reason: "No matching base model token found in baseModelTokens or aliases.",
  },
  {
    name: "pyramid_flow_miniflux_img2vid.json",
    status: "Skipped",
    reason: "Base model is not included in your catalog.",
  },
  {
    name: "wan_1.2_image_to_video.json",
    status: "Skipped",
    reason: "Version incompatible with Wan 2.2.",
  },
  {
    name: "ltxvideo_frame_interpolation.json",
    status: "Skipped",
    reason: "No matching version token found.",
  },
];
