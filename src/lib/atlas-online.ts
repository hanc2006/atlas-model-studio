/**
 * Online search (Hugging Face + Civitai): pure, client-safe helpers. Searching is live; turning a
 * result into a server file or a catalog source goes through the same simulated engine as Atlas.
 */
import {
  type Asset,
  type Model,
  type Source,
  type RemoteFile,
  detectType,
  modelTokens,
  repoKey,
  repoLabel,
  sourceRules,
} from "./atlas";

export type OnlineSite = "huggingface" | "civitai";
export const onlineTypes = ["LoRAs", "Checkpoints", "Workflows"] as const;
export const onlineSorts = ["Most downloaded", "Most liked", "Newest"] as const;
export type OnlineSort = (typeof onlineSorts)[number];
/** Avoid empty or accidental one-letter searches against both remote sites. */
export const canSearchOnline = (query: string) => query.trim().length >= 3;
/** Sizes are in MB; 0 means the site did not report one. */
export type OnlineFile = {
  path: string;
  size: number;
  format: string;
  version: string;
  /** Base model the site declares for this file's version; "" when unknown. */
  base: string;
  primary: boolean;
  type: string;
};
export type OnlineResult = {
  site: OnlineSite;
  id: string;
  key: string;
  name: string;
  author: string;
  type: string;
  baseModels: string[];
  downloads: number;
  likes: number;
  updated: string;
  url: string;
  /** Repository URL used when the file is added to the catalog. */
  repo: string;
  commit: string;
  description: string;
  tags: string[];
  /** Declared generation tasks; an empty list means the site did not specify them. */
  tasks: string[];
  license: string;
  triggers: string[];
  previews: string[];
  files: OnlineFile[];
};
export type OnlineQuery = {
  q: string;
  modelId: string | null;
  type: string;
  site: string;
  sort: string;
  hfCursor: string | null;
  civitaiCursor: string | null;
};
export type OnlinePage = {
  results: OnlineResult[];
  next: { huggingface: string | null; civitai: string | null };
  errors: string[];
};

/** Free space on the demo server's disk, in MB (382 GB). */
export const freeDiskMb = 382 * 1024;

type Terms = { search: string; civitai: string[]; match: RegExp };
/** Civitai base-model names verified against its public search on 2026-12-13. */
const termTable: Record<string, Terms> = {
  qwen21: { search: "qwen image 2.1", civitai: ["Qwen 2.1"], match: /qwen/i },
  qwen2511: { search: "qwen 2511", civitai: ["Qwen"], match: /qwen/i },
  krea2: { search: "krea 2", civitai: ["Krea 2"], match: /krea/i },
  krea3: { search: "krea 3", civitai: ["Krea 3"], match: /krea/i },
  flux: {
    search: "flux.2 klein",
    civitai: ["Flux.2 Klein 9B", "Flux.2 Klein 9B-base", "Flux.2 Klein 4B", "Flux.2 D"],
    match: /flux[ ._-]?2/i,
  },
  moss: { search: "moss image", civitai: ["MOSS Image"], match: /moss/i },
  h3: { search: "minimax h3", civitai: [], match: /minimax|hailuo/i },
  wan: {
    search: "wan 2.2",
    civitai: ["Wan Video 2.2 T2V-A14B", "Wan Video 2.2 I2V-A14B", "Wan Video 2.2 TI2V-5B"],
    match: /wan[ ._-]?(video[ ._-]?)?2[ ._-]?2/i,
  },
  ltx23: { search: "ltx 2.3", civitai: ["LTXV 2.3"], match: /ltx/i },
  ltx25: { search: "ltx 2.5", civitai: ["LTXV 2.5"], match: /ltx/i },
};
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** How a base model is searched on each site; models without a known mapping search by name. */
export function onlineTerms(model: Model): Terms {
  return (
    termTable[model.id] ?? {
      search: model.name.toLowerCase(),
      civitai: [],
      match: new RegExp(escapeRe(model.name.split(" ")[0] ?? model.name), "i"),
    }
  );
}
/** True when the result names the base model in its title, tags or declared base models. */
export function matchesModel(result: OnlineResult, model: Model) {
  return onlineTerms(model).match.test(
    [result.name, result.id, ...result.baseModels, ...result.tags].join(" "),
  );
}

const rec = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const strings = (v: unknown) => arr(v).filter((x): x is string => typeof x === "string");
const ext = (path: string) => (/\.([a-z0-9]+)$/i.exec(path)?.[1] ?? "").toLowerCase();
export const baseName = (path: string) => path.split("/").pop() ?? path;
const weights = ["safetensors", "gguf", "ckpt", "pt"];
/** Only weights and workflow files are offered; READMEs, images and configs are left out. */
export function isModelFile(path: string) {
  const e = ext(path);
  if (weights.includes(e)) return true;
  return e === "json" && /workflow|comfy/i.test(path);
}
export function stripHtml(html: string, max = 1200) {
  const text = html
    .replace(/<(br|\/p|\/li|\/h\d)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

/** Read explicit task metadata, not guesses from model names or descriptions. */
export function generationTasks(values: string[]) {
  const aliases: Record<string, string> = {
    "text-to-image": "text-to-image", "text-image": "text-to-image", txt2img: "text-to-image", t2i: "text-to-image",
    "image-to-image": "image-to-image", img2img: "image-to-image", i2i: "image-to-image",
    "text-to-video": "text-to-video", t2v: "text-to-video",
    "image-to-video": "image-to-video", i2v: "image-to-video",
    inpainting: "inpainting", outpainting: "outpainting",
  };
  return [...new Set(values.flatMap((value) => {
    const key = value.trim().toLowerCase().replace(/[_\s]+/g, "-");
    const task = aliases[key];
    return task ? [task] : [];
  }))];
}

/** Hugging Face model (search item or detail) to the shared result shape. */
export function normalizeHf(input: unknown): OnlineResult | null {
  const d = rec(input);
  const id = str(d["id"]) || str(d["modelId"]);
  if (!id) return null;
  const tags = strings(d["tags"]);
  const lora = tags.some((t) => /^lora$/i.test(t) || t.startsWith("base_model:adapter:"));
  const type = lora ? "LoRAs" : "Checkpoints";
  const files: OnlineFile[] = arr(d["siblings"]).flatMap((raw) => {
    const s = rec(raw);
    const path = str(s["rfilename"]);
    if (!path || !isModelFile(path)) return [];
    const size = (num(rec(s["lfs"])["size"]) || num(s["size"])) / 1048576;
    const e = ext(path);
    return [
      {
        path,
        size,
        format: e,
        version: "",
        base: "",
        primary: false,
        type:
          e === "json"
            ? "Workflows"
            : lora
              ? "LoRAs"
              : size
                ? detectType({ path, size }).type
                : type,
      },
    ];
  });
  const [author = "", ...rest] = id.split("/");
  const facts = [str(d["pipeline_tag"]), str(d["library_name"])].filter(Boolean);
  return {
    site: "huggingface",
    id,
    key: `hf:${id}`,
    name: rest.join("/") || id,
    author: str(d["author"]) || author,
    type,
    baseModels: [
      ...new Set(
        tags
          .filter((t) => /^base_model:(?!adapter:|finetune:|quantized:|merge:)/.test(t))
          .map((t) => t.replace(/^base_model:/, "")),
      ),
    ],
    downloads: num(d["downloads"]),
    likes: num(d["likes"]),
    updated: str(d["lastModified"]),
    url: `https://huggingface.co/${id}`,
    repo: `https://huggingface.co/${id}`,
    commit: str(d["sha"]).slice(0, 7),
    description: facts.length ? `Hugging Face model · ${facts.join(" · ")}` : "Hugging Face model",
    tags: tags.filter((t) => !/^(base_model|license|region|arxiv):/.test(t)).slice(0, 12),
    tasks: generationTasks([str(d["pipeline_tag"]), ...tags]),
    license: (tags.find((t) => t.startsWith("license:")) ?? "").replace("license:", ""),
    triggers: [],
    previews: [],
    files,
  };
}

const civitaiTypes: Record<string, string> = {
  LORA: "LoRAs",
  Checkpoint: "Checkpoints",
  Workflows: "Workflows",
};
/** Civitai model (search item or detail) to the shared result shape; null for unsupported types. */
export function normalizeCivitai(input: unknown): OnlineResult | null {
  const d = rec(input);
  const id = num(d["id"]);
  const type = civitaiTypes[str(d["type"])];
  if (!id || !type || d["nsfw"] === true) return null;
  const versions = arr(d["modelVersions"]).map(rec);
  const files: OnlineFile[] = versions
    .flatMap((v) =>
      arr(v["files"]).flatMap((raw) => {
        const f = rec(raw);
        const path = str(f["name"]);
        const kind = str(f["type"]);
        const keep =
          type === "Workflows" ? kind === "Archive" || ext(path) === "json" : /Model/.test(kind);
        if (!path || !keep) return [];
        return [
          {
            path,
            size: num(f["sizeKB"]) / 1024,
            format: ext(path),
            version: str(v["name"]),
            base: str(v["baseModel"]),
            primary: f["primary"] === true,
            type,
          },
        ];
      }),
    )
    .slice(0, 60);
  const stats = rec(d["stats"]);
  const first = versions[0] ?? {};
  const previews = versions
    .flatMap((v) => arr(v["images"]).map(rec))
    .filter((i) => str(i["type"]) === "image" && num(i["nsfwLevel"]) === 1 && str(i["url"]))
    .slice(0, 4)
    .map((i) => str(i["url"]).replace("/original=true/", "/width=450/"));
  return {
    site: "civitai",
    id: String(id),
    key: `civitai:${id}`,
    name: str(d["name"]) || `Model ${id}`,
    author: str(rec(d["creator"])["username"]),
    type,
    baseModels: [...new Set(versions.map((v) => str(v["baseModel"])).filter(Boolean))],
    downloads: num(stats["downloadCount"]),
    likes: num(stats["thumbsUpCount"]),
    updated: str(first["publishedAt"]) || str(first["createdAt"]),
    url: `https://civitai.com/models/${id}`,
    repo: `https://civitai.com/models/${id}`,
    commit: num(first["id"]) ? `v${num(first["id"])}` : "",
    description: stripHtml(str(d["description"])),
    tags: strings(d["tags"]).slice(0, 12),
    tasks: generationTasks([
      ...strings(d["tags"]),
      ...versions.flatMap((v) => str(v["baseModel"]).split(/[\s-]+/).filter((token) => /^(i2v|t2v)$/i.test(token))),
    ]),
    license: strings(d["allowCommercialUse"]).length ? "Commercial use allowed" : "",
    triggers: [...new Set(versions.flatMap((v) => strings(v["trainedWords"])))].slice(0, 8),
    previews,
    files,
  };
}

const metric = (r: OnlineResult, sort: string) =>
  sort === "Most liked" ? r.likes : sort === "Newest" ? Date.parse(r.updated) || 0 : r.downloads;
/** One list from both sites: de-duplicated, narrowed by type, ordered by the chosen sort. */
export function mergeResults(results: OnlineResult[], type: string, sort: string) {
  const seen = new Set<string>();
  return results
    .filter((r) => {
      if (seen.has(r.key)) return false;
      seen.add(r.key);
      if (type === "All types") return true;
      return r.type === type;
    })
    .sort((a, b) => metric(b, sort) - metric(a, sort));
}

/**
 * Smart Download's choice: a file not yet on the server that fits the free space, preferring
 * a version or name matching the base model, safetensors, the site's primary file and newer versions.
 */
export function recommendFile(
  files: OnlineFile[],
  o: { model: Model | null; freeMb: number; onServer: string[]; type?: string | undefined },
) {
  const pool =
    o.type && files.some((f) => f.type === o.type) ? files.filter((f) => f.type === o.type) : files;
  const versions = [...new Set(pool.map((f) => f.version))];
  const taken = new Set(o.onServer);
  let best: OnlineFile | null = null;
  let top = -Infinity;
  for (const f of pool) {
    if (taken.has(baseName(f.path)) || f.size > o.freeMb) continue;
    let score = 0;
    if (f.format === "safetensors") score += 8;
    else if (f.format === "json" || f.format === "zip") score += 4;
    if (f.primary) score += 4;
    score -= versions.indexOf(f.version);
    const named = `${f.path} ${f.base} ${f.version}`;
    if (o.model && onlineTerms(o.model).match.test(named)) {
      score += 6;
      if (
        named
          .toLowerCase()
          .replace(/[ ._-]/g, "")
          .includes(o.model.version.toLowerCase().replace(/[ ._-]/g, ""))
      )
        score += 3;
    }
    if (/(^|\/)(text_encoder|vae|tokenizer|scheduler|image_encoder)[^/]*\//i.test(f.path))
      score -= 20;
    if (score > top) {
      top = score;
      best = f;
    }
  }
  return best;
}

/** Where an online result stands on this server: a file is on disk, or a source already lists it. */
export function onlineStatus(
  result: OnlineResult,
  sources: Source[],
  server: RemoteFile[],
  assets: Asset[] = [],
) {
  const names = new Set(server.map((f) => baseName(f.path)));
  const key = repoKey(result.repo);
  const label = repoLabel(result.repo);
  return {
    // A search result may list only some versions, so installed catalog assets count too.
    installed:
      result.files.some((f) => names.has(baseName(f.path))) ||
      assets.some((a) => a.installed && !a.external && a.repo === label),
    inCatalog: sources.some((s) => repoKey(s.repo) === key),
  };
}
export function fileListed(sources: Source[], repo: string, path: string) {
  const key = repoKey(repo);
  return sources.some(
    (s) =>
      repoKey(s.repo) === key && sourceRules(s).some((r) => r.path === "all" || r.path === path),
  );
}
/** A source for one file of an online result; never a folder or the whole repository. */
export function fileSource(result: OnlineResult, file: OnlineFile, model: Model): Source {
  return {
    name: result.name,
    repo: result.repo,
    assets: [{ path: file.path, types: [file.type], models: modelTokens([model.id]) }],
  };
}
/**
 * Adds one file to the catalog: a new rule on the source that already points at the repository,
 * or a new single-file source. A repository imported as a whole already includes the file.
 */
export function addFileToSources(
  sources: Source[],
  result: OnlineResult,
  file: OnlineFile,
  model: Model,
): Source[] {
  if (fileListed(sources, result.repo, file.path)) return sources;
  const next = fileSource(result, file, model);
  const key = repoKey(result.repo);
  const at = sources.findIndex((s) => repoKey(s.repo) === key && s.assets.length > 0);
  return at < 0
    ? [...sources, next]
    : sources.map((s, i) => (i === at ? { ...s, assets: [...s.assets, ...next.assets] } : s));
}
export const compactCount = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(n);
