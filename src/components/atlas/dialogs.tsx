import { useEffect, type Dispatch, type SetStateAction } from "react";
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
  Maximize2,
  Minimize2,
  Grip,
  Image,
  Play,
} from "lucide-react";
import * as demo from "@/lib/atlas";
import { useAtlasState, useAtlasDialogState, type DialogKind } from "@/lib/atlas-store";
import { Btn, Badge, Field, Modal } from "./shared";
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
  job: { title: string; ids: string[]; modelId: string | null } | null;
  complete: () => void;
};
export function AtlasDialogs(p: Props) {
  const close = () => p.setDialog(null);
  const [tab, setTab] = useAtlasDialogState("tab");
  const [group, setGroup] = useAtlasDialogState("group");
  const [draft, setDraft] = useAtlasDialogState("draft");
  const [sourceId, setSourceId] = useAtlasDialogState("sourceId");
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
  const [max, setMax] = useAtlasDialogState("max");
  const [pos, setPos] = useAtlasDialogState("pos");
  const [drag, setDrag] = useAtlasDialogState("drag");
  const [logs, setLogs] = useAtlasState("logs");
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
    if (!checking) return;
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
  }, [checking]);
  const footer = (action: () => void, label: string) => (
    <div className="modal-footer">
      <Btn onClick={close}>Cancel</Btn>
      <Btn tone="primary" onClick={action}>
        {label}
      </Btn>
    </div>
  );
  const patchSource = (patch: Partial<demo.Source>) =>
    setDraft((prev) => ({
      ...prev,
      sources: prev.sources.map((s) => (s.id === sourceId ? { ...s, ...patch } : s)),
    }));
  const source = draft.sources.find((s) => s.id === sourceId);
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
  if (p.dialog === "settings")
    return (
      <Modal title="Application configuration" eyebrow="CONFIGURATION" wide close={close}>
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
          <Badge>DEMO SETTINGS</Badge>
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
                  <Btn
                    onClick={() => p.notice("Demo cache cleared. Your configuration is unchanged.")}
                  >
                    Clear cache
                  </Btn>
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
            <>
              <div className="modal-tabs source-tabs">
                <div className="segments">
                  {draft.sources.map((s) => (
                    <button
                      key={s.id}
                      className={sourceId === s.id ? "active" : ""}
                      onClick={() => setSourceId(s.id)}
                    >
                      <Badge tone={s.id === "hf" ? "blue" : "success"}>
                        {s.id === "hf" ? "HF" : "GH"}
                      </Badge>
                      {s.name}
                    </button>
                  ))}
                </div>
                <Btn
                  onClick={() => {
                    const id = crypto.randomUUID();
                    setDraft({
                      ...draft,
                      sources: [
                        ...draft.sources,
                        {
                          id,
                          name: "New GitHub source",
                          url: "",
                          schema: '{"provider":"github","baseModelTokens":{}}',
                        },
                      ],
                    });
                    setSourceId(id);
                  }}
                >
                  <Plus size={14} />
                  Add source
                </Btn>
              </div>
              {source && (
                <>
                  <div className="panel-footer">
                    <Badge tone="success">
                      {source.id === "hf" ? "HUGGING FACE" : "WORKFLOWS · GITHUB"}
                    </Badge>
                    <Btn
                      tone="danger"
                      onClick={() => {
                        setDraft({
                          ...draft,
                          sources: draft.sources.filter((s) => s.id !== sourceId),
                        });
                        setSourceId(draft.sources.find((s) => s.id !== sourceId)?.id ?? "");
                      }}
                    >
                      Remove source
                    </Btn>
                  </div>
                  <div className="form-grid">
                    <Field label="Source name">
                      <input
                        value={source.name}
                        onChange={(e) => patchSource({ name: e.target.value })}
                      />
                    </Field>
                    <Field label="Source URL">
                      <input
                        value={source.url}
                        onChange={(e) => patchSource({ url: e.target.value })}
                      />
                    </Field>
                  </div>
                  <Field label="Schema (JSON)">
                    <textarea
                      className="code-editor"
                      rows={11}
                      value={source.schema}
                      onChange={(e) => patchSource({ schema: e.target.value })}
                    />
                  </Field>
                </>
              )}
            </>
          )}
          {tab === "Authentication" && (
            <>
              <div className="warning-banner">
                Demo only. Do not enter real credentials. Verification is simulated and nothing is
                sent to Hugging Face or GitHub.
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
                for (const s of draft.sources) {
                  JSON.parse(s.schema);
                  if (!s.name.trim() || !/^https:\/\//.test(s.url))
                    throw Error("Each source needs a name and HTTPS URL.");
                }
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
            <span>SAVED DEMO PODS</span>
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
          <Badge>SIMULATED CONNECTION · NO SSH EXECUTION</Badge>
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
            setChecking(true);
          },
          checking ? "Checking demo server…" : "Save & check server",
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
                      "Catalogs & aliases",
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
                      "Hugging Face and GitHub workflow catalogs",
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
        eyebrow="WORKFLOW CATALOG SYNC"
        description="Matched and skipped workflows from a representative demo catalog."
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
            <Badge tone="danger">0 errors</Badge>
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
          {shown.map((l) => (
            <article key={l.name}>
              <div>
                <Badge tone={l.status === "Imported" ? "success" : "warning"}>
                  {l.status.toUpperCase()}
                </Badge>
                <code>{l.name}</code>
              </div>
              <small>amao2001/ganloss-latent-space</small>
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
              setSettingsTab("Catalog");
              p.setDialog("settings");
            }}
          >
            Edit workflow tokens
          </Btn>
          <span className="spacer" />
          <Btn
            onClick={() => {
              navigator.clipboard
                .writeText(shown.map((l) => `${l.status}: ${l.name}\n${l.reason}`).join("\n\n"))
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
  if (p.dialog === "comfy")
    return (
      <Modal
        title="ComfyUI"
        eyebrow="INTEGRATED VIEWPORT · MOCK"
        description="A visual preview only. No remote instance or generation service is connected."
        wide
        close={close}
      >
        <div
          className={`mock-window ${max ? "maximized" : ""}`}
          style={max ? {} : { transform: `translate(${pos.x}px, ${pos.y}px)` }}
        >
          <div
            className="mock-titlebar"
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest("button")) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag({ x: e.clientX, y: e.clientY, px: pos.x, py: pos.y });
            }}
            onPointerMove={(e) => {
              if (drag && !max)
                setPos({
                  x: Math.max(-100, Math.min(100, drag.px + e.clientX - drag.x)),
                  y: Math.max(-80, Math.min(80, drag.py + e.clientY - drag.y)),
                });
            }}
            onPointerUp={() => setDrag(null)}
          >
            <span>
              <Grip size={15} />
              Untitled workflow<Badge>MOCK</Badge>
            </span>
            <Btn
              aria-label={max ? "Restore viewport" : "Maximize viewport"}
              onClick={() => setMax(!max)}
            >
              {max ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </Btn>
          </div>
          <div className="mock-canvas">
            <div className="mock-node">
              <header>Load checkpoint</header>
              <p>qwen_image_2.1.safetensors</p>
              <span>
                MODEL <i />
              </span>
              <span>
                VAE <i />
              </span>
            </div>
            <div className="mock-node">
              <header>Text prompt</header>
              <p>A quiet landscape, soft evening light, cinematic tones.</p>
              <span>
                CONDITIONING <i />
              </span>
            </div>
            <div className="mock-node">
              <header>Sampler</header>
              <p>
                steps: 20
                <br />
                cfg: 7.0
                <br />
                sampler: euler
              </p>
              <span>
                LATENT <i />
              </span>
            </div>
            <div className="mock-node preview">
              <header>Image preview</header>
              <Image size={40} />
              <p>No image generated</p>
            </div>
          </div>
          <footer className="mock-bottom">
            <span>Drag the title bar · resize the corner</span>
            <Btn
              onClick={() =>
                p.notice("Generation is not connected. This is a mock ComfyUI viewport.")
              }
            >
              <Play size={13} />
              Queue prompt (demo)
            </Btn>
          </footer>
        </div>
      </Modal>
    );
  return null;
}
function ProgressBody({
  title,
  progress,
  done,
}: {
  title: string;
  progress: number;
  done: boolean;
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
        {[
          ["MODEL", "diffusion_model.safetensors"],
          ["VAE", "video_vae_bf16.safetensors"],
          ["TEXT ENC", "text_encoder_fp8.safetensors"],
          ["NODE", "ComfyUI-KJNodes"],
        ].map(([type, file], i) => (
          <div key={type}>
            <Badge tone="blue">{type}</Badge>
            <code>{file}</code>
            <span className="dependency-progress">
              {Math.min(100, Math.max(0, progress * 4 - i * 100))}%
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
