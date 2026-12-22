import { useEffect, useState } from "react";
import { ChevronDown, Clock } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { canDepart, earliestTime, indiaTime } from "@/lib/departure";

const presets = ["06:30", "08:00", "08:30", "09:00", "09:30", "17:30", "18:00", "18:30", "19:00"];
const pad = n => String(n).padStart(2, "0");
const hour24 = (hour, pm) => pad(hour % 12 + (pm ? 12 : 0));

function display(time) {
  const [hour, minute] = time.split(":");
  return (Number(hour) % 12 || 12) + ":" + minute + (Number(hour) >= 12 ? " PM" : " AM");
}

export default function ClockTimePicker({ date, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [draft, setDraft] = useState("");
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const interval = setInterval(refresh, 10000);
    window.addEventListener("focus", refresh);
    return () => { clearInterval(interval); window.removeEventListener("focus", refresh); };
  }, []);

  const first = earliestTime(date, now);
  const expired = value && !canDepart(date, value, now);
  const [hour, minute] = (draft || "00:00").split(":").map(Number);
  const pm = hour >= 12;
  const choices = presets.filter(time => first && time >= first);

  function change(h, m, afternoon) {
    const time = hour24(h, afternoon) + ":" + pad(m);
    setDraft(time < first ? first : time);
  }
  function save(time) {
    const current = new Date();
    setNow(current);
    if (!canDepart(date, time, current)) return;
    onChange(time);
    setOpen(false);
  }
  function toggle(next) {
    const current = new Date();
    setNow(current);
    if (next) {
      const min = earliestTime(date, current);
      if (!min) return;
      setDraft(canDepart(date, value, current) ? value : min === "00:00" ? "09:00" : min);
    }
    setOpen(next);
  }

  return (
    <Popover open={open && !!first} onOpenChange={toggle}>
      <PopoverTrigger asChild>
        <button type="button" className="rz-date rz-date-field disabled:opacity-60" disabled={!first}
          aria-invalid={!!expired} aria-label={"Departure time, " + (value ? display(value) : "not selected")}>
          <Clock size={18}/><span>{!date ? "Select date first" : value ? display(value) : "Select time"}</span><ChevronDown size={16}/>
        </button>
      </PopoverTrigger>
      {date && (!first || expired) && <p role="alert" className="mt-1 text-xs text-rose-600">
        {!first ? "Choose a later date. No departure times remain." : "This time has passed. Pick a later departure."}
      </p>}
      <PopoverContent className="rz-clock" collisionPadding={10} sideOffset={10} aria-label="Choose departure time">
        <h3>Departure time</h3>
        <small>Now {display(indiaTime(now).time)} IST</small>
        <div className="rz-time-controls">
          <select aria-label="Hour" value={hour % 12 || 12} onChange={e => change(+e.target.value, minute, pm)}>
            {Array.from({length:12}, (_, i) => {
              const h = i || 12;
              return <option key={h} disabled={hour24(h,pm) + ":59" < first} value={h}>{pad(h)}</option>;
            })}
          </select>
          <b>:</b>
          <select aria-label="Minute" value={minute} onChange={e => change(hour, +e.target.value, pm)}>
            {Array.from({length:60}, (_, i) => <option key={i} disabled={pad(hour)+":"+pad(i) < first} value={i}>{pad(i)}</option>)}
          </select>
          <div>{["AM", "PM"].map((label,i) =>
            <button type="button" key={label} disabled={!i && first >= "12:00"} aria-pressed={pm === Boolean(i)} onClick={() => change(hour, minute, Boolean(i))}>{label}</button>
          )}</div>
        </div>
        {choices.length > 0 && <><p>Popular times</p>
          <div className="rz-presets">
            {choices.map(time => <button type="button" key={time} aria-pressed={time === draft} onClick={() => save(time)}>{display(time)}</button>)}
          </div></>}
        <button type="button" className="rz-confirm-time" disabled={!canDepart(date, draft, now)} onClick={() => save(draft)}>
          {draft && draft >= first ? "Set time · " + display(draft) : "Choose a later time"}
        </button>
      </PopoverContent>
    </Popover>
  );
}
