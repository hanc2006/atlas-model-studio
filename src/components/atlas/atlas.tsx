import { useEffect, useState } from "react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  Server,
  Terminal,
  Download,
  Layers,
  Settings,
  FileText,
  Upload,
  Trash2,
  ExternalLink,
  Search,
  RefreshCw,
} from "lucide-react";
import * as atlas from "@/lib/atlas";
import {
  useAtlasState,
  useAtlasStore,
  selectFilteredWorkspace,
  buildBackupFromStore,
  applyBackupToStore,
  startDownloadJob,
  completeDownloadJob,
  syncCatalog,
  uninstallAssets,
  applyProbeResult,
} from "@/lib/atlas-store";
import {
  deleteRemoteAssetsFn,
  openComfyTunnelFn,
  probeServerFn,
} from "@/functions/ssh.functions";
import { AtlasDialogs } from "./dialogs";
import { Badge, Btn, Modal } from "./shared";

export function AtlasWorkspace() {
  const store = useAtlasStore();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as {
    model?: string;
    category?: string;
    status?: string;
    q?: string;
  };

  const [models] = useAtlasState("models");
  const [assets] = useAtlasState("assets");
  const [recipes, setRecipes] = useAtlasState("recipes");
  const [pods, setPods] = useAtlasState("pods");
  const [podId, setPodId] = useAtlasState("podId");
  const [settings, setSettings] = useAtlasState("settings");
  const [dialog, setDialog] = useAtlasState("dialog");
  const [edit, setEdit] = useAtlasState("edit");
  const [job] = useAtlasState("job");
  const [notice, setNotice] = useAtlasState("notice");
  const [selected, setSelected] = useAtlasState("selected");
  const [remove, setRemove] = useAtlasState("remove");
  const [bulkRemove, setBulkRemove] = useAtlasState("bulkRemove");
  const [probes] = useAtlasState("probes");
  const [view, setView] = useAtlasState("view");

  const [probing, setProbing] = useState(false);
  const [deletingRemote, setDeletingRemote] = useState(false);
  const [openingComfy, setOpeningComfy] = useState(false);

  const activePod = pods.find((p) => p.id === podId) ?? pods[0] ?? null;
  const activeProbe = activePod ? probes[activePod.id] : undefined;

  const model = models.find((m) => m.id === search.model) ?? models[0]!;
  const category = search.category ?? "All assets";
  const status = search.status ?? "All";
  const query = search.q ?? "";

  // Filtering & selection delegated to atlas-store
  const { filtered, installed, available, selection } = selectFilteredWorkspace(
    { assets, selected },
    model.id,
    category,
    status,
    query,
  );

  // Auto-dismiss toast notices
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(t);
  }, [notice, setNotice]);

  const updateSearch = (patch: Partial<typeof search>) => {
    void navigate({
      search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }),
      replace: true,
    });
  };

  const handleRefreshProbe = async () => {
    if (!activePod?.host) {
      setDialog("server");
      return;
    }
    setProbing(true);
    try {
      const res = await probeServerFn({
        data: {
          sshHost: activePod.host,
          sshPort: Number(activePod.port) || 22,
          sshUser: activePod.user || "root",
          sshKeyPath: activePod.key || undefined,
          remoteBaseDir: activePod.base || "/workspace",
          comfyPort: Number(settings.port) || 8188,
        },
      });
      applyProbeResult(store, activePod.id, res);
      setNotice(`Synced remote state from ${res.host}.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Remote SSH probe failed.");
    } finally {
      setProbing(false);
    }
  };

  const handleOpenComfyUI = async () => {
    if (!activePod?.host) {
      setDialog("server");
      return;
    }
    setOpeningComfy(true);
    try {
      const tunnel = await openComfyTunnelFn({
        data: {
          sshHost: activePod.host,
          sshPort: Number(activePod.port) || 22,
          sshUser: activePod.user || "root",
          sshKeyPath: activePod.key || undefined,
          remoteBaseDir: activePod.base || "/workspace",
          comfyPort: Number(activeProbe?.comfyPort || settings.port) || 8188,
        },
      });
      window.open(tunnel.url, "_blank", "noopener,noreferrer");
      setNotice(`ComfyUI tunnel active at ${tunnel.url}`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not open ComfyUI SSH tunnel.");
    } finally {
      setOpeningComfy(false);
    }
  };

  const handleConfirmDelete = async (targets: atlas.Asset[]) => {
    if (!targets.length) return;
    setDeletingRemote(true);
    try {
      if (activePod?.host) {
        const grouped = new Map<
          "LORA" | "CHARACTER" | "CHECKPOINT" | "WORKFLOW" | "NODE",
          string[]
        >();
        for (const item of targets) {
          if (!item.installed) continue;
          const mapped =
            item.type === "LoRAs"
              ? "LORA"
              : item.type === "Characters"
                ? "CHARACTER"
                : item.type === "Checkpoints"
                  ? "CHECKPOINT"
                  : item.type === "Workflows"
                    ? "WORKFLOW"
                    : "NODE";
          const relPath = item.path.replace(
            /^(models\/(loras|checkpoints)|user\/default\/workflows|custom_nodes)\//,
            "",
          );
          grouped.set(mapped, [...(grouped.get(mapped) ?? []), relPath]);
        }

        for (const [assetType, paths] of grouped.entries()) {
          await deleteRemoteAssetsFn({
            data: {
              sshHost: activePod.host,
              sshPort: Number(activePod.port) || 22,
              sshUser: activePod.user || "root",
              sshKeyPath: activePod.key || undefined,
              remoteBaseDir: activePod.base || "/workspace",
              comfyPort: Number(settings.port) || 8188,
              comfyPath: settings.path || `${activePod.base || "/workspace"}/ComfyUI`,
              assetType,
              paths,
            },
          });
        }
      }

      uninstallAssets(store, targets);
      setSelected((prev) => prev.filter((id) => !targets.some((t) => t.id === id)));
      setRemove(null);
      setBulkRemove([]);
      setNotice(`Removed ${targets.length} asset(s) from remote server.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Remote delete failed.");
    } finally {
      setDeletingRemote(false);
    }
  };

  return (
    <div className="atlas-shell">
      {/* Top Server & Action Header */}
      <header className="atlas-topbar">
        <div className="atlas-brand">
          <strong>HF Model Atlas</strong>
          <Badge tone={activePod ? "success" : "neutral"}>
            {activePod ? `${activePod.name} · ${activePod.host}` : "NO SERVER CONNECTED"}
          </Badge>
          {activeProbe?.gpuName && <Badge tone="blue">{activeProbe.gpuName}</Badge>}
        </div>

        <div className="atlas-actions">
          <Btn onClick={() => setDialog("server")}>
            <Server size={14} />
            {activePod ? "Switch Server" : "Connect Server"}
          </Btn>

          <Btn
            disabled={!activePod || probing}
            onClick={() => void handleRefreshProbe()}
          >
            <RefreshCw size={14} className={probing ? "spin" : ""} />
            {probing ? "Scanning…" : "Scan Remote"}
          </Btn>

          <Btn disabled={!activePod} onClick={() => setDialog("setup")}>
            <Terminal size={14} />
            ComfyUI Setup
          </Btn>

          <Btn
            tone="primary"
            disabled={!activePod || openingComfy}
            onClick={() => void handleOpenComfyUI()}
          >
            <ExternalLink size={14} />
            {openingComfy ? "Opening Tunnel…" : "Open ComfyUI"}
          </Btn>

          <Btn onClick={() => setDialog("recipes")}>
            <Layers size={14} />
            Recipes
          </Btn>

          <Btn onClick={() => setDialog("logs")}>
            <FileText size={14} />
            Logs
          </Btn>

          <Btn onClick={() => setDialog("export")}>
            <Upload size={14} />
            Export
          </Btn>

          <Btn onClick={() => setDialog("settings")} aria-label="Settings">
            <Settings size={14} />
          </Btn>
        </div>
      </header>

      {/* Model Family Tabs */}
      <nav className="atlas-model-bar" aria-label="Base models">
        <div className="segments">
          {models.map((m) => (
            <button
              key={m.id}
              className={m.id === model.id ? "active" : ""}
              onClick={() => updateSearch({ model: m.id })}
            >
              {m.name} {m.version}
              {m.installed && <Badge tone="success">INSTALLED</Badge>}
            </button>
          ))}
        </div>
      </nav>

      {/* Filter & Bulk Action Toolbar */}
      <section className="atlas-toolbar">
        <div className="segments">
          {["All assets", "Checkpoints", "LoRAs", "Workflows", "Nodes", "Characters"].map(
            (cat) => (
              <button
                key={cat}
                className={category === cat ? "active" : ""}
                onClick={() => updateSearch({ category: cat })}
              >
                {cat}
              </button>
            ),
          )}
        </div>

        <div className="segments">
          {(
            [
              ["All", filtered.length],
              ["Installed", installed.length],
              ["Available", available.length],
            ] as const
          ).map(([st, count]) => (
            <button
              key={st}
              className={status === st ? "active" : ""}
              onClick={() => updateSearch({ status: st })}
            >
              {st} <Badge>{count}</Badge>
            </button>
          ))}
        </div>

        <div className="atlas-search">
          <Search size={14} />
          <input
            type="search"
            value={query}
            placeholder="Filter assets…"
            onChange={(e) => updateSearch({ q: e.target.value })}
          />
        </div>

        <Btn
          onClick={() => {
            const res = syncCatalog(store);
            setNotice(`Catalog synced: ${atlas.describeSync(res)}.`);
          }}
        >
          Sync Catalog
        </Btn>

        {selection.hasSelection && (
          <div className="bulk-actions">
            {selection.download.length > 0 && (
              <Btn
                tone="primary"
                onClick={() =>
                  startDownloadJob(
                    store,
                    `Download ${selection.download.length} asset(s)`,
                    selection.download,
                  )
                }
              >
                <Download size={14} />
                Download ({selection.download.length})
              </Btn>
            )}
            {selection.remove.length > 0 && (
              <Btn tone="danger" onClick={() => setBulkRemove(selection.remove)}>
                <Trash2 size={14} />
                Remove ({selection.remove.length})
              </Btn>
            )}
          </div>
        )}
      </section>

      {/* Asset Grid / List */}
      <main className={`atlas-assets ${view}`}>
        <div className="assets-header">
          <label>
            <input
              type="checkbox"
              checked={selection.allSelected}
              onChange={() => setSelected(selection.toggled)}
            />
            Select all ({filtered.length})
          </label>
          <div className="segments">
            <button className={view === "grid" ? "active" : ""} onClick={() => setView("grid")}>
              Grid
            </button>
            <button className={view === "list" ? "active" : ""} onClick={() => setView("list")}>
              List
            </button>
          </div>
        </div>

        <div className="asset-cards">
          {filtered.map((asset) => {
            const isChecked = selected.includes(asset.id);
            return (
              <article
                key={asset.id}
                className={`asset-card ${asset.installed ? "installed" : ""}`}
              >
                <div className="card-label">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => setSelected((prev) => atlas.toggleSelection(prev, asset.id))}
                  />
                  <Badge tone="blue">{asset.type}</Badge>
                  <span>{asset.size}</span>
                  {asset.installed && <Badge tone="success">ON SERVER</Badge>}
                </div>

                <h3>{asset.name}</h3>
                <p className="muted">{asset.description}</p>
                <code>{atlas.installPath(asset)}</code>

                <div className="card-actions">
                  {asset.installed ? (
                    <Btn tone="danger" onClick={() => setRemove(asset)}>
                      <Trash2 size={13} />
                      Remove
                    </Btn>
                  ) : (
                    <Btn
                      tone="primary"
                      onClick={() =>
                        startDownloadJob(store, `Download ${asset.name}`, [asset.id])
                      }
                    >
                      <Download size={13} />
                      Install
                    </Btn>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </main>

      {/* Single / Bulk Remote Delete Confirmation Modal */}
      {(remove || bulkRemove.length > 0) && (
        <Modal
          title="Remove remote assets"
          eyebrow="SSH DELETE"
          close={() => {
            if (!deletingRemote) {
              setRemove(null);
              setBulkRemove([]);
            }
          }}
        >
          <div className="modal-body">
            <p>
              Delete{" "}
              <strong>
                {remove ? remove.file : `${bulkRemove.length} selected asset(s)`}
              </strong>{" "}
              from <code>{activePod?.host ?? "remote server"}</code>? This permanently removes the
              files on the remote disk.
            </p>
          </div>
          <div className="modal-footer">
            <Btn
              disabled={deletingRemote}
              onClick={() => {
                setRemove(null);
                setBulkRemove([]);
              }}
            >
              Cancel
            </Btn>
            <Btn
              tone="danger"
              disabled={deletingRemote}
              onClick={() => void handleConfirmDelete(remove ? [remove] : bulkRemove)}
            >
              {deletingRemote ? "Deleting…" : "Confirm delete"}
            </Btn>
          </div>
        </Modal>
      )}

      {/* Toast Notice */}
      {notice && (
        <div className="atlas-toast" role="status">
          {notice}
        </div>
      )}

      {/* Decoupled Dialogs Router */}
      <AtlasDialogs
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
        backup={buildBackupFromStore(store)}
        applyBackup={(data) => applyBackupToStore(store, data)}
        notice={setNotice}
        start={(title, ids, modelId, files) =>
          startDownloadJob(store, title, ids, modelId ?? null, files ?? [])
        }
        job={job}
        complete={() => completeDownloadJob(store)}
      />
    </div>
  );
}
