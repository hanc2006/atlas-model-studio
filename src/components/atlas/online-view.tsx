import { useEffect, useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowDown,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Heart,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import * as demo from "@/lib/atlas";
import * as online from "@/lib/atlas-online";
import {
  addCatalogFile,
  filesFor,
  sourcesFor,
  useAtlasState,
  useAtlasStore,
} from "@/lib/atlas-store";
import { getOnlineAsset, searchOnlineAssets } from "@/lib/online-search.functions";
import { Badge, Btn } from "./shared";

const route = getRouteApi("/");

function TriggerWord({ word }: { word: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <code className="online-trigger">
      {word}
      <button
        type="button"
        aria-label={copied ? `Copied ${word}` : `Copy ${word}`}
        title={copied ? "Copied" : "Copy"}
        onClick={() => {
          void navigator.clipboard?.writeText(word).then(() => setCopied(true));
        }}
      >
        {copied ? <Check size={11} /> : <Copy size={11} />}
      </button>
    </code>
  );
}
const sites = ["All sites", "Hugging Face", "Civitai"];
const types = ["All types", ...online.onlineTypes];
const symbol = (type: string) => (type === "Checkpoints" ? "CK" : type === "LoRAs" ? "LR" : "WF");
const siteName = (site: online.OnlineSite) => (site === "civitai" ? "CV" : "HF");
const fileKey = (f: online.OnlineFile) => `${f.version}/${f.path}`;
type Start = (
  title: string,
  ids: string[],
  modelId: string | null,
  files: demo.RemoteFile[],
) => void;

function Menu({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (v: string) => void;
  className: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className={`multi-trigger inline ${className}`} aria-label={label}>
          <span>{value}</span>
          <ChevronDown size={13} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="multi-menu" align="end">
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {options.map((o) => (
            <DropdownMenuRadioItem value={o} key={o}>
              {o}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function OnlineView({ model, start }: { model: demo.Model; start: Start }) {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const store = useAtlasStore();
  const queryClient = useQueryClient();
  const [view, setView] = useAtlasState("view");
  const [catalogs] = useAtlasState("catalogs");
  const [assets] = useAtlasState("assets");
  const [podId] = useAtlasState("podId");
  const [serverFiles] = useAtlasState("serverFiles");
  const [, setNotice] = useAtlasState("notice");
  const sources = sourcesFor({ catalogs, podId });
  const server = filesFor({ serverFiles, podId });
  const onServer = server.map((f) => online.baseName(f.path));

  const type = types.includes(search.otype ?? "") ? search.otype! : "All types";
  const site = sites.includes(search.site ?? "") ? search.site! : "All sites";
  const sort = online.onlineSorts.find((s) => s === search.sort) ?? "Most downloaded";
  const scoped = search.base !== "off";
  const q = (search.oq ?? "").trim();
  const canSearch = online.canSearchOnline(q);
  const set = (patch: Partial<typeof search>) =>
    void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: true });
  const closeDetail = () =>
    void navigate({
      to: ".",
      search: (prev) => {
        const next = { ...prev };
        delete next.result;
        return next;
      },
      replace: true,
    });

  // The box updates at once; the address (and so the search) follows after a short pause.
  const [text, setText] = useState(search.oq ?? "");
  useEffect(() => {
    if (text === (search.oq ?? "")) return;
    const t = setTimeout(() => set({ oq: text }), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  const fetchPage = useServerFn(searchOnlineAssets);
  const fetchDetail = useServerFn(getOnlineAsset);
  const modelId = scoped ? model.id : null;
  const list = useInfiniteQuery({
    queryKey: ["online", q, modelId, type, site, sort],
    initialPageParam: {
      huggingface: null as string | null,
      civitai: null as string | null,
      first: true,
    },
    queryFn: ({ pageParam }) =>
      fetchPage({
        data: {
          q,
          modelId,
          type,
          site,
          sort,
          hfCursor: pageParam.huggingface,
          civitaiCursor: pageParam.civitai,
          first: pageParam.first,
        },
      }),
    getNextPageParam: (last) =>
      last.next.huggingface || last.next.civitai ? { ...last.next, first: false } : undefined,
    staleTime: 5 * 60_000,
    retry: 1,
    enabled: canSearch,
  });
  const pages = canSearch ? (list.data?.pages ?? []) : [];
  const results = online.mergeResults(
    pages.flatMap((p) => p.results),
    type,
    sort,
  );
  const errors = [...new Set(pages.flatMap((p) => p.errors))];

  const detailOptions = (key: string) => {
    const at = key.indexOf(":");
    const id = key.slice(at + 1);
    const detailSite: online.OnlineSite = key.startsWith("civitai:") ? "civitai" : "huggingface";
    return {
      queryKey: ["online-detail", key],
      queryFn: () => fetchDetail({ data: { site: detailSite, id } }),
      staleTime: 5 * 60_000,
      retry: 1,
    };
  };
  const openKey = search.result ?? "";
  const detail = useQuery({ ...detailOptions(openKey), enabled: openKey !== "" });
  const opened = detail.data ?? results.find((r) => r.key === openKey) ?? null;

  const download = (result: online.OnlineResult, file: online.OnlineFile, track: boolean) => {
    const name = online.baseName(file.path);
    const size = file.size || 1;
    if (track) addToCatalog(result, file, true);
    start(`Download ${name}`, [], null, [
      {
        path: demo.installPath({ type: file.type, file: name, path: file.path, external: false }),
        size,
      },
    ]);
  };
  const addToCatalog = (result: online.OnlineResult, file: online.OnlineFile, quiet = false) => {
    const current = sourcesFor(store.getState());
    const next = online.addFileToSources(current, result, file, model);
    if (next === current) {
      if (!quiet) setNotice(`${online.baseName(file.path)} is already listed in the catalog.`);
      return;
    }
    addCatalogFile(store, next, result.repo, result.commit, {
      path: file.path,
      size: file.size || 1,
    });
    if (!quiet)
      setNotice(
        `${online.baseName(file.path)} added to the catalog for ${model.name} ${model.version}.`,
      );
  };
  const [busy, setBusy] = useState("");
  const smart = async (result: online.OnlineResult) => {
    setBusy(result.key);
    try {
      const full =
        (await queryClient.fetchQuery(detailOptions(result.key)).catch(() => null)) ?? result;
      const file = online.recommendFile(full.files, {
        model,
        freeMb: online.freeDiskMb,
        onServer,
        type: type === "All types" ? undefined : type,
      });
      if (file) download(full, file, true);
      else set({ result: result.key });
    } finally {
      setBusy("");
    }
  };

  return (
    <>
      <div className="asset-toolbar">
        <div className="search-box asset-search">
          <Search size={16} />
          <input
            aria-label="Search online"
            placeholder="Search Hugging Face and Civitai…"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <span className="asset-search-total" aria-live="polite">
            {!canSearch
              ? "Type 3+ characters"
              : list.isPending
                ? "Searching…"
                : `${results.length} results`}
          </span>
          <Menu
            label="Online asset type"
            className="asset-type"
            value={type}
            options={types}
            onChange={(v) => set({ otype: v })}
          />
          <Menu
            label="Site"
            className="asset-status"
            value={site}
            options={sites}
            onChange={(v) => set({ site: v })}
          />
        </div>
        <div className="view-buttons">
          <Btn
            aria-label="Grid view"
            className={view === "grid" ? "selected" : ""}
            onClick={() => setView("grid")}
          >
            <LayoutGrid size={15} />
          </Btn>
          <Btn
            aria-label="List view"
            className={view === "list" ? "selected" : ""}
            onClick={() => setView("list")}
          >
            <List size={16} />
          </Btn>
        </div>
      </div>
      <div className="online-scope">
        {scoped ? (
          <span className="online-chip">
            Filtered for{" "}
            <b>
              {model.name} {model.version}
            </b>
            <button aria-label="Clear base-model filter" onClick={() => set({ base: "off" })}>
              <X size={11} />
            </button>
          </span>
        ) : (
          <button className="online-chip off" onClick={() => set({ base: "on" })}>
            <Plus size={11} />
            Filter for {model.name} {model.version}
          </button>
        )}
        <Menu
          label="Sort results"
          className="online-sort"
          value={sort}
          options={online.onlineSorts}
          onChange={(v) => set({ sort: v })}
        />
      </div>
      <div className="asset-scroll">
        {!canSearch && (
          <div className="empty-state">
            <Search size={28} />
            <h3>Search online assets</h3>
            <p>Type at least 3 characters to search Hugging Face and Civitai.</p>
          </div>
        )}
        {canSearch &&
          errors.map((e) => (
            <p className="online-error" role="status" key={e}>
              {e}
            </p>
          ))}
        {canSearch && list.isPending && (
          <div className="empty-state" role="status">
            <Loader2 size={26} className="online-spin" />
            <h3>Searching Hugging Face and Civitai…</h3>
          </div>
        )}
        {canSearch && list.isError && (
          <div className="empty-state" role="alert">
            <Search size={28} />
            <h3>Online search is unavailable</h3>
            <p>Hugging Face and Civitai could not be reached.</p>
            <Btn onClick={() => void list.refetch()}>Try again</Btn>
          </div>
        )}
        {canSearch && list.isSuccess && results.length === 0 && (
          <div className="empty-state">
            <Search size={28} />
            <h3>No results found</h3>
            <p>Try another search, type or site.</p>
            {scoped && <Btn onClick={() => set({ base: "off" })}>Clear base-model filter</Btn>}
          </div>
        )}
        {results.length > 0 && (
          <div className={`asset-grid online-grid ${view === "list" ? "list-view" : ""}`}>
            {results.map((r) => {
              const status = online.onlineStatus(r, sources, server, assets);
              const size = r.files.find((f) => f.primary)?.size || r.files.find((f) => f.size > 0)?.size || 0;
              return (
                <article
                  key={r.key}
                  className={`asset-card online-card ${openKey === r.key ? "is-selected" : ""}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`View ${r.name}`}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("button, a")) return;
                    set({ result: r.key });
                  }}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      set({ result: r.key });
                    }
                  }}
                >
                  <div className="asset-card-top">
                    <div className="asset-icon-column">
                      <span className={`asset-symbol ${r.type.toLowerCase()}`} title={r.type}>
                        {symbol(r.type)}
                      </span>
                    </div>
                    <div className="asset-card-copy">
                      <h4 title={r.name}>{r.name}</h4>
                      <div className="online-card-meta">
                      <span className="asset-repo online-origin">
                        {view === "grid" && <span>{r.author || "unknown"}</span>}
                        <Badge tone={r.site === "civitai" ? "purple" : "warning"}>
                          {siteName(r.site)}
                        </Badge>
                      </span>
                      {r.type === "LoRAs" && r.tasks.length > 0 && (
                        <div className="online-task-labels" aria-label="Generation tasks">
                          {r.tasks.map((task) => <Badge key={task}>{task}</Badge>)}
                        </div>
                      )}
                      </div>
                      {view === "grid" && <p>{r.description || r.tags.join(" · ")}</p>}
                    </div>
                  </div>
                  <footer>
                    <span>
                      <code className="online-stats">
                        {view === "grid" && size > 0 && <span>{demo.formatSize(size)}</span>}
                        <span title={`${r.downloads.toLocaleString("en-US")} downloads`}>
                          <ArrowDown size={9} aria-hidden />
                          {online.compactCount(r.downloads)}
                          <span className="sr-only"> downloads</span>
                        </span>
                        <span title={`${r.likes.toLocaleString("en-US")} likes`}>
                          <Heart size={9} aria-hidden />
                          {online.compactCount(r.likes)}
                          <span className="sr-only"> likes</span>
                        </span>
                      </code>
                    </span>
                    {status.installed ? (
                      <Badge tone="success">INSTALLED</Badge>
                    ) : (
                      <span className="online-card-actions">
                        {status.inCatalog && <Badge tone="blue">IN CATALOG</Badge>}
                        <Btn
                          tone={view === "list" ? "primary" : "ghost"}
                          className="online-download"
                          aria-label={`Smart Download ${r.name}`}
                          disabled={busy !== ""}
                          onClick={() => void smart(r)}
                        >
                          {busy === r.key ? (
                            <Loader2 size={13} className="online-spin" />
                          ) : (
                            <Download size={14} />
                          )}
                          {view === "list" && size > 0 ? demo.formatSize(size) : "Download"}
                        </Btn>
                      </span>
                    )}
                  </footer>
                </article>
              );
            })}
          </div>
        )}
        {canSearch && list.hasNextPage && (
          <div className="online-more">
            <Btn disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
              {list.isFetchingNextPage ? "Loading…" : "Load more"}
            </Btn>
          </div>
        )}
        <div className="library-note">
          Live results from Hugging Face and Civitai. Downloads and catalog changes are simulated.
          <Badge>DEMO</Badge>
        </div>
      </div>
      <Sheet open={openKey !== ""} onOpenChange={(o) => !o && closeDetail()}>
        <SheetContent className="online-detail" aria-describedby="online-detail-description">
          {opened ? (
            <Detail
              key={opened.key}
              result={opened}
              loading={detail.isFetching}
              failed={detail.isError}
              model={model}
              onServer={onServer}
              sources={sources}
              download={download}
              addToCatalog={addToCatalog}
            />
          ) : (
            <div className="empty-state" role="status">
              <SheetTitle>{detail.isError ? "Details unavailable" : "Loading details…"}</SheetTitle>
              <SheetDescription id="online-detail-description">
                {detail.isError || (detail.isSuccess && !detail.data)
                  ? "This result could not be loaded from its site."
                  : "Fetching versions and files."}
              </SheetDescription>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

function Detail({
  result,
  loading,
  failed,
  model,
  onServer,
  sources,
  download,
  addToCatalog,
}: {
  result: online.OnlineResult;
  loading: boolean;
  failed: boolean;
  model: demo.Model;
  onServer: string[];
  sources: demo.Source[];
  download: (r: online.OnlineResult, f: online.OnlineFile, track: boolean) => void;
  addToCatalog: (r: online.OnlineResult, f: online.OnlineFile) => void;
}) {
  const [picked, setPicked] = useAtlasState("onlineFile");
  const [track, setTrack] = useAtlasState("onlineTrack");
  const [confirm, setConfirm] = useAtlasState("onlineConfirm");
  const [more, setMore] = useState(false);
  useEffect(() => {
    setPicked("");
    setConfirm(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result.key]);
  const recommended = online.recommendFile(result.files, {
    model,
    freeMb: online.freeDiskMb,
    onServer,
  });
  const file = result.files.find((f) => fileKey(f) === picked) ?? recommended;
  const name = file ? online.baseName(file.path) : "";
  const installed = file ? onServer.includes(name) : false;
  const listed = file ? online.fileListed(sources, result.repo, file.path) : false;
  const matched = online.matchesModel(result, model);
  const updated = Date.parse(result.updated);
  const folder = file
    ? demo
        .installPath({ type: file.type, file: name, path: file.path, external: false })
        .replace(/[^/]+$/, "")
    : "";
  return (
    <>
      <header className="online-detail-head">
        <span className={`asset-symbol ${result.type.toLowerCase()}`} title={result.type}>
          {symbol(result.type)}
        </span>
        <div>
          <SheetTitle>{result.name}</SheetTitle>
          <SheetDescription id="online-detail-description">
            by {result.author || "unknown"}
            {Number.isFinite(updated) &&
              ` · updated ${formatDistanceToNow(updated, { addSuffix: true })}`}
          </SheetDescription>
          <div className="online-detail-meta">
            <Badge tone={result.site === "civitai" ? "purple" : "warning"}>
              {siteName(result.site)}
            </Badge>
            <a href={result.url} target="_blank" rel="noreferrer">
              Open on site <ExternalLink size={11} />
            </a>
          </div>
        </div>
      </header>
      <div className="online-detail-body">
        {result.previews.length > 0 && (
          <div className="online-previews">
            {result.previews.map((src) => (
              <img
                key={src}
                src={src}
                alt={`${result.name} preview`}
                loading="lazy"
                referrerPolicy="no-referrer"
                width={150}
                height={200}
              />
            ))}
          </div>
        )}
        {result.description && (
          <p className={`online-description ${more ? "open" : ""}`}>{result.description}</p>
        )}
        {result.description.length > 260 && (
          <button className="online-link" onClick={() => setMore(!more)}>
            {more ? "Show less" : "Show more"}
          </button>
        )}
        <dl className="online-facts">
          <div>
            <dt>Base model</dt>
            <dd>
              {result.baseModels.slice(0, 3).join(", ") || "Not declared"}
              <Badge tone={matched ? "success" : "neutral"}>
                {matched
                  ? `MATCHES ${model.name} ${model.version}`.toUpperCase()
                  : "MATCH NOT CONFIRMED"}
              </Badge>
            </dd>
          </div>
          <div>
            <dt>Type</dt>
            <dd>{result.type}</dd>
          </div>
          {result.type === "LoRAs" && (
            <div>
              <dt>Generation tasks</dt>
              <dd className="online-task-labels">
                {result.tasks.length > 0
                  ? result.tasks.map((task) => <Badge key={task}>{task}</Badge>)
                  : "Not declared"}
              </dd>
            </div>
          )}
          <div>
            <dt>Popularity</dt>
            <dd>
              {online.compactCount(result.downloads)} downloads ·{" "}
              {online.compactCount(result.likes)} likes
            </dd>
          </div>
          {result.license && (
            <div>
              <dt>License</dt>
              <dd>{result.license}</dd>
            </div>
          )}
          {result.triggers.length > 0 && (
            <div>
              <dt>Trigger words</dt>
              <dd className="online-tags">
                {result.triggers.map((t) => (
                  <TriggerWord key={t} word={t} />
                ))}
              </dd>
            </div>
          )}
          {result.tags.length > 0 && (
            <div>
              <dt>Tags</dt>
              <dd className="online-tags">
                {result.tags.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </dd>
            </div>
          )}
        </dl>
        <section className="online-files" aria-label="Files">
          <h3>
            FILES <span>{result.files.length}</span>
            {loading && <Loader2 size={12} className="online-spin" />}
          </h3>
          {failed && <p className="online-error">File sizes could not be loaded from the site.</p>}
          {result.files.length === 0 && !loading && (
            <p className="muted">No downloadable model or workflow files were found.</p>
          )}
          <div role="radiogroup" aria-label="File to use">
            {result.files.map((f) => {
              const key = fileKey(f);
              const here = onServer.includes(online.baseName(f.path));
              return (
                <label key={key} className={`online-file ${file === f ? "selected" : ""}`}>
                  <input
                    type="radio"
                    name="online-file"
                    checked={file === f}
                    onChange={() => {
                      setPicked(key);
                      setConfirm(false);
                    }}
                  />
                  <span className="online-file-name">
                    <code title={f.path}>{f.path}</code>
                    {f.version && <small>{[f.version, f.base].filter(Boolean).join(" · ")}</small>}
                  </span>
                  {here ? (
                    <Badge tone="success">INSTALLED</Badge>
                  ) : (
                    f === recommended && <Badge tone="blue">RECOMMENDED</Badge>
                  )}
                  <code className="online-file-size">{f.size ? demo.formatSize(f.size) : "—"}</code>
                </label>
              );
            })}
          </div>
          {file && (
            <p className="muted online-destination">
              Will be saved to <code>{folder}</code> as {file.type} for {model.name} {model.version}
              .
            </p>
          )}
        </section>
      </div>
      {file && confirm ? (
        <footer className="online-detail-foot confirm" role="group" aria-label="Confirm new source">
          <dl>
            <div>
              <dt>Source</dt>
              <dd>{result.name}</dd>
            </div>
            <div>
              <dt>File</dt>
              <dd>
                <code>{file.path}</code>
              </dd>
            </div>
            <div>
              <dt>Type</dt>
              <dd>{file.type}</dd>
            </div>
            <div>
              <dt>Base model</dt>
              <dd>
                {model.name} {model.version}
              </dd>
            </div>
          </dl>
          <p className="muted">Only this file is added, not the repository or its folders.</p>
          <div className="online-foot-actions">
            <Btn onClick={() => setConfirm(false)}>Cancel</Btn>
            <Btn
              tone="primary"
              onClick={() => {
                addToCatalog(result, file);
                setConfirm(false);
              }}
            >
              Add to catalog
            </Btn>
          </div>
        </footer>
      ) : (
        <footer className="online-detail-foot">
          <label className="online-track">
            <input type="checkbox" checked={track} onChange={(e) => setTrack(e.target.checked)} />
            Also add to catalog
          </label>
          <div className="online-foot-actions">
            <Btn disabled={!file || listed} onClick={() => setConfirm(true)}>
              <Plus size={14} />
              {listed ? "In catalog" : "Add source to catalog"}
            </Btn>
            <Btn
              tone="primary"
              disabled={!file || installed}
              title="Simulated download to the demo server"
              onClick={() => {
                if (!file) return;
                setPicked(fileKey(file));
                download(result, file, track);
              }}
            >
              <Download size={14} />
              {installed ? "Installed" : "Smart Download"}
            </Btn>
          </div>
        </footer>
      )}
    </>
  );
}
