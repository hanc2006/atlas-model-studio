import { createStore } from "zustand/vanilla";
import { createContext, useContext, type Dispatch, type SetStateAction } from "react";
import { useStore } from "zustand";
import * as demo from "./atlas";
export type DialogKind =
  | "recipes"
  | "editor"
  | "logs"
  | "settings"
  | "server"
  | "setup"
  | "export"
  | "progress"
  | "comfy"
  | null;
export type Job = { title: string; ids: string[]; modelId: string | null };
export type DialogState = {
  tab: string;
  group: string;
  draft: demo.Settings;
  sourceId: string;
  error: string;
  verified: string[];
  exportSelected: demo.Section[];
  pod: demo.Pod;
  ssh: string;
  checking: boolean;
  step: number;
  progress: number;
  running: boolean;
  done: boolean;
  recipe: demo.Recipe;
  deleting: string | null;
  max: boolean;
  pos: { x: number; y: number };
  drag: { x: number; y: number; px: number; py: number } | null;
};
function dialogDefaults(
  state: { settings: demo.Settings; pods: demo.Pod[]; podId: string; edit: demo.Recipe | null },
  kind: DialogKind,
): DialogState {
  return {
    tab: kind === "logs" ? "All" : "Installation",
    group: "H3",
    draft: state.settings,
    sourceId: state.settings.sources[0]?.id ?? "",
    error: "",
    verified: [],
    exportSelected: ["pods", "catalogs", "stacks", "recipes", "paths"],
    pod: state.pods.find((p) => p.id === state.podId) ?? demo.pods[0]!,
    ssh: "",
    checking: false,
    step: 1,
    progress: 0,
    running: kind === "progress",
    done: false,
    recipe: state.edit ?? { id: "", name: "", parent: "H3", description: "", files: "", nodes: "" },
    deleting: null,
    max: false,
    pos: { x: 0, y: 0 },
    drag: null,
  };
}
export type AtlasState = {
  models: demo.Model[];
  assets: demo.Asset[];
  recipes: demo.Recipe[];
  pods: demo.Pod[];
  settings: demo.Settings;
  podId: string;
  dialog: DialogKind;
  menu: boolean;
  selected: string[];
  collapsed: boolean;
  view: string;
  notice: string;
  edit: demo.Recipe | null;
  remove: demo.Asset | null;
  job: Job | null;
  logs: typeof demo.logEntries;
  ui: DialogState;
  settingsTab: string;
};
export function createAtlasStore() {
  return createStore<AtlasState>(() => ({
    models: demo.models,
    assets: demo.assets,
    recipes: demo.recipes,
    pods: demo.pods,
    settings: demo.settings,
    podId: "pod4",
    dialog: null,
    menu: false,
    selected: [],
    collapsed: false,
    view: "grid",
    notice: "",
    edit: null,
    remove: null,
    job: null,
    logs: demo.logEntries,
    settingsTab: "Installation",
    ui: dialogDefaults(
      { settings: demo.settings, pods: demo.pods, podId: "pod4", edit: null },
      null,
    ),
  }));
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
    const value =
      typeof next === "function" ? (next as (v: AtlasState[K]) => AtlasState[K])(previous) : next;
    if (key === "dialog") {
      const state = store.getState();
      const ui = dialogDefaults(state, value as DialogKind);
      if (value === "settings") ui.tab = state.settingsTab;
      store.setState({ dialog: value as DialogKind, ui, settingsTab: "Installation" });
    } else store.setState({ [key]: value } as Pick<AtlasState, K>);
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
      const value =
        typeof next === "function"
          ? (next as (v: DialogState[K]) => DialogState[K])(previous)
          : next;
      store.setState((s) => ({ ui: { ...s.ui, [key]: value } }));
    },
  ];
}
