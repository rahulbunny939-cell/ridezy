import { lazy, Suspense, useId, useEffect, useRef, useState } from "react";
import { Briefcase, Clock, Crosshair, House, MapPin, MapPinned, Navigation, Pencil, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { useAuth } from "@/lib/AuthContext";
import { loadPlaces, places, remember } from "@/lib/places";
import "./places.css";

const PinDropMap = lazy(() => import("./PinDropMap"));

export default function LocationAutocomplete({ value, onChange, onPick, placeholder, id, inputClassName,
  showGps = false, bias, autoQuery, biasZoom = 14, biasLimit = 6, landing }) {
  const { user } = useAuth();
  const key = "ridezy:places:" + (user?.id || "guest");
  const [book, setBook] = useState({recent: []});
  const [text, setText] = useState(value || "");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState("");
  const [draft, setDraft] = useState("");
  const [items, setItems] = useState([]);
  const [status, setStatus] = useState("");
  const [gps, setGps] = useState(null);
  const [near, setNear] = useState(false);
  const [pin, setPin] = useState(false);
  const [locating, setLocating] = useState(false);
  const input = useRef(null);
  const anchor = useRef(null);
  const panelId = useId();
  const panel = useRef(null);
  const request = useRef(0);
  const query = (editing ? draft : text).trim();
  const point = near ? gps : bias || gps;
  const lat = point?.lat, lng = point?.lng;

  useEffect(() => { if (value !== undefined) setText(value); }, [value]);
  useEffect(() => {
    if (autoQuery) { setText(autoQuery); setOpen(true); }
  }, [autoQuery, bias?.lat, bias?.lng]);
  useEffect(() => {
    if (open) setBook(loadPlaces(key));
  }, [open, key]);
  useEffect(() => () => { request.current++; }, [key]);

  useEffect(() => {
    setItems([]);
    if (!open || (!near && query.length < 2)) { setStatus(""); return; }
    const controller = new AbortController();
    setStatus("Searching…");
    const timer = setTimeout(async () => {
      try {
        const results = await places({
          query: near ? "" : query,
          point: lat != null && lng != null ? {lat,lng} : null,
          zoom: biasZoom, limit: biasLimit, signal: controller.signal
        });
        if (controller.signal.aborted) return;
        setItems(results);
        setStatus(results.length ? "" : "No places found. Try a locality, city or PIN code.");
      } catch {
        if (!controller.signal.aborted) setStatus("Search unavailable. Try again or pick on the map.");
      }
    }, near ? 0 : 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [open, query, near, lat, lng, biasZoom, biasLimit]);

  function update(next) {
    setBook(next);
    try { localStorage.setItem(key, JSON.stringify(next)); }
    catch { toast.error("This browser could not save places."); }
  }
  function close() {
    request.current++;
    setOpen(false);
    setLocating(false);
    setEditing("");
    setNear(false);
  }
  function select(item) {
    const current = loadPlaces(key);
    const next = {...current, recent: remember(current.recent, item)};
    if (editing) next[editing] = item;
    update(next);
    setText(item.label);
    onChange?.(item.label);
    onPick?.(item);
    close();
  }
  function edit(slot) {
    request.current++;
    setLocating(false);
    setEditing(slot);
    setDraft("");
    setNear(false);
    input.current?.focus();
  }
  function locate(nearby) {
    if (!navigator.geolocation) return toast.error("Location unavailable. Try the map.");
    const seq = ++request.current;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(async ({coords}) => {
      if (seq !== request.current) return;
      const point = {lat: coords.latitude, lng: coords.longitude};
      setGps(point);
      if (nearby) { setNear(true); setLocating(false); return; }
      try {
        const [result] = await places({point});
        if (seq !== request.current) return;
        if (result) select({...point, label: result.label});
        else setPin(true);
      } catch {
        if (seq === request.current) setPin(true);
      } finally { if (seq === request.current) setLocating(false); }
    }, () => {
      if (seq !== request.current) return;
      setLocating(false);
      toast.error("Could not get your location. Allow GPS or pick on the map.");
    }, {timeout: 10000, enableHighAccuracy:true});
  }
  function row(item, recent = false) {
    return <button key={item.label} type="button" className="place-row" onClick={()=>select(item)}>
      <span className="place-ico">{recent ? <Clock/> : <MapPin/>}</span>
      <span>{item.label.split(",")[0]}<small>{item.label.split(",").slice(1).join(",").trim()}</small></span>
    </button>;
  }
  const recent = book.recent.filter(item => item.label.toLowerCase().includes(query.toLowerCase()));
  const field = <input id={id} ref={input} autoComplete="off" maxLength={80} required={!!landing}
    role="combobox" aria-autocomplete="list" aria-controls={open ? panelId : undefined}
    aria-label={editing ? "Save " + editing : landing || placeholder} aria-expanded={open}
    aria-haspopup="dialog" placeholder={editing ? "Search for " + editing : placeholder}
    value={editing ? draft : text}
    className={landing ? "" : inputClassName || "h-11 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-9 text-sm text-slate-800"}
    style={showGps ? {paddingRight:text ? 62 : 40} : undefined}
    onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)}
    onKeyDown={e=>{
      if (e.key === "Escape") close();
      if (e.key === "ArrowDown" && open) {
        e.preventDefault();
        panel.current?.querySelector(".place-row, .place-tools button")?.focus();
      }
      if (editing && e.key === "Enter") {
        e.preventDefault();
        if (items.length) select(items[0]);
      }
    }}
    onChange={e=>{
      request.current++;
      setLocating(false);
      setNear(false);
      setOpen(true);
      if (editing) setDraft(e.target.value);
      else { setText(e.target.value); onChange?.(e.target.value); if (!onChange) onPick?.(null); }
    }}/>;
  return <Popover open={open && !pin} onOpenChange={next=>{if(!next) close();}}>
    <PopoverAnchor asChild>
      {landing ? <label ref={anchor}><MapPin/><span>{landing}{field}</span></label> :
      <div className="relative flex min-w-0 items-center" ref={anchor}>
        <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-slate-400"/>
        {field}
        {text && !editing && <button type="button" aria-label="Clear location" className={showGps?"absolute right-10":"absolute right-3"}
          onClick={()=>{setText("");onChange?.("");onPick?.(null);close();}}><X size={16}/></button>}
        {showGps && <button type="button" aria-label="Use current location" className="absolute right-3 text-emerald-700"
          disabled={locating} onClick={()=>{setBook(loadPlaces(key));setOpen(true);locate(false);}}><Crosshair size={18}/></button>}
      </div>}
    </PopoverAnchor>
    <PopoverContent id={panelId} ref={panel} className="place-panel" side="bottom" align="start" sideOffset={8} collisionPadding={10}
      aria-label="Choose a location" onOpenAutoFocus={e=>e.preventDefault()} onCloseAutoFocus={e=>e.preventDefault()}
      onInteractOutside={e=>{if(anchor.current?.contains(e.target)) e.preventDefault();}}>
      {editing && <div className="place-title">Save {editing}<button type="button" onClick={()=>edit("")}>Cancel</button></div>}
      <div className="place-tools">
        <button type="button" disabled={locating} onClick={()=>locate(false)}><Crosshair/>Use GPS</button>
        <button type="button" disabled={locating} onClick={()=>near ? setNear(false) : locate(true)}><Navigation/>{near?"Back":"Nearby"}</button>
        <button type="button" onClick={()=>{request.current++;setLocating(false);setPin(true);}}><MapPinned/>Pick on map</button>
      </div>
      {locating && <p role="status">Getting your location…</p>}
      {!editing && !near && <div className="place-saved">
        {["Home","Work"].map(slot=><div key={slot}>
          <button type="button" onClick={()=>book[slot] ? select(book[slot]) : edit(slot)}>
            <span className="place-ico">{slot==="Home"?<House/>:<Briefcase/>}</span>
            <span>{slot}<small>{book[slot]?.label || "Add place"}</small></span>
          </button>
          {book[slot] && <button type="button" className="place-edit" aria-label={"Edit "+slot} onClick={()=>edit(slot)}><Pencil/></button>}
        </div>)}
      </div>}
      {editing && book[editing] && <button className="place-row" type="button" onClick={()=>{update({...book,[editing]:undefined});edit("");}}><span className="place-ico"><X/></span><span>Remove {editing}</span></button>}
      {near && <div className="place-title">Nearby places</div>}
      {status && <p role="status">{status}</p>}
      {items.map(item=>row(item))}
      {!near && recent.length>0 && <>
        <div className="place-title">Recent searches<button type="button" onClick={()=>update({...book,recent:[]})}>Clear all</button></div>
        {recent.map(item=>row(item,true))}
      </>}
      {items.length > 0 && <p className="place-foot">
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
      </p>}
    </PopoverContent>
    {pin && <Suspense fallback={null}><PinDropMap initial={gps || bias}
      onClose={()=>setPin(false)} onConfirm={item=>{setPin(false);select(item);}}/></Suspense>}
  </Popover>;
}
