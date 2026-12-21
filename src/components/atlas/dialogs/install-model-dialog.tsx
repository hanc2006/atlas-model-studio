import { Download } from "lucide-react";
import { useAtlasState } from "@/lib/atlas-store";
import { Btn, Modal } from "../shared";

type Props = {
  close: () => void;
  start: (title: string, ids: string[], modelId?: string | null) => void;
};

export function InstallModelDialog({ close, start }: Props) {
  const [models] = useAtlasState("models");
  const [assets] = useAtlasState("assets");

  return (
    <Modal
      title="Install model"
      eyebrow="BASE MODELS"
      close={close}
      description="Choose a base model stack to download onto your connected remote server."
    >
      <div className="modal-body install-model-list">
        {models
          .filter((m) => !m.installed)
          .map((m) => (
            <div className="install-model-row" key={m.id}>
              <div>
                <strong>
                  {m.name} {m.version}
                </strong>
                <p>
                  {m.media} · {m.size} GB
                </p>
              </div>
              <Btn
                tone="primary"
                aria-label={`Install ${m.name} ${m.version}`}
                onClick={() =>
                  start(
                    `Install ${m.name} ${m.version}`,
                    assets
                      .filter((a) => a.model === m.id)
                      .slice(0, 3)
                      .map((a) => a.id),
                    m.id,
                  )
                }
              >
                <Download size={14} />
                Install
              </Btn>
            </div>
          ))}
        {models.every((m) => m.installed) && <p>All base models are installed.</p>}
      </div>
      <div className="modal-footer">
        <Btn onClick={close}>Close</Btn>
      </div>
    </Modal>
  );
}
