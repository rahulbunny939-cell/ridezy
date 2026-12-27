import { useEffect, useRef, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Phone, Send } from "lucide-react";
import { BigInput } from "@/components/ui/big-input";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { useAuth } from "@/lib/AuthContext";
import { readChat, sendChat } from "@/lib/server-fns";
import { callOptions, directDial, initiateMaskedBridgeCall } from "@/lib/contact-fns";

const presets = ["Reached pickup point", "Arriving in 2 mins", "Parked near main gate"];
const empty = [];
// Only locations sent from My Trips become links.
const pin = /(https:\/\/www\.google\.com\/maps\?q=-?[\d.]+,-?[\d.]+)/;
const withPins = (text) => String(text).split(pin).map((part, i) => i % 2 ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="font-bold underline">Open map</a> : part);

function CallSheet({ ids, openChat }) {
  const options = useServerFn(callOptions);
  const bridge = useServerFn(initiateMaskedBridgeCall);
  const dial = useServerFn(directDial);
  const [mode, setMode] = useState("loading");
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    let ignore = false;
    options({ data: ids }).then(result => { if (!ignore) setMode(result.mode); })
      .catch(() => { if (!ignore) setMode("failed"); });
    return () => { ignore = true; active.current = false; };
  }, [ids.rideId, ids.bookingId, options]);

  async function call() {
    setMode("busy");
    try {
      const result = await (mode === "masked" ? bridge : dial)({ data: ids });
      if (!active.current) return;
      if (result.mode === "direct" && result.number) window.location.assign("tel:" + result.number);
      setMode(result.mode);
    } catch { if (active.current) setMode("failed"); }
  }
  const copy = {
    loading: "Checking if you can call…",
    masked: "Ridezy will call you first and connect both phones privately. Calls last up to 3 minutes.",
    direct: "Your co-rider has agreed to share their number. They may see your number too.",
    private: "You can't call here, so phone numbers stay private. Use chat to plan the pickup.",
    expired: "It's too late to call about this ride.",
    unavailable: "This booking is no longer available for calls.",
    busy: "Starting the call…",
    started: "Call requested. Answer your phone to connect.",
    failed: "We couldn't connect the call. Try chat instead.",
    wait: "Please wait a minute before requesting another call."
  };
  return <>
    <p aria-live="polite" className="text-hint">{copy[mode]}</p>
    <div className="mt-5 space-y-2">
      {["direct","masked"].includes(mode) && <Button type="button" variant="brand" size="xl" className="w-full" onClick={call}><Phone aria-hidden="true"/>Call now</Button>}
      <Button type="button" variant="quiet" size="xl" className="w-full text-base" onClick={openChat}><MessageCircle aria-hidden="true"/>Chat instead</Button>
    </div>
  </>;
}

export default function TripChat({ bookingId, rideId, otherName, onSos }) {
  const { user } = useAuth();
  const onTrips = useRouterState({ select: s => s.location.pathname === "/trips" });
  const [panel, setPanel] = useState(null);
  const [text, setText] = useState("");
  useEffect(()=>{
    const open=e=>{if(e.detail===bookingId)setPanel("chat");};
    window.addEventListener("ridezy-chat",open);
    return ()=>window.removeEventListener("ridezy-chat",open);
  },[bookingId]);
  const chat = panel === "chat";
  const end = useRef(null);
  const read = useServerFn(readChat);
  const send = useServerFn(sendChat);
  const cache = useQueryClient();
  const queryKey = ["chat", user?.id, bookingId];
  const marker = queryKey.join(":");
  const [seen, setSeen] = useState(() => {
    try { return localStorage.getItem(marker); } catch { return null; }
  });
  const history = useQuery({
    queryKey, queryFn: () => read({ data: { booking_id: bookingId } }),
    enabled: onTrips && Boolean(user && bookingId),
    refetchInterval: chat ? 2500 : 10000, retry: false
  });
  const messages = history.isError ? empty : history.data?.messages || empty;
  const incoming = messages.filter(m => m.sender_id !== user?.id);
  const last = incoming.at(-1)?.id;
  const unread = incoming.length - 1 - incoming.findIndex(m => m.id === seen);
  useEffect(() => {
    if (!onTrips) setPanel(null);
  }, [onTrips]);
  useEffect(() => {
    if (!chat) return;
    end.current?.scrollIntoView({ block: "end" });
    if (last) {
      setSeen(last);
      try { localStorage.setItem(marker, last); } catch { /* in-memory marker */ }
    }
  }, [chat, last, marker, messages.at(-1)?.id]);
  const post = useMutation({
    mutationFn: async value => {
      const result = await send({ data: { booking_id: bookingId, text: value } });
      if (!result.ok) throw Error("Unavailable");
    },
    onSuccess: (_, value) => {
      setText(current => current.trim() === value ? "" : current);
      cache.invalidateQueries({ queryKey });
    }
  });
  const name = otherName || "Co-rider";
  return <div className="mt-4">
    <div className="grid grid-cols-[1fr_1fr_auto] gap-2">
      <Button type="button" variant="quiet" size="xl" className="min-h-[50px] px-2 text-base" onClick={() => setPanel("chat")}>
        <MessageCircle aria-hidden="true"/>Chat
        {unread > 0 && <span aria-label={unread + " unread"} className="rounded-full bg-sun px-2 text-sm text-[#102e29]">{unread}</span>}
      </Button>
      <Button type="button" variant="quiet" size="xl" className="min-h-[50px] px-2 text-base" onClick={() => setPanel("call")}><Phone aria-hidden="true"/>Call</Button>
      <Button type="button" size="xl" aria-label="Emergency SOS" className="min-h-[50px] bg-[#c62240] px-4 text-base text-white hover:bg-[#a51a34]" onClick={onSos}>SOS</Button>
    </div>
    {onTrips && panel === "call" && <Popup title={`Call ${name}`} onClose={() => setPanel(null)}><CallSheet ids={{ rideId, bookingId }} openChat={() => setPanel("chat")}/></Popup>}
    {onTrips && chat && <Popup title={name} onClose={() => setPanel(null)} className="h-[92dvh] md:h-[min(680px,86vh)]" bodyClass="bg-hover pt-4"
      footer={<>
        {post.isError && <p role="alert" className="mb-2 text-[15px] text-wrong">Message not sent. Please try again.</p>}
        <div className="-mx-5 mb-3 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none] md:-mx-6 md:px-6">
          {presets.map(p => <button type="button" key={p} disabled={post.isPending} onClick={() => post.mutate(p)} className="min-h-11 shrink-0 rounded-[13px] border border-rule bg-paper px-3.5 text-[15px] font-bold hover:bg-hover disabled:opacity-50">{p}</button>)}
        </div>
        <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (text.trim() && !post.isPending) post.mutate(text.trim()); }}>
          <BigInput aria-label="Message" placeholder="Message" maxLength={1000} value={text} onChange={e => setText(e.target.value)} className="min-w-0 flex-1"/>
          <Button type="submit" variant="brand" size="xl" aria-label="Send" className="w-[58px] px-0" disabled={!text.trim() || post.isPending}><Send aria-hidden="true"/></Button>
        </form>
      </>}>
      <div role="log" className="space-y-2.5">
        {!messages.length && <p className="text-center text-hint">{history.isError ? "Chat didn't load. Trying again." : history.isLoading ? "Loading…" : "Agree where to meet."}</p>}
        {messages.map(m => <p key={m.id} className={"w-fit max-w-[85%] whitespace-pre-wrap rounded-[18px] px-4 py-2.5 [overflow-wrap:anywhere] " + (m.sender_id === user?.id ? "ml-auto rounded-br-md bg-leaf text-white" : "rounded-bl-md bg-paper")}>{withPins(m.text)}</p>)}
        <div ref={end}/>
      </div>
    </Popup>}
  </div>;
}
