import {
  normalizeCivitai,
  normalizeHf,
  onlineTerms,
  stripHtml,
  type OnlinePage,
  type OnlineQuery,
  type OnlineResult,
} from "./atlas-online";
import { models } from "./atlas";

const PAGE = 12;
const headers = { Accept: "application/json", "User-Agent": "ModelAtlas/1.0 (asset search)" };
async function getJson(url: string) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw Error(`${new URL(url).hostname} answered ${res.status}`);
  return { data: (await res.json()) as unknown, link: res.headers.get("link") ?? "" };
}
const hfSort: Record<string, string> = {
  "Most liked": "likes",
  Newest: "lastModified",
};
const civitaiSort: Record<string, string> = {
  "Most liked": "Highest Rated",
  Newest: "Newest",
};
const civitaiType: Record<string, string[]> = {
  LoRAs: ["LORA"],
  Checkpoints: ["Checkpoint"],
  Workflows: ["Workflows"],
};

async function searchHf(q: OnlineQuery, base: string) {
  const p = new URLSearchParams({
    limit: String(PAGE),
    sort: hfSort[q.sort] ?? "downloads",
    direction: "-1",
    full: "true",
  });
  const text = `${base} ${q.q}`.trim();
  if (text) p.set("search", text);
  if (q.type === "LoRAs") p.set("filter", "lora");
  if (q.hfCursor) p.set("cursor", q.hfCursor);
  const { data, link } = await getJson(`https://huggingface.co/api/models?${p}`);
  const next = /<([^>]+)>;\s*rel="next"/.exec(link)?.[1];
  return {
    results: (Array.isArray(data) ? data : []).flatMap((x) => normalizeHf(x) ?? []),
    next: next ? new URL(next).searchParams.get("cursor") : null,
  };
}
async function searchCivitai(q: OnlineQuery, base: string, baseModels: string[]) {
  const p = new URLSearchParams({ limit: String(PAGE), nsfw: "false" });
  for (const t of civitaiType[q.type] ?? ["LORA", "Checkpoint", "Workflows"]) p.append("types", t);
  for (const b of baseModels) p.append("baseModels", b);
  const text = `${baseModels.length ? "" : base} ${q.q}`.trim();
  if (text) p.set("query", text);
  p.set("sort", civitaiSort[q.sort] ?? "Most Downloaded");
  if (q.civitaiCursor) p.set("cursor", q.civitaiCursor);
  const { data } = await getJson(`https://civitai.com/api/v1/models?${p}`);
  const d = (data ?? {}) as { items?: unknown[]; metadata?: { nextCursor?: unknown } };
  const cursor = d.metadata?.nextCursor;
  return {
    results: (Array.isArray(d.items) ? d.items : []).flatMap((x) => normalizeCivitai(x) ?? []),
    next: cursor === undefined || cursor === null || cursor === "" ? null : String(cursor),
  };
}

/** Searches both sites; one site failing still returns the other's results plus a named error. */
export async function searchOnline(q: OnlineQuery, first: boolean): Promise<OnlinePage> {
  const model = models.find((m) => m.id === q.modelId);
  const terms = model ? onlineTerms(model) : null;
  const wantHf = q.site !== "Civitai" && (first || q.hfCursor !== null);
  const wantCivitai = q.site !== "Hugging Face" && (first || q.civitaiCursor !== null);
  const [hf, civitai] = await Promise.allSettled([
    wantHf ? searchHf(q, terms?.search ?? "") : Promise.resolve({ results: [], next: null }),
    wantCivitai
      ? searchCivitai(q, terms?.search ?? "", terms?.civitai ?? [])
      : Promise.resolve({ results: [], next: null }),
  ]);
  const errors: string[] = [];
  const take = (r: typeof hf, site: string) => {
    if (r.status === "fulfilled") return r.value;
    console.error(`Online search failed for ${site}:`, r.reason);
    errors.push(`${site} could not be reached. Showing the other site's results.`);
    return { results: [] as OnlineResult[], next: null };
  };
  const a = take(hf, "Hugging Face");
  const b = take(civitai, "Civitai");
  return {
    results: [...a.results, ...b.results],
    next: { huggingface: a.next, civitai: b.next },
    errors,
  };
}

function readmeText(md: string) {
  return stripHtml(
    md
      .replace(/^---[\s\S]*?---/, "")
      .replace(/```[\s\S]*?```/g, "")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/^[#>*\-|\s]+/gm, "")
      .replace(/[*_`]/g, ""),
    900,
  );
}
export async function onlineDetail(site: string, id: string): Promise<OnlineResult | null> {
  if (site === "civitai") {
    const { data } = await getJson(`https://civitai.com/api/v1/models/${encodeURIComponent(id)}`);
    return normalizeCivitai(data);
  }
  const path = id.split("/").map(encodeURIComponent).join("/");
  const { data } = await getJson(`https://huggingface.co/api/models/${path}?blobs=true`);
  const result = normalizeHf(data);
  if (!result) return null;
  try {
    const res = await fetch(`https://huggingface.co/${path}/raw/main/README.md`, {
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      const text = readmeText((await res.text()).slice(0, 20000));
      if (text) result.description = text;
    }
  } catch {
    /* The description is optional. */
  }
  return result;
}
