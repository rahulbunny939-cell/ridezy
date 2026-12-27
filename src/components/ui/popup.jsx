import { useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const CLOSE = "grid h-11 w-11 shrink-0 place-items-center rounded-full border border-rule bg-paper text-ink hover:bg-hover";
const inAlert = (e) => { if (e.detail.originalEvent.target.closest?.("[data-sonner-toaster]")) e.preventDefault(); };

// The one pop-up: slides up from the bottom on phones, a card in the middle on bigger screens.
// footer stays in view while the rest scrolls. bare leaves the heading to the content; title is still read out.
export function Popup({ open = true, onClose, title, note, footer, bare, className, bodyClass, children }) {
  const from = useRef(null);
  return (
    <Dialog.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/60 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content {...(!note && { "aria-describedby": undefined })} onInteractOutside={inAlert}
          onOpenAutoFocus={(e) => { e.preventDefault(); from.current = document.activeElement; e.currentTarget.focus(); }}
          onCloseAutoFocus={(e) => { e.preventDefault(); from.current?.focus({ preventScroll: true }); }}
          className={cn("fixed inset-x-0 bottom-0 z-[60] flex max-h-[92dvh] flex-col overflow-hidden rounded-t-[22px] bg-paper pb-[env(safe-area-inset-bottom)] text-base leading-normal text-ink outline-none [&_:focus-visible]:outline-sun",
            "data-[state=open]:animate-in max-md:data-[state=open]:slide-in-from-bottom md:data-[state=open]:fade-in-0",
            "md:inset-0 md:m-auto md:h-fit md:max-h-[86vh] md:w-[min(440px,calc(100vw-48px))] md:rounded-[22px] md:border md:border-rule md:shadow-[0_22px_50px_#102e291f]", className)}>
          {bare ? <>
            <Dialog.Title className="sr-only">{title}</Dialog.Title>
            <Dialog.Close aria-label="Close" className={cn(CLOSE, "absolute right-3 top-3 z-10 shadow-md")}><X size={20} /></Dialog.Close>
          </> : <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4 md:px-6 md:pt-5">
            <div className="min-w-0 pt-1.5">
              <Dialog.Title className="font-heading text-[23px] font-bold leading-tight tracking-[-.045em] [overflow-wrap:anywhere]">{title}</Dialog.Title>
              {note && <Dialog.Description className="mt-1.5 text-[15px] text-hint [overflow-wrap:anywhere]">{note}</Dialog.Description>}
            </div>
            <Dialog.Close aria-label="Close" className={CLOSE}><X size={20} /></Dialog.Close>
          </div>}
          <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", !bare && "px-5 pb-5 md:px-6 md:pb-6", bodyClass)}>{children}</div>
          {footer && <div className="border-t border-rule px-5 py-3.5 md:px-6">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
