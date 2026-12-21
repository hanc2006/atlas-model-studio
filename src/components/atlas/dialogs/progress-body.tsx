import { useEffect, useRef } from "react";
import { Check, Download } from "lucide-react";
import * as demo from "@/lib/atlas";
import { Badge } from "../shared";

type Props = {
  title: string;
  subtitle?: string;
  progress: number;
  done: boolean;
  logs: string[];
  commandLabel?: string;
  files?: demo.RemoteFile[];
};

export function ProgressBody({
  title,
  subtitle,
  progress,
  done,
  logs,
  commandLabel = "$ ssh remote-server",
  files = [],
}: Props) {
  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs.length]);

  return (
    <div className="progress-body">
      <div className="progress-title">
        <div className="empty-icon">{done ? <Check size={24} /> : <Download size={24} />}</div>
        <div>
          <h3>{done ? "Complete" : title}</h3>
          <p className="muted">{subtitle || (done ? "Finished successfully." : "Streaming output…")}</p>
        </div>
        <strong>{progress}%</strong>
      </div>

      <progress value={progress} max={100} />

      {files.length > 0 && (
        <div className="dependency-list">
          {files.map((f) => (
            <div key={f.path}>
              <Badge tone="blue">FILE</Badge>
              <code>{f.path}</code>
            </div>
          ))}
        </div>
      )}

      <div className="terminal-log">
        <span>{commandLabel}</span>
        {logs.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
        <div ref={logEndRef} />
      </div>
    </div>
  );
}
