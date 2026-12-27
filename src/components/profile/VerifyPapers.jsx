import { useEffect, useRef, useState } from "react";
import { Camera, Check } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BigInput, BigSelect, Field } from "@/components/ui/big-input";
import { Button } from "@/components/ui/button";
import { indiaTime } from "@/lib/departure";
import { plateHint, validateDL, validateRC } from "@/lib/indian-docs";
import { PHOTO_TYPES, uploadPhoto } from "@/lib/private-photo";
import { PHOTO_IDS, prohibitedDocument } from "@/lib/trust";
import { submitDocuments } from "@/lib/verification-fns";

const tile = (done) => `grid min-h-[112px] w-full cursor-pointer place-content-center justify-items-center gap-2 rounded-[14px] border-2 p-2.5 text-center text-base font-bold hover:bg-hover ${done ? "border-leaf text-jade" : "border-dashed border-edge"}`;
const Face = ({ done, children }) => <>{done ? <Check size={22} aria-hidden="true" /> : <Camera size={22} aria-hidden="true" />}<span>{children}{done && <span className="block text-sm font-medium">Added. Tap to change.</span>}</span></>;

function PhotoTile({ label, file, onPick }) {
  return (
    <label className={`${tile(file)} focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-sun`}>
      <input type="file" accept={PHOTO_TYPES} className="sr-only" onChange={(e) => {
        const next = e.target.files[0];
        e.target.value = "";
        if (!next) return;
        if (prohibitedDocument(next.name)) return toast.error("Aadhaar isn't accepted. Use another ID.");
        onPick(next);
      }} />
      <Face done={file}>{label}</Face>
    </label>
  );
}

// Taken live, so an old photo of someone else can't be used.
function SelfieTile({ file, onPick }) {
  const video = useRef(null);
  const [live, setLive] = useState(false);
  const stop = () => { video.current?.srcObject?.getTracks().forEach((t) => t.stop()); setLive(false); };
  useEffect(() => {
    const el = video.current;
    return () => el?.srcObject?.getTracks().forEach((t) => t.stop());
  }, []);
  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      if (!video.current) return stream.getTracks().forEach((t) => t.stop());
      video.current.srcObject = stream;
      setLive(true);
    } catch { toast.error("Allow the camera to take a selfie."); }
  }
  function snap() {
    const el = video.current;
    if (!el.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = el.videoWidth;
    canvas.height = el.videoHeight;
    canvas.getContext("2d").drawImage(el, 0, 0);
    canvas.toBlob(onPick, "image/jpeg", 0.9);
    stop();
  }
  return (
    <div className={live ? "col-span-2" : ""}>
      <video ref={video} hidden={!live} muted playsInline autoPlay className="max-h-72 w-full rounded-[14px] bg-hover object-cover" />
      {live ? <div className="mt-2 grid grid-cols-2 gap-2">
        <Button type="button" variant="brand" size="xl" className="px-2 text-base" onClick={snap}>Take photo</Button>
        <Button type="button" variant="quiet" size="xl" className="px-2 text-base" onClick={stop}>Cancel</Button>
      </div> : <button type="button" className={tile(file)} onClick={start}><Face done={file}>Take a selfie</Face></button>}
    </div>
  );
}

// Photo ID and selfie, or the licence and vehicle papers for hosts.
export default function VerifyPapers({ host, reason }) {
  const submit = useServerFn(submitDocuments);
  const cache = useQueryClient();
  const [docs, setDocs] = useState({ kind: PHOTO_IDS[0], dl: "", expiry: "", plate: "" });
  const [own, setOwn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const set = (key) => (value) => setDocs((d) => ({ ...d, [key]: value }));
  const type = (key) => ({ value: docs[key], onChange: (e) => set(key)(e.target.value) });
  const photos = host ? ["licence", "rc"] : ["document", "selfie"];

  async function send(e) {
    e.preventDefault();
    const problem = host && !validateDL(docs.dl) ? "Check the licence number. It looks like TS09 20230012345."
      : host && (!docs.expiry || docs.expiry < indiaTime().date) ? "Check the date your licence expires."
      : host && !validateRC(docs.plate) ? plateHint
      : photos.some((k) => !docs[k]) ? "Add both photos."
      : !own && "Tick the box to confirm these are yours.";
    setNote(problem || "");
    if (problem) return;
    setBusy(true);
    try {
      const [first, second] = await Promise.all(photos.map((k) => uploadPhoto(docs[k], "verification/")));
      const { kind, dl, expiry, plate } = docs;
      await submit({ data: { ...(host ? { tier: 3, dl, expiry, plate } : { tier: 2, kind }), [photos[0]]: first, [photos[1]]: second } });
      toast.success("Sent for review.");
      await cache.invalidateQueries({ queryKey: ["profile"] });
    } catch { setNote("That didn't send. Use clear JPG, PNG or WebP photos under 10 MB, then try again."); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={send} noValidate>
      <p className="mt-1.5 text-[15px] text-hint">{host ? "You need both to offer rides." : "Opens women-only rides, and intercity rides as a passenger."}</p>
      {reason && <p className="mt-3 rounded-[14px] bg-hover p-3.5"><strong>Please send it again.</strong> {reason}</p>}
      {host ? <>
        <Field label="Licence number"><BigInput {...type("dl")} placeholder="TS09 20230012345" autoCapitalize="characters" autoComplete="off" /></Field>
        <Field label="Licence expires"><BigInput {...type("expiry")} type="date" min={indiaTime().date} /></Field>
        <Field label="Vehicle number"><BigInput {...type("plate")} placeholder="TS 09 AB 1234" autoCapitalize="characters" autoComplete="off" maxLength={20} /></Field>
      </> : <Field label="Which ID?"><BigSelect {...type("kind")}>{PHOTO_IDS.map((k) => <option key={k}>{k}</option>)}</BigSelect></Field>}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <PhotoTile key={photos[0]} label={host ? "Photo of licence" : "Photo of ID"} file={docs[photos[0]]} onPick={set(photos[0])} />
        {host ? <PhotoTile label="Photo of RC" file={docs.rc} onPick={set("rc")} /> : <SelfieTile file={docs.selfie} onPick={set("selfie")} />}
      </div>
      <label className="my-4 flex items-start gap-3 text-[15px]">
        <input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} className="h-6 w-6 shrink-0 accent-[var(--leaf)]" />
        These are my own documents, and none is an Aadhaar card.
      </label>
      <Button type="submit" variant="brand" size="xl" className="w-full" disabled={busy}>{busy ? "Sending…" : "Send for review"}</Button>
      <p role="status" className="mt-3 text-[15px] font-bold text-wrong empty:hidden">{note}</p>
      <p className="mt-3 text-[15px] text-hint">Only Ridezy reviewers see your documents.</p>
    </form>
  );
}
