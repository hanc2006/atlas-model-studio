import { useEffect, useState } from "react";
import { Check, Copy, RefreshCw, Terminal } from "lucide-react";
import { useAtlasState, useAtlasStore, type AtlasStore } from "@/lib/atlas-store";
import { bridgeAddress, bridgeRequest, installConfig, installSchema, probeSchema, readInstallStream, serverConfig, type RemoteProbe } from "@/lib/atlas-bridge";
import type { Pod, Settings } from "@/lib/atlas";
import { Badge, Btn, Field, Modal } from "./shared";

const message = (e: unknown) => e instanceof Error ? e.message : "The bridge could not be reached.";
export async function probeBridge(store: AtlasStore, pod: Pod, settings: Settings) {
  const connection = store.getState().bridge;
  const probe = probeSchema.parse(await (await bridgeRequest(connection, "/api/comfyui/probe", serverConfig(pod, settings))).json());
  if (store.getState().bridge.token === connection.token && store.getState().bridge.address === connection.address) store.setState(s => ({ probes: { ...s.probes, [pod.id]: probe } }));
  return probe;
}
export function BridgeSettings() {
  const [bridge, setBridge] = useAtlasState("bridge");
  const [copied, setCopied] = useState(false);
  const connect = async () => {
    try {
      bridgeAddress(bridge.address); if (!bridge.token.trim()) throw Error("Paste the pairing code printed by the bridge.");
      setBridge({ ...bridge, status: "checking", error: "" });
      const response = await bridgeRequest(bridge, "/api/health"); const data = await response.json() as { ok?: boolean; name?: string };
      if (data.ok !== true || data.name !== "Atlas Bridge") throw Error("That address is not an Atlas Bridge.");
      setBridge({ ...bridge, status: "connected", error: "" });
    } catch (e) { setBridge({ ...bridge, status: "error", error: message(e) }); }
  };
  return <section className="form-panel form-stack">
    <div className="card-label"><span>LOCAL SSH BRIDGE</span><Badge tone={bridge.status === "connected" ? "success" : "neutral"}>{bridge.status === "connected" ? "CONNECTED" : "NOT CONNECTED"}</Badge></div>
    <p className="muted">Run the bridge on your computer. It uploads the installer over SSH; your SSH keys stay there.</p>
    <div className="bridge-command"><code>node bridge/atlas-bridge.mjs</code><Btn tone="ghost" aria-label="Copy bridge start command" onClick={async () => { try { await navigator.clipboard.writeText("node bridge/atlas-bridge.mjs"); setCopied(true); } catch { setCopied(false); } }}>{copied ? <Check size={14}/> : <Copy size={14}/>}</Btn></div>
    <Field label="Bridge address"><input value={bridge.address} disabled={bridge.status === "checking"} onChange={e => setBridge({ ...bridge, address: e.target.value, status: "idle", error: "" })}/></Field>
    <Field label="Bridge pairing code"><input type="password" autoComplete="off" value={bridge.token} disabled={bridge.status === "checking"} onChange={e => setBridge({ ...bridge, token: e.target.value, status: "idle", error: "" })}/></Field>
    <p className="muted">The code is used only for this local connection and kept in memory for this session. If your browser asks, allow local-network access. Add this page's exact address to ATLAS_ALLOWED_ORIGINS on the bridge.</p>
    {bridge.error && <p className="error-text" role="alert">{bridge.error} Check the bridge is running, the pairing code, and browser local-network permission. Try Atlas in its own tab if the preview blocks it.</p>}
    <div className="bridge-buttons"><Btn tone="primary" disabled={bridge.status === "checking"} onClick={() => void connect()}>{bridge.status === "checking" ? "Connecting…" : "Connect bridge"}</Btn><Btn onClick={() => setBridge({ ...bridge, token: "", status: "idle", error: "" })}>Disconnect</Btn></div>
  </section>;
}
/** Lives in the workspace, not in the modal: closing Setup never cancels remote work. */
export function BridgeMonitor() {
  const store = useAtlasStore();
  const [bridge] = useAtlasState("bridge");
  const [install] = useAtlasState("liveInstall");
  const [revision] = useAtlasState("installStreamRevision");
  const id = install?.snapshot.id;
  const active = !!install && ["queued", "running"].includes(install.snapshot.status);
  useEffect(() => {
    if (!active || !id || bridge.status !== "connected") return;
    const abort = new AbortController();
    store.setState({ installStreamError: "" });
    void readInstallStream(bridge, id, abort.signal, snapshot => {
      if (store.getState().liveInstall?.snapshot.id !== id) return;
      store.setState(s => ({ liveInstall: s.liveInstall ? { ...s.liveInstall, snapshot } : null }));
      if (snapshot.status === "completed") {
        const state = store.getState(); const pod = state.pods.find(p => p.id === state.liveInstall?.podId);
        if (pod) void probeBridge(store, pod, state.settings).catch(() => {});
      }
    }).catch(e => { if (!abort.signal.aborted) store.setState({ installStreamError: message(e) }); });
    return () => abort.abort();
  }, [active, id, bridge.address, bridge.token, bridge.status, revision, store]);
  return null;
}
function ProbeInfo({ probe }: { probe: RemoteProbe }) {
  return <div className="checks-grid">{[
    ["Host & OS", `${probe.host} · ${probe.os}`], ["GPU & driver", `${probe.gpuName} ${probe.gpuVram} · ${probe.cudaDriver}`],
    ["Python runtime", probe.pythonVersion || "Not found"], ["Disk space", `${probe.diskFreeGb} GB free of ${probe.diskTotalGb} GB`],
    ["CPU & memory", `${probe.cpuCount} vCPU · ${probe.memoryGb} GB`], ["ComfyUI", probe.comfyInstalled ? `${probe.comfyVersion || "Installed"} · ${probe.comfyPath}` : "Not installed"],
  ].map(([label, value]) => <article key={label}><div className="card-label"><span>{label}</span></div><strong>{value}</strong></article>)}</div>;
}
export function LiveSetup({ close }: { close: () => void }) {
  const store = useAtlasStore(); const [bridge] = useAtlasState("bridge"); const [pods] = useAtlasState("pods"); const [podId] = useAtlasState("podId"); const [settings] = useAtlasState("settings");
  const [probes] = useAtlasState("probes"); const [options, setOptions] = useAtlasState("installOptions"); const [live] = useAtlasState("liveInstall"); const [streamError] = useAtlasState("installStreamError");
  const [step, setStep] = useState(() => { const state = store.getState(); return state.liveInstall?.podId === state.podId ? 3 : 1; }); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const pod = pods.find(p => p.id === podId); const probe = probes[podId]; const job = live?.podId === podId ? live.snapshot : null;
  const active = !!job && ["running", "queued"].includes(job.status);
  const checked = async () => { if (!pod) return; setBusy(true); setError(""); try { await probeBridge(store, pod, settings); } catch(e) { setError(message(e)); } finally { setBusy(false); } };
  const resume = async () => { if (!pod) return; setBusy(true); setError(""); try {
    const value = await (await bridgeRequest(bridge, "/api/comfyui/jobs/active", serverConfig(pod, settings))).json();
    if (!value) throw Error("No previous installation found for this server on this bridge.");
    const snapshot = installSchema.parse(value); store.setState({ liveInstall: { podId, snapshot }, installStreamError: "", installStreamRevision: store.getState().installStreamRevision + 1 }); setStep(3);
  } catch(e) { setError(message(e)); } finally { setBusy(false); } };
  const start = async () => { if (!pod || !probe) return; setBusy(true); setError(""); try {
    const snapshot = installSchema.parse(await (await bridgeRequest(bridge, "/api/comfyui/install", installConfig(pod, settings, options))).json());
    store.setState({ liveInstall: { podId, snapshot }, installStreamError: "" }); setStep(3);
  } catch(e) { setError(message(e)); } finally { setBusy(false); } };
  const cancel = async () => { if (!job) return; setBusy(true); setError(""); try {
    const snapshot = installSchema.parse(await (await bridgeRequest(bridge, `/api/comfyui/jobs/${job.id}/cancel`, {})).json());
    store.setState({ liveInstall: { podId, snapshot } });
  } catch(e) { setError(message(e)); } finally { setBusy(false); } };
  const showProgress = !!job && (step === 3 || active);
  return <Modal title="Install ComfyUI" eyebrow="LIVE SSH SETUP" description="Upload and run your installer over SSH, then start ComfyUI and verify its health." wide close={close}>
    <div className="wizard-steps">{["Check environment", "Review installation", "Install & live log"].map((label,i)=><span key={label} className={(showProgress ? 3 : step) === i+1 ? "active" : ""}><b>{i+1}</b>{label}</span>)}</div>
    <div className="modal-body form-stack">
      <div className="card-label"><span>{pod?.name || "No server selected"} · {pod?.host}</span><Badge tone="success">LIVE SSH</Badge></div>
      {error && <p role="alert" className="error-text">{error}</p>}
      {!showProgress && step === 1 && <>
        <p className="muted">Use your server's direct TCP SSH address. The bridge uses its local SSH key files. Installation can modify system packages and the CUDA linker, especially when connecting as root.</p>
        <div className="bridge-buttons"><Btn disabled={busy} onClick={() => void checked()}><RefreshCw size={14}/>{busy ? "Checking…" : "Test connection"}</Btn><Btn disabled={busy} onClick={() => void resume()}>Resume previous installation</Btn></div>
        {probe && <ProbeInfo probe={probe}/>}
        <p className="muted">Target: {pod?.base}/ComfyUI · Port {settings.port}</p>
      </>}
      {!showProgress && step === 2 && <>
        <div className="form-grid"><Field label="Setup action"><select value={options.action} onChange={e=>setOptions({...options,action:e.target.value === "update" ? "update" : "install"})}><option value="install">Install</option><option value="update">Update existing installation</option></select></Field><Field label="Python command"><input value={options.pythonBin} onChange={e=>setOptions({...options,pythonBin:e.target.value})}/></Field><Field label="PyTorch CUDA index"><input value={options.pytorchCudaIndex} onChange={e=>setOptions({...options,pytorchCudaIndex:e.target.value})}/></Field><Field label="ComfyUI arguments"><input value={options.comfyArgs} onChange={e=>setOptions({...options,comfyArgs:e.target.value})}/></Field></div>
        <div className="bridge-options">{([["sageAttention","SageAttention"],["xformers","xFormers"],["flashAttn","Flash-Attention"],["allowAttentionSourceBuild","Allow attention source builds"],["jamepengLlamaCpp","Vision GGUF / llama.cpp"],["customNodes","Custom nodes"],["bootstrapModels","Bootstrap models"]] as const).map(([key,label])=><label key={key}><input type="checkbox" checked={options[key]} onChange={e=>setOptions({...options,[key]:e.target.checked})}/>{label}</label>)}</div>
        {options.action === "update" && <p className="muted">The supplied installer skips attention and GGUF installation in update mode.</p>}
        {options.customNodes && <Field label="Custom node repositories (one GitHub URL per line)"><textarea rows={3} value={options.customNodesText} placeholder="Leave empty to use the installer's defaults" onChange={e=>setOptions({...options,customNodesText:e.target.value})}/></Field>}
        {options.bootstrapModels && <Field label="HF models (repo|file|folder, one per line)"><textarea rows={3} value={options.hfModelsText} onChange={e=>setOptions({...options,hfModelsText:e.target.value})}/></Field>}
        <div className="warning-banner">This is a real installation on {pod?.host}. Existing ComfyUI files and dependencies may be updated. Closing Atlas does not cancel it. Optional component failures are shown as warnings; success requires ComfyUI's health check.</div>
      </>}
      {showProgress && job && <>
        <div className="card-label"><span>{job.stageLabel || "Preparing installation"}</span><Badge tone={job.status === "completed" ? "success" : "neutral"}>{job.status.toUpperCase()}</Badge></div>
        <p className="muted">{job.stageDetail}</p><progress className="bridge-progress" value={job.pct} max={100}/><span>{job.pct}% · Stage {job.stageIndex}/4</span>
        {job.error && <p role="alert" className="error-text">{job.error}</p>}
        {streamError && <div role="alert" className="warning-banner">{streamError}<Btn onClick={()=>store.setState(s=>({installStreamRevision:s.installStreamRevision+1}))}>Reconnect live log</Btn></div>}
        {job.warnings.length > 0 && <div className="warning-banner"><strong>Optional component warnings</strong>{job.warnings.map((line,i)=><p key={i}>{line}</p>)}</div>}
        <pre className="bridge-log" aria-label="Live installation log">{job.logs.join("\n") || "Waiting for the remote installer…"}</pre>
        <p className="muted">{job.status === "completed" ? "ComfyUI passed its health check." : "The installer and log remain on your GPU server. Closing this window does not cancel installation."}</p>
      </>}
    </div>
    <div className="modal-footer"><Btn onClick={close}>{active ? "Close (keep running)" : "Close"}</Btn><span className="spacer"/>
      {!showProgress && step === 1 && <Btn tone="primary" disabled={!probe || busy} onClick={()=>setStep(2)}>Continue to summary</Btn>}
      {!showProgress && step === 2 && <><Btn disabled={busy} onClick={()=>setStep(1)}>Back</Btn><Btn tone="primary" disabled={busy} onClick={()=>void start()}>{busy ? "Uploading…" : "Install ComfyUI"}</Btn></>}
      {active && <Btn tone="danger" disabled={busy} onClick={()=>void cancel()}>Cancel installation</Btn>}
      {showProgress && !active && <Btn onClick={()=>{store.setState({liveInstall:null,installStreamError:""});setStep(1);}}>New installation</Btn>}
    </div>
  </Modal>;
}
