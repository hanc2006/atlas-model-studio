import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import type * as atlas from "@/lib/atlas";
import { applyProbeResult, useAtlasStore } from "@/lib/atlas-store";
import { installComfyUiFn, probeServerFn } from "@/functions/ssh.functions";
import type { ProbeResult } from "@/server/schemas";
import { Badge, Btn, Modal } from "../shared";
import { ProgressBody } from "./progress-body";

type Props = {
  close: () => void;
  pods: atlas.Pod[];
  podId: string;
  settings: atlas.Settings;
  notice: (s: string) => void;
};

export function SetupDialog({ close, pods, podId, settings, notice }: Props) {
  const store = useAtlasStore();
  const activePod = pods.find((x) => x.id === podId) ?? pods[0];
  const [step, setStep] = useState(1);
  const [checking, setChecking] = useState(false);
  const [probeData, setProbeData] = useState<ProbeResult | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [logs, setLogs] = useState<string[]>([]);
  const [stageInfo, setStageInfo] = useState({ label: "Queued", detail: "" });
  const abortRef = useRef<AbortController | null>(null);

  const runProbe = async () => {
    if (!activePod?.host) {
      setError("No remote GPU server selected. Connect a server first.");
      return;
    }
    setChecking(true);
    setError("");
    try {
      const res = await probeServerFn({
        data: {
          sshHost: activePod.host,
          sshPort: Number(activePod.port) || 22,
          sshUser: activePod.user || "root",
          sshKeyPath: activePod.key || undefined,
          remoteBaseDir: activePod.base || "/workspace",
          comfyPort: Number(settings.port) || 8188,
        },
      });
      setProbeData(res);
      if (activePod.id) {
        applyProbeResult(store, activePod.id, res);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "SSH environment probe failed.");
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (step === 1) void runProbe();
    return () => abortRef.current?.abort();
  }, []);

  const startInstall = async () => {
    if (!activePod?.host) return;
    setStep(3);
    setRunning(true);
    setProgress(0);
    setDone(false);
    setError("");
    setLogs([]);
    setStageInfo({ label: "Connecting", detail: `Connecting to ${activePod.host}...` });

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const stream = await installComfyUiFn({
        data: {
          sshHost: activePod.host,
          sshPort: Number(activePod.port) || 22,
          sshUser: activePod.user || "root",
          sshKeyPath: activePod.key || undefined,
          remoteBaseDir: activePod.base || "/workspace",
          comfyPort: Number(settings.port) || 8188,
          action: probeData?.comfyInstalled ? "update" : "install",
          pythonBin: "python3.12",
          pytorchCudaIndex: "https://pytorch.org",
          sageAttention: true,
          xformers: false,
          flashAttn: false,
          allowAttentionSourceBuild: false,
          jamepengLlamaCpp: true,
          customNodes: true,
          bootstrapModels: false,
          hfToken: settings.hf || undefined,
        },
        signal: controller.signal,
      });

      for await (const event of stream) {
        if (event.type === "progress") {
          setProgress(event.pct);
          setStageInfo({ label: event.stageLabel, detail: event.stageDetail });
        } else if (event.type === "log") {
          setLogs((prev) => [...prev.slice(-499), event.line]);
        } else if (event.type === "done") {
          if (event.success) {
            setProgress(100);
            setDone(true);
          } else {
            setError(event.error || "Installation failed.");
          }
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        setError(e instanceof Error ? e.message : "SSH stream error.");
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  };

  return (
    <Modal
      title="Update / re-run ComfyUI setup"
      eyebrow="COMFYUI REMOTE SETUP"
      description="Inspect remote hardware and stream setup_comfyui.py live over SSH."
      wide
      close={() => {
        abortRef.current?.abort();
        close();
      }}
    >
      <div className="wizard-steps">
        {["Check environment", "Review summary", "Install & live log"].map((x, i) => (
          <span key={x} className={step === i + 1 ? "active" : step > i + 1 ? "complete" : ""}>
            <b>{step > i + 1 ? <Check size={12} /> : i + 1}</b>
            {x}
          </span>
        ))}
      </div>

      <div className="modal-body">
        <Badge tone="success">LIVE SSH · {activePod?.name ?? "NO SERVER"}</Badge>

        {step === 1 && (
          <>
            <div className="panel-footer">
              <p className="muted">
                Verify hardware, Python runtime, and disk space before installing.
              </p>
              <Btn disabled={checking} onClick={() => void runProbe()}>
                {checking ? "Checking…" : "Re-check"}
              </Btn>
            </div>
            <div className="checks-grid">
              {[
                ["Host & OS", probeData ? `${probeData.host} · ${probeData.os}` : "Probing…"],
                ["GPU & driver", probeData ? `${probeData.gpuName} ${probeData.gpuVram}` : "—"],
                ["CUDA environment", probeData?.cudaVersion ? `CUDA ${probeData.cudaVersion}` : "—"],
                ["PyTorch runtime", probeData?.pytorchVersion || "Configured in setup"],
                ["Python runtime", probeData?.pythonVersion || "—"],
                [
                  "Disk space",
                  probeData
                    ? `${probeData.diskFree} free of ${probeData.diskTotal} (${probeData.diskPct})`
                    : "—",
                ],
                [
                  "ComfyUI status",
                  probeData
                    ? probeData.comfyInstalled
                      ? `Installed at ${probeData.comfyPath}`
                      : `Not installed (will install to ${probeData.comfyPath})`
                    : "—",
                ],
              ].map(([title, value]) => (
                <article key={title}>
                  <div className="card-label">
                    <span>{title}</span>
                    <span className="dot" />
                  </div>
                  <strong>{value}</strong>
                </article>
              ))}
            </div>
          </>
        )}

        {step === 2 && (
          <div className="form-stack summary-setup">
            <h3>
              {probeData?.comfyInstalled
                ? "Ready to update ComfyUI."
                : "Ready to install ComfyUI."}
            </h3>
            <p className="muted">
              Target server:{" "}
              <strong>
                {activePod?.user}@{activePod?.host}:{activePod?.port}
              </strong>
            </p>
            {[
              probeData?.comfyInstalled
                ? "Pull latest ComfyUI changes and update Python dependencies"
                : "Clone ComfyUI and create isolated .venv with PyTorch",
              "Configure SageAttention and JamePeng llama-cpp-python",
              "Clone and install configured custom nodes",
              `Target ComfyUI port ${settings.port}`,
            ].map((x) => (
              <div className="summary-row" key={x}>
                <Check size={17} />
                {x}
              </div>
            ))}
          </div>
        )}

        {step === 3 && (
          <ProgressBody
            title={stageInfo.label}
            subtitle={stageInfo.detail}
            progress={progress}
            done={done}
            logs={logs}
            commandLabel={`$ ssh ${activePod?.user}@${activePod?.host} python3 -u setup_comfyui.py`}
          />
        )}

        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
      </div>

      <div className="modal-footer">
        {step > 1 && !running && (
          <Btn
            onClick={() => {
              setStep(step - 1);
              setProgress(0);
              setDone(false);
              setError("");
            }}
          >
            Back
          </Btn>
        )}
        <span className="spacer" />
        {step === 1 ? (
          <Btn tone="primary" disabled={checking || !probeData} onClick={() => setStep(2)}>
            Continue to summary
            <ArrowRight size={15} />
          </Btn>
        ) : step === 2 ? (
          <Btn tone="primary" onClick={() => void startInstall()}>
            Start installation
            <ArrowRight size={15} />
          </Btn>
        ) : done ? (
          <Btn
            tone="primary"
            onClick={() => {
              notice("ComfyUI setup complete.");
              close();
            }}
          >
            Done
            <Check size={14} />
          </Btn>
        ) : (
          <Btn
            onClick={() => {
              abortRef.current?.abort();
              setRunning(false);
              notice("Setup cancelled.");
            }}
          >
            Cancel installation
          </Btn>
        )}
      </div>
    </Modal>
  );
}
