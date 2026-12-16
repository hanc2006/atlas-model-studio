import { useEffect, type Dispatch, type SetStateAction } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  Plus,
  ArrowUpRight,
  Download,
  Check,
  Copy,
  Trash2,
  ArrowRight,
  Server,
  HardDrive,
  Terminal,
  Layers,
} from "lucide-react";
import * as demo from "@/lib/atlas";
import {
  useAtlasState,
  useAtlasDialogState,
  useAtlasStore,
  saveCatalog,
  clearCatalogCache,
  type DialogKind,
  type Job,
} from "@/lib/atlas-store";
import { Btn, Badge, Field, Modal } from "./shared";
import { SourceEditor } from "./source-editor";
import { CatalogSummary } from "./catalog-summary";
import { BridgeSettings, LiveSetup, probeBridge } from "./bridge-controls";
import { getCivitaiAuthStatus } from "@/lib/online-search.functions";
type Props = {
  dialog: DialogKind;
  setDialog: Dispatch<SetStateAction<DialogKind>>;
  recipes: demo.Recipe[];
  setRecipes: Dispatch<SetStateAction<demo.Recipe[]>>;
  edit: demo.Recipe | null;
  setEdit: Dispatch<SetStateAction<demo.Recipe | null>>;
  pods: demo.Pod[];
  setPods: Dispatch<SetStateAction<demo.Pod[]>>;
  podId: string;
  setPodId: Dispatch<SetStateAction<string>>;
  settings: demo.Settings;
  setSettings: Dispatch<SetStateAction<demo.Settings>>;
  backup: demo.Backup;
  applyBackup: (d: demo.Backup) => void;
  notice: (s: string) => void;
  start: (title: string, ids: string[], modelId?: string | null) => void;
  job: Job | null;
  complete: () => void;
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
        ? `Civitai connected${data.username ? ` as ${data.username}` : ""}. Online searches use the shared token.`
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
          href="https://civitai.red/user/account"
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

export function AtlasDialogs(p: Props) {
  const close = () => p.setDialog(null);
  const [tab, setTab] = useAtlasDialogState("tab");
  const [group, setGroup] = useAtlasDialogState("group");
  const [draft, setDraft] = useAtlasDialogState("draft");
  const store = useAtlasStore();
  const [sources] = useAtlasDialogState("sources");
  const [, setSourceIndex] = useAtlasDialogState("sourceIndex");
  const [error, setError] = useAtlasDialogState("error");
  const [verified, setVerified] = useAtlasDialogState("verified");
  const [selected, setSelected] = useAtlasDialogState("exportSelected");
  const [pod, setPod] = useAtlasDialogState("pod");
  const [ssh, setSsh] = useAtlasDialogState("ssh");
  const [checking, setChecking] = useAtlasDialogState("checking");
  const [step, setStep] = useAtlasDialogState("step");
  const [progress, setProgress] = useAtlasDialogState("progress");
  const [running, setRunning] = useAtlasDialogState("running");
  const [done, setDone] = useAtlasDialogState("done");
  const [recipe, setRecipe] = useAtlasDialogState("recipe");
  const [deleting, setDeleting] = useAtlasDialogState("deleting");
  const [logs, setLogs] = useAtlasState("logs");
  const [models] = useAtlasState("models");
  const [assets] = useAtlasState("assets");
  const [bridge] = useAtlasState("bridge");
  const [, setSettingsTab] = useAtlasState("settingsTab");
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setProgress((v) => Math.min(100, v + 10)), 250);
    return () => clearInterval(t);
  }, [running]);
  useEffect(() => {
    if (progress === 100 && !done) {
      setRunning(false);
      setDone(true);
      if (p.dialog === "progress") p.complete();
    }
  }, [progress, done, p.dialog]);
  useEffect(() => {
    if (!checking || bridge.token) return;
    const t = setTimeout(() => {
      setChecking(false);
      if (p.dialog === "server") {
        const next = {
          ...pod,
          id: pod.id || crypto.randomUUID(),
          name: pod.name.trim() || `Pod ${p.pods.length + 1}`,
        };
        p.setPods((prev) =>
          prev.some((x) => x.id === next.id)
            ? prev.map((x) => (x.id === next.id ? next : x))
            : [...prev, next],
        );
        p.setPodId(next.id);
        p.notice("Demo server connected. No SSH connection was made.");
        close();
      } else p.notice("Demo environment checks complete.");
    }, 700);
    return () => clearTimeout(t);
  }, [checking, bridge.token]);
  const footer = (action: () => void, label: string) => (
    <div className="modal-footer">
      <Btn onClick={close}>Cancel</Btn>
      <Btn tone="primary" onClick={action}>
        {label}
      </Btn>
    </div>
  );
  const parseDraft = (text: string): demo.Source | string => {
    try {
      return demo.validateSource(JSON.parse(text));
    } catch (e) {
      return e instanceof SyntaxError
        ? "Invalid JSON. Check commas, quotes and brackets."
        : e instanceof Error
          ? e.message
          : "Invalid source.";
    }
  };
  const parsedSources = sources.map(parseDraft);
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const data = demo.partialImport(p.backup, JSON.parse(await file.text()));
      p.applyBackup(data);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to read this file.");
    }
  };
  if (p.dialog === "install")
    return (
      <Modal title="Install model" eyebrow="BASE MODELS" close={close}
        description="Choose a base model to install in this demo session. No remote files are changed.">
        <div className="modal-body install-model-list">
          {models.filter((m) => !m.installed).map((m) => (
            <div className="install-model-row" key={m.id}>
              <div><strong>{m.name} {m.version}</strong><p>{m.media} · {m.size} GB</p></div>
              <Btn tone="primary" aria-label={`Install ${m.name} ${m.version}`}
                onClick={() => p.start(`Install ${m.name} ${m.version}`,
                  assets.filter((a) => a.model === m.id).slice(0, 3).map((a) => a.id), m.id)}>
                <Download size={14} />Install
              </Btn>
            </div>
          ))}
          {models.every((m) => m.installed) && <p>All base models are installed.</p>}
        </div>
        <div className="modal-footer"><Btn onClick={close}>Close</Btn></div>
      </Modal>
    );
  if (p.dialog === "recipes")
    return (
      <Modal title="Recipes" eyebrow="MODEL STACKS" wide close={close}>
        <div className="modal-tabs">
          <div className="segments">
            {["H3", "LTX", "WAN"].map((g) => (
              <button key={g} className={group === g ? "active" : ""} onClick={() => setGroup(g)}>
                {g} · {g === "H3" ? "Minimax H3" : g === "LTX" ? "LTX 2" : "Wan 2.2"}{" "}
                <Badge>{p.recipes.filter((r) => r.parent === g).length}</Badge>
              </button>
            ))}
          </div>
          <Btn
            tone="primary"
            onClick={() => {
              p.setEdit(null);
              p.setDialog("editor");
            }}
          >
            <Plus size={14} />
            New recipe
          </Btn>
        </div>
        <div className="modal-body recipe-grid">
          {p.recipes
            .filter((r) => r.parent === group)
            .map((r) => (
              <article className="recipe-card" key={r.id}>
                <div className="recipe-title">
                  <Badge tone="blue">{r.parent}</Badge>
                  <h3>{r.name}</h3>
                </div>
                <p>{r.description}</p>
                <span className="muted">
                  {r.files.split("\n").length} models · {r.nodes ? r.nodes.split("\n").length : 0}{" "}
                  nodes
                </span>
                <div className="dependency-list">
                  {r.files.split("\n").map((line, i) => (
                    <div key={i}>
                      <code>{line.split("|")[1]}</code>
                      <small>
                        {line.split("|")[0]} → models/{line.split("|")[2]}
                      </small>
                      <Badge tone={i === 2 ? "neutral" : "blue"}>
                        {i === 2 ? "INHERITED" : "CUSTOM"}
                      </Badge>
                    </div>
                  ))}
                </div>
                <div className="recipe-actions">
                  {deleting === r.id ? (
                    <>
                      <span>Delete this recipe?</span>
                      <Btn onClick={() => setDeleting(null)}>Cancel</Btn>
                      <Btn
                        tone="danger"
                        onClick={() => {
                          p.setRecipes((prev) => prev.filter((x) => x.id !== r.id));
                          setDeleting(null);
                        }}
                      >
                        Confirm delete
                      </Btn>
                    </>
                  ) : (
                    <>
                      <Btn
                        onClick={() => {
                          p.setEdit(r);
                          p.setDialog("editor");
                        }}
                      >
                        Edit
                      </Btn>
                      <Btn
                        onClick={() =>
                          p.setRecipes((prev) => [
                            ...prev,
                            { ...r, id: crypto.randomUUID(), name: `${r.name} copy` },
                          ])
                        }
                      >
                        Duplicate
                      </Btn>
                      <Btn
                        tone="danger"
                        aria-label={`Delete ${r.name}`}
                        onClick={() => setDeleting(r.id)}
                      >
                        <Trash2 size={13} />
                      </Btn>
                      <Btn tone="primary" onClick={() => p.start(`Deploy ${r.name}`, [])}>
                        Deploy
                        <ArrowUpRight size={13} />
                      </Btn>
                    </>
                  )}
                </div>
              </article>
            ))}
          {p.recipes.filter((r) => r.parent === group).length === 0 && (
            <div className="empty-state">
              <Layers size={28} />
              <h3>No recipes yet</h3>
              <p>Create your first {group} stack.</p>
            </div>
          )}
        </div>
      </Modal>
    );
  if (p.dialog === "editor")
    return (
      <Modal
        title={p.edit ? `Edit recipe · ${p.edit.name}` : "New recipe"}
        eyebrow="RECIPE EDITOR"
        wide
        close={() => p.setDialog("recipes")}
      >
        <div className="modal-body form-stack">
          <div className="form-grid">
            <Field label="Recipe name">
              <input
                value={recipe.name}
                onChange={(e) => setRecipe({ ...recipe, name: e.target.value })}
              />
            </Field>
            <Field label="Parent base model">
              <select
                value={recipe.parent}
                onChange={(e) => setRecipe({ ...recipe, parent: e.target.value })}
              >
                {["H3", "LTX", "WAN"].map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="Description">
            <textarea
              value={recipe.description}
              onChange={(e) => setRecipe({ ...recipe, description: e.target.value })}
            />
          </Field>
          <Field label="HF models · one per line: REPO | FILE | SUBFOLDER">
            <textarea
              className="code-editor"
              rows={6}
              value={recipe.files}
              onChange={(e) => setRecipe({ ...recipe, files: e.target.value })}
            />
          </Field>
          <Field label="Custom nodes · one GitHub URL per line">
            <textarea
              className="code-editor"
              rows={4}
              value={recipe.nodes}
              onChange={(e) => setRecipe({ ...recipe, nodes: e.target.value })}
            />
          </Field>
          {error && (
            <p role="alert" className="error-text">
              {error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <Btn onClick={() => p.setDialog("recipes")}>Cancel</Btn>
          <Btn
            tone="primary"
            onClick={() => {
              const err = demo.validateRecipe(recipe);
              if (err) {
                setError(err);
                return;
              }
              const next = { ...recipe, id: recipe.id || crypto.randomUUID() };
              p.setRecipes((prev) =>
                prev.some((r) => r.id === next.id)
                  ? prev.map((r) => (r.id === next.id ? next : r))
                  : [...prev, next],
              );
              p.setDialog("recipes");
              p.notice("Recipe saved in your demo workspace.");
            }}
          >
            Save recipe
          </Btn>
        </div>
      </Modal>
    );
  if (p.dialog === "sources") {
    const backToCatalog = () => {
      setSettingsTab("Catalog");
      p.setDialog("settings");
    };
    return (
      <Modal
        title="Manage sources"
        eyebrow="CATALOG SOURCES"
        wide
        close={close}
        description="Add and edit the repositories that make up this server's catalog. Changes are applied only when you save sources."
      >
        <div className="modal-body form-stack">
          <SourceEditor podName={p.pods.find((x) => x.id === p.podId)?.name ?? "this server"} />
          {error && (
            <p role="alert" className="error-text">
              {error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <Btn
            onClick={() => {
              clearCatalogCache(store);
              p.notice("Catalog cache cleared. The next sync fetches every source again.");
            }}
          >
            Clear cache
          </Btn>
          <span className="spacer" />
          <Btn onClick={close}>Cancel</Btn>
          <Btn
            tone="primary"
            onClick={() => {
              const bad = parsedSources.findIndex((x) => typeof x === "string");
              if (bad >= 0) {
                setSourceIndex(bad);
                setError(
                  `${demo.readSourceDraft(sources[bad] ?? "")?.name.trim() || `Source ${bad + 1}`}: ${String(parsedSources[bad])}`,
                );
                return;
              }
              const result = saveCatalog(
                store,
                parsedSources.filter((x): x is demo.Source => typeof x !== "string"),
              );
              p.notice(`Demo sources saved. Catalog: ${demo.describeSync(result)}.`);
              backToCatalog();
            }}
          >
            Save sources
          </Btn>
        </div>
      </Modal>
    );
  }
  if (p.dialog === "settings")
    return (
      <Modal
        title="Application configuration"
        eyebrow="CONFIGURATION"
        wide
        close={close}
        description="Manage installation, catalogs and authentication. Civitai connection checks are live; other tokens remain demo-only."
      >
        <div className="modal-tabs">
          <div className="segments">
            {["Installation", "Catalog", "Authentication", "Bridge"].map((x) => (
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
          <Badge>{tab === "Bridge" ? "LOCAL CONNECTION" : "DEMO SETTINGS"}</Badge>
        </div>
        <div className="modal-body form-stack">
          {tab === "Bridge" && <BridgeSettings />}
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
                  <span>Session-only demo configuration.</span>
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
              podName={p.pods.find((x) => x.id === p.podId)?.name ?? "this server"}
              manage={() => p.setDialog("sources")}
            />
          )}
          {tab === "Authentication" && (
            <>
              <div className="warning-banner">
                Hugging Face and GitHub are demo only. Do not enter real credentials for them;
                their verification is simulated. Civitai uses the securely connected shared token.
              </div>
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
                      {verified.includes(k) ? "DEMO VERIFIED" : draft[k] ? "SET" : "NOT SET"}
                    </Badge>
                  </div>
                  <p className="muted">
                    {k === "hf"
                      ? "For gated repositories and faster downloads."
                      : "For workflow catalogs and higher API limits."}
                  </p>
                  <div className="token-row">
                    <Field label={label}>
                      <input
                        type="password"
                        placeholder="demo-token"
                        value={draft[k]}
                        onChange={(e) => {
                          setDraft({ ...draft, [k]: e.target.value });
                          setVerified((prev) => prev.filter((x) => x !== k));
                        }}
                      />
                    </Field>
                    <Btn
                      onClick={() =>
                        draft[k]
                          ? setVerified((prev) => [...prev, k])
                          : setError("Enter a demo token first.")
                      }
                    >
                      Verify token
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
              <CivitaiAuthentication notice={p.notice} />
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
              setDraft(demo.settings);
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
                )
                  throw Error("Enter a path and a port between 1 and 65535.");
                JSON.parse(draft.stacks);
                p.setSettings(draft);
                p.notice("Demo settings saved.");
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
  if (p.dialog === "server")
    return (
      <Modal title="Connect remote GPU server" eyebrow="REMOTE SSH SERVER" close={close}>
        <div className="modal-body form-stack">
          <div className="card-label">
            <span>{bridge.token ? "SAVED SERVERS" : "SAVED DEMO PODS"}</span>
            <Btn
              tone="ghost"
              onClick={() =>
                setPod({
                  id: "",
                  name: "",
                  host: "",
                  port: "22",
                  user: "root",
                  key: "",
                  base: "/workspace",
                })
              }
            >
              <Plus size={13} />
              New pod
            </Btn>
          </div>
          <div className="segments pod-tabs">
            {p.pods.map((x) => (
              <button
                className={pod.id === x.id ? "active" : ""}
                key={x.id}
                onClick={() => setPod(x)}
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
                placeholder="ssh root@gpu.example.com -p 22123 -i ~/.ssh/id_ed25519"
                onChange={(e) => {
                  setSsh(e.target.value);
                  setPod({ ...pod, ...demo.parseSSH(e.target.value) });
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
          <Badge tone={bridge.token ? "success" : "neutral"}>{bridge.token ? "LIVE SSH VIA LOCAL BRIDGE" : "SIMULATED CONNECTION · NO SSH EXECUTION"}</Badge>
          {error && (
            <p role="alert" className="error-text">
              {error}
            </p>
          )}
        </div>
        {footer(
          () => {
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
            if (bridge.token) {
              setChecking(true); setError("");
              const next = { ...pod, id: pod.id || crypto.randomUUID(), name: pod.name.trim() || `Pod ${p.pods.length + 1}` };
              void probeBridge(store, next, p.settings).then(() => {
                p.setPods(prev => prev.some(x => x.id === next.id) ? prev.map(x => x.id === next.id ? next : x) : [...prev, next]);
                p.setPodId(next.id); p.notice("SSH connection verified. Server overview updated."); close();
              }).catch(e => setError(e instanceof Error ? e.message : "SSH connection failed.")).finally(() => setChecking(false));
            } else setChecking(true);
          },
          checking ? (bridge.token ? "Checking SSH…" : "Checking demo server…") : "Save & check server",
        )}
      </Modal>
    );
  if (p.dialog === "export")
    return (
      <Modal
        title="Export configuration"
        eyebrow="BACKUP & TRANSFER"
        description="Choose which demo sections to include in the JSON backup file."
        close={close}
      >
        <div className="modal-body form-stack">
          <div className="panel-footer">
            <span>{selected.length} of 6 sections selected</span>
            <Btn tone="ghost" onClick={() => setSelected([...demo.sections])}>
              Select all
            </Btn>
            <Btn tone="ghost" onClick={() => setSelected([])}>
              None
            </Btn>
          </div>
          {demo.sections.map((k, i) => (
            <label className={`export-row ${k === "tokens" ? "sensitive" : ""}`} key={k}>
              <input
                type="checkbox"
                checked={selected.includes(k)}
                onChange={() =>
                  setSelected((prev) =>
                    prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k],
                  )
                }
              />
              <span>
                <strong>
                  {
                    [
                      "Pods & SSH servers",
                      "Server catalogs",
                      "Base model stacks",
                      "Model recipes",
                      "Paths & ports",
                      "Authentication tokens",
                    ][i]
                  }
                  {k === "tokens" && <Badge tone="warning">SENSITIVE</Badge>}
                </strong>
                <small>
                  {
                    [
                      "Saved demo names, hosts, ports, and key paths",
                      "Sources and asset rules for each server",
                      "Base model stack definitions",
                      "Custom recipes and bundled overrides",
                      "ComfyUI path, port, and setup script",
                      "Demo token strings only; exported as plain text",
                    ][i]
                  }
                </small>
              </span>
              <Badge>
                {k === "pods"
                  ? `${p.pods.length} pods`
                  : k === "recipes"
                    ? `${p.recipes.length} recipes`
                    : k === "tokens"
                      ? "DEMO ONLY"
                      : "JSON"}
              </Badge>
            </label>
          ))}
        </div>
        <div className="modal-footer">
          <code className="muted export-filename">model-atlas-backup.json</code>
          <Btn onClick={close}>Cancel</Btn>
          <Btn
            tone="primary"
            disabled={!selected.length}
            onClick={() => {
              const blob = new Blob(
                [JSON.stringify(demo.selectiveExport(p.backup, selected), null, 2)],
                { type: "application/json" },
              );
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `model-atlas-backup-${new Date().toISOString().slice(0, 10)}.json`;
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(url), 30000);
              p.notice("Demo configuration exported.");
              close();
            }}
          >
            <Download size={14} />
            Export JSON
          </Btn>
        </div>
      </Modal>
    );
  if (p.dialog === "logs") {
    const shown = logs.filter(
      (l) => tab === "All" || l.status === tab || (tab === "Errors" && l.status === "Error"),
    );
    return (
      <Modal
        title="Import logs"
        eyebrow="CATALOG SYNC"
        description="How each source file and server file was matched, auto-detected or skipped. Demo data."
        wide
        close={close}
      >
        <div className="modal-tabs">
          <div className="log-counts">
            <Badge tone="success">
              {logs.filter((l) => l.status === "Imported").length} imported
            </Badge>
            <Badge tone="warning">
              {logs.filter((l) => l.status === "Skipped").length} skipped
            </Badge>
            <Badge tone="danger">{logs.filter((l) => l.status === "Error").length} errors</Badge>
          </div>
          <div className="segments">
            {["All", "Skipped", "Errors"].map((x) => (
              <button key={x} className={tab === x ? "active" : ""} onClick={() => setTab(x)}>
                {x}
              </button>
            ))}
          </div>
        </div>
        <div className="modal-body log-list">
          {shown.map((l, i) => (
            <article key={i}>
              <div>
                <Badge
                  tone={
                    l.status === "Imported"
                      ? "success"
                      : l.status === "Error"
                        ? "danger"
                        : "warning"
                  }
                >
                  {l.status.toUpperCase()}
                </Badge>
                <code>{l.name}</code>
              </div>
              <small>{l.source}</small>
              <p>{l.reason}</p>
            </article>
          ))}
          {shown.length === 0 && (
            <div className="empty-state">
              <Check size={30} />
              <h3>{tab === "Errors" ? "No import errors" : "No logs to show"}</h3>
              <p>Your demo catalog is clear.</p>
            </div>
          )}
        </div>
        <div className="modal-footer">
          <Btn
            onClick={() => {
              p.setDialog("sources");
            }}
          >
            Edit catalog sources
          </Btn>
          <span className="spacer" />
          <Btn
            onClick={() => {
              navigator.clipboard
                .writeText(
                  shown
                    .map((l) => `${l.status}: ${l.name} (${l.source})\n${l.reason}`)
                    .join("\n\n"),
                )
                .then(() => p.notice("Visible import logs copied."))
                .catch(() => p.notice("Clipboard unavailable in this browser."));
            }}
          >
            <Copy size={14} />
            Copy log
          </Btn>
          <Btn onClick={() => setLogs([])}>Clear</Btn>
        </div>
      </Modal>
    );
  }
  if (p.dialog === "setup" && bridge.token) return <LiveSetup close={close} />;
  if (p.dialog === "setup")
    return (
      <Modal
        title="Update / re-run ComfyUI setup"
        eyebrow="COMFYUI REMOTE SETUP"
        description="Explore the installation flow with simulated environment checks and logs."
        wide
        close={close}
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
          <Badge>SIMULATED SETUP</Badge>
          {step === 1 && (
            <>
              <div className="panel-footer">
                <p className="muted">
                  Verify hardware, Python runtime, and disk space before installing.
                </p>
                <Btn disabled={checking} onClick={() => setChecking(true)}>
                  {checking ? "Checking…" : "Re-check"}
                </Btn>
              </div>
              <div className="checks-grid">
                {[
                  ["Host & OS", "gpu-demo · Ubuntu 24.04.5 LTS"],
                  ["GPU & driver", "NVIDIA A40 46068 MiB (595.112.13)"],
                  ["CUDA environment", "CUDA 13.2 · nvcc 13.2"],
                  ["PyTorch runtime", "Not installed · included in setup"],
                  ["Python runtime", "Python 3.12.3 · .venv/bin/python"],
                  ["Disk space", "382 GB free of 392 GB (3% used)"],
                  ["ComfyUI status", "Installed (c21722a) at /workspace/ComfyUI"],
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
              <h3>Everything looks good.</h3>
              <p className="muted">
                Your demo server is ready. The following steps will be simulated:
              </p>
              {[
                "Update ComfyUI to the latest revision",
                "Install PyTorch with CUDA support",
                "Install dependencies and custom nodes",
                "Start ComfyUI on port " + p.settings.port,
              ].map((x) => (
                <div className="summary-row" key={x}>
                  <Check size={17} />
                  {x}
                </div>
              ))}
              <div className="warning-banner">
                No remote changes will be made. This flow demonstrates the setup experience.
              </div>
            </div>
          )}
          {step === 3 && (
            <ProgressBody title="Setting up ComfyUI" progress={progress} done={done} />
          )}
        </div>
        <div className="modal-footer">
          {step > 1 && !running && (
            <Btn
              onClick={() => {
                setStep(step - 1);
                setProgress(0);
                setDone(false);
              }}
            >
              Back
            </Btn>
          )}
          <span className="spacer" />
          {step === 1 ? (
            <Btn tone="primary" disabled={checking} onClick={() => setStep(2)}>
              Continue to summary
              <ArrowRight size={15} />
            </Btn>
          ) : step === 2 ? (
            <Btn
              tone="primary"
              onClick={() => {
                setStep(3);
                setRunning(true);
                setProgress(0);
                setDone(false);
              }}
            >
              Start demo installation
              <ArrowRight size={15} />
            </Btn>
          ) : done ? (
            <Btn
              tone="primary"
              onClick={() => {
                p.notice("Demo setup complete. ComfyUI is ready.");
                close();
              }}
            >
              Done
              <Check size={14} />
            </Btn>
          ) : (
            <Btn
              onClick={() => {
                setRunning(false);
                close();
                p.notice("Demo setup cancelled.");
              }}
            >
              Cancel installation
            </Btn>
          )}
        </div>
      </Modal>
    );
  if (p.dialog === "progress")
    return (
      <Modal
        title={p.job?.title ?? "Deploy model"}
        eyebrow="REMOTE DOWNLOAD · SIMULATION"
        close={close}
      >
        <div className="modal-body">
          <ProgressBody
            title={p.job?.title ?? "Deploying recipe"}
            progress={progress}
            done={done}
            files={p.job?.files ?? []}
          />
        </div>
        <div className="modal-footer">
          {done ? (
            <Btn tone="primary" onClick={close}>
              Back to workspace
              <Check size={14} />
            </Btn>
          ) : (
            <Btn
              onClick={() => {
                setRunning(false);
                close();
                p.notice("Demo download cancelled. No assets were changed.");
              }}
            >
              Cancel download
            </Btn>
          )}
        </div>
      </Modal>
    );
  return null;
}
function ProgressBody({
  title,
  progress,
  done,
  files = [],
}: {
  title: string;
  progress: number;
  done: boolean;
  files?: demo.RemoteFile[];
}) {
  return (
    <div className="progress-body">
      <div className="progress-title">
        <div className="empty-icon">{done ? <Check size={24} /> : <Download size={24} />}</div>
        <div>
          <h3>{done ? "Demo installation complete" : title}</h3>
          <p className="muted">
            {done
              ? "All dependencies are ready in this session."
              : "Files are simulated. Nothing is downloaded remotely."}
          </p>
        </div>
        <strong>{progress}%</strong>
      </div>
      <progress value={progress} max={100} />
      <div className="dependency-list">
        {(files.length
          ? files.map((f) => ["FILE", f.path])
          : [
              ["MODEL", "diffusion_model.safetensors"],
              ["VAE", "video_vae_bf16.safetensors"],
              ["TEXT ENC", "text_encoder_fp8.safetensors"],
              ["NODE", "ComfyUI-KJNodes"],
            ]
        ).map(([type, file], i) => (
          <div key={type}>
            <Badge tone="blue">{type}</Badge>
            <code>{file}</code>
            <span className="dependency-progress">
              {files.length ? progress : Math.min(100, Math.max(0, progress * 4 - i * 100))}%
            </span>
          </div>
        ))}
      </div>
      <div className="terminal-log">
        <span>$ atlas demo install</span>
        <p>✓ Connected to demo environment</p>
        {progress >= 20 && <p>✓ Dependency graph resolved</p>}
        {progress >= 50 && <p>✓ Model files simulated</p>}
        {progress >= 80 && <p>✓ Custom nodes configured</p>}
        {done && <p>✓ Installation complete · demo only</p>}
      </div>
    </div>
  );
}
