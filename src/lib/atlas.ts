import type { DownloadBundle } from "@/server/schemas";

const ASSET_TYPE_MAP: Record<string, DownloadBundle["assetType"]> = {
  LoRAs: "LORA",
  Characters: "CHARACTER",
  Checkpoints: "MODEL",
  Workflows: "WORKFLOW",
  Nodes: "NODE",
};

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
  mb: number;
  file: string;
  path: string;
  installed: boolean;
  external: boolean;
  description: string;
};

export type DialogKind =
  | "recipes"
  | "editor"
  | "logs"
  | "settings"
  | "sources"
  | "server"
  | "setup"
  | "export"
  | "progress"
  | "install"
  | null;

export type Job = {
  title: string;
  ids: string[];
  modelId: string | null;
  files: RemoteFile[];
  bundles?: DownloadBundle[];
};

const ASSET_TYPE_MAP: Record<string, DownloadBundle["assetType"]> = {
  LoRAs: "LORA",
  Characters: "CHARACTER",
  Checkpoints: "MODEL",
  Workflows: "WORKFLOW",
  Nodes: "NODE",
};

/** Converts a catalog `Asset` into a validated `DownloadBundle` for `downloadBundlesFn`. */
export function assetToDownloadBundle(asset: Asset, list: Model[] = models): DownloadBundle {
  const modelObj = list.find((m) => m.id === asset.model);
  const family = modelObj?.name.replace(/\s+/g, "") || asset.model || "General";
  const kind = modelObj?.media === "Video" ? "VIDEO" : "IMAGE";
  const assetType = ASSET_TYPE_MAP[asset.type] ?? "MODEL";
  const isGithub = asset.repo.includes("github.com") || asset.repo.startsWith("amao2001/");
  const cleanFolder =
    asset.file
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9._-]+/g, "_")
      .replace(/^[^a-zA-Z0-9]+/, "") || "bundle";

  return {
    assetType,
    kind,
    family,
    name: asset.name,
    sourceRole: isGithub
      ? "GITHUB"
      : assetType === "CHARACTER"
        ? "CHARACTERS"
        : assetType === "MODEL"
          ? "CHECKPOINTS"
          : "BASE",
    provider: isGithub ? "github" : "hf",
    branch: "main",
    repoId: asset.repo,
    folderName: cleanFolder,
    files: [asset.path],
  };
}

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

export function installedModelList(list: Model[], media: string) {
  return list.filter((m) => m.installed && (media === "All" || m.media === media));
}

export function modelAssetStats(list: Asset[], modelId: string) {
  return [
    ["CK", "Checkpoints"], ["LR", "LoRAs"], ["WF", "Workflows"],
    ["CN", "Nodes"], ["CH", "Characters"],
  ].map(([label, type]) => ({
    label: label!, type: type!,
    count: list.filter((a) => a.model === modelId && a.installed && a.type === type).length,
  }));
}

/** Bulk actions are scoped to the visible results and the asset's server status. */
export function assetSelection(visible: Asset[], ids: string[]) {
  const selected = visible.filter((a) => ids.includes(a.id));
  return {
    selected,
    hasSelection: selected.length > 0,
    all: visible.map((a) => a.id),
    allSelected: visible.length > 0 && selected.length === visible.length,
    toggled: visible.length > 0 && selected.length === visible.length ? [] : visible.map((a) => a.id),
    download: selected.filter((a) => !a.installed).map((a) => a.id),
    remove: selected.filter((a) => a.installed),
  };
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

/* ---------- Catalog: sources, simulated remotes, detection engine ---------- */
export type SourceEntry = { path: string; types?: string[]; models?: string[] };

/**
 * `types` and `models` on the source are the defaults for the whole repository and for rules
 * that do not set their own. With no rules in `assets` the whole repository is imported.
 */
export type Source = {
  name: string;
  repo: string;
  types?: string[];
  models?: string[];
  assets: SourceEntry[];
};

/** Sizes are in MB. */
export type RemoteFile = { path: string; size: number };

export type RemoteRepo = { commit: string; files: RemoteFile[] };

export type LogEntry = {
  name: string;
  source: string;
  status: "Imported" | "Skipped" | "Error";
  reason: string;
};

export const defaultSources: Source[] = [
  {
    name: "Atlas Community",
    repo: "https://huggingface.co/atlas-community",
    assets: [
      { path: "loras", types: ["LoRAs"] },
      { path: "characters", types: ["Characters"] },
      { path: "checkpoints" },
    ],
  },
  {
    name: "Qwen Lightning",
    repo: "https://huggingface.co/lightx2v/Qwen-Image-Lightning",
    types: ["LoRAs"],
    models: ["Qwen Image"],
    assets: [],
  },
  {
    name: "Ganloss Latent Space",
    repo: "https://github.com/amao2001/ganloss-latent-space",
    assets: [{ path: "workflow", types: ["Workflows"] }],
  },
];

/** Simulated remote repositories; nothing is requested from Hugging Face or GitHub. */
export const remoteRepos: Record<string, RemoteRepo> = {
  "https://huggingface.co/atlas-community": {
    commit: "9f3c2e1",
    files: [
      { path: "README.md", size: 0.01 },
      { path: "loras/qwen_image_2.1_film_photography.safetensors", size: 342 },
      { path: "loras/qwen_2.1_product_photography.safetensors", size: 256 },
      { path: "loras/qwen_image_2511_soft_focus.safetensors", size: 310 },
      { path: "loras/krea_2_anime_style.safetensors", size: 418 },
      { path: "loras/krea_3_soft_light.safetensors", size: 300 },
      { path: "loras/detail_enhancer.safetensors", size: 180 },
      { path: "checkpoints/qwen_image_2.1_edit_fp8.safetensors", size: 6963 },
      { path: "checkpoints/qwen_image_2511_base.safetensors", size: 12700 },
      { path: "checkpoints/krea_2_base.safetensors", size: 4915 },
      { path: "characters/qwen_2.1_character_reference.safetensors", size: 168 },
      { path: "characters/krea_2_studio_model.safetensors", size: 154 },
    ],
  },
  "https://huggingface.co/lightx2v/Qwen-Image-Lightning": {
    commit: "c41d7aa",
    files: [
      { path: "Qwen-Image-Lightning-4steps.safetensors", size: 1228 },
      { path: "Qwen-Image-Lightning-8steps.safetensors", size: 1228 },
    ],
  },
  "https://github.com/amao2001/ganloss-latent-space": {
    commit: "4be71d0",
    files: [
      { path: "workflow/qwen_image_2.1_portrait.json", size: 0.024 },
      { path: "workflow/qwen_2.1_cinematic_portrait.json", size: 0.032 },
      { path: "workflow/krea_2_product_studio.json", size: 0.028 },
      { path: "workflow/ltx_2.3_cinematic_video.json", size: 0.041 },
      { path: "workflow/wan_1.2_image_to_video.json", size: 0.036 },
      { path: "workflow/layer_diffusion_cond_example.json", size: 0.019 },
      { path: "workflow/pyramid_flow_miniflux_img2vid.json", size: 0.03 },
      { path: "workflow/ltxvideo_frame_interpolation.json", size: 0.022 },
    ],
  },
  "https://huggingface.co/ostris/krea-studio-pack": {
    commit: "e02b915",
    files: [
      { path: "loras/dress/red_dress.safetensors", size: 212 },
      { path: "loras/dress/summer_dress.safetensors", size: 198 },
      { path: "workflow/dress/dress_tryon.json", size: 0.027 },
      { path: "extras/krea_2_upscaler.safetensors", size: 2890 },
      { path: "extras/notes.txt", size: 0.01 },
    ],
  },
};

/** Simulated scan of the server; includes files that were added outside Atlas. */
export const serverFiles: RemoteFile[] = [
  { path: "models/loras/Qwen-Image-Lightning-4steps.safetensors", size: 1228 },
  { path: "models/checkpoints/qwen_image_2.1_edit_fp8.safetensors", size: 6963 },
  { path: "models/checkpoints/krea_2_base.safetensors", size: 4915 },
  { path: "user/default/workflows/qwen_image_2.1_portrait.json", size: 0.024 },
  { path: "user/default/workflows/qwen_2.1_portrait_studio_custom.json", size: 0.024 },
  { path: "models/loras/krea_2_my_style.safetensors", size: 226 },
  { path: "models/loras/untitled_experiment.safetensors", size: 140 },
];

const typeKeys: Record<string, string> = {
  lora: "LoRAs",
  checkpoint: "Checkpoints",
  character: "Characters",
  workflow: "Workflows",
  node: "Nodes",
};

export function normalizeType(value: string) {
  return typeKeys[
    value
      .toLowerCase()
      .replace(/[^a-z]/g, "")
      .replace(/s$/, "")
  ];
}

export function repoKey(repo: string) {
  return repo
    .trim()
    .replace(/\/(tree|blob)\/.*$/, "")
    .replace(/\/+$/, "");
}

export function repoLabel(repo: string) {
  return repoKey(repo)
    .replace(/^https:\/\/civitai\.com\/models\//, "civitai.com/")
    .replace(/^https:\/\/[^/]+\//, "");
}

export function validateSource(input: unknown): Source {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw Error("A source must be a JSON object.");
  const d = input as Record<string, unknown>;
  const name = d["name"];
  const repo = d["repo"];
  const entries = d["assets"];
  if (typeof name !== "string" || !name.trim()) throw Error('Add a source "name".');
  if (
    typeof repo !== "string" ||
    !/^https:\/\/(huggingface\.co|github\.com|civitai\.com\/models)\/[^\s/]+/.test(repo)
  )
    throw Error('"repo" must be a Hugging Face or GitHub HTTPS URL.');
  if (entries !== undefined && !Array.isArray(entries))
    throw Error('"assets" must be a list of rules.');
  const lists = (e: Record<string, unknown>, at: string) => {
    const out: { types?: string[]; models?: string[] } = {};
    for (const key of ["types", "models"] as const) {
      const list = e[key];
      if (list === undefined) continue;
      if (!Array.isArray(list) || list.some((v) => typeof v !== "string" || !v.trim()))
        throw Error(`${at}${key} must be a list of names.`);
      if (list.length) out[key] = list as string[];
    }
    const unknown = out.types?.find((t) => !normalizeType(t));
    if (unknown)
      throw Error(
        `${at ? `${at.slice(0, -1)}: ` : ""}unknown asset type "${unknown}". Use ${Object.values(typeKeys).join(", ")}.`,
      );
    return out;
  };
  const assets = (entries ?? []).map((raw: unknown, i: number): SourceEntry => {
    const at = `assets[${i}]`;
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw Error(`${at} must be an object.`);
    const e = raw as Record<string, unknown>;
    const path = e["path"];
    if (typeof path !== "string" || !path.trim())
      throw Error(`${at} needs a "path" (a folder or a file).`);
    return { path, ...lists(e, `${at}.`) };
  });
  // Civitai is not a git repository: it can only contribute single files, added from Online search.
  if (repo.startsWith("https://civitai.com/") && (!assets.length || assets.some((e: SourceEntry) => !/\.[a-z0-9]+$/i.test(e.path))))
    throw Error("A Civitai source lists single files only. Add files from the Online tab.");
  return { name, repo, ...lists(d, ""), assets };
}

/**
 * The rules the engine applies for a source: its own rules, each falling back to the source's
 * types and models, or one rule covering the whole repository when the source has none.
 */
export function sourceRules(source: Source): SourceEntry[] {
  const fill = (e: SourceEntry): SourceEntry => {
    const types = e.types?.length ? e.types : source.types;
    const names = e.models?.length ? e.models : source.models;
    return {
      path: e.path,
      ...(types?.length ? { types } : {}),
      ...(names?.length ? { models: names } : {}),
    };
  };
  return source.assets.length ? source.assets.map(fill) : [fill({ path: "all" })];
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const SEP = "[ _\\-./]*";

/** Finds base models named in a text (filename, repository URL, or a source's model name). */
export function detectModels(text: string, list: Model[] = models) {
  const t = text.toLowerCase();
  const ids: string[] = [];
  let conflict = "";
  for (const name of new Set(list.map((m) => m.name))) {
    const group = list.filter((m) => m.name === name);
    const [first = "", ...rest] = name.toLowerCase().split(" ");
    const versions = group.map((m) => esc(m.version.toLowerCase())).join("|");
    const re = new RegExp(
      `(?<![a-z0-9])${esc(first)}${rest.map((w) => `${SEP}(?:${esc(w)})?`).join("")}${SEP}(?:v?(${versions}|\\d+(?:\\.\\d+)?)(?![a-z0-9]))?(?![a-z])`,
    );
    const hit = re.exec(t);
    if (!hit) continue;
    const version = hit[1];
    if (!version) ids.push(...group.map((m) => m.id));
    else {
      const exact = group.find((m) => m.version.toLowerCase() === version);
      if (exact) ids.push(exact.id);
      else
        conflict = `Version ${version} is incompatible with ${name} ${group.map((m) => m.version).join(" / ")}.`;
    }
  }
  return { ids, conflict };
}

function matchModelName(token: string, list: Model[]) {
  const found = detectModels(token, list).ids;
  if (found.length) return found;
  const t = token.trim().toLowerCase();
  return list.filter((m) => m.id === t || m.version.toLowerCase() === t).map((m) => m.id);
}
const supported = ["json", "safetensors", "ckpt", "gguf", "pt", "py", "zip"];
const extension = (path: string) => (/\.([a-z0-9]+)$/i.exec(path)?.[1] ?? "").toLowerCase();
const basename = (path: string) => path.split("/").pop() ?? path;

/** Guesses the asset type from the folder, the file extension, then the file size. */
export function detectType(file: RemoteFile) {
  const ext = extension(file.path);
  const folder = file.path.toLowerCase().split("/").slice(0, -1).join("/");
  if (ext === "json") return { type: "Workflows", via: "file extension" };
  if (ext === "py" || /node/.test(folder)) return { type: "Nodes", via: "folder" };
  if (/lora/.test(folder)) return { type: "LoRAs", via: "folder" };
  if (/character/.test(folder)) return { type: "Characters", via: "folder" };
  if (/checkpoint|diffusion_models|unet/.test(folder))
    return { type: "Checkpoints", via: "folder" };
  return { type: file.size >= 2048 ? "Checkpoints" : "LoRAs", via: "file size" };
}

export function formatSize(mb: number) {
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  if (mb >= 1) return `${Math.round(mb)} MB`;
  return `${Math.round(mb * 1024)} KB`;
}
const folders: Record<string, string> = {
  LoRAs: "models/loras",
  Checkpoints: "models/checkpoints",
  Characters: "models/characters",
  Workflows: "user/default/workflows",
  Nodes: "custom_nodes",
};

export function installPath(asset: Pick<Asset, "type" | "file" | "path" | "external">) {
  return asset.external ? asset.path : `${folders[asset.type] ?? "models"}/${asset.file}`;
}
const pretty = (file: string) =>
  file
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b[a-z]/g, (c) => c.toUpperCase());
const inPath = (rule: string, file: string) => {
  const p = rule
    .trim()
    .replace(/^\/+|\/+$/g, "")
    .toLowerCase();
  const f = file.toLowerCase();
  return p === "" || p === "all" || p === "*" || f === p || f.startsWith(`${p}/`);
};

/**
 * Fetch step. A repository is only fetched when its last commit differs from the cached one.
 */
export function syncSources(
  sources: Source[],
  cache: Record<string, RemoteRepo>,
  remotes: Record<string, RemoteRepo> = remoteRepos,
) {
  const next = { ...cache };
  const fetched: string[] = [];
  const unchanged: string[] = [];
  const missing: string[] = [];
  for (const repo of new Set(sources.map((s) => repoKey(s.repo)))) {
    const remote = remotes[repo];
    if (!remote) missing.push(repo);
    else if (cache[repo]?.commit === remote.commit) unchanged.push(repo);
    else {
      next[repo] = remote;
      fetched.push(repo);
    }
  }
  return { cache: next, fetched, unchanged, missing };
}

export function describeSync(r: { fetched: string[]; unchanged: string[]; missing: string[] }) {
  return [
    `${r.fetched.length} fetched`,
    `${r.unchanged.length} unchanged (cached at last commit)`,
    ...(r.missing.length ? [`${r.missing.length} unreachable`] : []),
  ].join(", ");
}

/**
 * Resolves the catalog: applies each source's rules to its cached file list, auto-detects
 * missing types and base models, then scans the server files for status and External assets.
 */
export function buildCatalog(
  sources: Source[],
  cache: Record<string, RemoteRepo>,
  server: RemoteFile[],
  list: Model[] = models,
) {
  const assets: Asset[] = [];
  const logs: LogEntry[] = [];
  const onServer = new Set(server.map((f) => basename(f.path)));
  const listed = new Set<string>();
  const label = (ids: string[]) =>
    list
      .filter((m) => ids.includes(m.id))
      .map((m) => `${m.name} ${m.version}`)
      .join(", ");
  for (const source of sources) {
    const repo = repoLabel(source.repo);
    const remote = cache[repoKey(source.repo)];
    if (!remote) {
      logs.push({
        name: source.name,
        source: repo,
        status: "Error",
        reason: "Repository could not be fetched. Check the URL, then sync again.",
      });
      continue;
    }
    const rules = sourceRules(source).map((entry) => {
      const ids = new Set<string>();
      for (const token of entry.models ?? []) {
        const found = matchModelName(token, list);
        if (found.length) found.forEach((id) => ids.add(id));
        else
          logs.push({
            name: entry.path === "all" ? source.name : entry.path,
            source: repo,
            status: "Error",
            reason: `Unknown base model "${token}" in this source rule. Other models and auto-detect are used instead.`,
          });
      }
      const types = (entry.types ?? []).flatMap((t) => normalizeType(t) ?? []);
      return { path: entry.path, ids: [...ids], types };
    });
    for (const file of remote.files) {
      const rule = rules.find((r) => inPath(r.path, file.path));
      if (!rule) continue;
      const skip = (reason: string) =>
        logs.push({ name: file.path, source: repo, status: "Skipped", reason });
      const ext = extension(file.path);
      if (!supported.includes(ext)) {
        skip(`Unsupported file type${ext ? ` .${ext}` : ""}.`);
        continue;
      }
      const auto = detectType(file);
      const type =
        rule.types.length === 0 || rule.types.includes(auto.type)
          ? auto.type
          : (rule.types[0] ?? auto.type);
      const typeNote =
        rule.types.length === 1 ? "type set by source" : `type auto-detected from ${auto.via}`;
      let ids = rule.ids;
      let modelNote = "base model set by source";
      if (!ids.length) {
        const byName = detectModels(file.path, list);
        const byRepo =
          byName.ids.length || byName.conflict ? null : detectModels(source.repo, list);
        ids = byName.ids.length ? byName.ids : (byRepo?.ids ?? []);
        modelNote = `base model auto-detected from ${byName.ids.length ? "filename" : "repository URL"}`;
        if (!ids.length) {
          skip(byName.conflict || "No base model detected in the filename or repository URL.");
          continue;
        }
      }
      const name = basename(file.path);
      listed.add(name);
      logs.push({
        name: file.path,
        source: repo,
        status: "Imported",
        reason: `${type} for ${label(ids)} — ${typeNote}, ${modelNote}.`,
      });
      for (const model of ids)
        assets.push({
          id: `${model}:${repo}/${file.path}`,
          model,
          name: pretty(name),
          repo,
          type,
          size: formatSize(file.size),
          mb: file.size,
          file: name,
          path: file.path,
          installed: onServer.has(name),
          external: false,
          description: `${source.name} · ${modelNote.replace("base model ", "")}.`,
        });
    }
  }
  for (const file of server) {
    const name = basename(file.path);
    if (listed.has(name) || !supported.includes(extension(file.path))) continue;
    const found = detectModels(name, list);
    if (!found.ids.length) {
      logs.push({
        name: file.path,
        source: "Server scan",
        status: "Skipped",
        reason:
          found.conflict ||
          "External file found on the server, but no base model could be detected.",
      });
      continue;
    }
    const type = detectType(file).type;
    logs.push({
      name: file.path,
      source: "Server scan",
      status: "Imported",
      reason: `Not listed by any source — added as External ${type} for ${label(found.ids)}.`,
    });
    for (const model of found.ids)
      assets.push({
        id: `${model}:external/${file.path}`,
        model,
        name: pretty(name),
        repo: "Added outside Atlas",
        type,
        size: formatSize(file.size),
        mb: file.size,
        file: name,
        path: file.path,
        installed: true,
        external: true,
        description: "Found on the server. Not listed by any catalog source.",
      });
  }
  return { assets, logs };
}

export type Settings = {
  path: string;
  port: string;
  script: string;
  stacks: string;
  hf: string;
  github: string;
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
};

export const sections = ["pods", "catalogs", "stacks", "recipes", "paths", "tokens"] as const;

export type Section = (typeof sections)[number];

export type Backup = {
  pods: Pod[];
  /** One catalog (a list of sources) per server id. */
  catalogs: Record<string, Source[]>;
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
  const d = { ...(input as Record<string, unknown>) };
  if (!sections.some((k) => k in d)) throw Error("No Atlas configuration sections found.");
  for (const key of ["pods", "recipes"] as const) {
    if (key in d) {
      if (!Array.isArray(d[key])) throw Error(`Invalid ${key} section.`);
      const fields =
        key === "pods"
          ? ["id", "name", "host", "port", "user", "key", "base"]
          : ["id", "name", "parent", "description", "files", "nodes"];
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
  if ("catalogs" in d) {
    const c = d["catalogs"];
    if (!c || typeof c !== "object" || Array.isArray(c)) throw Error("Invalid catalogs section.");
    d["catalogs"] = Object.fromEntries(
      Object.entries(c).map(([server, list]) => {
        if (!Array.isArray(list)) throw Error("Invalid catalogs section.");
        try {
          return [server, list.map(validateSource)];
        } catch (e) {
          throw Error(`Invalid catalogs entries. ${e instanceof Error ? e.message : ""}`.trim());
        }
      }),
    );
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

/* ---------- Source editor helpers ---------- */
export const assetTypes = Object.values(typeKeys);

/** Reads a source draft leniently so a half-filled form can still be edited; null when it is not a JSON object. */
export function readSourceDraft(text: string): Source | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  const text_ = (v: unknown) => (typeof v === "string" ? v : "");
  const names = (v: unknown) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x.trim()) : [];
  const lists = (e: Record<string, unknown>) => {
    const types = names(e["types"]);
    const list = names(e["models"]);
    return { ...(types.length ? { types } : {}), ...(list.length ? { models: list } : {}) };
  };
  const raw = d["assets"];
  const assets = (Array.isArray(raw) ? raw : []).map((item: unknown): SourceEntry => {
    const e = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    return { path: text_(e["path"]), ...lists(e) };
  });
  return { name: text_(d["name"]), repo: text_(d["repo"]), ...lists(d), assets };
}

/** Splits a rule's base-model names into the models they select and the names Atlas does not know. */
export function resolveModelTokens(tokens: string[], list: Model[] = models) {
  const ids = new Set<string>();
  const unknown: string[] = [];
  for (const token of tokens) {
    const found = matchModelName(token, list);
    if (found.length) found.forEach((id) => ids.add(id));
    else unknown.push(token);
  }
  return { ids: list.filter((m) => ids.has(m.id)).map((m) => m.id), unknown };
}

/** Writes selected models as names: the family name when every version is selected, else one name per version. */
export function modelTokens(ids: string[], list: Model[] = models) {
  const out: string[] = [];
  for (const name of new Set(list.map((m) => m.name))) {
    const group = list.filter((m) => m.name === name);
    const picked = group.filter((m) => ids.includes(m.id));
    if (picked.length === group.length) out.push(name);
    else out.push(...picked.map((m) => `${m.name} ${m.version}`));
  }
  return out;
}

/** A readable default name taken from the repository URL. */
export function sourceNameFromRepo(repo: string) {
  const last = repoLabel(repo).split("/").filter(Boolean).pop() ?? "";
  return last
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Folders of a fetched repository, offered as path suggestions. */
export function repoFolders(files: RemoteFile[]) {
  const out = new Set<string>();
  for (const f of files) {
    const parts = f.path.split("/").slice(0, -1);
    parts.forEach((_, i) => out.add(parts.slice(0, i + 1).join("/")));
  }
  return [...out].sort();
}

/** Every folder and file of a fetched repository, offered while typing a rule's path. */
export function repoPaths(files: RemoteFile[]) {
  return [...repoFolders(files), ...files.map((f) => f.path)];
}

/** Index of the first rule that covers a file, or -1; rules are applied top to bottom. */
export function ruleFor(entries: SourceEntry[], filePath: string) {
  return entries.findIndex((e) => inPath(e.path, filePath));
}
