import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Phone, Send, X } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { readChat, sendChat } from "@/lib/server-fns";
import { callOptions, directDial, initiateMaskedBridgeCall } from "@/lib/contact-fns";

const presets = ["Reached pickup point", "Arriving in 2 mins", "Parked near main gate"];
const button = "flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-3 font-semibold text-white hover:bg-emerald-900 disabled:opacity-60";
const empty = [];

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
    loading: "Checking call availability...",
    masked: "Ridezy will call you first and connect both phones privately. Maximum 3 minutes.",
    direct: "Your co-rider has agreed to share their number. A direct call may show your caller ID to them.",
    private: "Direct calling is unavailable. Phone numbers stay private. You can coordinate pickup in chat.",
    expired: "The calling window has ended.",
    unavailable: "This booking is no longer available for calls.",
    busy: "Starting call...",
    started: "Call requested. Answer your phone to connect.",
    failed: "We couldn't connect the call. Try chat instead.",
    wait: "Please wait a minute before requesting another call."
  };
  return <div className="mx-auto max-w-lg space-y-3">
    <Dialog.Description className="text-sm text-slate-600">{copy[mode]}</Dialog.Description>
    {["direct","masked"].includes(mode) && <button type="button" className={button + " w-full"} onClick={call}>
      <Phone size={18}/>{mode === "masked" ? "Start masked call" : "Call directly"}
    </button>}
    <button type="button" onClick={openChat} className={button + " w-full"}><MessageCircle size={18}/>Chat</button>
  </div>;
}

export default function TripChat({ bookingId, rideId, otherName }) {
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
  return <div className="mb-4 border-b pb-4">
    <p className="mb-2 truncate text-sm font-semibold">{name}</p>
    <div className="grid grid-cols-2 gap-2">
      <button type="button" className={button} onClick={() => setPanel("chat")}>
        <MessageCircle size={19}/>Chat
        {unread > 0 && <span aria-label={unread + " unread"} className="rounded-full bg-red-600 px-2 text-xs leading-5 text-white">{unread}</span>}
      </button>
      <button type="button" className={button} onClick={() => setPanel("call")}><Phone size={18}/>Call</button>
    </div>
    <Dialog.Root open={!!panel && onTrips} onOpenChange={open => { if (!open) setPanel(null); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50"/>
        <Dialog.Content className={chat
          ? "fixed inset-0 z-50 flex flex-col bg-white h-[100dvh] overflow-hidden pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-slate-900"
          : "fixed inset-x-0 bottom-0 z-50 bg-white rounded-t-2xl p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-slate-900"}>
          <div className={"mx-auto flex w-full items-center justify-between gap-3 " + (chat ? "max-w-2xl px-4 py-2" : "max-w-lg mb-2")}>
            <Dialog.Title className="truncate text-lg font-semibold">{chat ? "Chat with " : "Call "}{name}</Dialog.Title>
            <Dialog.Close aria-label="Close" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100"><X size={20}/></Dialog.Close>
          </div>
          {chat ? <>
            <Dialog.Description className="sr-only">Private pickup messages</Dialog.Description>
            <div role="log" className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-slate-50">
              <div className="mx-auto max-w-2xl space-y-3 p-4">
                {!messages.length && <p className="text-center text-sm text-slate-600">{history.isError ? "Chat unavailable" : history.isLoading ? "Loading..." : "Coordinate your pickup here."}</p>}
                {messages.map(m => <p key={m.id} className={"w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-3 [overflow-wrap:anywhere] " + (m.sender_id === user?.id ? "ml-auto bg-emerald-800 text-white" : "bg-white shadow-sm")}>{m.text}</p>)}
                <div ref={end}/>
              </div>
            </div>
            <div className="mx-auto w-full max-w-2xl p-3">
              {post.isError && <p role="alert">Message not sent. Please try again.</p>}
              <div className="mb-2 flex gap-2 overflow-x-auto">
                {presets.map(p => <button type="button" key={p} disabled={post.isPending} onClick={() => post.mutate(p)} className="min-h-11 shrink-0 rounded-full bg-emerald-50 px-3 text-sm font-medium text-emerald-900">{p}</button>)}
              </div>
              <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (text.trim() && !post.isPending) post.mutate(text.trim()); }}>
                <input aria-label="Message" placeholder="Message" maxLength={1000} value={text} onChange={e => setText(e.target.value)} className="min-w-0 flex-1 rounded-xl border px-3 text-[16px]"/>
                <button type="submit" aria-label="Send" disabled={!text.trim() || post.isPending} className={button}><Send size={20}/></button>
              </form>
            </div>
          </> : <CallSheet ids={{ rideId, bookingId }} openChat={() => setPanel("chat")}/>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </div>;
}
