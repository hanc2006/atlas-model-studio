import type { Dispatch, SetStateAction } from "react";
import { ArrowUpRight, Layers, Plus, Trash2 } from "lucide-react";
import * as atlas from "@/lib/atlas";
import { useAtlasDialogState, type DialogKind } from "@/lib/atlas-store";
import { Badge, Btn, Field, Modal } from "../shared";

type RecipesProps = {
  close: () => void;
  setDialog: Dispatch<SetStateAction<DialogKind>>;
  recipes: atlas.Recipe[];
  setRecipes: Dispatch<SetStateAction<atlas.Recipe[]>>;
  setEdit: Dispatch<SetStateAction<atlas.Recipe | null>>;
  start: (title: string, ids: string[], modelId?: string | null) => void;
};

export function RecipesDialog({
  close,
  setDialog,
  recipes,
  setRecipes,
  setEdit,
  start,
}: RecipesProps) {
  const [group, setGroup] = useAtlasDialogState("group");
  const [deleting, setDeleting] = useAtlasDialogState("deleting");

  return (
    <Modal title="Recipes" eyebrow="MODEL STACKS" wide close={close}>
      <div className="modal-tabs">
        <div className="segments">
          {["H3", "LTX", "WAN"].map((g) => (
            <button key={g} className={group === g ? "active" : ""} onClick={() => setGroup(g)}>
              {g} · {g === "H3" ? "Minimax H3" : g === "LTX" ? "LTX 2" : "Wan 2.2"}{" "}
              <Badge>{recipes.filter((r) => r.parent === g).length}</Badge>
            </button>
          ))}
        </div>
        <Btn
          tone="primary"
          onClick={() => {
            setEdit(null);
            setDialog("editor");
          }}
        >
          <Plus size={14} />
          New recipe
        </Btn>
      </div>

      <div className="modal-body recipe-grid">
        {recipes
          .filter((r) => r.parent === group)
          .map((r) => (
            <article className="recipe-card" key={r.id}>
              <div className="recipe-title">
                <Badge tone="blue">{r.parent}</Badge>
                <h3>{r.name}</h3>
              </div>
              <p>{r.description}</p>
              <span className="muted">
                {r.files.split("\n").length} models · {r.nodes ? r.nodes.split("\n").length : 0}{" "}
                nodes
              </span>
              <div className="dependency-list">
                {r.files.split("\n").map((line, i) => (
                  <div key={i}>
                    <code>{line.split("|")[1]}</code>
                    <small>
                      {line.split("|")[0]} → models/{line.split("|")[2]}
                    </small>
                    <Badge tone={i === 2 ? "neutral" : "blue"}>
                      {i === 2 ? "INHERITED" : "CUSTOM"}
                    </Badge>
                  </div>
                ))}
              </div>
              <div className="recipe-actions">
                {deleting === r.id ? (
                  <>
                    <span>Delete this recipe?</span>
                    <Btn onClick={() => setDeleting(null)}>Cancel</Btn>
                    <Btn
                      tone="danger"
                      onClick={() => {
                        setRecipes((prev) => prev.filter((x) => x.id !== r.id));
                        setDeleting(null);
                      }}
                    >
                      Confirm delete
                    </Btn>
                  </>
                ) : (
                  <>
                    <Btn
                      onClick={() => {
                        setEdit(r);
                        setDialog("editor");
                      }}
                    >
                      Edit
                    </Btn>
                    <Btn
                      onClick={() =>
                        setRecipes((prev) => [
                          ...prev,
                          { ...r, id: crypto.randomUUID(), name: `${r.name} copy` },
                        ])
                      }
                    >
                      Duplicate
                    </Btn>
                    <Btn
                      tone="danger"
                      aria-label={`Delete ${r.name}`}
                      onClick={() => setDeleting(r.id)}
                    >
                      <Trash2 size={13} />
                    </Btn>
                    <Btn tone="primary" onClick={() => start(`Deploy ${r.name}`, [])}>
                      Deploy
                      <ArrowUpRight size={13} />
                    </Btn>
                  </>
                )}
              </div>
            </article>
          ))}
        {recipes.filter((r) => r.parent === group).length === 0 && (
          <div className="empty-state">
            <Layers size={28} />
            <h3>No recipes yet</h3>
            <p>Create your first {group} stack.</p>
          </div>
        )}
      </div>
    </Modal>
  );
}

type EditorProps = {
  setDialog: Dispatch<SetStateAction<DialogKind>>;
  edit: atlas.Recipe | null;
  setRecipes: Dispatch<SetStateAction<atlas.Recipe[]>>;
  notice: (s: string) => void;
};

export function RecipeEditorDialog({ setDialog, edit, setRecipes, notice }: EditorProps) {
  const [recipe, setRecipe] = useAtlasDialogState("recipe");
  const [error, setError] = useAtlasDialogState("error");

  return (
    <Modal
      title={edit ? `Edit recipe · ${edit.name}` : "New recipe"}
      eyebrow="RECIPE EDITOR"
      wide
      close={() => setDialog("recipes")}
    >
      <div className="modal-body form-stack">
        <div className="form-grid">
          <Field label="Recipe name">
            <input
              value={recipe.name}
              onChange={(e) => setRecipe({ ...recipe, name: e.target.value })}
            />
          </Field>
          <Field label="Parent base model">
            <select
              value={recipe.parent}
              onChange={(e) => setRecipe({ ...recipe, parent: e.target.value })}
            >
              {["H3", "LTX", "WAN"].map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Description">
          <textarea
            value={recipe.description}
            onChange={(e) => setRecipe({ ...recipe, description: e.target.value })}
          />
        </Field>
        <Field label="HF models · one per line: REPO | FILE | SUBFOLDER">
          <textarea
            className="code-editor"
            rows={6}
            value={recipe.files}
            onChange={(e) => setRecipe({ ...recipe, files: e.target.value })}
          />
        </Field>
        <Field label="Custom nodes · one GitHub URL per line">
          <textarea
            className="code-editor"
            rows={4}
            value={recipe.nodes}
            onChange={(e) => setRecipe({ ...recipe, nodes: e.target.value })}
          />
        </Field>
        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
      </div>
      <div className="modal-footer">
        <Btn onClick={() => setDialog("recipes")}>Cancel</Btn>
        <Btn
          tone="primary"
          onClick={() => {
            const err = atlas.validateRecipe(recipe);
            if (err) {
              setError(err);
              return;
            }
            const next = { ...recipe, id: recipe.id || crypto.randomUUID() };
            setRecipes((prev) =>
              prev.some((r) => r.id === next.id)
                ? prev.map((r) => (r.id === next.id ? next : r))
                : [...prev, next],
            );
            setDialog("recipes");
            notice("Recipe saved.");
          }}
        >
          Save recipe
        </Btn>
      </div>
    </Modal>
  );
}
