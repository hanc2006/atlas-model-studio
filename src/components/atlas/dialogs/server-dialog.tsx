import { useState, type Dispatch, type SetStateAction } from "react";
import { Plus } from "lucide-react";
import * as atlas from "@/lib/atlas";
import { useAtlasDialogState, useAtlasState } from "@/lib/atlas-store";
import { probeServerFn } from "@/functions/ssh.functions";
import { Badge, Btn, Field, Modal } from "../shared";

type Props = {
  close: () => void;
  pods: atlas.Pod[];
  setPods: Dispatch<SetStateAction<atlas.Pod[]>>;
  setPodId: Dispatch<SetStateAction<string>>;
  settings: atlas.Settings;
  notice: (s: string) => void;
};

export function ServerDialog({ close, pods, setPods, setPodId, settings, notice }: Props) {
  const [pod, setPod] = useAtlasDialogState("pod");
  const [ssh, setSsh] = useAtlasDialogState("ssh");
  const [, setProbes] = useAtlasState("probes");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");

  const handleSaveAndVerify = async () => {
    if (
      !/^[\w.:-]+$/.test(pod.host) ||
      !pod.user.trim() ||
      !pod.base.startsWith("/") ||
      !/^\d+$/.test(pod.port) ||
      +pod.port < 1 ||
      +pod.port > 65535
    ) {
      setError("Enter a valid host, user, absolute directory, and port (1–65535).");
      return;
    }

    setChecking(true);
    setError("");

    try {
      const probe = await probeServerFn({
        data: {
          sshHost: pod.host.trim(),
          sshPort: Number(pod.port) || 22,
          sshUser: pod.user.trim(),
          sshKeyPath: pod.key?.trim() || undefined,
          remoteBaseDir: pod.base.trim(),
          comfyPort: Number(settings.port) || 8188,
        },
      });

      const next: atlas.Pod = {
        ...pod,
        id: pod.id || crypto.randomUUID(),
        name: pod.name.trim() || probe.host || `Pod ${pods.length + 1}`,
      };

      setPods((prev) =>
        prev.some((x) => x.id === next.id)
          ? prev.map((x) => (x.id === next.id ? next : x))
          : [...prev, next],
      );
      setProbes((prev) => ({ ...prev, [next.id]: probe }));
      setPodId(next.id);
      notice(`Connected to ${probe.host} (${probe.gpuName}).`);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "SSH connection failed.");
    } finally {
      setChecking(false);
    }
  };

  return (
    <Modal title="Connect remote GPU server" eyebrow="REMOTE SSH SERVER" close={close}>
      <div className="modal-body form-stack">
        <div className="card-label">
          <span>SAVED SERVERS</span>
          <Btn
            tone="ghost"
            onClick={() => {
              setError("");
              setPod({
                id: "",
                name: "",
                host: "",
                port: "22",
                user: "root",
                key: "",
                base: "/workspace",
              });
            }}
          >
            <Plus size={13} />
            New pod
          </Btn>
        </div>
        <div className="segments pod-tabs">
          {pods.map((x) => (
            <button
              className={pod.id === x.id ? "active" : ""}
              key={x.id}
              onClick={() => {
                setError("");
                setPod(x);
              }}
            >
              <span className="dot" />
              {x.name}
            </button>
          ))}
        </div>
        <Field label="Pod name (optional)">
          <input
            value={pod.name}
            placeholder="e.g. RunPod A40"
            onChange={(e) => setPod({ ...pod, name: e.target.value })}
          />
        </Field>
        <section className="form-panel">
          <Field label="Quick-paste SSH command">
            <input
              className="code-editor"
              value={ssh}
              placeholder="ssh root@example.com -p 22123 -i ~/.ssh/id_ed25519"
              onChange={(e) => {
                setSsh(e.target.value);
                setPod({ ...pod, ...atlas.parseSSH(e.target.value) });
              }}
            />
          </Field>
        </section>
        <div className="form-grid">
          {(
            [
              ["SSH host / IP", "host"],
              ["Port", "port"],
              ["SSH user", "user"],
              ["SSH key path (optional)", "key"],
            ] as const
          ).map(([label, k]) => (
            <Field label={label} key={k}>
              <input value={pod[k]} onChange={(e) => setPod({ ...pod, [k]: e.target.value })} />
            </Field>
          ))}
        </div>
        <Field label="Remote base directory">
          <input value={pod.base} onChange={(e) => setPod({ ...pod, base: e.target.value })} />
        </Field>
        <Badge tone="success">DIRECT NODE-SSH CONNECTION</Badge>
        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
      </div>
      <div className="modal-footer">
        <Btn onClick={close} disabled={checking}>
          Cancel
        </Btn>
        <Btn tone="primary" disabled={checking} onClick={() => void handleSaveAndVerify()}>
          {checking ? "Checking SSH…" : "Save & check server"}
        </Btn>
      </div>
    </Modal>
  );
}
