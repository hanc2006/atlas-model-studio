import type { ReactNode } from "react";
import { Plus, Trash2, X, FolderGit2, ListFilter, Eye, Check } from "lucide-react";
import * as demo from "@/lib/atlas";
import { useAtlasDialogState, useAtlasState } from "@/lib/atlas-store";
import { Btn, Badge, Field } from "./shared";

const REPO_URL = /^https:\/\/(huggingface\.co|github\.com)\/[^\s/]+/;
const isWhole = (path: string) => /^(all|\*)$/i.test(path.trim());
const provider = (repo: string) =>
  repo.includes("github.com") ? "GH" : repo.includes("huggingface.co") ? "HF" : "?";
const providerTone = (repo: string) =>
  provider(repo) === "GH" ? "success" : provider(repo) === "HF" ? "blue" : "neutral";
const write = (s: demo.Source) => JSON.stringify(s, null, 2);
const blank: demo.Source = { name: "", repo: "", assets: [{ path: "all" }] };

function validate(text: string): demo.Source | string {
  try {
    return demo.validateSource(JSON.parse(text));
  } catch (e) {
    return e instanceof SyntaxError
      ? "Invalid JSON. Check commas, quotes and brackets."
      : e instanceof Error
        ? e.message
        : "Invalid source.";
  }
}

/** Toggle buttons for a list of options, with an "Auto-detect" choice that clears the list. */
function Picker({
  label,
  hint,
  options,
  onToggle,
  onAuto,
  extra,
}: {
  label: string;
  hint: string;
  options: { key: string; label: string; on: boolean }[];
  onToggle: (key: string) => void;
  onAuto: () => void;
  extra?: ReactNode;
}) {
  const auto = options.every((o) => !o.on) && !extra;
  return (
    <div className="picker" role="group" aria-label={label}>
      <div className="picker-label">
        <span>{label}</span>
        <small>{auto ? hint : "Only the selected ones are used"}</small>
      </div>
      <div className="pick-row">
        <button type="button" className="pick auto" aria-pressed={auto} onClick={onAuto}>
          {auto && <Check size={11} />}
          Auto-detect
        </button>
        {options.map((o) => (
          <button
            type="button"
            key={o.key}
            className="pick"
            aria-pressed={o.on}
            onClick={() => onToggle(o.key)}
          >
            {o.on && <Check size={11} />}
            {o.label}
          </button>
        ))}
        {extra}
      </div>
    </div>
  );
}

export function SourceEditor({ podName }: { podName: string }) {
  const [sources, setSources] = useAtlasDialogState("sources");
  const [index, setIndex] = useAtlasDialogState("sourceIndex");
  const [view, setView] = useAtlasDialogState("sourceView");
  const [cache] = useAtlasState("cache");
  const [models] = useAtlasState("models");

  const text = sources[index];
  const draft = text === undefined ? null : demo.readSourceDraft(text);
  const valid = text === undefined ? "" : validate(text);
  const showJson = view === "json" || (text !== undefined && !draft);

  const update = (next: demo.Source) =>
    setSources(sources.map((x, i) => (i === index ? write(next) : x)));
  const updateRule = (i: number, entry: demo.SourceEntry) => {
    if (draft) update({ ...draft, assets: draft.assets.map((e, n) => (n === i ? entry : e)) });
  };
  const withList = (entry: demo.SourceEntry, key: "types" | "models", list: string[]) => {
    const next: demo.SourceEntry = { path: entry.path };
    const types = key === "types" ? list : (entry.types ?? []);
    const names = key === "models" ? list : (entry.models ?? []);
    if (types.length) next.types = types;
    if (names.length) next.models = names;
    return next;
  };

  const key = draft ? demo.repoKey(draft.repo) : "";
  const remote = demo.remoteRepos[key];
  const folders = remote ? demo.repoFolders(remote.files) : [];
  const repoOk = !!draft && REPO_URL.test(draft.repo);
  const used = new Set(
    sources.flatMap((s, i) => {
      const d = i === index ? null : demo.readSourceDraft(s);
      return d ? [demo.repoKey(d.repo)] : [];
    }),
  );
  const suggestions = Object.keys(demo.remoteRepos).filter((r) => !used.has(r) && r !== key);
  const setRepo = (repo: string) => {
    if (!draft) return;
    const auto = !draft.name.trim() || draft.name === demo.sourceNameFromRepo(draft.repo);
    update({ ...draft, repo, name: auto ? demo.sourceNameFromRepo(repo) : draft.name });
  };

  const preview =
    typeof valid === "object"
      ? (() => {
          const synced = demo.syncSources([valid], cache);
          return {
            unreachable: synced.missing.length > 0,
            logs: demo.buildCatalog([valid], synced.cache, [], models).logs,
          };
        })()
      : null;
  const count = (status: string) => preview?.logs.filter((l) => l.status === status).length ?? 0;
  const matches = (i: number) =>
    remote && draft
      ? remote.files.filter((f) => demo.ruleFor(draft.assets, f.path) === i).length
      : null;

  return (
    <>
      <p className="muted">
        Catalog for <b>{podName}</b>. Each server has one catalog, built from the sources below. A
        source is a Hugging Face or GitHub repository plus rules that say what to import from it.
      </p>
      <div className="source-layout">
        <aside className="source-list" aria-label="Sources">
          <div className="eyebrow">SOURCES · {sources.length}</div>
          {sources.map((s, i) => {
            const d = demo.readSourceDraft(s);
            const issue = typeof validate(s) === "string";
            const commit = d ? cache[demo.repoKey(d.repo)]?.commit : undefined;
            return (
              <button
                type="button"
                key={i}
                className={`source-item ${i === index ? "active" : ""}`}
                aria-current={i === index}
                onClick={() => setIndex(i)}
              >
                <Badge tone={issue ? "warning" : providerTone(d?.repo ?? "")}>
                  {issue ? "!" : provider(d?.repo ?? "")}
                </Badge>
                <span className="source-item-text">
                  <b>{d?.name.trim() || `Source ${i + 1}`}</b>
                  <small>
                    {issue
                      ? "Needs attention"
                      : `${demo.repoLabel(d?.repo ?? "")} · ${commit ? "cached" : "new"}`}
                  </small>
                </span>
              </button>
            );
          })}
          <Btn
            onClick={() => {
              setSources([...sources, write(blank)]);
              setIndex(sources.length);
              setView("form");
            }}
          >
            <Plus size={14} />
            Add source
          </Btn>
        </aside>

        {text === undefined ? (
          <div className="source-empty">
            <FolderGit2 size={22} />
            <b>No sources yet</b>
            <p className="muted">
              Add a source to list its files in the library. Without sources, only files found on
              the server are shown.
            </p>
          </div>
        ) : (
          <section className="source-editor" aria-label="Source editor">
            <header className="source-editor-head">
              <div>
                <h3>{draft?.name.trim() || "New source"}</h3>
                <small className="muted">
                  {cache[key]?.commit
                    ? `Cached at last commit ${cache[key]?.commit} · fetched again only when the repository changes`
                    : "Not fetched yet · fetched when you save"}
                </small>
              </div>
              <div className="segments" role="tablist" aria-label="Editor view">
                {(["form", "json"] as const).map((v) => (
                  <button
                    type="button"
                    role="tab"
                    key={v}
                    aria-selected={(v === "json") === showJson}
                    className={(v === "json") === showJson ? "active" : ""}
                    disabled={v === "form" && !draft}
                    onClick={() => setView(v)}
                  >
                    {v === "form" ? "Form" : "JSON"}
                  </button>
                ))}
              </div>
              <Btn
                tone="danger"
                aria-label="Remove source"
                onClick={() => {
                  setSources(sources.filter((_, i) => i !== index));
                  setIndex(Math.max(0, index - 1));
                }}
              >
                <Trash2 size={13} />
                Remove
              </Btn>
            </header>

            {showJson || !draft ? (
              <>
                <Field label="Source (JSON)">
                  <textarea
                    className="code-editor"
                    rows={16}
                    spellCheck={false}
                    value={text}
                    onChange={(e) =>
                      setSources(sources.map((x, i) => (i === index ? e.target.value : x)))
                    }
                  />
                </Field>
                {!draft && <p className="muted">Fix the JSON to switch back to the form.</p>}
              </>
            ) : (
              <>
                <div className="source-step">
                  <div className="step-title">
                    <span className="step-num">1</span>
                    <FolderGit2 size={14} />
                    <b>Repository</b>
                  </div>
                  <Field label="Repository URL">
                    <div className="input-with-badge">
                      <input
                        className="code-editor"
                        placeholder="https://huggingface.co/user/repo"
                        value={draft.repo}
                        aria-invalid={!!draft.repo && !repoOk}
                        onChange={(e) => setRepo(e.target.value)}
                      />
                      {repoOk && (
                        <Badge tone={providerTone(draft.repo)}>
                          {provider(draft.repo) === "GH" ? "GitHub" : "Hugging Face"}
                        </Badge>
                      )}
                    </div>
                  </Field>
                  {draft.repo && !repoOk && (
                    <p className="error-text">
                      Use a Hugging Face or GitHub address starting with https://
                    </p>
                  )}
                  {suggestions.length > 0 && (!draft.repo || (repoOk && !remote)) && (
                    <div className="pick-row suggestions">
                      <small className="muted">
                        {draft.repo
                          ? "This prototype can only read its demo repositories:"
                          : "Demo repositories:"}
                      </small>
                      {suggestions.map((r) => (
                        <button
                          type="button"
                          key={r}
                          className="pick mono"
                          onClick={() => setRepo(r)}
                        >
                          {demo.repoLabel(r)}
                        </button>
                      ))}
                    </div>
                  )}
                  <Field label="Name">
                    <input
                      placeholder="Shown in the library and import logs"
                      value={draft.name}
                      onChange={(e) => update({ ...draft, name: e.target.value })}
                    />
                  </Field>
                </div>

                <div className="source-step">
                  <div className="step-title">
                    <span className="step-num">2</span>
                    <ListFilter size={14} />
                    <b>What to import</b>
                    <small className="muted">
                      Rules apply top to bottom · the first match wins
                    </small>
                  </div>
                  {draft.assets.map((entry, i) => {
                    const whole = isWhole(entry.path);
                    const types = (entry.types ?? []).flatMap((t) => demo.normalizeType(t) ?? []);
                    const picked = demo.resolveModelTokens(entry.models ?? [], models);
                    const n = matches(i);
                    return (
                      <fieldset className="rule-card" key={i} aria-label={`Rule ${i + 1}`}>
                        <div className="rule-head">
                          <b>Rule {i + 1}</b>
                          {n !== null && (
                            <Badge tone={n ? "blue" : "warning"}>
                              {n} {n === 1 ? "file" : "files"}
                            </Badge>
                          )}
                          <span className="spacer" />
                          {draft.assets.length > 1 && (
                            <Btn
                              tone="ghost"
                              aria-label={`Remove rule ${i + 1}`}
                              onClick={() =>
                                update({ ...draft, assets: draft.assets.filter((_, x) => x !== i) })
                              }
                            >
                              <X size={13} />
                            </Btn>
                          )}
                        </div>
                        <div className="rule-path">
                          <div className="segments" role="group" aria-label="Where to look">
                            <button
                              type="button"
                              className={whole ? "active" : ""}
                              aria-pressed={whole}
                              onClick={() => updateRule(i, { ...entry, path: "all" })}
                            >
                              Whole repository
                            </button>
                            <button
                              type="button"
                              className={whole ? "" : "active"}
                              aria-pressed={!whole}
                              onClick={() => {
                                if (whole) updateRule(i, { ...entry, path: folders[0] ?? "" });
                              }}
                            >
                              Folder or file
                            </button>
                          </div>
                          {!whole && (
                            <input
                              className="code-editor path-input"
                              aria-label={`Rule ${i + 1} path`}
                              placeholder="loras/dress or loras/file.safetensors"
                              value={entry.path}
                              onChange={(e) => updateRule(i, { ...entry, path: e.target.value })}
                            />
                          )}
                        </div>
                        {!whole && folders.length > 0 && (
                          <div className="pick-row suggestions">
                            <small className="muted">Folders in this repository:</small>
                            {folders.map((f) => (
                              <button
                                type="button"
                                key={f}
                                className="pick mono"
                                aria-pressed={entry.path.replace(/^\/+|\/+$/g, "") === f}
                                onClick={() => updateRule(i, { ...entry, path: f })}
                              >
                                {f}
                              </button>
                            ))}
                          </div>
                        )}
                        <Picker
                          label="Asset types"
                          hint="Guessed from the folder, file extension and file size"
                          options={demo.assetTypes.map((t) => ({
                            key: t,
                            label: t,
                            on: types.includes(t),
                          }))}
                          onAuto={() => updateRule(i, withList(entry, "types", []))}
                          onToggle={(t) =>
                            updateRule(
                              i,
                              withList(
                                entry,
                                "types",
                                demo.assetTypes.filter((x) => (x === t) !== types.includes(x)),
                              ),
                            )
                          }
                        />
                        <Picker
                          label="Base models"
                          hint="Guessed from the filename and repository URL"
                          options={models.map((m) => ({
                            key: m.id,
                            label: `${m.name} ${m.version}`,
                            on: picked.ids.includes(m.id),
                          }))}
                          onAuto={() => updateRule(i, withList(entry, "models", []))}
                          onToggle={(id) =>
                            updateRule(
                              i,
                              withList(entry, "models", [
                                ...demo.modelTokens(
                                  models
                                    .map((m) => m.id)
                                    .filter((x) => (x === id) !== picked.ids.includes(x)),
                                  models,
                                ),
                                ...picked.unknown,
                              ]),
                            )
                          }
                          extra={
                            picked.unknown.length
                              ? picked.unknown.map((u) => (
                                  <button
                                    type="button"
                                    key={u}
                                    className="pick unknown"
                                    aria-label={`Remove unknown model ${u}`}
                                    onClick={() =>
                                      updateRule(
                                        i,
                                        withList(
                                          entry,
                                          "models",
                                          (entry.models ?? []).filter((x) => x !== u),
                                        ),
                                      )
                                    }
                                  >
                                    {u} · unknown
                                    <X size={11} />
                                  </button>
                                ))
                              : undefined
                          }
                        />
                      </fieldset>
                    );
                  })}
                  <Btn
                    className="add-rule"
                    onClick={() =>
                      update({ ...draft, assets: [...draft.assets, { path: folders[0] ?? "" }] })
                    }
                  >
                    <Plus size={14} />
                    Add rule
                  </Btn>
                </div>
              </>
            )}

            <div className="source-step">
              <div className="step-title">
                <span className="step-num">3</span>
                <Eye size={14} />
                <b>Preview</b>
                <Badge>SIMULATED</Badge>
              </div>
              {typeof valid === "string" ? (
                <p className="error-text" data-testid="source-issue">
                  {valid}
                </p>
              ) : preview?.unreachable ? (
                <p className="muted" data-testid="source-preview">
                  This prototype cannot read that repository, so there is nothing to preview. Pick
                  one of the demo repositories to see what would be imported.
                </p>
              ) : (
                <>
                  <p className="muted" data-testid="source-preview">
                    {count("Imported")} files imported, {count("Skipped")} skipped, {count("Error")}{" "}
                    errors. The same details appear in Import logs after saving.
                  </p>
                  <ul className="preview-list">
                    {preview?.logs.map((l, i) => (
                      <li key={i}>
                        <Badge
                          tone={
                            l.status === "Imported"
                              ? "success"
                              : l.status === "Skipped"
                                ? "warning"
                                : "danger"
                          }
                        >
                          {l.status.toUpperCase()}
                        </Badge>
                        <span>
                          <code>{l.name}</code>
                          <small>{l.reason}</small>
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
