import { useState } from "react";
import { Popup } from "@/components/ui/popup";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

const ROUND = "grid h-[46px] w-[46px] shrink-0 place-items-center overflow-hidden rounded-full bg-leaf/10 font-bold text-jade";

// Someone's photo, or their initials without one. Tapping a photo shows it large.
export function PersonPhoto({ name, url, className }) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState("");
  if (!url || broken === url) return <span aria-hidden="true" className={cn(ROUND, className)}>{initials(name)}</span>;
  return <>
    <button type="button" aria-label={`See ${name}'s photo`} onClick={() => setOpen(true)} className={cn(ROUND, className)}>
      <img src={url} alt="" onError={() => setBroken(url)} className="h-full w-full object-cover" />
    </button>
    <Popup open={open} onClose={() => setOpen(false)} title={name}>
      <img src={url} alt={name} className="aspect-square w-full rounded-[14px] object-cover" />
    </Popup>
  </>;
}
