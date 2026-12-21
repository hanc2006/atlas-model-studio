import { useEffect, useRef } from "react";
import { Check, Download } from "lucide-react";
import type * as atlas from "@/lib/atlas";
import { Badge } from "../shared";

type Props = {
  title: string;
  subtitle?: string;
  progress: number;
  done: boolean;
  logs: string[];
  commandLabel?: string;
  files?: atlas.RemoteFile[];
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
          <p className="muted">
            {subtitle || (done ? "Finished successfully." : "Streaming output…")}
          </p>
        </div>
        <strong>{progress}%</strong>
      </div>

      <progress value={progress} max={100} />

      {files.length > 0 && (
        <div className="dependency-list">
          <div>
            <Badge tone="blue">QUEUE</Badge>
            <code>{files.length} file(s)</code>
            <span className="dependency-progress">{progress}%</span>
          </div>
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
