import { createStore } from "zustand/vanilla";
import { createContext, useContext, type Dispatch, type SetStateAction } from "react";
import { useStore } from "zustand";
import * as atlas from "./atlas";
import type { ProbeResult } from "@/server/schemas";
export type { DialogKind, Job } from "./atlas";

export type DialogState = {
  tab: string;
  group: string;
  draft: atlas.Settings;
  sources: string[];
  sourceIndex: number;
  sourceView: "form" | "json";
  sourcePreview: boolean;
  error: string;
  verified: string[];
  exportSelected: atlas.Section[];
  pod: atlas.Pod;
  ssh: string;
  checking: boolean;
  step: number;
  progress: number;
  running: boolean;
  done: boolean;
  recipe: atlas.Recipe;
  deleting: string | null;
};

/** Each server has exactly one catalog; servers without a saved one use the default sources. */
export const sourcesFor = (s: { catalogs: Record<string, atlas.Source[]>; podId: string }) =>
  s.catalogs[s.podId] ?? atlas.defaultSources;

/** Returns scanned server files for the active pod (empty until probed or installed). */
export const filesFor = (s: { serverFiles: Record<string, atlas.RemoteFile[]>; podId: string }) =>
  s.serverFiles[s.podId] ?? [];

function dialogDefaults(
  state: {
    settings: atlas.Settings;
    pods: atlas.Pod[];
    podId: string;
    edit: atlas.Recipe | null;
    catalogs: Record<string, atlas.Source[]>;
  },
  kind: DialogKind,
): DialogState {
  const emptyPod: atlas.Pod = {
    id: "",
    name: "",
    host: "",
    port: "22",
    user: "root",
    key: "",
    base: "/workspace",
  };

  return {
    tab: kind === "logs" ? "All" : "Installation",
    group: "H3",
    draft: state.settings,
    sources: sourcesFor(state).map((x) => JSON.stringify(x, null, 2)),
    sourceIndex: 0,
    sourceView: "form",
    sourcePreview: false,
    error: "",
    verified: [],
    exportSelected: ["pods", "catalogs", "stacks", "recipes", "paths"],
    pod: state.pods.find((p) => p.id === state.podId) ?? state.pods[0] ?? emptyPod,
    ssh: "",
    checking: false,
    step: 1,
    progress: 0,
    running: kind === "progress",
    done: false,
    recipe: state.edit ?? { id: "", name: "", parent: "H3", description: "", files: "", nodes: "" },
    deleting: null,
  };
}

export type AtlasState = {
  probes: Record<string, ProbeResult>;
  models: atlas.Model[];
  assets: atlas.Asset[];
  recipes: atlas.Recipe[];
  pods: atlas.Pod[];
  settings: atlas.Settings;
  podId: string;
  dialog: DialogKind;
  comfyPanel: "closed" | "open" | "minimized";
  comfyFullscreen: boolean;
  comfyPosition: { x: number; y: number };
  comfySize: { width: number; height: number } | null;
  menu: boolean;
  selected: string[];
  selectionOpen: boolean;
  collapsed: boolean;
  view: string;
  notice: string;
  edit: atlas.Recipe | null;
  remove: atlas.Asset | null;
  bulkRemove: atlas.Asset[];
  job: Job | null;
  logs: atlas.LogEntry[];
  /** Catalog sources per server id. */
  catalogs: Record<string, atlas.Source[]>;
  /** Fetched repository file lists with their last commit, keyed by repository. */
  cache: Record<string, atlas.RemoteRepo>;
  /** Scanned server files per server id. */
  serverFiles: Record<string, atlas.RemoteFile[]>;
  ui: DialogState;
  settingsTab: string;
  /** Online detail panel: chosen file, whether a download is also tracked, pending confirmation. */
  onlineFile: string;
  onlineTrack: boolean;
  onlineConfirm: boolean;
};

export function createAtlasStore() {
  const initialPods: atlas.Pod[] = [];
  const initialPodId = "";
  const initialCatalogs: Record<string, atlas.Source[]> = {};
  const initialServerFiles: Record<string, atlas.RemoteFile[]> = {};
  const initialModels = atlas.models.map((m) => ({ ...m, installed: false }));
  const cache: Record<string, atlas.RemoteRepo> = {};
  const initial = atlas.buildCatalog(atlas.defaultSources, cache, [], initialModels);

  const store = createStore<AtlasState>(() => ({
    probes: {},
    models: initialModels,
    assets: initial.assets,
    catalogs: initialCatalogs,
    cache,
    serverFiles: initialServerFiles,
    recipes: atlas.recipes,
    pods: initialPods,
    settings: atlas.settings,
    podId: initialPodId,
    dialog: null,
    comfyPanel: "closed",
    comfyFullscreen: false,
    comfyPosition: { x: 0, y: 0 },
    comfySize: null,
    menu: false,
    selected: [],
    selectionOpen: false,
    collapsed: false,
    view: "grid",
    notice: "",
    edit: null,
    remove: null,
    bulkRemove: [],
    job: null,
    logs: initial.logs,
    settingsTab: "Installation",
    onlineFile: "",
    onlineTrack: true,
    onlineConfirm: false,
    ui: dialogDefaults(
      {
        settings: atlas.settings,
        pods: initialPods,
        podId: initialPodId,
        edit: null,
        catalogs: initialCatalogs,
      },
      null,
    ),
  }));

  // Assets are always derived from the catalog sources, the fetch cache, and the server scan.
  store.subscribe((s, prev) => {
    if (
      s.catalogs !== prev.catalogs ||
      s.cache !== prev.cache ||
      s.serverFiles !== prev.serverFiles ||
      s.podId !== prev.podId ||
      s.models !== prev.models
    ) {
      store.setState({
        assets: atlas.buildCatalog(sourcesFor(s), s.cache, filesFor(s), s.models).assets,
      });
    }
  });

  return store;
}

/**
 * Applies a live `ProbeResult` from `probeServerFn` to the store,
 * populating `probes[podId]` and syncing `serverFiles[podId]` from the remote scan.
 */
export function applyProbeResult(store: AtlasStore, podId: string, probe: ProbeResult) {
  const bytesToMb = (bytes?: number) => (bytes && bytes > 0 ? bytes / (1024 * 1024) : 0);

  const scannedFiles: atlas.RemoteFile[] = [
    ...probe.remoteModels.map((name) => ({
      path: `models/diffusion_models/${name}`,
      size: bytesToMb(probe.remoteModelSizes[name]),
    })),
    ...probe.remoteCheckpoints.map((rel) => ({
      path: `models/checkpoints/${rel}`,
      size: bytesToMb(probe.remoteCheckpointSizes[rel]),
    })),
    ...probe.remoteLoras.map((rel) => ({
      path: `models/loras/${rel}`,
      size: bytesToMb(probe.remoteLoraSizes[rel]),
    })),
    ...probe.remoteWorkflows.map((rel) => ({
      path: `user/default/workflows/${rel}`,
      size: bytesToMb(probe.remoteWorkflowSizes[rel]),
    })),
    ...probe.remoteNodes.map((dir) => ({
      path: `custom_nodes/${dir}`,
      size: 0,
    })),
  ];

  store.setState((s) => ({
    probes: { ...s.probes, [podId]: probe },
    serverFiles: { ...s.serverFiles, [podId]: scannedFiles },
    models: s.models.map((m) => ({
      ...m,
      installed: scannedFiles.some((f) => atlas.detectModels(f.path, [m]).ids.includes(m.id)),
    })),
  }));
}

/** Fetches only sources whose last commit changed, then refreshes the import log. */
export function syncCatalog(store: AtlasStore) {
  const s = store.getState();
  const result = atlas.syncSources(sourcesFor(s), s.cache);
  store.setState({
    cache: result.cache,
    logs: atlas.buildCatalog(sourcesFor(s), result.cache, filesFor(s), s.models).logs,
  });
  return result;
}

export function saveCatalog(store: AtlasStore, sources: atlas.Source[]) {
  store.setState((s) => ({ catalogs: { ...s.catalogs, [s.podId]: sources } }));
  return syncCatalog(store);
}

export function replaceCatalogs(store: AtlasStore, catalogs: Record<string, atlas.Source[]>) {
  store.setState({ catalogs });
  return syncCatalog(store);
}

/** Forgets the stored commits so the next sync fetches every source again. */
export function clearCatalogCache(store: AtlasStore) {
  store.setState((s) => ({
    cache: Object.fromEntries(Object.entries(s.cache).map(([k, v]) => [k, { ...v, commit: "" }])),
  }));
}

export function installAssets(store: AtlasStore, ids: string[]) {
  store.setState((s) => {
    const files = [...filesFor(s)];
    for (const a of s.assets) {
      if (ids.includes(a.id) && !files.some((f) => f.path.endsWith(`/${a.file}`))) {
        files.push({ path: atlas.installPath(a), size: a.mb });
      }
    }
    return { serverFiles: { ...s.serverFiles, [s.podId]: files } };
  });
}

const fileName = (path: string) => path.split("/").pop() ?? path;

/** Writes files to the server scan, skipping names that are already there. */
export function installFiles(store: AtlasStore, files: atlas.RemoteFile[]) {
  if (!files.length) return;
  store.setState((s) => {
    const current = filesFor(s);
    const names = new Set(current.map((f) => fileName(f.path)));
    return {
      serverFiles: {
        ...s.serverFiles,
        [s.podId]: [...current, ...files.filter((f) => !names.has(fileName(f.path)))],
      },
    };
  });
}

/**
 * Saves sources that list one more remote file and records that file in the fetch cache, so the
 * derived catalog can resolve it without fetching the repository.
 */
export function addCatalogFile(
  store: AtlasStore,
  sources: atlas.Source[],
  repo: string,
  commit: string,
  file: atlas.RemoteFile,
) {
  store.setState((s) => {
    const key = atlas.repoKey(repo);
    const cached = s.cache[key];
    const files = cached?.files ?? [];
    return {
      catalogs: { ...s.catalogs, [s.podId]: sources },
      cache: {
        ...s.cache,
        [key]: {
          commit: cached?.commit || commit || "online",
          files: files.some((f) => f.path === file.path) ? files : [...files, file],
        },
      },
    };
  });
  const s = store.getState();
  store.setState({ logs: atlas.buildCatalog(sourcesFor(s), s.cache, filesFor(s), s.models).logs });
}

export function uninstallAsset(store: AtlasStore, asset: atlas.Asset) {
  uninstallAssets(store, [asset]);
}

export function uninstallAssets(store: AtlasStore, assets: atlas.Asset[]) {
  const files = new Set(assets.filter((a) => a.installed).map((a) => a.file));
  store.setState((s) => ({
    serverFiles: {
      ...s.serverFiles,
      [s.podId]: filesFor(s).filter((f) => !files.has(f.path.split("/").pop() ?? "")),
    },
  }));
}

export function useAtlasStore() {
  const store = useContext(AtlasStoreContext);
  if (!store) throw Error("Atlas store provider is missing.");
  return store;
}

/** Computes filtered assets, installed/available splits, and bulk selection state. */
export function selectFilteredWorkspace(
  state: Pick<AtlasState, "assets" | "selected">,
  modelId: string,
  category: string,
  status: string,
  query: string,
) {
  const filtered = atlas.filterAssets(state.assets, modelId, category, status, query);
  const installed = filtered.filter((a) => a.installed);
  const available = filtered.filter((a) => !a.installed);
  const selection = atlas.assetSelection(filtered, state.selected);
  return { filtered, installed, available, selection };
}

/** Builds a serializable Backup snapshot from current store state. */
export function buildBackupFromStore(store: AtlasStore): atlas.Backup {
  const s = store.getState();
  return {
    pods: s.pods,
    catalogs: Object.fromEntries(s.pods.map((p) => [p.id, s.catalogs[p.id] ?? atlas.defaultSources])),
    stacks: s.settings.stacks,
    recipes: s.recipes,
    paths: { path: s.settings.path, port: s.settings.port, script: s.settings.script },
    tokens: { hf: s.settings.hf, github: s.settings.github },
  };
}

/** Applies an imported Backup JSON into store state. */
export function applyBackupToStore(store: AtlasStore, data: atlas.Backup) {
  store.setState((s) => ({
    pods: data.pods,
    recipes: data.recipes,
    settings: {
      ...s.settings,
      ...data.paths,
      ...data.tokens,
      stacks: data.stacks,
    },
    notice: "Configuration imported. Omitted sections were preserved.",
  }));
  replaceCatalogs(store, data.catalogs);
}

/** Queues a live remote download job and opens the progress dialog. */
export function startDownloadJob(
  store: AtlasStore,
  title: string,
  ids: string[],
  modelId: string | null = null,
  files: atlas.RemoteFile[] = [],
) {
  const s = store.getState();
  const matchedAssets = s.assets.filter((a) => ids.includes(a.id));
  const bundles = matchedAssets.map((a) => atlas.assetToDownloadBundle(a, s.models));

  store.setState({
    job: {
      title,
      ids,
      modelId,
      files: files.length ? files : matchedAssets.map((a) => ({ path: a.path, size: a.mb })),
      bundles,
    },
    dialog: "progress",
  });
}

/** Marks queued job assets/files installed in local state upon stream completion. */
export function completeDownloadJob(store: AtlasStore) {
  const { job } = store.getState();
  if (job) {
    installAssets(store, job.ids);
    installFiles(store, job.files);
    if (job.modelId) {
      store.setState((s) => ({
        models: s.models.map((m) => (m.id === job.modelId ? { ...m, installed: true } : m)),
      }));
    }
  }
  store.setState({
    selected: [],
    selectionOpen: false,
    notice: "Remote installation complete. Workspace is up to date.",
  });
}

export type AtlasStore = ReturnType<typeof createAtlasStore>;
export const AtlasStoreContext = createContext<AtlasStore | null>(null);

export function useAtlasState<K extends keyof AtlasState>(
  key: K,
): [AtlasState[K], Dispatch<SetStateAction<AtlasState[K]>>] {
  const store = useContext(AtlasStoreContext);
  if (!store) throw Error("Atlas store provider is missing.");
  const value = useStore(store, (state) => state[key]);
  const setter: Dispatch<SetStateAction<AtlasState[K]>> = (next) => {
    const previous = store.getState()[key];
    const resolved =
      typeof next === "function" ? (next as (v: AtlasState[K]) => AtlasState[K])(previous) : next;
    if (key === "dialog") {
      const state = store.getState();
      const ui = dialogDefaults(state, resolved as DialogKind);
      if (resolved === "settings") ui.tab = state.settingsTab;
      store.setState({ dialog: resolved as DialogKind, ui, settingsTab: "Installation" });
    } else {
      store.setState({ [key]: resolved } as Pick<AtlasState, K>);
    }
  };
  return [value, setter];
}

export function useAtlasDialogState<K extends keyof DialogState>(
  key: K,
): [DialogState[K], Dispatch<SetStateAction<DialogState[K]>>] {
  const store = useContext(AtlasStoreContext);
  if (!store) throw Error("Atlas store provider is missing.");
  const value = useStore(store, (s) => s.ui[key]);
  return [
    value,
    (next) => {
      const previous = store.getState().ui[key];
      const resolved =
        typeof next === "function"
          ? (next as (v: DialogState[K]) => DialogState[K])(previous)
          : next;
      store.setState((s) => ({ ui: { ...s.ui, [key]: resolved } }));
    },
  ];
}
