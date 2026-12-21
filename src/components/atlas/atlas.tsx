import { useState, useEffect } from "react";
import { getRouteApi, useHydrated } from "@tanstack/react-router";
import {
  Box,
  ChevronDown,
  ArrowUpRight,
  MoreHorizontal,
  Server,
  HardDrive,
  Layers,
  Activity,
  Search,
  Download,
  Plus,
  RefreshCw,
  Check,
  SlidersHorizontal,
  LayoutGrid,
  List,
  Image,
  Video,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  ExternalLink,
  Settings,
  FileJson,
  Terminal,
  ArrowRight,
  Trash2,
  X,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";
import * as demo from "@/lib/atlas";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Btn, Badge, Modal } from "./shared";
import { AtlasDialogs } from "./dialogs";
import { ComfyPanel } from "./comfy-panel";
import { OnlineView } from "./online-view";
import { BridgeMonitor } from "./bridge-controls";
import {
  AtlasStoreContext,
  createAtlasStore,
  useAtlasState,
  useAtlasStore,
  syncCatalog,
  replaceCatalogs,
  installAssets,
  installFiles,
  uninstallAsset,
  uninstallAssets,
  type DialogKind,
} from "@/lib/atlas-store";
export type { DialogKind } from "@/lib/atlas-store";
const route = getRouteApi("/");
export function Atlas() {
  const [store] = useState(createAtlasStore);
  return (
    <AtlasStoreContext.Provider value={store}>
      <AtlasWorkspace />
    </AtlasStoreContext.Provider>
  );
}
function AtlasWorkspace() {
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const hydrated = useHydrated();
  const [models, setModels] = useAtlasState("models");
  const store = useAtlasStore();
  const [assets] = useAtlasState("assets");
  const [catalogs] = useAtlasState("catalogs");
  const [recipes, setRecipes] = useAtlasState("recipes");
  const [pods, setPods] = useAtlasState("pods");
  const [settings, setSettings] = useAtlasState("settings");
  const [podId, setPodId] = useAtlasState("podId");
  const [dialog, setDialog] = useAtlasState("dialog");
  const [comfyPanel, setComfyPanel] = useAtlasState("comfyPanel");
  const [menu, setMenu] = useAtlasState("menu");
  const [selected, setSelected] = useAtlasState("selected");
  const [selectionOpen, setSelectionOpen] = useAtlasState("selectionOpen");
  const [collapsed, setCollapsed] = useAtlasState("collapsed");
  const [view, setView] = useAtlasState("view");
  const [notice, setNotice] = useAtlasState("notice");
  const [edit, setEdit] = useAtlasState("edit");
  const [remove, setRemove] = useAtlasState("remove");
  const [bulkRemove, setBulkRemove] = useAtlasState("bulkRemove");
  const [job, setJob] = useAtlasState("job");
  const [bridge] = useAtlasState("bridge");
  const [probes] = useAtlasState("probes");
  const [liveInstall] = useAtlasState("liveInstall");
  const liveMode = !!bridge.token;
  const remote = liveMode ? probes[podId] : undefined;
  const liveValue = (value: string | number | undefined, fallback: string | number) => liveMode ? value ?? "—" : fallback;
  const diskPct = remote ? Math.round(remote.diskUsedGb / remote.diskTotalGb * 100) : 0;
  const cuda = remote?.cudaVersion.match(/CUDA Version: ([\d.]+)/)?.[1];
  const model = models.find((m) => m.id === search.model) ?? models[0]!;
  const pod = pods.find((p) => p.id === podId) ?? pods[0];
  const media = ["All", "Image", "Video"].includes(search.media ?? "") ? search.media! : "All";
  const category = [
    "All assets",
    "LoRAs",
    "Checkpoints",
    "Characters",
    "Workflows",
    "Nodes",
  ].includes(search.category ?? "")
    ? search.category!
    : "All assets";
  const status = ["All", "Installed", "Available"].includes(search.status ?? "")
    ? search.status!
    : "All";
  const filtered = demo.filterAssets(assets, model.id, category, status, search.q ?? "");
  const installed = filtered.filter((a) => a.installed);
  const available = filtered.filter((a) => !a.installed);
  const selection = demo.assetSelection(filtered, selected);
  const update = (patch: Partial<typeof search>) => {
    void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: true });
    setSelected([]);
    setSelectionOpen(false);
  };
  const tab = search.tab === "online" ? "online" : "catalog";
  const start = (
    title: string,
    ids: string[],
    modelId: string | null = null,
    files: demo.RemoteFile[] = [],
  ) => {
    setJob({ title, ids, modelId, files });
    setDialog("progress");
  };
  const complete = () => {
    if (job) {
      installAssets(store, job.ids);
      installFiles(store, job.files);
      if (job.modelId)
        setModels((prev) =>
          prev.map((m) => (m.id === job.modelId ? { ...m, installed: true } : m)),
        );
    }
    setSelected([]);
    setSelectionOpen(false);
    setNotice("Demo installation complete. Your workspace is up to date.");
  };
  const backup: demo.Backup = {
    pods,
    catalogs: Object.fromEntries(pods.map((p) => [p.id, catalogs[p.id] ?? demo.defaultSources])),
    stacks: settings.stacks,
    recipes,
    paths: { path: settings.path, port: settings.port, script: settings.script },
    tokens: { hf: settings.hf, github: settings.github },
  };
  const applyBackup = (data: demo.Backup) => {
    setPods(data.pods);
    setRecipes(data.recipes);
    setSettings((prev) => ({
      ...prev,
      ...data.paths,
      ...data.tokens,
      stacks: data.stacks,
    }));
    replaceCatalogs(store, data.catalogs);
    setNotice("Demo configuration imported. Omitted sections were preserved.");
  };
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        document.querySelector<HTMLInputElement>('[aria-label="Search assets"]')?.focus();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(t);
  }, [notice]);
  return (
    <div className="atlas-app">
      <BridgeMonitor />
      <header className={`app-header ${liveInstall ? "has-install" : ""}`}>
        <div className="brand">
          <span className="brand-mark">
            <Layers size={22} />
          </span>
          <span>
            atlas<span className="brand-sub">MODEL WORKSPACE</span>
          </span>
          <span className="brand-divider" />
          <Badge>{liveMode ? <>LIVE SSH<span className="install-status-label"> · DEMO ASSETS</span></> : "DEMO"}</Badge>
        </div>
        <div className="header-actions">
          {liveInstall && <Btn className="install-status" aria-label={`Installation ${liveInstall.snapshot.status}`} onClick={() => { setPodId(liveInstall.podId); setDialog("setup"); }}><Terminal size={14} /><span className="install-status-label">Installation {liveInstall.snapshot.status}</span></Btn>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Btn aria-label={`Select pod: ${pod?.name ?? "None"}`}>
                <span className="dot" />
                {pod?.name ?? "Select server"}
                <ChevronDown size={13} />
              </Btn>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="multi-menu" align="end">
              <DropdownMenuRadioGroup value={podId} onValueChange={setPodId}>
                {pods.map((server) => (
                  <DropdownMenuRadioItem key={server.id} value={server.id}>
                    {server.name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <Btn
            aria-label="Sync catalogs"
            onClick={() => {
              setNotice(`Demo catalog sync: ${demo.describeSync(syncCatalog(store))}.`);
              setDialog("logs");
            }}
          >
            <RefreshCw size={15} />
          </Btn>
          <span className="header-separator" />
          <Btn onClick={() => setComfyPanel("open")}>
            <span className="dot" />
            ComfyUI
            <ArrowUpRight size={14} />
          </Btn>
          <div className="menu-wrap">
            <Btn aria-label="Workspace menu" onClick={() => setMenu(!menu)}>
              <MoreHorizontal size={19} />
            </Btn>
            {menu && (
              <div className="utility-menu">
                {[
                  ["settings", "Settings", Settings],
                  ["sources", "Sources", Layers],
                  ["install", "Install model", Download],
                  ["recipes", "Recipes", Box],
                  ["server", "Servers", Server],
                  ["setup", "Setup", Terminal],
                  ["export", "Export", FileJson],
                  ["logs", "Logs", Activity],
                ].map(([id, label, Icon]) => {
                  const I = Icon as typeof Settings;
                  return (
                    <button
                      key={String(id)}
                      onClick={() => {
                        setDialog(id as DialogKind);
                        setMenu(false);
                      }}
                    >
                      <I size={16} />
                      {String(label)}
                      {id === "recipes" && <Badge>{recipes.length}</Badge>}
                      {id === "server" && <Badge>{pods.length}</Badge>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="atlas-main">
        <div className="page-heading">
          <div>
            <h1>
              Server & model dashboard<span className="heading-dot">.</span>
            </h1>
            <p>Everything you need. One workspace.</p>
          </div>
        </div>
        <section className="overview-grid" aria-label="Server overview">
          <article className="overview-card remote-server-card">
            <div className="card-label">
              <span>
                <Server size={15} />
                REMOTE SERVER
              </span>
              <Badge tone={remote ? "success" : "neutral"}>{liveMode ? remote ? "LIVE SSH" : "NOT CHECKED" : "DEMO"}</Badge>
            </div>
            <h2>
              {liveValue(remote?.gpuName, "NVIDIA A40")} <span className="muted">{liveValue(remote?.gpuVram, "46 GB")}</span>
            </h2>
            <div className="hardware-tags">
              <span>
                CUDA <b>{liveValue(cuda, "13.2")}</b>
              </span>
              <span>
                Driver <b>{liveValue(remote?.cudaDriver, "595.112.13")}</b>
              </span>
            </div>
            <div className="server-resources overview-footer">
              <TooltipProvider delayDuration={100}>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button className="processor-details" aria-label={`Processor details: ${liveValue(remote?.cpuCount, 12)} vCPUs`}>
                      <span>vCPU</span>
                      <strong>{liveValue(remote?.cpuCount, 12)}</strong>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="model-distribution-tooltip">
                    {liveValue(remote?.processor, "AMD EPYC 7443 24-Core Processor")}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
              <div>
                <span>Memory</span>
                <strong>{liveValue(remote?.memoryGb, 62)} GB</strong>
              </div>
            </div>
          </article>
          <article className="overview-card environment-card">
            <div className="card-label">
              <span>
                <HardDrive size={15} />
                ENVIRONMENT
              </span>
              <span className="small-blue">{liveValue(remote ? diskPct : undefined, 3)}% used</span>
            </div>
            <h2 className="storage-number">
              {liveValue(remote?.diskFreeGb, 382)}
              <span>
                {" "}
                GB <small>{liveValue(remote?.diskUsedGb, 10)}/{liveValue(remote?.diskTotalGb, 392)} GB</small>
              </span>
            </h2>
            <div className="disk-bar">
              <span style={liveMode ? { width: `${diskPct}%`, minWidth: 0 } : undefined} />
            </div>
            <div className="environment-software overview-footer">
              <span>{liveValue(remote?.os, "Ubuntu 24.04.5 LTS")}</span>
              <span>{liveValue(remote?.pythonVersion, "Python 3.12.3")}</span>
            </div>
          </article>
          <article className="overview-card">
            <div className="card-label">
              <span>
                <Activity size={15} />
                COMFYUI
              </span>
              <Badge tone={remote?.comfyRunning ? "success" : "neutral"}>{liveMode ? remote ? remote.comfyRunning ? "RUNNING" : "STOPPED" : "NOT CHECKED" : "DEMO"}</Badge>
            </div>
            <h2 className="revision">
              {liveValue(remote ? remote.comfyVersion || "Not installed" : undefined, "c21722a")}
              <Btn aria-label="Open ComfyUI" tone="ghost" onClick={() => setComfyPanel("open")}>
                <ArrowUpRight size={16} />
              </Btn>
            </h2>
            <code className="path-label">{liveValue(remote?.comfyPath, settings.path)}</code>
            <div className="overview-bottom overview-footer">
              <span>
                Models <b>{liveValue(remote?.remoteModelsCount, models.filter((m) => m.installed).length)}</b>
              </span>
              <span>
                Nodes <b>{liveValue(remote?.customNodesCount, 23)}</b>
              </span>
              <span>
                Port <b>{liveValue(remote?.comfyPort, settings.port)}</b>
              </span>
            </div>
          </article>
          <article className="overview-card base-summary">
            <div className="card-label">
              <span>
                <Layers size={15} />
                BASE MODELS
              </span>
              <Badge>
                {models.filter((m) => m.installed).length} / {models.length}
              </Badge>
            </div>
            <p className="model-bar-caption">{liveMode ? "Demo catalog models (not the SSH scan)" : "Installed models on this server"}</p>
            <TooltipProvider delayDuration={100} disableHoverableContent>
              <div className="model-distribution" role="group" aria-label="Installed model distribution">
                {demo.installedModelList(models, "All").map((m) => (
                  <Tooltip key={m.id}>
                    <TooltipTrigger asChild>
                      <button
                        className="model-distribution-segment"
                        style={{ flexGrow: m.size }}
                        aria-label={`View ${m.name} ${m.version}`}
                        onClick={() => update({ model: m.id })}
                      />
                    </TooltipTrigger>
                    <TooltipContent className="model-distribution-tooltip">
                      <strong>{m.name} {m.version}</strong>
                      <span>{m.size} GB</span>
                      <span>{assets.filter((asset) => asset.model === m.id && asset.installed).length} installed assets</span>
                      <div className="model-asset-stats">
                        {demo.modelAssetStats(assets, m.id).map((stat) => (
                          <span key={stat.label}>{stat.label} <b>{stat.count}</b></span>
                        ))}
                      </div>
                    </TooltipContent>
                  </Tooltip>
                ))}
              </div>
            </TooltipProvider>
            <button
              className="summary-link overview-footer"
              onClick={() => {
                setDialog("install");
              }}
            >
              Manage Models
              <ArrowRight size={13} />
            </button>
          </article>
        </section>
        <section className={`library ${collapsed ? "rail-collapsed" : ""}`}>
          <aside className="model-rail">
            <div className="rail-top">
              <div className="rail-title">
                <Layers size={18} />
                <h2>Model library</h2>
              </div>
              <Btn
                tone="ghost"
                aria-label={collapsed ? "Expand model sidebar" : "Collapse model sidebar"}
                onClick={() => setCollapsed(!collapsed)}
              >
                {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
              </Btn>
            </div>
            {!collapsed && (
              <>
                <div className="segments media-segments">
                  {["All", "Image", "Video"].map((x) => (
                    <button
                      className={media === x ? "active" : ""}
                      key={x}
                      onClick={() => update({ media: x })}
                    >
                      {x}
                    </button>
                  ))}
                </div>
                <div className="model-list">
                  {demo.installedModelList(models, media)
                    .map((m) => (
                      <button
                        key={m.id}
                        aria-label={`Select ${m.name} ${m.version}`}
                        className={`model-item ${model.id === m.id ? "active" : ""}`}
                        onClick={() => update({ model: m.id })}
                      >
                        <span className={`model-icon ${m.media.toLowerCase()}`}>
                          {m.media === "Image" ? <Image size={17} /> : <Video size={17} />}
                        </span>
                        <span className="model-copy">
                          <strong>{m.name} <code>{m.version}</code></strong>
                          <span className="model-asset-stats" aria-label={`Installed assets for ${m.name} ${m.version}`}>
                            {demo.modelAssetStats(assets, m.id).map((stat) => (
                              <span key={stat.label} title={`${stat.type}: ${stat.count} installed`}>
                                {stat.label} <b>{stat.count}</b>
                              </span>
                            ))}
                          </span>
                        </span>
                        <ChevronRight size={13} />
                      </button>
                    ))}
                </div>
              </>
            )}
          </aside>
          <div className="asset-workspace">
            <header className="model-heading">
              <div className="selected-model-icon">
                {model.media === "Image" ? <Image size={24} /> : <Video size={24} />}
              </div>
              <div>
                <div className="model-title">
                  <h2>{model.name}</h2>
                  <Badge>{model.version}</Badge>
                </div>
                <p>
                  {model.media === "Image"
                    ? "Build your next image. Find the right tools."
                    : "Bring your ideas to life, frame by frame."}
                </p>
              </div>
            </header>
            {model.installed && (
              <div className="view-tabs" role="tablist" aria-label="Asset views">
                {(["catalog", "online"] as const).map((value) => (
                  <button
                    key={value}
                    role="tab"
                    aria-selected={tab === value}
                    className={tab === value ? "active" : ""}
                    onClick={() => update({ tab: value })}
                  >
                    {value === "catalog" ? "Catalog" : "Online"}
                  </button>
                ))}
              </div>
            )}
            {model.installed && tab === "online" ? (
              <OnlineView model={model} start={start} />
            ) : model.installed ? (
              <>
                <div className="asset-toolbar">
                  <div className="search-box asset-search">
                    <Search size={16} />
                    <input
                      aria-label="Search assets"
                      placeholder="Search assets or repositories…"
                      value={search.q ?? ""}
                      onChange={(e) => update({ q: e.target.value })}
                    />
                    <span className="asset-search-total" aria-live="polite">
                      {filtered.length} assets
                    </span>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          className="multi-trigger inline asset-type"
                          aria-label="Asset type"
                        >
                          <span>{category === "All assets" ? "All types" : category}</span>
                          <ChevronDown size={13} />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent className="multi-menu" align="end">
                        <DropdownMenuRadioGroup
                          value={category}
                          onValueChange={(value) => update({ category: value })}
                        >
                          {["All assets", "LoRAs", "Checkpoints", "Characters", "Workflows", "Nodes"].map((value) => (
                            <DropdownMenuRadioItem value={value} key={value}>
                              {value === "All assets" ? "All types" : value}
                            </DropdownMenuRadioItem>
                          ))}
                        </DropdownMenuRadioGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          className="multi-trigger inline asset-status"
                          aria-label="Asset status"
                        >
                          <span>{status === "All" ? "All availability" : status}</span>
                          <ChevronDown size={13} />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent className="multi-menu" align="end">
                        <DropdownMenuRadioGroup
                          value={status}
                          onValueChange={(value) => update({ status: value })}
                        >
                          {["All", "Installed", "Available"].map((value) => (
                            <DropdownMenuRadioItem value={value} key={value}>
                              {value}
                            </DropdownMenuRadioItem>
                          ))}
                        </DropdownMenuRadioGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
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
                <div className="asset-availability-summary" aria-label="Asset availability totals">
                  <span>Installed <Badge tone="success">{installed.length}</Badge></span>
                  <span>Available <Badge>{available.length}</Badge></span>
                </div>
                <div className="asset-scroll">
                  {filtered.length === 0 && (
                    <div className="empty-state">
                      <Search size={28} />
                      <h3>No assets found</h3>
                      <p>Try another search or filter.</p>
                      <Btn onClick={() => update({ q: "", category: "All assets", status: "All" })}>
                        Clear filters
                      </Btn>
                    </div>
                  )}
                  <div className={`asset-grid ${view === "list" ? "list-view" : ""}`}>
                            {filtered.map((a) => (
                              <article
                                key={a.id}
                                className={`asset-card ${selected.includes(a.id) ? `is-selected ${a.installed ? "selected-installed" : ""}` : ""}`}
                                role="button"
                                tabIndex={0}
                                aria-label={`Select ${a.name}`}
                                aria-pressed={selected.includes(a.id)}
                                onClick={(event) => {
                                  if ((event.target as HTMLElement).closest("button, a")) return;
                                  setSelectionOpen(true);
                                  setSelected((prev) => demo.toggleSelection(prev, a.id));
                                }}
                                onKeyDown={(event) => {
                                  if (event.target !== event.currentTarget) return;
                                  if (event.key === "Enter" || event.key === " ") {
                                    event.preventDefault();
                                    setSelectionOpen(true);
                                    setSelected((prev) => demo.toggleSelection(prev, a.id));
                                  }
                                }}
                              >
                                <div className="asset-card-top">
                                  <div className="asset-icon-column">
                                    <span
                                      className={`asset-symbol ${a.type.toLowerCase()}`}
                                      title={a.type}
                                    >
                                    {a.type === "Checkpoints"
                                      ? "CK"
                                      : a.type === "LoRAs"
                                        ? "LR"
                                        : a.type === "Workflows"
                                          ? "WF"
                                          : a.type === "Nodes"
                                            ? "CN"
                                            : "CH"}
                                    </span>
                                    {a.external && view === "grid" && <Badge>EXTERNAL</Badge>}
                                  </div>
                                  <div className="asset-card-copy">
                                    <h4 title={a.name}>{a.name}</h4>
                                    <span className="asset-repo">
                                      {a.installed && <Badge tone="success"><Check size={8} role="img" aria-label="Installed" /></Badge>}
                                      {a.external && view === "list" ? <Badge>EXTERNAL</Badge> : a.repo}
                                    </span>
                                    <p>
                                      {a.description}
                                    </p>
                                  </div>
                                </div>
                                <footer>
                                  <span>
                                    <code>{a.size}</code>
                                  </span>
                                  {a.installed ? (
                                    <Btn
                                      tone="danger"
                                      aria-label={`Delete ${a.name}`}
                                      onClick={() => setRemove(a)}
                                    >
                                      <Trash2 size={13} />
                                      <span>Delete</span>
                                    </Btn>
                                  ) : (
                                    <Btn
                                      tone="ghost"
                                      aria-label={`Download ${a.name}`}
                                      onClick={() => start(`Download ${a.name}`, [a.id])}
                                    >
                                      <Download size={14} />
                                      Download
                                    </Btn>
                                  )}
                                </footer>
                              </article>
                            ))}
                  </div>
                  <div className="library-note">
                    <HardDrive size={13} />
                    Demo downloads only. No remote files are changed.<Badge>DEMO</Badge>
                  </div>
                </div>
              </>
            ) : (
              <div className="empty-state install-empty">
                <div className="empty-icon">
                  <Download size={26} />
                </div>
                <Badge>{model.media.toUpperCase()} MODEL</Badge>
                <h3>
                  {model.name} {model.version} is not installed
                </h3>
                <p>
                  Install the base model on your remote ComfyUI server to explore its LoRAs,
                  checkpoints, workflows, and more.
                </p>
                <Btn
                  tone="primary"
                  onClick={() =>
                    start(
                      `Install ${model.name} ${model.version}`,
                      assets
                        .filter((a) => a.model === model.id)
                        .slice(0, 3)
                        .map((a) => a.id),
                      model.id,
                    )
                  }
                >
                  <Download size={16} />
                  Install model
                  <ArrowRight size={16} />
                </Btn>
                <span className="muted">{model.size} GB · Simulated installation</span>
              </div>
            )}
          </div>
        </section>
      </main>
      {model.installed && tab === "catalog" && selectionOpen && selection.hasSelection && !dialog && !remove && bulkRemove.length === 0 && (
        <div className="asset-action-bar" role="region" aria-label="Selected asset actions">
          <Btn
            tone="ghost"
            aria-pressed={selection.allSelected}
            onClick={() => setSelected(selection.toggled)}
          >
            {selection.allSelected ? "Clear" : "All"}
          </Btn>
          <Btn
            tone="danger"
            disabled={selection.remove.length === 0}
            title="Remove selected installed assets from the demo server"
            onClick={() => setBulkRemove(selection.remove)}
          >
            <Trash2 size={14} />
            Delete
            <span className="asset-action-count" aria-live="polite">
              {selection.remove.length}
            </span>
          </Btn>
          <Btn
            tone="primary"
            disabled={selection.download.length === 0}
            title="Simulate downloading selected available assets"
            onClick={() => start("Download selected assets", selection.download)}
          >
            <Download size={14} />
            Download
            <span className="asset-action-count" aria-live="polite">
              {selection.download.length}
            </span>
          </Btn>
          <Btn
            tone="ghost"
            aria-label="Close selection bar"
            onClick={() => {
              setSelected([]);
              setSelectionOpen(false);
            }}
          >
            <X size={16} />
          </Btn>
        </div>
      )}
      {notice && (
        <div className="toast" role="status">
          <Check size={17} />
          {notice}
          <button aria-label="Dismiss notification" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}
      {remove && (
        <Modal
          title={`Delete ${remove.name}?`}
          eyebrow="REMOVE ASSET"
          close={() => setRemove(null)}
        >
          <div className="modal-body">
            <p>
              This removes the asset from this demo session only. No remote file will be deleted.
            </p>
            <code>
              {settings.path}/{demo.installPath(remove)}
            </code>
          </div>
          <div className="modal-footer">
            <Btn onClick={() => setRemove(null)}>Cancel</Btn>
            <Btn
              tone="danger"
              onClick={() => {
                uninstallAsset(store, remove);
                setRemove(null);
                setNotice("Asset removed from the demo workspace.");
              }}
            >
              Delete asset
            </Btn>
          </div>
        </Modal>
      )}
      {bulkRemove.length > 0 && (
        <Modal
          title={`Delete ${bulkRemove.length} installed ${bulkRemove.length === 1 ? "asset" : "assets"}?`}
          eyebrow="REMOVE SELECTED ASSETS"
          close={() => setBulkRemove([])}
        >
          <div className="modal-body">
            <p>
              Only selected installed assets will be removed from this demo server. Available assets
              stay in the catalog. No remote files are deleted.
            </p>
            <ul>
              {bulkRemove.map((a) => (
                <li key={a.id}>{a.name}</li>
              ))}
            </ul>
          </div>
          <div className="modal-footer">
            <Btn onClick={() => setBulkRemove([])}>Cancel</Btn>
            <Btn
              tone="danger"
              onClick={() => {
                uninstallAssets(store, bulkRemove);
                setBulkRemove([]);
                setSelected([]);
                setSelectionOpen(false);
                setNotice("Selected installed assets removed from the demo server.");
              }}
            >
              Delete assets
            </Btn>
          </div>
        </Modal>
      )}
      {hydrated && comfyPanel !== "closed" && <ComfyPanel />}
      {hydrated && dialog && (
        <AtlasDialogs
          key={dialog}
          dialog={dialog}
          setDialog={setDialog}
          recipes={recipes}
          setRecipes={setRecipes}
          edit={edit}
          setEdit={setEdit}
          pods={pods}
          setPods={setPods}
          podId={podId}
          setPodId={setPodId}
          settings={settings}
          setSettings={setSettings}
          backup={backup}
          applyBackup={applyBackup}
          notice={setNotice}
          start={start}
          job={job}
          complete={complete}
        />
      )}
    </div>
  );
}
