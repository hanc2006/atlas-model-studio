import { FolderGit2 } from "lucide-react";
import * as demo from "@/lib/atlas";
import { sourcesFor, useAtlasState } from "@/lib/atlas-store";
import { Badge, Btn } from "./shared";

/** Read-only view of the saved catalog, not the source editor's drafts. */
export function CatalogSummary({ podName, manage }: { podName: string; manage: () => void }) {
  const [catalogs] = useAtlasState("catalogs");
  const [podId] = useAtlasState("podId");
  const [assets] = useAtlasState("assets");
  const [cache] = useAtlasState("cache");
  const sources = sourcesFor({ catalogs, podId });
  const totals = [
    ["Sources", sources.length],
    ["Catalog assets", assets.length],
    ["Installed", assets.filter((a) => a.installed).length],
    ["External", assets.filter((a) => a.external).length],
  ] as const;
  return (
    <>
      <div className="catalog-summary-head">
        <div>
          <div className="eyebrow">CATALOG · {podName}</div>
          <p className="muted">Saved sources and asset totals for this server.</p>
        </div>
        <Btn onClick={manage}>
          <FolderGit2 size={14} />
          Manage sources
        </Btn>
      </div>
      <div className="catalog-totals" aria-label="Catalog totals">
        {totals.map(([label, value]) => (
          <div key={label} className="catalog-total">
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
      <p className="muted">
        Read-only summary · Edit repositories and import rules in Manage sources. Asset totals
        include separate entries for each base model.
      </p>
      <div className="catalog-source-list">
        {sources.map((source, i) => {
          const repo = cache[demo.repoKey(source.repo)];
          return (
            <article key={i} className="catalog-source-info">
              <div className="catalog-summary-head">
                <b>{source.name}</b>
                <Badge tone={source.repo.includes("github.com") ? "success" : "blue"}>
                  {source.repo.includes("github.com")
                    ? "GitHub"
                    : source.repo.includes("civitai.com")
                      ? "Civitai"
                      : "Hugging Face"}
                </Badge>
              </div>
              <code>{source.repo}</code>
              <p className="muted">
                {source.assets.length
                  ? `${source.assets.length} import rules · only matching folders and files`
                  : "Whole repository"}
              </p>
              <p className="muted">
                Assets: {source.types?.join(", ") || "Auto-detect"} · Models:{" "}
                {source.models?.join(", ") || "Auto-detect"}
                {source.assets.length > 0 ? " · Rules can override these defaults" : ""}
              </p>
              <code>
                {repo?.commit
                  ? `Cached at commit ${repo.commit} · ${repo.files.length} repository files`
                  : "Not cached yet"}
              </code>
            </article>
          );
        })}
        {sources.length === 0 && (
          <p className="muted">
            No sources configured. Only files found on the server are included.
          </p>
        )}
      </div>
      <p className="muted">Demo catalog · Repository fetches and server scans are simulated.</p>
    </>
  );
}
