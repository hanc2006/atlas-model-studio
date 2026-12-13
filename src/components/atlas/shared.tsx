import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
export function Btn({
  children,
  className = "",
  tone = "default",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: "default" | "primary" | "danger" | "ghost";
}) {
  return (
    <button className={`atlas-btn ${tone} ${className}`} {...props}>
      {children}
    </button>
  );
}
export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: string }) {
  return <span className={`atlas-badge ${tone}`}>{children}</span>;
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Modal({
  title,
  eyebrow,
  description,
  children,
  close,
  wide = false,
}: {
  title: string;
  eyebrow: string;
  description?: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent className={`atlas-modal ${wide ? "wide" : ""}`}>
        <header className="modal-heading">
          <div className="eyebrow">{eyebrow}</div>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {description ??
              "Make changes to your demo workspace. No remote operations are performed."}
          </DialogDescription>
        </header>
        {children}
      </DialogContent>
    </Dialog>
  );
}
