import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import * as demo from "@/lib/atlas";
import type { Job } from "@/lib/atlas-store";
import { downloadBundlesFn } from "@/functions/ssh.functions";
import type { DownloadBundle } from "@/server/schemas";
import { Btn, Modal } from "../shared";
import { ProgressBody } from "./progress-body";

type Props = {
  close: () => void;
  job: Job | null;
  pods: demo.Pod[];
  podId: string;
  settings: demo.Settings;
  complete: () => void;
  notice: (s: string) => void;
};

/**
 * Maps the UI `Job` files into validated `DownloadBundle[]` expected by `downloadBundlesFn`.
 * If your `Job` object already attaches `bundles?: DownloadBundle[]`, those are used directly.
 */
function buildBundlesFromJob(job: Job | null): DownloadBundle[] {
  if (!job) return [];
  const attached = (job as Job & { bundles?: DownloadBundle[] }).bundles;
  if (Array.isArray(attached) && attached.length > 0) {
    return attached;
  }

  return (job.files || []).map((file, idx) => {
    const cleanName = file.path.split("/").pop() || `asset-${idx + 1}`;
    const folderName = cleanName
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9._-]+/g, "_")
      .replace(/^[^a-zA-Z0-9]+/, "") || `bundle_${idx + 1}`;

    return {
      assetType: "MODEL",
      kind: "IMAGE",
      family: "General",
      name: cleanName,
      sourceRole: "BASE",
      provider: "hf",
      branch: "main",
      repoId: (file as { repoId?: string }).repoId || "unknown/repo",
      folderName,
      files: [file.path],
    };
  });
}

export function DownloadProgressDialog({
  close,
  job,
  pods,
  podId,
  settings,
  complete,
  notice,
}: Props) {
  const activePod = pods.find((x) => x.id === podId) ?? pods[0];
  const [progress, setProgress] = useState(0);
  const [detail, setDetail] = useState("Connecting to remote server…");
  const [logs, setLogs] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [fileStatuses, setFileStatuses] = useState<Record<string, string>>({});
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const bundles = buildBundlesFromJob(job);
    if (!job || bundles.length === 0) {
      setError("No valid asset bundles queued for download.");
      return;
    }
    if (!activePod?.host) {
      setError("No remote GPU server selected. Connect a server first.");
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;

    const run = async () => {
      setRunning(true);
      setDone(false);
      setProgress(0);
      setError("");
      setLogs([]);
      setFileStatuses({});

      try {
        const stream = await downloadBundlesFn({
          data: {
            sshHost: activePod.host,
            sshPort: Number(activePod.port) || 22,
            sshUser: activePod.user || "root",
            sshKeyPath: activePod.key || undefined,
            remoteBaseDir: activePod.base || "/workspace",
            comfyPort: Number(settings.port) || 8188,
            comfyPath: settings.path || `${activePod.base || "/workspace"}/ComfyUI`,
            hfToken: settings.hf || undefined,
            githubToken: settings.github || undefined,
            bundles,
          },
          signal: controller.signal,
        });

        for await (const event of stream) {
          if (event.type === "dl_progress") {
            if (typeof event.pct === "number") setProgress(event.pct);
            if (event.detail) setDetail(event.detail);

            if (
              typeof event.bundleIndex === "number" &&
              typeof event.fileIndex === "number" &&
              event.fileStatus
            ) {
              const filePath = bundles[event.bundleIndex]?.files[event.fileIndex];
              if (filePath) {
                setFileStatuses((prev) => ({ ...prev, [filePath]: event.fileStatus! }));
              }
            }
          } else if (event.type === "log") {
            setLogs((prev) => [...prev.slice(-499), event.line]);
          } else if (event.type === "done") {
            if (event.success) {
              setProgress(100);
              setDone(true);
              setDetail("All assets downloaded to remote ComfyUI.");
              complete();
            } else {
              setError(event.error || "Remote download failed.");
            }
          }
        }
      } catch (e) {
        if ((e as Error).name !== "AbortError") {
          setError(e instanceof Error ? e.message : "SSH download stream error.");
        }
      } finally {
        setRunning(false);
        abortRef.current = null;
      }
    };

    void run();

    return () => {
      controller.abort();
    };
  }, [job?.id]);

  const handleCancel = () => {
    abortRef.current?.abort();
    setRunning(false);
    close();
    notice("Remote download cancelled.");
  };

  return (
    <Modal
      title={job?.title ?? "Deploy model"}
      eyebrow={`REMOTE DOWNLOAD · ${activePod?.name ?? "SSH"}`}
      wide
      close={running ? handleCancel : close}
    >
      <div className="modal-body">
        <ProgressBody
          title={job?.title ?? "Deploying assets"}
          subtitle={detail}
          progress={progress}
          done={done}
          logs={logs}
          files={job?.files ?? []}
          fileStatuses={fileStatuses}
          commandLabel={`$ ssh ${activePod?.user ?? "root"}@${activePod?.host ?? "remote"} python3 -u remote_download.py`}
        />
        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
      </div>

      <div className="modal-footer">
        {done || error ? (
          <Btn tone="primary" onClick={close}>
            Back to workspace
            <Check size={14} />
          </Btn>
        ) : (
          <Btn tone="danger" onClick={handleCancel}>
            Cancel download
          </Btn>
        )}
      </div>
    </Modal>
  );
}
