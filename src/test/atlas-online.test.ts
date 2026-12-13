import { describe, it, expect } from "vitest";
import * as a from "@/lib/atlas";
import * as o from "@/lib/atlas-online";
import { createAtlasStore, addCatalogFile, installFiles, sourcesFor } from "@/lib/atlas-store";

const qwen = a.models.find((m) => m.id === "qwen21")!;
const hfRaw = {
  id: "lightx2v/Qwen-Image-Lightning",
  author: "lightx2v",
  sha: "d468c534b360e0754c6bf9e38ed49e1e09cd2e2a",
  downloads: 228956,
  likes: 845,
  lastModified: "2026-10-19T11:44:49.000Z",
  pipeline_tag: "text-to-image",
  tags: [
    "lora",
    "base_model:Qwen/Qwen-Image",
    "base_model:adapter:Qwen/Qwen-Image",
    "license:apache-2.0",
  ],
  siblings: [
    { rfilename: "README.md", size: 1000 },
    { rfilename: "config.json", size: 100 },
    { rfilename: "Qwen-Image-Lightning-8steps-V1.0.safetensors", lfs: { size: 1288490188 } },
    { rfilename: "workflows/qwen-lightning.json", size: 20480 },
  ],
};
const civitaiRaw = {
  id: 2371603,
  name: "Wan 2.2 - Hip sway",
  type: "LORA",
  nsfw: false,
  description: "<p>Dance &amp; sway</p><p>Second line</p>",
  creator: { username: "ZXTOPOWER" },
  stats: { downloadCount: 13044, thumbsUpCount: 365 },
  tags: ["concept"],
  modelVersions: [
    {
      id: 2667138,
      name: "Low Noise",
      baseModel: "Wan Video 2.2 I2V-A14B",
      publishedAt: "2026-02-07T03:10:56.552Z",
      trainedWords: ["sway"],
      files: [
        { name: "preview.png", sizeKB: 10, type: "Training Data", primary: false },
        { name: "wan22_sway_low.safetensors", sizeKB: 299617, type: "Model", primary: true },
      ],
      images: [
        { url: "https://image.civitai.com/x/original=true/a.jpeg", type: "image", nsfwLevel: 1 },
        { url: "https://image.civitai.com/x/original=true/b.jpeg", type: "image", nsfwLevel: 8 },
        { url: "https://image.civitai.com/x/original=true/c.mp4", type: "video", nsfwLevel: 1 },
      ],
    },
  ],
};

describe("online search", () => {
  it("reads declared generation tasks without changing LoRA asset types", () => {
    expect(o.normalizeHf(hfRaw)).toMatchObject({ type: "LoRAs", tasks: ["text-to-image"] });
    expect(o.normalizeHf({ ...hfRaw, pipeline_tag: "image-to-image", tags: ["lora", "text-to-image"] })?.tasks)
      .toEqual(["image-to-image", "text-to-image"]);
    expect(o.normalizeCivitai(civitaiRaw)).toMatchObject({ type: "LoRAs", tasks: ["image-to-video"] });
    expect(o.normalizeCivitai({ ...civitaiRaw, tags: ["img2img", "text-image"], modelVersions: [] })?.tasks)
      .toEqual(["image-to-image", "text-to-image"]);
  });
  it("does not guess tasks from unrelated tags or a LoRA description", () => {
    expect(o.generationTasks(["portrait", "image", "concept", "text-to-image", "t2i"])).toEqual(["text-to-image"]);
    expect(o.normalizeCivitai({ ...civitaiRaw, description: "A text-to-image style", modelVersions: [] })?.tasks).toEqual([]);
    expect(o.normalizeHf({ ...hfRaw, pipeline_tag: "", tags: ["lora"] })?.tasks).toEqual([]);
  });
  it("requires at least 3 non-whitespace characters before searching", () => {
    expect(o.canSearchOnline("")).toBe(false);
    expect(o.canSearchOnline("  ab  ")).toBe(false);
    expect(o.canSearchOnline("  qwen  ")).toBe(true);
  });
  it("maps each base model to the search terms of both sites", () => {
    expect(o.onlineTerms(qwen)).toMatchObject({ search: "qwen image 2.1", civitai: ["Qwen 2.1"] });
    expect(o.onlineTerms(a.models.find((m) => m.id === "wan")!).civitai).toContain(
      "Wan Video 2.2 I2V-A14B",
    );
    // A model Atlas has no mapping for is searched by its name on both sites.
    const custom = o.onlineTerms({ ...qwen, id: "custom", name: "Aurora Flow" });
    expect(custom).toMatchObject({ search: "aurora flow", civitai: [] });
    expect(custom.match.test("aurora_style.safetensors")).toBe(true);
  });
  it("normalises a Hugging Face model and lists only model and workflow files", () => {
    const r = o.normalizeHf(hfRaw)!;
    expect(r).toMatchObject({
      site: "huggingface",
      key: "hf:lightx2v/Qwen-Image-Lightning",
      name: "Qwen-Image-Lightning",
      type: "LoRAs",
      baseModels: ["Qwen/Qwen-Image"],
      license: "apache-2.0",
      repo: "https://huggingface.co/lightx2v/Qwen-Image-Lightning",
    });
    expect(r.files.map((f) => [f.path, f.type])).toEqual([
      ["Qwen-Image-Lightning-8steps-V1.0.safetensors", "LoRAs"],
      ["workflows/qwen-lightning.json", "Workflows"],
    ]);
    expect(Math.round(r.files[0]!.size)).toBe(1229);
    expect(o.matchesModel(r, qwen)).toBe(true);
  });
  it("normalises a Civitai model, keeps safe image previews only and drops other types", () => {
    const r = o.normalizeCivitai(civitaiRaw)!;
    expect(r).toMatchObject({
      site: "civitai",
      key: "civitai:2371603",
      type: "LoRAs",
      author: "ZXTOPOWER",
      baseModels: ["Wan Video 2.2 I2V-A14B"],
      description: "Dance & sway\nSecond line",
      repo: "https://civitai.com/models/2371603",
    });
    expect(r.files.map((f) => f.path)).toEqual(["wan22_sway_low.safetensors"]);
    expect(r.previews).toEqual(["https://image.civitai.com/x/width=450/a.jpeg"]);
    expect(o.normalizeCivitai({ ...civitaiRaw, type: "TextualInversion" })).toBeNull();
    expect(o.normalizeCivitai({ ...civitaiRaw, nsfw: true })).toBeNull();
  });
  it("merges both sites into one list, filtered by type and ordered by the sort", () => {
    const hf = o.normalizeHf(hfRaw)!;
    const cv = o.normalizeCivitai(civitaiRaw)!;
    const ck = {
      ...cv,
      key: "civitai:9",
      type: "Checkpoints",
      downloads: 5,
      files: [{ ...cv.files[0]!, path: "workflow.json", type: "Workflows" }],
    };
    expect(
      o.mergeResults([cv, hf, ck, hf], "All types", "Most downloaded").map((r) => r.key),
    ).toEqual([hf.key, cv.key, ck.key]);
    expect(o.mergeResults([cv, hf, ck], "Checkpoints", "Most downloaded")).toEqual([ck]);
    const workflow = { ...cv, key: "civitai:10", type: "Workflows" };
    // The checkpoint and LoRA both contain workflow files but are not workflow results.
    expect(o.mergeResults([cv, hf, ck, workflow], "Workflows", "Most downloaded")).toEqual([
      workflow,
    ]);
    expect(o.mergeResults([cv, hf], "All types", "Most liked")[0]).toBe(hf);
  });
  it("recommends a safetensors file that fits and is not already on the server", () => {
    const f = (path: string, size: number, extra: Partial<o.OnlineFile> = {}): o.OnlineFile => ({
      path,
      size,
      format: path.split(".").pop()!,
      version: "",
      base: "",
      primary: false,
      type: "Checkpoints",
      ...extra,
    });
    const files = [
      f("vae/diffusion.safetensors", 300),
      f("model-q4.gguf", 4000),
      f("model-fp8.safetensors", 6000),
      f("model-full.safetensors", 900000),
    ];
    const opts = { model: null, freeMb: o.freeDiskMb, onServer: [] as string[] };
    expect(o.recommendFile(files, opts)?.path).toBe("model-fp8.safetensors");
    expect(o.recommendFile(files, { ...opts, onServer: ["model-fp8.safetensors"] })?.path).toBe(
      "model-q4.gguf",
    );
    expect(o.recommendFile([f("big.safetensors", 10)], { ...opts, freeMb: 5 })).toBeNull();
    const versions = [
      f("old.safetensors", 10, { version: "v2" }),
      f("new.safetensors", 10, { version: "v1" }),
    ];
    expect(o.recommendFile(versions, opts)?.path).toBe("old.safetensors");
    // A version made for the selected base model wins over a newer one for another model.
    const mixed = [
      f("style_flux.safetensors", 10, { version: "v3", base: "Flux.1 D" }),
      f("style.safetensors", 10, { version: "v2", base: "Qwen" }),
      f("style21.safetensors", 10, { version: "v1", base: "Qwen 2.1" }),
    ];
    expect(o.recommendFile(mixed, { ...opts, model: qwen })?.path).toBe("style21.safetensors");
  });
  it("adds a single file to the catalog, never the repository or a folder", () => {
    const r = o.normalizeCivitai(civitaiRaw)!;
    const file = r.files[0]!;
    const next = o.addFileToSources(a.defaultSources, r, file, qwen);
    const added = next[next.length - 1]!;
    expect(next).toHaveLength(a.defaultSources.length + 1);
    expect(added).toEqual({
      name: "Wan 2.2 - Hip sway",
      repo: "https://civitai.com/models/2371603",
      assets: [
        { path: "wan22_sway_low.safetensors", types: ["LoRAs"], models: ["Qwen Image 2.1"] },
      ],
    });
    expect(() => a.validateSource(added)).not.toThrow();
    expect(o.addFileToSources(next, r, file, qwen)).toBe(next);
    // A second file of the same repository becomes another rule on the same source.
    const more = o.addFileToSources(next, r, { ...file, path: "other.safetensors" }, qwen);
    expect(more).toHaveLength(next.length);
    expect(more[more.length - 1]!.assets.map((e) => e.path)).toEqual([
      "wan22_sway_low.safetensors",
      "other.safetensors",
    ]);
  });
  it("rejects Civitai sources that are not file-only", () => {
    const repo = "https://civitai.com/models/1";
    expect(() => a.validateSource({ name: "x", repo, assets: [] })).toThrow(/single files/);
    expect(() => a.validateSource({ name: "x", repo, assets: [{ path: "loras" }] })).toThrow(
      /single files/,
    );
  });
  it("derives catalog, Installed and In catalog states from the store", () => {
    const store = createAtlasStore();
    const r = o.normalizeCivitai(civitaiRaw)!;
    const file = r.files[0]!;
    const state = () => store.getState();
    expect(o.onlineStatus(r, sourcesFor(state()), a.serverFiles)).toEqual({
      installed: false,
      inCatalog: false,
    });
    addCatalogFile(
      store,
      o.addFileToSources(sourcesFor(state()), r, file, qwen),
      r.repo,
      r.commit,
      { path: file.path, size: file.size },
    );
    const asset = state().assets.find((x) => x.file === "wan22_sway_low.safetensors")!;
    expect(asset).toMatchObject({
      model: "qwen21",
      type: "LoRAs",
      installed: false,
      external: false,
    });
    expect(o.fileListed(sourcesFor(state()), r.repo, file.path)).toBe(true);
    installFiles(store, [{ path: `models/loras/${file.path}`, size: file.size }]);
    expect(state().assets.find((x) => x.file === file.path)?.installed).toBe(true);
    expect(o.onlineStatus(r, sourcesFor(state()), state().serverFiles["pod4"]!)).toEqual({
      installed: true,
      inCatalog: true,
    });
  });
});
