import { usePhone } from "@/hooks/use-phone";
import { Popup } from "./popup";

// Details of the selected row: beside the list on desktop, a slide-up sheet on phones.
export function SidePanel({ open, onOpenChange, label, title, children }) {
  if (usePhone()) return <Popup bare open={open} onClose={() => onOpenChange(false)} title={title}>{children}</Popup>;
  return (
    <aside aria-label={label} className="sticky top-[100px] max-h-[calc(100vh-116px)] overflow-y-auto rounded-[18px] border border-rule bg-paper shadow-[0_22px_50px_#102e291f]">
      {children}
    </aside>
  );
}
