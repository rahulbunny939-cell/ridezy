import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { BadgeCheck, ChevronDown, Mic, MicOff, PhoneOff, Send } from "lucide-react";
import { readChat } from "@/lib/server-fns";
import { useAuth } from "@/lib/AuthContext";
import { sendChat } from "@/lib/server-fns";

const HOST_PRESETS = [
  "On my way to pickup",
  "Reached the pickup junction",
  "Leaving 5–10 mins late, is that okay?",
  "Sorry, my ride is full / not going today",
];
const PILLION_PRESETS = [
  "Hi, could you please accept this ride?",
  "I'm waiting at the exact pickup landmark",
  "Please carry a spare helmet",
  "On my way to the pickup spot (2 mins)",
];

export default function TripChat({ bookingId, otherName, otherVerified }) {
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [callOpen, setCallOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const read = useServerFn(readChat);
  const queryClient = useQueryClient();
  const send = useServerFn(sendChat);
  const endRef = useRef(null);

  const { data } = useQuery({
    queryKey: ["chat", bookingId],
    queryFn: () => read({ data: { booking_id: bookingId } }),
    enabled: Boolean(bookingId), refetchInterval: 5000,
  });
  const messages = data?.messages ?? [];
  const role = data?.role ?? "pillion";

  const mutation = useMutation({
    mutationFn: (t) => send({ data: { booking_id: bookingId, text: t } }),
    onSuccess: () => {
      setText("");
      queryClient.invalidateQueries({ queryKey: ["chat", bookingId] });
    },
    onError: () => toast.error("Could not send message. Try again."),
  });



  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const firstName = (otherName || "").split(" ")[0] || "Commuter";
  const presets = role === "host" ? HOST_PRESETS : PILLION_PRESETS;
  const sendMsg = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    mutation.mutate(t);
  };

  return (
    <div className="mt-4 space-y-3">
      <div className="rz-chat rounded-2xl border border-slate-200 p-4">
        <div className="flex items-center justify-between">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">Chat with {firstName}</p>
          <span className="text-[10px] text-slate-400">Private · numbers hidden</span>
        </div>
        <div className="mt-2 max-h-72 space-y-2 overflow-y-auto pr-1">
          {messages.length === 0 ? (
            <p className="py-4 text-center text-[11.5px] text-slate-400">
              Say hi and coordinate your pickup. Your number stays private.
            </p>
          ) : (
            messages.map((m) => {
              const mine = m.sender_id === user?.id;
              return (
                <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[80%] break-words rounded-2xl px-4 py-2.5 text-sm leading-snug ${
                      mine ? "rounded-br-sm bg-emerald-700 text-white" : "rounded-bl-sm bg-white text-slate-700 ring-1 ring-slate-200"
                    }`}
                  >
                    {!mine && (
                      <p className="mb-0.5 text-[10px] font-semibold text-slate-500">
                        {(m.sender_name || "").split(" ")[0]}
                      </p>
                    )}
                    <p className="whitespace-pre-wrap break-words">{m.text}</p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={endRef} />
        </div>

        {/* Collapsible role-based Quick Chat presets, above the input bar. */}
        <div className="mt-2 rounded-xl border border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setQuickOpen((o) => !o)}
            className="flex w-full items-center justify-between px-3 py-1.5 text-[11px] font-semibold text-slate-600"
          >
            <span>Quick chat ({role === "host" ? "Host" : "Pillion"})</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${quickOpen ? "rotate-180" : ""}`} />
          </button>
          {quickOpen && (
            <div className="flex flex-wrap gap-1.5 border-t border-slate-100 px-2.5 py-2">
              {presets.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setText(p)}
                  className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-800 ring-1 ring-emerald-100 hover:bg-emerald-100"
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={sendMsg} className="mt-2 flex gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type a message…"
            className="h-10 flex-1 rounded-full border border-slate-200 bg-white px-4 text-[12.5px] placeholder:text-slate-400 focus-visible:ring-emerald-600/30"
          />
          <button
            type="submit"
            disabled={mutation.isPending || !text.trim()}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-emerald-700 text-white transition-colors hover:bg-emerald-800 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>

      <button
        type="button"
        onClick={() => setCallOpen(true)}
        className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-[12.5px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-100"
      >
        <PhoneOff className="h-4 w-4" />
        Call via Ridezy Private Number
      </button>

      {callOpen && <CallScreen firstName={firstName} verified={otherVerified} onEnd={() => setCallOpen(false)} />}
    </div>
  );
}

function CallScreen({ firstName, verified, onEnd }) {
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const mm = Math.floor(seconds / 60).toString().padStart(2, "0");
  const ss = (seconds % 60).toString().padStart(2, "0");
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-emerald-600 px-6 py-10 text-white">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-300">Ridezy Bridge Call</p>
      <div className="flex flex-col items-center">
        <span className="grid h-24 w-24 place-items-center rounded-full bg-emerald-400/15 font-heading text-2xl font-semibold text-emerald-200 ring-1 ring-emerald-300/30">
          {firstName[0]?.toUpperCase() || "R"}
        </span>
        <p className="mt-5 font-heading text-xl font-semibold">{firstName}</p>
        {verified ? (
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200 ring-1 ring-emerald-300/30">
            <BadgeCheck className="h-3.5 w-3.5" />
            Verified commuter
          </span>
        ) : (
          <span className="mt-2 text-[11px] text-white/40">Unverified</span>
        )}
        <p className="mt-3 text-[12px] tabular-nums text-white/60">{mm}:{ss}</p>
      </div>
      <p className="max-w-xs rounded-full bg-white/5 px-3 py-2 text-center text-[11.5px] leading-relaxed text-emerald-200 ring-1 ring-white/10">
        Dialling via Ridezy Bridge Number (+91 80-4719-XXXX) — Both personal numbers are hidden
      </p>
      <div className="flex items-center gap-5">
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          className="grid h-14 w-14 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/20 transition-colors hover:bg-white/25"
        >
          {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>
        <button
          type="button"
          onClick={onEnd}
          className="grid h-16 w-16 place-items-center rounded-full bg-rose-600 text-white transition-colors hover:bg-rose-700"
        >
          <PhoneOff className="h-6 w-6" />
        </button>
      </div>
    </div>
  );
}