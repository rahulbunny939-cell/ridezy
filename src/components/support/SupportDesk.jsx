import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { LifeBuoy, Send } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createSupportTicket } from "@/lib/support-fns";

const CATEGORIES = [
  { id: "ride_issue", label: "Ride Issue" },
  { id: "payment", label: "Payment / Settlement" },
  { id: "verification", label: "Verification Help" },
  { id: "safety", label: "Safety / Report" },
  { id: "feedback", label: "Feedback" },
];

const SOLUTIONS = {
  ride_issue: {
    title: "Ride issues",
    body: "Meet your co-rider at the selected pickup junction (on-route only). Pillions get a 5-minute grace period; hosts can add a ₹15 late fee after that. Start the ride with the 4-digit PIN shared at pickup, and end it at drop-off to unlock payment.",
    links: [{ to: "/trips", label: "Go to My Trips" }],
  },
  payment: {
    title: "Payment & settlement",
    body: "Fares are direct (fuel share + ₹0 Early-Bird platform fee). Settle at drop-off in cash or via the host's UPI QR. Payment unlocks once the host ends the ride.",
    links: [{ to: "/trips", label: "Go to My Trips" }],
  },
  verification: {
    title: "Verification help",
    body: "Upload your Driving Licence number, Vehicle RC number and Company/College ID in Profile. They're stored privately in the Ridezy database and never shown publicly. Admins review and enable your Verified badge.",
    links: [{ to: "/profile", label: "Open Profile" }],
  },
  safety: {
    title: "Safety & reporting",
    body: "Use Report / Block to flag a co-rider, or the red Emergency SOS button inside any active trip to copy a trip SOS message. Your contact number is never shared — calls go through the Ridezy Privacy Relay.",
    links: [{ to: "/trips", label: "Go to My Trips" }],
  },
  feedback: {
    title: "Feedback",
    body: "We'd love to hear what's working and what isn't. Submit a ticket below and our team will follow up.",
    links: [],
  },
};

export default function SupportDesk() {
  const [category, setCategory] = useState("");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const fn = useServerFn(createSupportTicket);
  const m = useMutation({
    mutationFn: () => fn({ data: { category, subject, description } }),
    onSuccess: () => {
      toast.success("Ticket submitted. The Ridezy support team will get back to you.");
      setSubject("");
      setDescription("");
    },
    onError: () => toast.error("Could not submit the ticket. Try again."),
  });
  const solution = category ? SOLUTIONS[category] : null;
  const submit = (e) => {
    e.preventDefault();
    if (!category) return toast.error("Pick an issue category first.");
    if (subject.trim().length < 3) return toast.error("Add a short subject for your ticket.");
    m.mutate();
  };
  return (
    <section className="rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
      <div className="flex items-center gap-2">
        <LifeBuoy className="h-4 w-4 text-emerald-700" />
        <h2 className="font-heading text-[15px] font-semibold text-slate-900">Help & Support / Contact Us</h2>
      </div>
      <p className="mt-1 text-[11.5px] text-slate-500">Pick an issue to see an instant solution, then submit a ticket if you still need help.</p>

      <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">Issue category</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCategory(c.id)}
            className={`rounded-full px-3.5 py-2 text-[12px] font-semibold transition-colors ${
              category === c.id
                ? "bg-emerald-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {solution && (
        <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/50 p-4">
          <p className="font-heading text-[13px] font-semibold text-emerald-900">{solution.title}</p>
          <p className="mt-1 text-[12px] leading-relaxed text-emerald-900/80">{solution.body}</p>
          {solution.links.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {solution.links.map((l) => (
                <Link
                  key={l.to}
                  to={l.to}
                  className="inline-flex items-center rounded-full bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-800"
                >
                  {l.label}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {category && (
        <form onSubmit={submit} className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">
            Still need help? Submit a ticket to the support team
          </p>
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Subject</Label>
            <Input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Short summary of your issue"
              className="h-10"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Details</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Tell us what happened so we can help…"
              rows={3}
            />
          </div>
          <button
            type="submit"
            disabled={m.isPending}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
          >
            <Send className="h-3.5 w-3.5" />
            {m.isPending ? "Submitting…" : "Submit Ticket"}
          </button>
        </form>
      )}
    </section>
  );
}