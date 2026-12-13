import { useRef, useState } from "react";
import {
  ExternalLink,
  Grip,
  Maximize2,
  Minimize2,
  Minus,
  MoveDiagonal2,
  Square,
  X,
} from "lucide-react";
import { useAtlasState } from "@/lib/atlas-store";
import { Btn } from "./shared";

const comfyUrl = "https://fw1oe60szp5ve4-8188.proxy.runpod.net/";

export function ComfyPanel() {
  const [panel, setPanel] = useAtlasState("comfyPanel");
  const [fullscreen, setFullscreen] = useAtlasState("comfyFullscreen");
  const [position, setPosition] = useAtlasState("comfyPosition");
  const [size, setSize] = useAtlasState("comfySize");
  const resize = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const [resizing, setResizing] = useState(false);
  const resizeTo = (rect: { left: number; top: number }, width: number, height: number) => {
    setSize({
      width: Math.min(Math.max(300, width), window.innerWidth - rect.left),
      height: Math.min(Math.max(240, height), window.innerHeight - rect.top),
    });
  };
  const drag = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
    width: number;
    height: number;
    originX: number;
    originY: number;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const minimized = panel === "minimized";
  return (
    <section
      className={`comfy-panel ${minimized ? "is-minimized" : fullscreen ? "is-fullscreen" : ""} ${dragging || resizing ? "is-dragging" : ""}`}
      style={
        !minimized && !fullscreen
          ? {
              transform: `translate(${position.x}px, ${position.y}px)`,
              ...(size
                ? {
                    width: `min(${size.width}px, calc(100vw - 16px))`,
                    height: `min(${size.height}px, calc(100dvh - 16px))`,
                  }
                : {}),
            }
          : undefined
      }
      aria-label="ComfyUI panel"
    >
      <header
        className="comfy-panel-header"
        onPointerDown={(e) => {
          if (
            minimized ||
            fullscreen ||
            e.button !== 0 ||
            (e.target as HTMLElement).closest("button, a")
          )
            return;
          const rect = e.currentTarget.parentElement?.getBoundingClientRect();
          if (!rect) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            x: e.clientX,
            y: e.clientY,
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
            originX: position.x,
            originY: position.y,
          };
          setDragging(true);
        }}
        onPointerMove={(e) => {
          const start = drag.current;
          if (!start) return;
          const left = Math.max(
            0,
            Math.min(window.innerWidth - start.width, start.left + e.clientX - start.x),
          );
          const top = Math.max(
            0,
            Math.min(window.innerHeight - start.height, start.top + e.clientY - start.y),
          );
          setPosition({ x: start.originX + left - start.left, y: start.originY + top - start.top });
        }}
        onPointerUp={() => {
          drag.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragging(false);
        }}
        onLostPointerCapture={() => {
          drag.current = null;
          setDragging(false);
        }}
      >
        <strong>
          <Grip size={15} />
          ComfyUI
        </strong>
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
          {!minimized && (
            <Btn
              aria-label={fullscreen ? "Exit fullscreen ComfyUI" : "Fullscreen ComfyUI"}
              title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
              onClick={() => setFullscreen(!fullscreen)}
            >
              {fullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </Btn>
          )}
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
      {!minimized && !fullscreen && (
        <button
          className="comfy-panel-resize"
          aria-label="Resize ComfyUI"
          title="Drag to resize · Arrow keys adjust size"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            const rect = e.currentTarget.parentElement?.getBoundingClientRect();
            if (!rect) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            resize.current = {
              x: e.clientX,
              y: e.clientY,
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
            };
            setResizing(true);
          }}
          onPointerMove={(e) => {
            const start = resize.current;
            if (start)
              resizeTo(
                start,
                start.width + e.clientX - start.x,
                start.height + e.clientY - start.y,
              );
          }}
          onPointerUp={() => {
            resize.current = null;
            setResizing(false);
          }}
          onPointerCancel={() => {
            resize.current = null;
            setResizing(false);
          }}
          onLostPointerCapture={() => {
            resize.current = null;
            setResizing(false);
          }}
          onKeyDown={(e) => {
            if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
            const rect = e.currentTarget.parentElement?.getBoundingClientRect();
            if (!rect) return;
            e.preventDefault();
            resizeTo(
              rect,
              rect.width + (e.key === "ArrowRight" ? 20 : e.key === "ArrowLeft" ? -20 : 0),
              rect.height + (e.key === "ArrowDown" ? 20 : e.key === "ArrowUp" ? -20 : 0),
            );
          }}
        >
          <MoveDiagonal2 size={14} />
        </button>
      )}
    </section>
  );
}
