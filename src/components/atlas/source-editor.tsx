import { Plus, Trash2, X, FolderGit2, ListFilter, Eye, Check, ChevronDown } from "lucide-react";
import * as demo from "@/lib/atlas";
import { useAtlasDialogState, useAtlasState } from "@/lib/atlas-store";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuCheckboxItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from "@/components/ui/command";
import { Btn, Badge, Field, Modal } from "./shared";

const REPO_URL = /^https:\/\/(huggingface\.co|github\.com)\/[^\s/]+/;
const provider = (repo: string) =>
  repo.includes("github.com")
    ? "GH"
    : repo.includes("huggingface.co")
      ? "HF"
      : repo.includes("civitai.com")
        ? "CV"
        : "?";
const providerTone = (repo: string) =>
  provider(repo) === "GH" ? "success" : provider(repo) === "HF" ? "blue" : "neutral";
const lists = (x: { types?: string[]; models?: string[] }) => ({
  ...(x.types?.length ? { types: x.types } : {}),
  ...(x.models?.length ? { models: x.models } : {}),
});
const write = (s: demo.Source) =>
  JSON.stringify(
    {
      name: s.name,
      repo: s.repo,
      ...lists(s),
      assets: s.assets.map((e) => ({ path: e.path, ...lists(e) })),
    },
    null,
    2,
  );
const blank: demo.Source = { name: "", repo: "", assets: [] };
const brief = (names: string[]) =>
  names.length <= 2 ? names.join(", ") : `${names[0]} +${names.length - 1}`;
const trimPath = (path: string) => path.trim().replace(/^\/+|\/+$/g, "");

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

type Option = { key: string; label: string; on: boolean };
type OptionGroup = { title?: string; options: Option[] };

/** A dropdown with a checkbox per option; the first entry clears the selection. */
function MultiSelect({
  label,
  value,
  fallback,
  clearLabel,
  groups,
  onToggle,
  onClear,
  inline = false,
}: {
  label: string;
  value: string;
  fallback: string;
  clearLabel: string;
  groups: OptionGroup[];
  onToggle: (key: string) => void;
  onClear: () => void;
  inline?: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={`multi-trigger ${inline ? "inline" : ""} ${value ? "" : "unset"}`}
          aria-label={label}
        >
          <span>{value || fallback}</span>
          <ChevronDown size={13} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={inline ? "end" : "start"} className="multi-menu">
        <DropdownMenuCheckboxItem
          checked={!value}
          onSelect={(e) => e.preventDefault()}
          onCheckedChange={onClear}
        >
          {clearLabel}
        </DropdownMenuCheckboxItem>
        {groups.map((g, i) => (
          <div key={i} role="group" aria-label={g.title ?? label}>
            <DropdownMenuSeparator />
            {g.title && (
              <DropdownMenuLabel className="multi-menu-title">{g.title}</DropdownMenuLabel>
            )}
            {g.options.map((o) => (
              <DropdownMenuCheckboxItem
                key={o.key}
                checked={o.on}
                onSelect={(e) => e.preventDefault()}
                onCheckedChange={() => onToggle(o.key)}
              >
                {o.label}
              </DropdownMenuCheckboxItem>
            ))}
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Base models as removable tags plus a searchable "add" list. */
function ModelTags({
  label,
  tokens,
  unknown,
  fallback,
  groups,
  onToggle,
  onRemove,
}: {
  label: string;
  tokens: string[];
  unknown: string[];
  fallback: string;
  groups: OptionGroup[];
  onToggle: (id: string) => void;
  onRemove: (token: string) => void;
}) {
  return (
    <div className="model-tags" role="group" aria-label={label}>
      <span className="model-tags-label">Models</span>
      {tokens.length + unknown.length === 0 && <small className="muted">{fallback}</small>}
      {tokens.map((t) => (
        <button
          type="button"
          key={t}
          className="tag"
          aria-label={`Remove ${t}`}
          onClick={() => onRemove(t)}
        >
          {t}
          <X size={11} />
        </button>
      ))}
      {unknown.map((u) => (
        <button
          type="button"
          key={u}
          className="tag unknown"
          aria-label={`Remove unknown model ${u}`}
          onClick={() => onRemove(u)}
        >
          {u} · unknown
          <X size={11} />
        </button>
      ))}
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" className="tag add" aria-label={`Add model to ${label}`}>
            <Plus size={11} />
            Add
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="model-popover">
          <Command>
            <CommandInput placeholder="Search base models" />
            <CommandList>
              <CommandEmpty>No base model found.</CommandEmpty>
              {groups.map((g) => (
                <CommandGroup key={g.title} heading={g.title}>
                  {g.options.map((o) => (
                    <CommandItem
                      key={o.key}
                      value={o.label}
                      aria-selected={o.on}
                      onSelect={() => onToggle(o.key)}
                    >
                      <Check size={13} className={o.on ? "" : "invisible"} />
                      {o.label}
                    </CommandItem>
                  ))}
                </CommandGroup>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function SourceEditor({ podName }: { podName: string }) {
  const [sources, setSources] = useAtlasDialogState("sources");
  const [index, setIndex] = useAtlasDialogState("sourceIndex");
  const [view, setView] = useAtlasDialogState("sourceView");
  const [previewOpen, setPreviewOpen] = useAtlasDialogState("sourcePreview");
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
  /** Sets the types or models of the source itself or of one rule. */
  const setList = (rule: number | null, key: "types" | "models", list: string[]) => {
    if (!draft) return;
    const target = rule === null ? draft : draft.assets[rule];
    if (!target) return;
    const next = { ...target, [key]: list };
    if (rule === null) update(next as demo.Source);
    else updateRule(rule, next as demo.SourceEntry);
  };
  const typesOf = (x: { types?: string[] }) =>
    demo.assetTypes.filter((t) => (x.types ?? []).some((v) => demo.normalizeType(v) === t));
  const toggleType = (x: { types?: string[] }, t: string) =>
    demo.assetTypes.filter((v) => (v === t) !== typesOf(x).includes(v));
  const modelsOf = (x: { models?: string[] }) => {
    const picked = demo.resolveModelTokens(x.models ?? [], models);
    return { ...picked, tokens: demo.modelTokens(picked.ids, models) };
  };
  const toggleModel = (x: { models?: string[] }, id: string) => {
    const picked = modelsOf(x);
    return [
      ...demo.modelTokens(
        models.map((m) => m.id).filter((v) => (v === id) !== picked.ids.includes(v)),
        models,
      ),
      ...picked.unknown,
    ];
  };
  const removeModel = (x: { models?: string[] }, token: string) => {
    const picked = modelsOf(x);
    const drop = demo.resolveModelTokens([token], models).ids;
    return [
      ...demo.modelTokens(
        picked.ids.filter((v) => !drop.includes(v)),
        models,
      ),
      ...picked.unknown.filter((u) => u !== token),
    ];
  };
  const typeGroups = (x: { types?: string[] }): OptionGroup[] => [
    { options: demo.assetTypes.map((t) => ({ key: t, label: t, on: typesOf(x).includes(t) })) },
  ];
  const modelGroups = (x: { models?: string[] }): OptionGroup[] =>
    (["Image", "Video"] as const).map((media) => ({
      title: media,
      options: models
        .filter((m) => m.media === media)
        .map((m) => ({
          key: m.id,
          label: `${m.name} ${m.version}`,
          on: modelsOf(x).ids.includes(m.id),
        })),
    }));

  const key = draft ? demo.repoKey(draft.repo) : "";
  const remote = demo.remoteRepos[key];
  const folders = remote ? demo.repoFolders(remote.files) : [];
  const paths = remote ? demo.repoPaths(remote.files) : [];
  const sourceTypes = draft ? typesOf(draft) : [];
  const sourceModels = draft ? modelsOf(draft) : { ids: [], unknown: [], tokens: [] };
  const sourceModelNames = [...sourceModels.tokens, ...sourceModels.unknown];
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
                  {draft.assets.length === 0 && (
                    <>
                      <div className="field-pair">
                        <div className="field">
                          <span>Asset types</span>
                          <MultiSelect
                            label="Asset types"
                            value={brief(sourceTypes)}
                            fallback="Auto-detect"
                            clearLabel="Auto-detect"
                            groups={typeGroups(draft)}
                            onToggle={(t) => setList(null, "types", toggleType(draft, t))}
                            onClear={() => setList(null, "types", [])}
                          />
                        </div>
                        <div className="field">
                          <span>Base models</span>
                          <MultiSelect
                            label="Base models"
                            value={brief(sourceModelNames)}
                            fallback="Auto-detect"
                            clearLabel="Auto-detect"
                            groups={modelGroups(draft)}
                            onToggle={(id) => setList(null, "models", toggleModel(draft, id))}
                            onClear={() => setList(null, "models", [])}
                          />
                        </div>
                      </div>
                      <small className="muted step-note">
                        {sourceTypes.length || sourceModelNames.length
                          ? "Used for every file of this source unless a rule sets its own."
                          : "Auto-detect guesses from the folder, filename, file extension, file size and repository URL."}
                      </small>
                      {sourceModels.unknown.length > 0 && (
                        <div className="pick-row">
                          {sourceModels.unknown.map((u) => (
                            <button
                              type="button"
                              key={u}
                              className="tag unknown"
                              aria-label={`Remove unknown model ${u}`}
                              onClick={() => setList(null, "models", removeModel(draft, u))}
                            >
                              {u} · unknown
                              <X size={11} />
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="source-step">
                  <div className="step-title">
                    <span className="step-num">2</span>
                    <ListFilter size={14} />
                    <b>Rules</b>
                    <Badge>OPTIONAL</Badge>
                    <small className="muted">
                      {draft.assets.length
                        ? "Only these folders and files are imported · the first match wins"
                        : "No rules · the whole repository is imported"}
                    </small>
                  </div>
                  {draft.assets.length === 0 && (
                    <p className="muted rules-empty" data-testid="rules-empty">
                      The whole repository is imported with the settings above. Add a rule to import
                      only a folder or a file, with its own asset types and base models.
                    </p>
                  )}
                  <datalist id={`source-paths-${index}`}>
                    {paths.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                  {draft.assets.map((entry, i) => {
                    const types = typesOf(entry);
                    const picked = modelsOf(entry);
                    const n = matches(i);
                    return (
                      <fieldset className="rule-card" key={i} aria-label={`Rule ${i + 1}`}>
                        <div className="rule-line">
                          <span className="rule-num">{i + 1}</span>
                          <div className="path-combo">
                            <input
                              aria-label={`Rule ${i + 1} path`}
                              placeholder="Folder or file, e.g. loras/dress"
                              list={`source-paths-${index}`}
                              value={entry.path}
                              onChange={(e) => updateRule(i, { ...entry, path: e.target.value })}
                            />
                            <MultiSelect
                              inline
                              label={`Rule ${i + 1} asset types`}
                              value={brief(types)}
                              fallback={sourceTypes.length ? brief(sourceTypes) : "Auto-detect"}
                              clearLabel="Same as repository"
                              groups={typeGroups(entry)}
                              onToggle={(t) => setList(i, "types", toggleType(entry, t))}
                              onClear={() => setList(i, "types", [])}
                            />
                          </div>
                          {n !== null && (
                            <Badge tone={n ? "blue" : "warning"}>
                              {n} {n === 1 ? "file" : "files"}
                            </Badge>
                          )}
                          <Btn
                            tone="ghost"
                            aria-label={`Remove rule ${i + 1}`}
                            onClick={() =>
                              update({ ...draft, assets: draft.assets.filter((_, x) => x !== i) })
                            }
                          >
                            <X size={13} />
                          </Btn>
                        </div>
                        <ModelTags
                          label={`Rule ${i + 1} base models`}
                          tokens={picked.tokens}
                          unknown={picked.unknown}
                          fallback={
                            sourceModelNames.length
                              ? `Same as repository · ${brief(sourceModelNames)}`
                              : "Auto-detect"
                          }
                          groups={modelGroups(entry)}
                          onToggle={(id) => setList(i, "models", toggleModel(entry, id))}
                          onRemove={(t) => setList(i, "models", removeModel(entry, t))}
                        />
                      </fieldset>
                    );
                  })}
                  <div className="source-rule-actions">
                    <Btn
                      onClick={() => {
                        const taken = draft.assets.map((e) => trimPath(e.path));
                        update({
                          ...draft,
                          assets: [
                            ...draft.assets,
                            { path: folders.find((f) => !taken.includes(f)) ?? "" },
                          ],
                        });
                      }}
                    >
                      <Plus size={14} />
                      Add rule
                    </Btn>
                    <Btn onClick={() => setPreviewOpen(true)}>
                      <Eye size={14} />
                      Preview
                    </Btn>
                  </div>
                </div>
              </>
            )}

            {showJson && (
              <Btn className="source-preview-json" onClick={() => setPreviewOpen(true)}>
                <Eye size={14} />
                Preview
              </Btn>
            )}
            {previewOpen && (
              <Modal
                title="Source preview"
                eyebrow="IMPORT PREVIEW"
                wide
                close={() => setPreviewOpen(false)}
                description={`Preview of ${draft?.name.trim() || "this source"}. Remote repository data is simulated.`}
              >
                <div className="modal-body form-stack">
                  <div className="step-title">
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
                      This prototype cannot read that repository, so there is nothing to preview.
                      Pick one of the demo repositories to see what would be imported.
                    </p>
                  ) : (
                    <>
                      <p className="muted" data-testid="source-preview">
                        {count("Imported")} files imported, {count("Skipped")} skipped,{" "}
                        {count("Error")} errors. The same details appear in Import logs after
                        saving.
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
                <div className="modal-footer">
                  <Btn onClick={() => setPreviewOpen(false)}>Back to source</Btn>
                </div>
              </Modal>
            )}
          </section>
        )}
      </div>
    </>
  );
}
