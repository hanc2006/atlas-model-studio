import { z } from "zod";
import type { Pod, Settings } from "./atlas";

export type BridgeConnection = { address: string; token: string; status: "idle" | "checking" | "connected" | "error"; error: string };
export const initialBridge: BridgeConnection = { address: "http://127.0.0.1:8787", token: "", status: "idle", error: "" };
const str = z.string();
export const probeSchema = z.object({
  ok: z.literal(true), host: str, os: str, pythonVersion: str, gpuName: str, gpuVram: str, cudaDriver: str, cudaVersion: str,
  cpuCount: z.number().nonnegative(), processor: str, memoryGb: z.number().nonnegative(), diskFreeGb: z.number().nonnegative(),
  diskUsedGb: z.number().nonnegative(), diskTotalGb: z.number().positive(), comfyInstalled: z.boolean(), comfyRunning: z.boolean(),
  comfyPort: z.number().int().min(1).max(65535), comfyPath: str, comfyVersion: str, customNodesCount: z.number().nonnegative(), remoteModelsCount: z.number().nonnegative(),
});
export type RemoteProbe = z.infer<typeof probeSchema>;
export const installSchema = z.object({
  id: str, status: z.enum(["queued", "running", "completed", "failed", "cancelled"]), pct: z.number().min(0).max(100),
  stageIndex: z.number().int().min(0).max(4), stageTotal: z.literal(4), stageLabel: str, stageDetail: str,
  logs: z.array(str).max(2000), error: str, warnings: z.array(str),
});
export type InstallSnapshot = z.infer<typeof installSchema>;
export type InstallOptions = { action: "install" | "update"; sageAttention: boolean; xformers: boolean; flashAttn: boolean; allowAttentionSourceBuild: boolean; jamepengLlamaCpp: boolean; customNodes: boolean; bootstrapModels: boolean; pythonBin: string; pytorchCudaIndex: string; comfyArgs: string; customNodesText: string; hfModelsText: string };
export const defaultInstallOptions: InstallOptions = { action: "install", sageAttention: true, xformers: false, flashAttn: false, allowAttentionSourceBuild: false, jamepengLlamaCpp: false, customNodes: true, bootstrapModels: false, pythonBin: "python3.12", pytorchCudaIndex: "https://download.pytorch.org/whl/cu132", comfyArgs: "", customNodesText: "", hfModelsText: "" };
export function bridgeAddress(input: string) {
  const url = new URL(input);
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || url.username || url.password || url.search || url.hash || url.pathname !== "/") throw Error("Use a local bridge address, such as http://127.0.0.1:8787.");
  return url.origin;
}
export function serverConfig(pod: Pod, settings: Settings) {
  return { sshHost: pod.host, sshPort: Number(pod.port), sshUser: pod.user, sshKeyPath: pod.key, remoteBaseDir: pod.base, comfyPort: Number(settings.port) };
}
export function installConfig(pod: Pod, settings: Settings, options: InstallOptions) {
  const lines = (text: string) => text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  return { ...serverConfig(pod, settings), ...options, customNodesList: lines(options.customNodesText), hfModelsList: options.bootstrapModels ? lines(options.hfModelsText) : [] };
}
export function decodeProgress(line: string) {
  if (!line.startsWith("@@PROGRESS:")) return null;
  try { return z.object({ pct: z.number().min(0).max(100), stage: z.number().int().min(1).max(4), total: z.literal(4), label: str, detail: str }).parse(JSON.parse(line.slice(11))); } catch { return null; }
}
/** Incremental SSE parser: preserves split UTF-8 and JSON frames across network chunks. */
export function createSseDecoder(onFrame: (event: string, data: unknown) => void) {
  let pending = "";
  return (text: string) => {
    pending += text.replace(/\r\n/g, "\n");
    let end: number;
    while ((end = pending.indexOf("\n\n")) >= 0) {
      const frame = pending.slice(0, end); pending = pending.slice(end + 2);
      const lines = frame.split("\n"), event = lines.find(l => l.startsWith("event:"))?.slice(6).trim() ?? "message";
      const data = lines.filter(l => l.startsWith("data:")).map(l => l.slice(5).trimStart()).join("\n");
      if (data) onFrame(event, JSON.parse(data));
    }
    if (pending.length > 4_000_000) throw Error("Bridge response is too large.");
  };
}
export async function bridgeRequest(connection: BridgeConnection, path: string, body?: unknown, signal?: AbortSignal) {
  const response = await fetch(bridgeAddress(connection.address) + path, {
    method: body === undefined ? "GET" : "POST", headers: { Authorization: `Bearer ${connection.token}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: signal ?? AbortSignal.timeout(100_000),
  });
  if (!response.ok) { const data = await response.json().catch(() => ({})) as { error?: string }; throw Error(data.error ?? `Bridge request failed (${response.status}).`); }
  return response;
}
export async function readInstallStream(connection: BridgeConnection, id: string, signal: AbortSignal, onSnapshot: (snapshot: InstallSnapshot) => void) {
  const response = await bridgeRequest(connection, `/api/comfyui/jobs/${encodeURIComponent(id)}/stream`, undefined, signal);
  const reader = response.body?.getReader(); if (!reader) throw Error("Bridge returned no live log.");
  const utf8 = new TextDecoder(); let terminal = false;
  const consume = createSseDecoder((event, value) => {
    if (event === "connection-error") throw Error(z.object({ error: str }).parse(value).error);
    if (event === "status" || event === "init") { const snapshot = installSchema.parse(value); terminal = !["running", "queued"].includes(snapshot.status); onSnapshot(snapshot); }
  });
  try { while (true) { const chunk = await reader.read(); if (chunk.done) break; consume(utf8.decode(chunk.value, { stream: true })); } consume(utf8.decode()); }
  finally { await reader.cancel().catch(() => {}); }
  if (!terminal && !signal.aborted) throw Error("Live log disconnected. Reconnect to check the remote install; it has not been cancelled.");
}
