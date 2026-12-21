import type { Dispatch, SetStateAction } from "react";
import * as atlas from "@/lib/atlas";
import {
  clearCatalogCache,
  saveCatalog,
  useAtlasDialogState,
  useAtlasState,
  useAtlasStore,
  type DialogKind,
} from "@/lib/atlas-store";
import { Btn, Modal } from "../shared";
import { SourceEditor } from "../source-editor";

type Props = {
  close: () => void;
  setDialog: Dispatch<SetStateAction<DialogKind>>;
  pods: atlas.Pod[];
  podId: string;
  notice: (s: string) => void;
};

export function SourcesDialog({ close, setDialog, pods, podId, notice }: Props) {
  const store = useAtlasStore();
  const [sources] = useAtlasDialogState("sources");
  const [, setSourceIndex] = useAtlasDialogState("sourceIndex");
  const [error, setError] = useAtlasDialogState("error");
  const [, setSettingsTab] = useAtlasState("settingsTab");

  const parseDraft = (text: string): atlas.Source | string => {
    try {
      return atlas.validateSource(JSON.parse(text));
    } catch (e) {
      return e instanceof SyntaxError
        ? "Invalid JSON. Check commas, quotes and brackets."
        : e instanceof Error
          ? e.message
          : "Invalid source.";
    }
  };

  const parsedSources = sources.map(parseDraft);

  const backToCatalog = () => {
    setSettingsTab("Catalog");
    setDialog("settings");
  };

  return (
    <Modal
      title="Manage sources"
      eyebrow="CATALOG SOURCES"
      wide
      close={close}
      description="Add and edit the repositories that make up this server's catalog. Changes are applied only when you save sources."
    >
      <div className="modal-body form-stack">
        <SourceEditor podName={pods.find((x) => x.id === podId)?.name ?? "this server"} />
        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
      </div>
      <div className="modal-footer">
        <Btn
          onClick={() => {
            clearCatalogCache(store);
            notice("Catalog cache cleared. The next sync fetches every source again.");
          }}
        >
          Clear cache
        </Btn>
        <span className="spacer" />
        <Btn onClick={close}>Cancel</Btn>
        <Btn
          tone="primary"
          onClick={() => {
            const bad = parsedSources.findIndex((x) => typeof x === "string");
            if (bad >= 0) {
              setSourceIndex(bad);
              setError(
                `${atlas.readSourceDraft(sources[bad] ?? "")?.name.trim() || `Source ${bad + 1}`}: ${String(parsedSources[bad])}`,
              );
              return;
            }
            const result = saveCatalog(
              store,
              parsedSources.filter((x): x is atlas.Source => typeof x !== "string"),
            );
            notice(`Sources saved. Catalog: ${atlas.describeSync(result)}.`);
            backToCatalog();
          }}
        >
          Save sources
        </Btn>
      </div>
    </Modal>
  );
}
