import { describe, it, expect } from "vitest";
import * as a from "@/lib/atlas";
import {
  createAtlasStore,
  installAssets,
  uninstallAsset,
  uninstallAssets,
  saveCatalog,
  syncCatalog,
  clearCatalogCache,
} from "@/lib/atlas-store";
const cache = a.syncSources(a.defaultSources, {}).cache;
const catalog = a.buildCatalog(a.defaultSources, cache, a.serverFiles);
const userSource: a.Source = {
  name: "MyNewSource",
  repo: "https://huggingface.co/ostris/krea-studio-pack",
  assets: [
    { path: "loras/dress", types: ["Loras"], models: ["Krea"] },
    { path: "workflow/dress", types: ["Workflow"], models: ["Qwein", "Krea"] },
    { path: "all" },
  ],
};
const backup: a.Backup = {
  pods: a.pods,
  catalogs: { pod4: a.defaultSources },
  stacks: a.settings.stacks,
  recipes: a.recipes,
  paths: { path: a.settings.path, port: a.settings.port, script: a.settings.script },
  tokens: { hf: "demo-hf", github: "demo-gh" },
};
describe("Atlas demo rules", () => {
  it("lists only installed models and respects the media filter", () => {
    expect(a.installedModelList(a.models, "All").map((m) => m.id)).toEqual(["qwen21", "krea2"]);
    expect(a.installedModelList(a.models, "Video")).toEqual([]);
    expect(a.installedModelList(a.models.map((m) => m.id === "wan" ? { ...m, installed: true } : m), "Video").map((m) => m.id)).toEqual(["wan"]);
  });
  it("counts only installed assets for the selected model by type", () => {
    expect(a.modelAssetStats(catalog.assets, "krea2").map((s) => [s.label, s.count])).toEqual([
      ["CK", 1], ["LR", 1], ["WF", 0], ["CN", 0], ["CH", 0],
    ]);
  });
  it("keeps model versions separate", () => {
    const names = (id: string) =>
      a.filterAssets(catalog.assets, id, "Checkpoints", "All", "").map((x) => x.file);
    expect(names("qwen21")).toEqual(["qwen_image_2.1_edit_fp8.safetensors"]);
    expect(names("qwen2511")).toEqual(["qwen_image_2511_base.safetensors"]);
  });
  it("combines category, status, and case-insensitive search", () => {
    expect(
      a.filterAssets(catalog.assets, "qwen21", "LoRAs", "Available", "FILM").map((x) => x.name),
    ).toEqual(["Qwen Image 2.1 Film Photography"]);
  });
  it("toggles individual selection without duplicates", () => {
    expect(a.toggleSelection(["a"], "a")).toEqual([]);
    expect(a.toggleSelection(["a"], "b")).toEqual(["a", "b"]);
  });
  it("selects all visible assets, including installed assets, without hidden results", () => {
    const visible = a.filterAssets(catalog.assets, "qwen21", "Workflows", "All", "");
    const result = a.assetSelection(
      visible,
      catalog.assets.map((x) => x.id),
    );
    expect(result.all).toEqual(visible.map((x) => x.id));
    expect(result.selected).toEqual(visible);
    expect(result.all.length).toBeGreaterThan(0);
    expect(result.all.length).toBeLessThan(catalog.assets.length);
  });
  it("toggles All to select visible assets and Clear to deselect them", () => {
    const visible = catalog.assets.slice(0, 3);
    const partial = a.assetSelection(visible, [visible[0]!.id]);
    expect(partial.allSelected).toBe(false);
    expect(partial.toggled).toEqual(visible.map((x) => x.id));
    const all = a.assetSelection(visible, partial.toggled);
    expect(all.allSelected).toBe(true);
    expect(all.toggled).toEqual([]);
    expect(a.assetSelection([], []).allSelected).toBe(false);
    expect(a.assetSelection([], []).toggled).toEqual([]);
  });
  it("shows selection actions only while visible assets are selected", () => {
    const visible = catalog.assets.slice(0, 3);
    const first = visible[0]!;
    expect(a.assetSelection(visible, []).hasSelection).toBe(false);
    expect(a.assetSelection(visible, [first.id]).hasSelection).toBe(true);
    expect(a.assetSelection(visible, a.toggleSelection([first.id], first.id)).hasSelection).toBe(false);
    const all = a.assetSelection(visible, visible.map((asset) => asset.id));
    expect(a.assetSelection(visible, all.toggled).hasSelection).toBe(false);
    expect(a.assetSelection([], [first.id]).hasSelection).toBe(false);
  });
  it("downloads only selected available assets and deletes only selected installed assets", () => {
    const installed = catalog.assets.find((x) => x.installed)!;
    const available = catalog.assets.find((x) => !x.installed)!;
    const unselected = { ...available, id: "not-selected" };
    const result = a.assetSelection(
      [installed, available, unselected],
      [installed.id, available.id],
    );
    expect(result.selected).toEqual([installed, available]);
    expect(result.download).toEqual([available.id]);
    expect(result.remove).toEqual([installed]);
    expect(a.assetSelection([installed, available], []).selected).toEqual([]);
  });
  it("counts installed selections for Delete and available selections for Download after All and Clear", () => {
    const visible = catalog.assets.filter((x) => x.model === "qwen21");
    const all = a.assetSelection(visible, a.assetSelection(visible, []).toggled);
    expect(all.remove.length).toBe(4);
    expect(all.download.length).toBe(5);
    const clear = a.assetSelection(visible, all.toggled);
    expect(clear.remove.length).toBe(0);
    expect(clear.download.length).toBe(0);
  });
  it("bulk deletion removes selected server files and preserves unselected files and catalog entries", () => {
    const store = createAtlasStore();
    const installed = store
      .getState()
      .assets.filter((x) => x.model === "qwen21" && x.installed && !x.external);
    expect(installed.length).toBeGreaterThan(1);
    const target = installed[0]!;
    const other = installed.find((x) => x.file !== target.file)!;
    uninstallAssets(store, [target]);
    expect(store.getState().assets.find((x) => x.id === target.id)?.installed).toBe(false);
    expect(store.getState().assets.find((x) => x.id === other.id)?.installed).toBe(true);
  });
  it("requires a recipe name", () => {
    expect(a.validateRecipe({ ...a.recipes[0]!, name: "" })).toBe("Enter a recipe name.");
  });
  it("requires three nonempty model-line fields", () => {
    expect(a.validateRecipe({ ...a.recipes[0]!, files: "repo|file" })).toContain(
      "REPO | FILE | SUBFOLDER",
    );
    expect(a.validateRecipe({ ...a.recipes[0]!, files: "repo||loras" })).toContain(
      "REPO | FILE | SUBFOLDER",
    );
    expect(a.validateRecipe(a.recipes[0]!)).toBe("");
  });
  it("requires GitHub HTTPS custom-node URLs", () => {
    expect(a.validateRecipe({ ...a.recipes[0]!, nodes: "http://example.com/node" })).toContain(
      "GitHub HTTPS",
    );
  });
  it("parses supported SSH fields", () => {
    expect(a.parseSSH("ssh alice@gpu.example.com -p 22123 -i ~/.ssh/demo")).toEqual({
      user: "alice",
      host: "gpu.example.com",
      port: "22123",
      key: "~/.ssh/demo",
    });
  });
  it("exports only selected sections and excludes tokens by default", () => {
    const result = a.selectiveExport(backup, ["pods", "paths"]);
    expect(Object.keys(result)).toEqual(["pods", "paths"]);
    expect(result).not.toHaveProperty("tokens");
  });
  it("preserves omitted sections during partial import", () => {
    const result = a.partialImport(backup, {
      paths: { path: "/test/ComfyUI", port: "9000", script: "./setup.py" },
    });
    expect(result.recipes).toEqual(backup.recipes);
    expect(result.tokens).toEqual(backup.tokens);
    expect(result.paths.port).toBe("9000");
  });
  it("rejects malformed backups", () => {
    expect(() => a.partialImport(backup, { pods: [{ name: "bad" }] })).toThrow(
      "Invalid pods entries",
    );
    expect(() => a.partialImport(backup, { paths: { port: 9000 } })).toThrow("Invalid paths");
    expect(() => a.partialImport(backup, [])).toThrow();
  });
  it("accepts the source schema and rejects incomplete sources", () => {
    expect(a.validateSource(userSource)).toEqual(userSource);
    expect(() =>
      a.validateSource({ name: "x", repo: "https://example.com/u", assets: [] }),
    ).toThrow("Hugging Face or GitHub");
    expect(() =>
      a.validateSource({ name: "x", repo: "https://github.com/u/r", assets: [{ types: [] }] }),
    ).toThrow("path");
  });
  it("uses the types and models a source declares, for one or more base models", () => {
    const c = a.syncSources([userSource], {}).cache;
    const built = a.buildCatalog([userSource], c, []);
    const dress = built.assets.filter((x) => x.file === "red_dress.safetensors");
    expect(dress.map((x) => x.model)).toEqual(["krea2", "krea3"]);
    expect(dress.every((x) => x.type === "LoRAs")).toBe(true);
    expect(built.assets.find((x) => x.file === "dress_tryon.json")?.type).toBe("Workflows");
    expect(built.logs.some((l) => l.status === "Error" && l.reason.includes("Qwein"))).toBe(true);
  });
  it("auto-detects type and base model when a rule omits them, and logs the result", () => {
    const c = a.syncSources([userSource], {}).cache;
    const built = a.buildCatalog([userSource], c, []);
    const up = built.assets.filter((x) => x.file === "krea_2_upscaler.safetensors");
    expect(up.map((x) => [x.model, x.type])).toEqual([["krea2", "Checkpoints"]]);
    const log = built.logs.find((l) => l.name === "extras/krea_2_upscaler.safetensors");
    expect(log?.reason).toContain("auto-detected from file size");
    expect(log?.reason).toContain("auto-detected from filename");
    expect(built.logs.find((l) => l.name === "extras/notes.txt")?.status).toBe("Skipped");
    const skipped = catalog.logs.find((l) => l.name === "workflow/wan_1.2_image_to_video.json");
    expect(skipped?.status).toBe("Skipped");
    expect(skipped?.reason).toContain("incompatible");
    expect(a.detectModels("pyramid_flow_miniflux_img2vid.json").ids).toEqual([]);
  });
  it("fetches a repository only when its last commit changed", () => {
    const again = a.syncSources(a.defaultSources, cache);
    expect(again.fetched).toEqual([]);
    expect(again.unchanged).toHaveLength(3);
    const repo = "https://github.com/amao2001/ganloss-latent-space";
    const moved = a.syncSources(a.defaultSources, cache, {
      ...a.remoteRepos,
      [repo]: { commit: "new", files: [] },
    });
    expect(moved.fetched).toEqual([repo]);
    expect(moved.unchanged).toHaveLength(2);
  });
  it("derives status from the server scan and marks unlisted files External", () => {
    const qwen = catalog.assets.filter((x) => x.model === "qwen21");
    const by = (file: string) => qwen.find((x) => x.file === file);
    expect(by("qwen_image_2.1_film_photography.safetensors")?.installed).toBe(false);
    // On the server and listed by a source: a normal installed asset.
    expect(by("qwen_image_2.1_portrait.json")).toMatchObject({ installed: true, external: false });
    // On the server only: External.
    expect(by("qwen_2.1_portrait_studio_custom.json")).toMatchObject({
      installed: true,
      external: true,
    });
  });
  it("manages the catalog in Zustand: install, uninstall, per-server sources, cache", () => {
    const store = createAtlasStore();
    const find = (file: string) =>
      store.getState().assets.find((x) => x.model === "qwen21" && x.file === file)!;
    const film = "qwen_image_2.1_film_photography.safetensors";
    installAssets(store, [find(film).id]);
    expect(find(film).installed).toBe(true);
    uninstallAsset(store, find(film));
    expect(find(film).installed).toBe(false);
    expect(syncCatalog(store).fetched).toEqual([]);
    const saved = saveCatalog(store, [...a.defaultSources, userSource]);
    expect(saved.fetched).toEqual([userSource.repo]);
    expect(store.getState().assets.some((x) => x.file === "red_dress.safetensors")).toBe(true);
    store.setState({ podId: "pod1" });
    expect(store.getState().assets.some((x) => x.file === "red_dress.safetensors")).toBe(false);
    clearCatalogCache(store);
    expect(syncCatalog(store).fetched).toHaveLength(3);
  });
  it("isolates Zustand workspace instances and starts with demo defaults", () => {
    const first = createAtlasStore();
    const second = createAtlasStore();
    first.setState({ podId: "pod1", selected: ["qwen21-0"], logs: [] });
    expect(second.getState().podId).toBe("pod4");
    expect(second.getState().selected).toEqual([]);
    expect(second.getState().logs.length).toBeGreaterThan(0);
    expect(first.getState().ui.exportSelected).not.toContain("tokens");
  });
});
describe("Source editor helpers", () => {
  it("writes every base model as a name that selects exactly that model", () => {
    for (const m of a.models)
      expect(a.resolveModelTokens(a.modelTokens([m.id])).ids).toEqual([m.id]);
  });
  it("uses the family name when every version is selected and keeps unknown names apart", () => {
    expect(a.modelTokens(["krea2", "krea3", "qwen21"])).toEqual(["Qwen Image 2.1", "Krea"]);
    expect(a.resolveModelTokens(["Qwein", "Krea"])).toEqual({
      ids: ["krea2", "krea3"],
      unknown: ["Qwein"],
    });
  });
  it("reads a half-filled source for the form and rejects text that is not a JSON object", () => {
    expect(
      a.readSourceDraft('{"repo":"https://huggingface.co/u/r","assets":[{"types":[]}]}'),
    ).toEqual({ name: "", repo: "https://huggingface.co/u/r", assets: [{ path: "" }] });
    expect(a.readSourceDraft("{oops")).toBeNull();
  });
  it("imports the whole repository when a source has no rules, using the source's types and models", () => {
    const repo = "https://huggingface.co/ostris/krea-studio-pack";
    const whole = a.validateSource({ name: "Pack", repo, types: ["LoRAs"], models: ["Krea 3"] });
    expect(whole.assets).toEqual([]);
    expect(a.sourceRules(whole)).toEqual([{ path: "all", types: ["LoRAs"], models: ["Krea 3"] }]);
    const built = a.buildCatalog([whole], a.syncSources([whole], {}).cache, []);
    expect(built.assets.map((x) => x.file).sort()).toEqual([
      "dress_tryon.json",
      "krea_2_upscaler.safetensors",
      "red_dress.safetensors",
      "summer_dress.safetensors",
    ]);
    expect(built.assets.every((x) => x.model === "krea3")).toBe(true);
  });
  it("imports only the rules' folders and files once a source has rules, and lets a rule override the source", () => {
    const repo = "https://huggingface.co/ostris/krea-studio-pack";
    const ruled: a.Source = {
      name: "Pack",
      repo,
      types: ["LoRAs"],
      models: ["Krea 3"],
      assets: [{ path: "loras/dress" }, { path: "workflow/dress", models: ["Krea 2"] }],
    };
    expect(a.sourceRules(ruled)).toEqual([
      { path: "loras/dress", types: ["LoRAs"], models: ["Krea 3"] },
      { path: "workflow/dress", types: ["LoRAs"], models: ["Krea 2"] },
    ]);
    const built = a.buildCatalog([ruled], a.syncSources([ruled], {}).cache, []);
    expect(built.assets.map((x) => [x.file, x.model]).sort()).toEqual([
      ["dress_tryon.json", "krea2"],
      ["red_dress.safetensors", "krea3"],
      ["summer_dress.safetensors", "krea3"],
    ]);
    expect(() => a.validateSource({ name: "x", repo, types: ["Shoes"] })).toThrow("Shoes");
  });
  it("suggests a name and folders from the repository and applies the first matching rule", () => {
    expect(a.sourceNameFromRepo("https://huggingface.co/ostris/krea-studio-pack")).toBe(
      "Krea Studio Pack",
    );
    const repo = a.remoteRepos["https://huggingface.co/ostris/krea-studio-pack"]!;
    expect(a.repoFolders(repo.files)).toEqual([
      "extras",
      "loras",
      "loras/dress",
      "workflow",
      "workflow/dress",
    ]);
    expect(a.ruleFor(userSource.assets, "loras/dress/red_dress.safetensors")).toBe(0);
    expect(a.ruleFor(userSource.assets, "extras/notes.txt")).toBe(2);
  });
});
