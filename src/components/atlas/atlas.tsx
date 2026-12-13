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
  TriangleAlert,
  Workflow,
  ArrowRight,
  Trash2,
  Package,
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
import { Btn, Badge, Modal } from "./shared";
import { AtlasDialogs } from "./dialogs";
import {
  AtlasStoreContext,
  createAtlasStore,
  useAtlasState,
  useAtlasStore,
  syncCatalog,
  replaceCatalogs,
  installAssets,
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
  const [logs] = useAtlasState("logs");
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
  const start = (title: string, ids: string[], modelId: string | null = null) => {
    setJob({ title, ids, modelId });
    setDialog("progress");
  };
  const complete = () => {
    if (job) {
      installAssets(store, job.ids);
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
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark">
            <Layers size={22} />
          </span>
          <span>
            atlas<span className="brand-sub">MODEL WORKSPACE</span>
          </span>
          <span className="brand-divider" />
          <Badge>DEMO</Badge>
        </div>
        <div className="header-actions">
          <Btn onClick={() => setDialog("server")}>
            <span className="dot" />
            {pod?.name ?? "Select server"}
            <ChevronDown size={13} />
          </Btn>
          <span className="header-separator" />
          <Btn onClick={() => setDialog("comfy")}>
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
                  ["settings", "Application configuration", Settings],
                  ["sources", "Manage sources", Layers],
                  ["server", "Add / switch server", Server],
                  ["setup", "Update / setup ComfyUI", Terminal],
                  ["export", "Export JSON", FileJson],
                  ["logs", "Import logs", Activity],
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
            <div className="eyebrow">YOUR CREATIVE INFRASTRUCTURE</div>
            <h1>
              Server & model dashboard<span className="heading-dot">.</span>
            </h1>
            <p>Everything you need. One workspace.</p>
          </div>
          <div className="page-heading-right">
            <span className="live-label">
              <span className="dot" />
              Demo server connected
            </span>
            <Btn
              aria-label="Refresh workspace"
              onClick={() => setNotice("Demo server refreshed. All systems healthy.")}
            >
              <RefreshCw size={15} />
            </Btn>
          </div>
        </div>
        <section className="overview-grid" aria-label="Server overview">
          <article className="overview-card">
            <div className="card-label">
              <span>
                <Server size={15} />
                REMOTE SERVER
              </span>
              <Badge tone="success">CONNECTED</Badge>
            </div>
            <h2>
              NVIDIA A40 <span className="muted">46 GB</span>
            </h2>
            <div className="hardware-tags">
              <span>
                CUDA <b>13.2</b>
              </span>
              <span>
                Driver <b>595.112.13</b>
              </span>
            </div>
            <div className="overview-bottom">
              <span>Ubuntu 24.04.5 LTS</span>
              <span>
                Python <b>3.12.3</b>
              </span>
            </div>
          </article>
          <article className="overview-card">
            <div className="card-label">
              <span>
                <HardDrive size={15} />
                DISK SPACE
              </span>
              <span className="small-blue">3% used</span>
            </div>
            <h2 className="storage-number">
              382
              <span>
                {" "}
                GB <small>free / 392 GB</small>
              </span>
            </h2>
            <div className="disk-bar">
              <span />
            </div>
            <div className="overview-bottom">
              <code>/workspace</code>
              <span>10 GB in use</span>
            </div>
          </article>
          <article className="overview-card">
            <div className="card-label">
              <span>
                <Activity size={15} />
                COMFYUI
              </span>
              <Badge tone="success">RUNNING</Badge>
            </div>
            <h2 className="revision">
              c21722a
              <Btn aria-label="Open ComfyUI" tone="ghost" onClick={() => setDialog("comfy")}>
                <ArrowUpRight size={16} />
              </Btn>
            </h2>
            <code className="path-label">{settings.path}</code>
            <div className="overview-bottom">
              <span>
                Models <b>{models.filter((m) => m.installed).length}</b>
              </span>
              <span>
                Nodes <b>23</b>
              </span>
              <span>
                Port <b>{settings.port}</b>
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
            {models
              .filter((m) => m.installed)
              .slice(0, 3)
              .map((m) => (
                <button key={m.id} onClick={() => update({ model: m.id })}>
                  <span className="dot" />
                  <span>
                    {m.name} <code>{m.version}</code>
                  </span>
                  <span className="model-size">{m.size} GB</span>
                </button>
              ))}
            <button
              className="summary-link"
              onClick={() => {
                setDialog("setup");
              }}
            >
              Manage environment
              <ArrowRight size={13} />
            </button>
          </article>
        </section>
        <div className="workspace-title">
          <div>
            <Layers size={18} />
            <h2>Model library</h2>
            <Badge>{models.length} base models</Badge>
          </div>
          <div>
            <Btn tone="ghost" onClick={() => setDialog("logs")}>
              <TriangleAlert size={14} />
              <span className="warning-text">
                {logs.filter((l) => l.status !== "Imported").length} skipped
              </span>
            </Btn>
            <Btn onClick={() => setDialog("recipes")}>
              <Box size={15} />
              Recipes<Badge>{recipes.length}</Badge>
            </Btn>
            <Btn
              aria-label="Sync catalogs"
              onClick={() => {
                setNotice(`Demo catalog sync: ${demo.describeSync(syncCatalog(store))}.`);
                setDialog("logs");
              }}
            >
              <RefreshCw size={15} />
            </Btn>
          </div>
        </div>
        <section className={`library ${collapsed ? "rail-collapsed" : ""}`}>
          <aside className="model-rail">
            <div className="rail-top">
              <span>BASE MODELS</span>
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
                  {models
                    .filter((m) => media === "All" || m.media === media)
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
                          <strong>{m.name}</strong>
                          <span>
                            <code>{m.version}</code>
                            <span className={m.installed ? "installed-text" : ""}>
                              {m.installed ? "Installed" : "Not installed"}
                            </span>
                          </span>
                        </span>
                        {m.installed ? (
                          <span className="tiny-check">
                            <Check size={11} />
                          </span>
                        ) : (
                          <ChevronRight size={13} />
                        )}
                      </button>
                    ))}
                </div>
                <div className="rail-footer">
                  <span className="dot" />
                  Remote-first. Local-free.<span>All files live on your GPU server.</span>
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
                  <Badge tone={model.installed ? "success" : "neutral"}>
                    {model.installed ? "Installed" : "Available"}
                  </Badge>
                </div>
                <p>
                  {model.media === "Image"
                    ? "Build your next image. Find the right tools."
                    : "Bring your ideas to life, frame by frame."}
                </p>
              </div>
              <Btn
                tone="ghost"
                aria-label="Model details"
                onClick={() =>
                  setNotice(
                    `${model.name} ${model.version} · ${model.size} GB · ${model.media} model · Demo catalog`,
                  )
                }
              >
                <MoreHorizontal size={20} />
              </Btn>
            </header>
            {model.installed ? (
              <>
                <div className="asset-tabs">
                  {["All assets", "LoRAs", "Checkpoints", "Characters", "Workflows", "Nodes"].map(
                    (x) => (
                      <button
                        key={x}
                        className={category === x ? "active" : ""}
                        onClick={() => update({ category: x })}
                      >
                        {x}
                        {x === "All assets" && (
                          <span>{assets.filter((a) => a.model === model.id).length}</span>
                        )}
                      </button>
                    ),
                  )}
                </div>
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
                  {[
                    [installed, "Installed"],
                    [available, "Available"],
                  ].map(([items, title]) => {
                    const rows = items as demo.Asset[];
                    return (
                      rows.length > 0 && (
                        <section className="asset-section" key={String(title)}>
                          <div className="section-heading">
                            <h3>
                              {title === "Installed" && <span className="dot" />}
                              {String(title)}
                              <span>{rows.length}</span>
                            </h3>
                          </div>
                          <div className={`asset-grid ${view === "list" ? "list-view" : ""}`}>
                            {rows.map((a) => (
                              <article
                                key={a.id}
                                className={`asset-card ${selected.includes(a.id) ? `is-selected ${a.installed ? "selected-installed" : ""}` : ""}`}
                              >
                                <div className="asset-card-top">
                                  <span className={`asset-symbol ${a.type.toLowerCase()}`}>
                                    {a.type === "Workflows" ? (
                                      <Workflow size={21} />
                                    ) : a.type === "Nodes" ? (
                                      <Package size={21} />
                                    ) : a.type === "Checkpoints" ? (
                                      <Layers size={21} />
                                    ) : (
                                      <Image size={21} />
                                    )}
                                  </span>
                                  <Badge
                                    tone={
                                      a.type === "LoRAs"
                                        ? "blue"
                                        : a.type === "Workflows"
                                          ? "purple"
                                          : "neutral"
                                    }
                                  >
                                    {a.type === "LoRAs"
                                      ? "LoRA"
                                      : a.type === "Checkpoints"
                                        ? "CHECKPOINT"
                                        : a.type === "Workflows"
                                          ? "WORKFLOW"
                                          : a.type.toUpperCase()}
                                  </Badge>
                                  <input
                                    aria-label={`Select ${a.name}`}
                                    type="checkbox"
                                    checked={selected.includes(a.id)}
                                    onChange={() => {
                                      setSelectionOpen(true);
                                      setSelected((prev) => demo.toggleSelection(prev, a.id));
                                    }}
                                  />
                                </div>
                                <h4>{a.name}</h4>
                                <span className="asset-repo">{a.repo}</span>
                                <p>{a.description}</p>
                                <footer>
                                  <span>
                                    <code>{a.size}</code>
                                    {a.external && <Badge>EXTERNAL</Badge>}
                                  </span>
                                  {a.installed ? (
                                    <Btn
                                      tone="ghost"
                                      aria-label={`Uninstall ${a.name}`}
                                      onClick={() => setRemove(a)}
                                    >
                                      <Trash2 size={13} />
                                      <span>Installed</span>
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
                        </section>
                      )
                    );
                  })}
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
        <footer className="app-footer">
          <span>
            <span className="dot" />
            All systems operational <Badge>DEMO WORKSPACE</Badge>
          </span>
          <span>
            Made for the way you create.<span className="footer-version">Atlas v1.0</span>
          </span>
        </footer>
      </main>
      {model.installed && selectionOpen && !dialog && !remove && bulkRemove.length === 0 && (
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
          title={`Uninstall ${remove.name}?`}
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
              Uninstall asset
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
