import { useState, type Dispatch, type SetStateAction } from "react";
import { ArrowUpRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import * as atlas from "@/lib/atlas";
import { useAtlasDialogState, type DialogKind } from "@/lib/atlas-store";
import { testGithubTokenFn, testHfTokenFn } from "@/functions/hub.functions";
import { getCivitaiAuthStatus } from "@/lib/online-search.functions";
import { Badge, Btn, Field, Modal } from "../shared";
import { CatalogSummary } from "./catalog-summary";

type Props = {
  close: () => void;
  setDialog: Dispatch<SetStateAction<DialogKind>>;
  pods: atlas.Pod[];
  podId: string;
  settings: atlas.Settings;
  setSettings: Dispatch<SetStateAction<atlas.Settings>>;
  backup: atlas.Backup;
  applyBackup: (d: atlas.Backup) => void;
  notice: (s: string) => void;
};

function CivitaiAuthentication({ notice }: { notice: (message: string) => void }) {
  const getStatus = useServerFn(getCivitaiAuthStatus);
  const status = useQuery({
    queryKey: ["civitai-auth-status"],
    queryFn: () => getStatus(),
    staleTime: 30_000,
    retry: false,
  });
  const connected = status.data?.connected === true;
  const configured = status.data?.configured === true;
  const label = status.isPending
    ? "CHECKING"
    : connected
      ? "CONNECTED"
      : configured
        ? "CHECK FAILED"
        : "NOT SET";

  const verify = async () => {
    const { data } = await status.refetch();
    notice(
      data?.connected
        ? `Civitai connected${data.username ? ` as ${data.username}` : ""}.`
        : (data?.error ?? "Civitai connection status is unavailable."),
    );
  };

  return (
    <section className="form-panel">
      <div className="card-label">
        <span>CIVITAI TOKEN</span>
        <Badge tone={connected ? "success" : configured ? "warning" : "neutral"}>{label}</Badge>
      </div>
      <p className="muted">
        One shared token for authenticated online searches and higher API request limits.
      </p>
      <div className="civitai-token-row">
        <div className="civitai-token-state" aria-live="polite">
          <strong>
            {connected
              ? `Connected${status.data?.username ? ` as ${status.data.username}` : ""}`
              : configured
                ? "Token needs attention"
                : "No shared token connected"}
          </strong>
          <small>
            {status.data?.error ||
              (status.isError
                ? "Connection status is unavailable. Try verification again."
                : "The token stays on the server and is never sent to the browser.")}
          </small>
        </div>
        <Btn disabled={status.isFetching} onClick={() => void verify()}>
          {status.isFetching ? "Verifying…" : "Verify token"}
        </Btn>
        <a
          className="atlas-btn"
          href="https://civitai.red"
          target="_blank"
          rel="noreferrer"
        >
          civitai.red
          <ArrowUpRight size={13} />
        </a>
      </div>
    </section>
  );
}

export function SettingsDialog({
  close,
  setDialog,
  pods,
  podId,
  settings,
  setSettings,
  backup,
  applyBackup,
  notice,
}: Props) {
  const [tab, setTab] = useAtlasDialogState("tab");
  const [draft, setDraft] = useAtlasDialogState("draft");
  const [verified, setVerified] = useAtlasDialogState("verified");
  const [error, setError] = useAtlasDialogState("error");
  const [verifyingKey, setVerifyingKey] = useState<"hf" | "github" | null>(null);

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = atlas.partialImport(backup, JSON.parse(await file.text()));
      applyBackup(data);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to read this file.");
    }
  };

  const handleVerifyToken = async (kind: "hf" | "github") => {
    setVerifyingKey(kind);
    setError("");
    try {
      if (kind === "hf") {
        const res = await testHfTokenFn({ data: { hfToken: draft.hf || undefined } });
        if (!res.valid) {
          setError(res.error);
          setVerified((prev) => prev.filter((x) => x !== "hf"));
        } else {
          setVerified((prev) => [...new Set([...prev, "hf"])]);
          notice(`Hugging Face verified as ${res.name}.`);
        }
      } else {
        const res = await testGithubTokenFn({ data: { githubToken: draft.github || undefined } });
        if (!res.valid) {
          setError(res.error);
          setVerified((prev) => prev.filter((x) => x !== "github"));
        } else {
          setVerified((prev) => [...new Set([...prev, "github"])]);
          notice(`GitHub verified as ${res.name}${res.rateLimit ? ` (${res.rateLimit})` : ""}.`);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Token verification failed.");
    } finally {
      setVerifyingKey(null);
    }
  };

  return (
    <Modal
      title="Application configuration"
      eyebrow="CONFIGURATION"
      wide
      close={close}
      description="Manage installation paths, catalog sources, and authentication tokens."
    >
      <div className="modal-tabs">
        <div className="segments">
          {["Installation", "Catalog", "Authentication"].map((x) => (
            <button
              className={tab === x ? "active" : ""}
              key={x}
              onClick={() => {
                setTab(x);
                setError("");
              }}
            >
              {x}
            </button>
          ))}
        </div>
        <Badge tone="success">LOCAL STORAGE + SSH</Badge>
      </div>

      <div className="modal-body form-stack">
        {tab === "Installation" && (
          <>
            <section className="form-panel">
              <div className="eyebrow">PATHS & PORTS</div>
              <div className="form-grid three">
                {(
                  [
                    ["Remote ComfyUI path", "path"],
                    ["ComfyUI port", "port"],
                    ["Setup script", "script"],
                  ] as const
                ).map(([label, k]) => (
                  <Field key={k} label={label}>
                    <input
                      value={draft[k]}
                      onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
                    />
                  </Field>
                ))}
              </div>
              <div className="panel-footer">
                <span>Stored in browser localStorage.</span>
                <label className="atlas-btn file-btn">
                  Import JSON
                  <input
                    aria-label="Import JSON"
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => {
                      void importFile(e.target.files?.[0]);
                    }}
                  />
                </label>
              </div>
            </section>
            <Field label="Base model stacks · JSON">
              <textarea
                rows={10}
                className="code-editor"
                value={draft.stacks}
                onChange={(e) => setDraft({ ...draft, stacks: e.target.value })}
              />
            </Field>
          </>
        )}

        {tab === "Catalog" && (
          <CatalogSummary
            podName={pods.find((x) => x.id === podId)?.name ?? "this server"}
            manage={() => setDialog("sources")}
          />
        )}

        {tab === "Authentication" && (
          <>
            {(
              [
                ["Hugging Face token", "hf"],
                ["GitHub token (optional)", "github"],
              ] as const
            ).map(([label, k]) => (
              <section className="form-panel" key={k}>
                <div className="card-label">
                  <span>{label.toUpperCase()}</span>
                  <Badge tone={verified.includes(k) ? "success" : "neutral"}>
                    {verified.includes(k) ? "VERIFIED" : draft[k] ? "SET" : "NOT SET"}
                  </Badge>
                </div>
                <p className="muted">
                  {k === "hf"
                    ? "For gated repositories and faster remote downloads."
                    : "For workflow catalogs and higher GitHub API rate limits."}
                </p>
                <div className="token-row">
                  <Field label={label}>
                    <input
                      type="password"
                      placeholder={k === "hf" ? "hf_..." : "ghp_..."}
                      value={draft[k]}
                      onChange={(e) => {
                        setDraft({ ...draft, [k]: e.target.value });
                        setVerified((prev) => prev.filter((x) => x !== k));
                      }}
                    />
                  </Field>
                  <Btn
                    disabled={verifyingKey === k}
                    onClick={() => void handleVerifyToken(k)}
                  >
                    {verifyingKey === k ? "Verifying…" : "Verify token"}
                  </Btn>
                  <Btn
                    tone="danger"
                    onClick={() => {
                      setDraft({ ...draft, [k]: "" });
                      setVerified((prev) => prev.filter((x) => x !== k));
                    }}
                  >
                    Clear
                  </Btn>
                </div>
              </section>
            ))}
            <CivitaiAuthentication notice={notice} />
          </>
        )}

        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
      </div>

      <div className="modal-footer">
        <Btn
          onClick={() => {
            setDraft(atlas.settings);
            setVerified([]);
            setError("");
          }}
        >
          Reset defaults
        </Btn>
        <span className="spacer" />
        <Btn onClick={close}>Cancel</Btn>
        <Btn
          tone="primary"
          onClick={() => {
            try {
              if (
                !draft.path.trim() ||
                !/^\d+$/.test(draft.port) ||
                +draft.port < 1 ||
                +draft.port > 65535
              ) {
                throw Error("Enter a path and a port between 1 and 65535.");
              }
              JSON.parse(draft.stacks);
              setSettings(draft);
              notice("Settings saved.");
              close();
            } catch (e) {
              setError(
                e instanceof SyntaxError
                  ? "Invalid JSON. Check the editor and try again."
                  : e instanceof Error
                    ? e.message
                    : "Invalid settings.",
              );
            }
          }}
        >
          Save settings
        </Btn>
      </div>
    </Modal>
  );
}
