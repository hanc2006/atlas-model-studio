import { Download } from "lucide-react";
import * as atlas from "@/lib/atlas";
import { useAtlasDialogState } from "@/lib/atlas-store";
import { Badge, Btn, Modal } from "../shared";

type Props = {
  close: () => void;
  pods: atlas.Pod[];
  recipes: atlas.Recipe[];
  backup: atlas.Backup;
  notice: (s: string) => void;
};

export function ExportDialog({ close, pods, recipes, backup, notice }: Props) {
  const [selected, setSelected] = useAtlasDialogState("exportSelected");

  return (
    <Modal
      title="Export configuration"
      eyebrow="BACKUP & TRANSFER"
      description="Choose which configuration sections to include in the JSON backup file."
      close={close}
    >
      <div className="modal-body form-stack">
        <div className="panel-footer">
          <span>{selected.length} of 6 sections selected</span>
          <Btn tone="ghost" onClick={() => setSelected([...atlas.sections])}>
            Select all
          </Btn>
          <Btn tone="ghost" onClick={() => setSelected([])}>
            None
          </Btn>
        </div>
        {atlas.sections.map((k, i) => (
          <label className={`export-row ${k === "tokens" ? "sensitive" : ""}`} key={k}>
            <input
              type="checkbox"
              checked={selected.includes(k)}
              onChange={() =>
                setSelected((prev) =>
                  prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k],
                )
              }
            />
            <span>
              <strong>
                {
                  [
                    "Pods & SSH servers",
                    "Server catalogs",
                    "Base model stacks",
                    "Model recipes",
                    "Paths & ports",
                    "Authentication tokens",
                  ][i]
                }
                {k === "tokens" && <Badge tone="warning">SENSITIVE</Badge>}
              </strong>
              <small>
                {
                  [
                    "Saved server names, hosts, ports, and key paths",
                    "Sources and asset rules for each server",
                    "Base model stack definitions",
                    "Custom recipes and bundled overrides",
                    "ComfyUI path, port, and setup script",
                    "API tokens; exported as plain text",
                  ][i]
                }
              </small>
            </span>
            <Badge>
              {k === "pods"
                ? `${pods.length} pods`
                : k === "recipes"
                  ? `${recipes.length} recipes`
                  : k === "tokens"
                    ? "SENSITIVE"
                    : "JSON"}
            </Badge>
          </label>
        ))}
      </div>
      <div className="modal-footer">
        <code className="muted export-filename">model-atlas-backup.json</code>
        <Btn onClick={close}>Cancel</Btn>
        <Btn
          tone="primary"
          disabled={!selected.length}
          onClick={() => {
            const blob = new Blob(
              [JSON.stringify(atlas.selectiveExport(backup, selected), null, 2)],
              { type: "application/json" },
            );
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `model-atlas-backup-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 30000);
            notice("Configuration exported.");
            close();
          }}
        >
          <Download size={14} />
          Export JSON
        </Btn>
      </div>
    </Modal>
  );
}
