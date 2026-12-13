import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ComfyPanel } from "@/components/atlas/comfy-panel";
import { AtlasStoreContext, createAtlasStore, useAtlasState } from "@/lib/atlas-store";

function PanelHost() {
  const [panel] = useAtlasState("comfyPanel");
  return panel !== "closed" ? <ComfyPanel /> : null;
}

afterEach(cleanup);

describe("ComfyUI panel lifecycle", () => {
  it("preserves the remote iframe through minimize and restore", () => {
    const store = createAtlasStore();
    store.setState({ comfyPanel: "open" });
    render(
      <AtlasStoreContext.Provider value={store}>
        <PanelHost />
      </AtlasStoreContext.Provider>,
    );
    const iframe = screen.getByTitle("Remote ComfyUI");
    fireEvent.click(screen.getByRole("button", { name: "Minimize ComfyUI" }));
    expect(store.getState().comfyPanel).toBe("minimized");
    expect(screen.getByTitle("Remote ComfyUI")).toBe(iframe);
    expect(iframe.parentElement?.hidden).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Restore ComfyUI" }));
    expect(store.getState().comfyPanel).toBe("open");
    expect(screen.getByTitle("Remote ComfyUI")).toBe(iframe);
    expect(iframe.parentElement?.hidden).toBe(false);
  });

  it("unmounts the remote iframe when closed", () => {
    const store = createAtlasStore();
    store.setState({ comfyPanel: "open" });
    render(
      <AtlasStoreContext.Provider value={store}>
        <PanelHost />
      </AtlasStoreContext.Provider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Close ComfyUI" }));
    expect(store.getState().comfyPanel).toBe("closed");
    expect(screen.queryByTitle("Remote ComfyUI")).toBeNull();
  });
});
