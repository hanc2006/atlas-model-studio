import { describe, it, expect } from "vitest";
import * as a from "@/lib/atlas";
import { createAtlasStore } from "@/lib/atlas-store";
const backup: a.Backup = {
  pods: a.pods,
  catalogs: a.settings.sources,
  stacks: a.settings.stacks,
  recipes: a.recipes,
  paths: { path: a.settings.path, port: a.settings.port, script: a.settings.script },
  tokens: { hf: "demo-hf", github: "demo-gh" },
};
describe("Atlas demo rules", () => {
  it("keeps model versions separate", () => {
    expect(a.filterAssets(a.assets, "qwen21", "All assets", "All", "")).toHaveLength(9);
    expect(a.filterAssets(a.assets, "qwen2511", "All assets", "Installed", "")).toHaveLength(0);
  });
  it("combines category, status, and case-insensitive search", () => {
    expect(
      a.filterAssets(a.assets, "qwen21", "LoRAs", "Available", "FILM").map((x) => x.name),
    ).toEqual(["Film Photography"]);
  });
  it("toggles individual selection without duplicates", () => {
    expect(a.toggleSelection(["a"], "a")).toEqual([]);
    expect(a.toggleSelection(["a"], "b")).toEqual(["a", "b"]);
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
  it("isolates Zustand workspace instances and starts with demo defaults", () => {
    const first = createAtlasStore();
    const second = createAtlasStore();
    first.setState({ podId: "pod1", selected: ["qwen21-0"], logs: [] });
    expect(second.getState().podId).toBe("pod4");
    expect(second.getState().selected).toEqual([]);
    expect(second.getState().logs).toHaveLength(6);
    expect(first.getState().ui.exportSelected).not.toContain("tokens");
  });
});
