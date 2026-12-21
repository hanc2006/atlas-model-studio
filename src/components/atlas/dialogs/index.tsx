import type { Dispatch, SetStateAction } from "react";
import type * as atlas from "@/lib/atlas";
import type { DialogKind, Job } from "@/lib/atlas-store";
import { InstallModelDialog } from "./install-model-dialog";
import { RecipesDialog, RecipeEditorDialog } from "./recipes-dialog";
import { SourcesDialog } from "./sources-dialog";
import { SettingsDialog } from "./settings-dialog";
import { ServerDialog } from "./server-dialog";
import { ExportDialog } from "./export-dialog";
import { LogsDialog } from "./logs-dialog";
import { SetupDialog } from "./setup-dialog";
import { DownloadProgressDialog } from "./download-progress-dialog";

export {
  InstallModelDialog,
  RecipesDialog,
  RecipeEditorDialog,
  SourcesDialog,
  SettingsDialog,
  ServerDialog,
  ExportDialog,
  LogsDialog,
  SetupDialog,
  DownloadProgressDialog,
};

export type AtlasDialogsProps = {
  dialog: DialogKind;
  setDialog: Dispatch<SetStateAction<DialogKind>>;
  recipes: atlas.Recipe[];
  setRecipes: Dispatch<SetStateAction<atlas.Recipe[]>>;
  edit: atlas.Recipe | null;
  setEdit: Dispatch<SetStateAction<atlas.Recipe | null>>;
  pods: atlas.Pod[];
  setPods: Dispatch<SetStateAction<atlas.Pod[]>>;
  podId: string;
  setPodId: Dispatch<SetStateAction<string>>;
  settings: atlas.Settings;
  setSettings: Dispatch<SetStateAction<atlas.Settings>>;
  backup: atlas.Backup;
  applyBackup: (d: atlas.Backup) => void;
  notice: (s: string) => void;
  start: (title: string, ids: string[], modelId?: string | null) => void;
  job: Job | null;
  complete: () => void;
};

export function AtlasDialogs(p: AtlasDialogsProps) {
  const close = () => p.setDialog(null);

  switch (p.dialog) {
    case "install":
      return <InstallModelDialog close={close} start={p.start} />;
    case "recipes":
      return (
        <RecipesDialog
          close={close}
          setDialog={p.setDialog}
          recipes={p.recipes}
          setRecipes={p.setRecipes}
          setEdit={p.setEdit}
          start={p.start}
        />
      );
    case "editor":
      return (
        <RecipeEditorDialog
          setDialog={p.setDialog}
          edit={p.edit}
          setRecipes={p.setRecipes}
          notice={p.notice}
        />
      );
    case "sources":
      return (
        <SourcesDialog
          close={close}
          setDialog={p.setDialog}
          pods={p.pods}
          podId={p.podId}
          notice={p.notice}
        />
      );
    case "settings":
      return (
        <SettingsDialog
          close={close}
          setDialog={p.setDialog}
          pods={p.pods}
          podId={p.podId}
          settings={p.settings}
          setSettings={p.setSettings}
          backup={p.backup}
          applyBackup={p.applyBackup}
          notice={p.notice}
        />
      );
    case "server":
      return (
        <ServerDialog
          close={close}
          pods={p.pods}
          setPods={p.setPods}
          setPodId={p.setPodId}
          settings={p.settings}
          notice={p.notice}
        />
      );
    case "export":
      return (
        <ExportDialog
          close={close}
          pods={p.pods}
          recipes={p.recipes}
          backup={p.backup}
          notice={p.notice}
        />
      );
    case "logs":
      return <LogsDialog close={close} setDialog={p.setDialog} notice={p.notice} />;
    case "setup":
      return (
        <SetupDialog
          close={close}
          pods={p.pods}
          podId={p.podId}
          settings={p.settings}
          notice={p.notice}
        />
      );
    case "progress":
      return (
        <DownloadProgressDialog
          close={close}
          job={p.job}
          pods={p.pods}
          podId={p.podId}
          settings={p.settings}
          complete={p.complete}
          notice={p.notice}
        />
      );
    default:
      return null;
  }
}
