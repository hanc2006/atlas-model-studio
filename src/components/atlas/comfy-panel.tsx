import { ExternalLink, Minus, Square, X } from "lucide-react";
import { useAtlasState } from "@/lib/atlas-store";
import { Btn } from "./shared";

const comfyUrl = "https://fw1oe60szp5ve4-8188.proxy.runpod.net/";

export function ComfyPanel() {
  const [panel, setPanel] = useAtlasState("comfyPanel");
  const minimized = panel === "minimized";
  return (
    <section
      className={`comfy-panel ${minimized ? "is-minimized" : ""}`}
      aria-label="ComfyUI panel"
    >
      <header className="comfy-panel-header">
        <strong>ComfyUI</strong>
        <div className="comfy-panel-controls">
          <a
            href={comfyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="atlas-btn"
            aria-label="Open ComfyUI in new tab"
            title="Open in new tab"
          >
            <ExternalLink size={15} />
          </a>
          <Btn
            aria-label={minimized ? "Restore ComfyUI" : "Minimize ComfyUI"}
            title={minimized ? "Restore" : "Minimize"}
            onClick={() => setPanel(minimized ? "open" : "minimized")}
          >
            {minimized ? <Square size={15} /> : <Minus size={15} />}
          </Btn>
          <Btn aria-label="Close ComfyUI" title="Close" onClick={() => setPanel("closed")}>
            <X size={16} />
          </Btn>
        </div>
      </header>
      <div className="comfy-panel-content" hidden={minimized}>
        <iframe
          src={comfyUrl}
          title="Remote ComfyUI"
          allow="fullscreen; clipboard-read; clipboard-write"
        />
        <p>
          Actions here run on your RunPod instance. If the panel stays blank,{" "}
          <a href={comfyUrl} target="_blank" rel="noopener noreferrer">
            open ComfyUI in a new tab
          </a>
          .
        </p>
      </div>
    </section>
  );
}
