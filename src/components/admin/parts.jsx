import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SidePanel } from "@/components/ui/side-panel";
import { spacedPhone } from "@/lib/format";
import { cn } from "@/lib/utils";

const WRONG = {
  done: "Someone else already handled this.",
  staff: "They're on staff. Change their role to User first.",
  self: "You can't change your own role. Ask another admin.",
  suspended: "Restore them before changing their role.",
  forbidden: "Your role doesn't allow this.",
  missing: "This account is gone.",
  second_step: "Set up your second login step first, in Staff.",
};

// Runs one staff action, says how it went and reloads the lists. said gives the message, after runs when it worked.
export function useStaffAction(fn, said, after) {
  const run = useServerFn(fn), cache = useQueryClient();
  const refresh = () => cache.invalidateQueries({ queryKey: ["admin"] });
  return useMutation({
    mutationFn: (data) => run({ data }),
    onSuccess: (res, vars) => {
      if (res.ok) { toast.success(said(vars, res)); after?.(vars, res); }
      else toast.error(WRONG[res.reason] ?? res.reason ?? "This changed while you were looking. Check it again.");
      return refresh();
    },
    onError: () => { toast.error("That didn't finish. Try again."); return refresh(); },
  });
}

// The list with the selected item's details beside it, or in a slide-up sheet on phones.
export function Split({ list, label, title, open, onOpenChange, children }) {
  return (
    <div className="mt-4 grid items-start gap-10 md:mt-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-cols-[400px_minmax(0,1fr)]">
      <section aria-label={label} className="min-w-0">{list}</section>
      {children && <SidePanel label={title} title={title} open={open} onOpenChange={onOpenChange}><div className="p-5 text-base leading-normal text-ink md:p-6">{children}</div></SidePanel>}
    </div>
  );
}

export function Row({ icon: Icon, alarm, title, line, bad, side, bold, selected, onSelect }) {
  return (
    <button type="button" aria-pressed={selected} onClick={onSelect}
      className={cn("flex min-h-20 w-full items-center gap-3.5 border-2 border-transparent border-t-rule py-3 text-left text-[15px] hover:border-t-edge md:px-3.5", selected && "md:rounded-[18px] md:!border-leaf")}>
      {Icon && <span aria-hidden="true" className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-[13px]", alarm ? "bg-[#c62240] text-white" : "bg-hover")}><Icon size={22} /></span>}
      <span className="min-w-0 flex-1"><strong className="block truncate text-[17px]">{title}</strong><span className={cn("block truncate", bad ? "font-bold text-wrong" : "text-hint")}>{line}</span></span>
      {side && <span className={cn("shrink-0 self-start pt-0.5", bold ? "font-bold" : "text-hint")}>{side}</span>}
    </button>
  );
}

export const Heading = ({ title, sub }) => <>
  <h2 className="pr-14 font-heading text-[26px] font-bold leading-tight tracking-[-.045em] [overflow-wrap:anywhere] md:pr-0">{title}</h2>
  {sub && <p className="mt-1.5 pr-14 text-[15px] text-hint md:pr-0">{sub}</p>}
</>;

const Call = ({ phone }) => <a href={`tel:+91${phone}`} className="text-jade underline underline-offset-4">{spacedPhone(phone)}</a>;
// A fact is text, or { name, phone, note } with a phone number to call.
const Fact = ({ value }) => (typeof value !== "object" ? value : <>{value.name}{value.name && value.phone && ", "}{value.phone && <Call phone={value.phone} />}{value.phone && value.note && ", "}{value.note}</>);
export const Facts = ({ facts }) => (
  <dl className="mt-4">{facts.map(([name, value]) => (
    <div key={name} className="grid grid-cols-[122px_minmax(0,1fr)] gap-3 border-t border-rule py-2.5 md:grid-cols-[150px_minmax(0,1fr)]">
      <dt className="text-hint">{name}</dt><dd className="font-semibold [overflow-wrap:anywhere]"><Fact value={value} /></dd>
    </div>
  ))}</dl>
);
export const Quote = ({ children }) => <p className="mt-4 whitespace-pre-wrap rounded-[14px] bg-hover px-[18px] py-4 text-[17px] [overflow-wrap:anywhere]">{children}</p>;
export const Note = ({ children }) => <p className="mt-3 text-[15px] text-hint">{children}</p>;

// The two answers to a question, side by side: [text, onClick].
export function Answers({ yes, no, busy, danger }) {
  return (
    <div className="mt-5 grid grid-cols-2 gap-2.5">
      <Button type="button" variant={danger ? "danger" : "brand"} size="xl" className="whitespace-normal px-2 text-base leading-tight" disabled={busy || yes[2]} onClick={yes[1]}>{busy ? "Saving…" : yes[0]}</Button>
      <Button type="button" variant="quiet" size="xl" className="whitespace-normal px-2 text-base leading-tight" disabled={busy || no[2]} onClick={no[1]}>{no[0]}</Button>
    </div>
  );
}

export const Tick = ({ checked, onChange, disabled, children }) => (
  <label className={cn("mt-4 flex min-h-8 items-start gap-3", disabled && "opacity-60")}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="h-6 w-6 shrink-0 accent-[#00835e]" /><span>{children}</span>
  </label>
);
