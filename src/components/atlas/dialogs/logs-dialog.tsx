import type { Dispatch, SetStateAction } from "react";
import { Check, Copy } from "lucide-react";
import { useAtlasDialogState, useAtlasState, type DialogKind } from "@/lib/atlas-store";
import { Badge, Btn, Modal } from "../shared";

type Props = {
  close: () => void;
  setDialog: Dispatch<SetStateAction<DialogKind>>;
  notice: (s: string) => void;
};

export function LogsDialog({ close, setDialog, notice }: Props) {
  const [tab, setTab] = useAtlasDialogState("tab");
  const [logs, setLogs] = useAtlasState("logs");

  const shown = logs.filter(
    (l) => tab === "All" || l.status === tab || (tab === "Errors" && l.status === "Error"),
  );

  return (
    <Modal
      title="Import logs"
      eyebrow="CATALOG SYNC"
      description="How each source file and server file was matched, auto-detected, or skipped."
      wide
      close={close}
    >
      <div className="modal-tabs">
        <div className="log-counts">
          <Badge tone="success">
            {logs.filter((l) => l.status === "Imported").length} imported
          </Badge>
          <Badge tone="warning">
            {logs.filter((l) => l.status === "Skipped").length} skipped
          </Badge>
          <Badge tone="danger">{logs.filter((l) => l.status === "Error").length} errors</Badge>
        </div>
        <div className="segments">
          {["All", "Skipped", "Errors"].map((x) => (
            <button key={x} className={tab === x ? "active" : ""} onClick={() => setTab(x)}>
              {x}
            </button>
          ))}
        </div>
      </div>
      <div className="modal-body log-list">
        {shown.map((l, i) => (
          <article key={i}>
            <div>
              <Badge
                tone={
                  l.status === "Imported"
                    ? "success"
                    : l.status === "Error"
                      ? "danger"
                      : "warning"
                }
              >
                {l.status.toUpperCase()}
              </Badge>
              <code>{l.name}</code>
            </div>
            <small>{l.source}</small>
            <p>{l.reason}</p>
          </article>
        ))}
        {shown.length === 0 && (
          <div className="empty-state">
            <Check size={30} />
            <h3>{tab === "Errors" ? "No import errors" : "No logs to show"}</h3>
            <p>Your catalog sync log is clear.</p>
          </div>
        )}
      </div>
      <div className="modal-footer">
        <Btn onClick={() => setDialog("sources")}>Edit catalog sources</Btn>
        <span className="spacer" />
        <Btn
          onClick={() => {
            navigator.clipboard
              .writeText(
                shown
                  .map((l) => `${l.status}: ${l.name} (${l.source})\n${l.reason}`)
                  .join("\n\n"),
              )
              .then(() => notice("Visible import logs copied."))
              .catch(() => notice("Clipboard unavailable in this browser."));
          }}
        >
          <Copy size={14} />
          Copy log
        </Btn>
        <Btn onClick={() => setLogs([])}>Clear</Btn>
      </div>
    </Modal>
  );
}
