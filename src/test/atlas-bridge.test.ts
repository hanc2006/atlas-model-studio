import { describe, expect, it } from "vitest";
import { bridgeAddress, createSseDecoder, decodeProgress, installConfig, defaultInstallOptions, installSchema } from "@/lib/atlas-bridge";
import { createAtlasStore } from "@/lib/atlas-store";
import { pods, settings } from "@/lib/atlas";
describe("local bridge rules", () => {
  it("sends pairing credentials only to a local address", () => {
    expect(bridgeAddress("http://127.0.0.1:8787")).toBe("http://127.0.0.1:8787");
    for (const url of ["https://evil.example", "http://user:pass@localhost", "http://localhost/api", "http://127.0.0.1/?token=bad"]) expect(() => bridgeAddress(url)).toThrow();
  });
  it("maps the selected pod and component choices without browser tokens", () => {
    const cfg = installConfig(pods[0]!, settings, { ...defaultInstallOptions, bootstrapModels: true, hfModelsText: "a/b|x.safetensors|loras\n", customNodesText: "https://github.com/a/b\n" });
    expect(cfg.sshHost).toBe(pods[0]!.host); expect(cfg.remoteBaseDir).toBe(pods[0]!.base); expect(cfg.hfModelsList).toEqual(["a/b|x.safetensors|loras"]); expect(cfg.customNodesList).toEqual(["https://github.com/a/b"]); expect(cfg).not.toHaveProperty("tokens");
    expect(installConfig(pods[0]!, settings, { ...defaultInstallOptions, bootstrapModels: false, hfModelsText: "a/b|x|loras" }).hfModelsList).toEqual([]);
  });
  it("does not accept fake stages or completion without a terminal status", () => {
    expect(decodeProgress('@@PROGRESS:{"pct":32,"stage":2,"total":4,"label":"Attention","detail":"Building"}')?.stage).toBe(2);
    expect(decodeProgress('@@PROGRESS:{"pct":100,"stage":9,"total":4,"label":"Done","detail":""}')).toBeNull();
    expect(installSchema.safeParse({ id: "a", status: "made-up", pct: 100 }).success).toBe(false);
  });
  it("keeps split SSE frames and multiple events intact", () => {
    const frames: unknown[] = []; const decode = createSseDecoder((event, data) => frames.push({ event, data }));
    decode('event: status\ndata: {"pct":'); expect(frames).toEqual([]); decode('32}\n\nevent: status\ndata: {"pct":100}\n\n');
    expect(frames).toEqual([{ event: "status", data: { pct: 32 } }, { event: "status", data: { pct: 100 } }]);
  });
  it("closing Setup does not cancel the remote job and state is isolated", () => {
    const store = createAtlasStore(), other = createAtlasStore(); const snapshot = installSchema.parse({ id: "a", status: "running", pct: 32, stageIndex: 2, stageTotal: 4, stageLabel: "Attention", stageDetail: "Building", logs: [], error: "", warnings: [] });
    store.setState({ liveInstall: { podId: "pod4", snapshot }, dialog: "setup" }); store.setState({ dialog: null });
    expect(store.getState().liveInstall?.snapshot.status).toBe("running"); expect(other.getState().liveInstall).toBeNull();
  });
});
