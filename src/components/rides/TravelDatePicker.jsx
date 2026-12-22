import { useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import { CalendarDays, ChevronDown } from "lucide-react";
import { indiaTime } from "@/lib/departure";
import { DayPicker } from "react-day-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import "react-day-picker/dist/style.css";

export default function TravelDatePicker({ value, onChange, landing, clearable, className = "" }) {
  const [open, setOpen] = useState(false);
  const today = parseISO(indiaTime().date);
  const selected = value ? parseISO(value) : undefined;
  const display = selected ? format(selected, "dd MMM yyyy") : clearable ? "Any date" : "Select date";
  function pick(day) {
    onChange(day ? format(day, "yyyy-MM-dd") : "");
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={"Travel date, " + display}
          className={`rz-date ${landing ? "rz-date-home" : "rz-date-field"} ${className}`}>
          <CalendarDays size={landing ? 22 : 18} />
          <span>{landing && <strong>Travel date</strong>}{display}</span>
          <ChevronDown size={16} />
        </button>
      </PopoverTrigger>
      <PopoverContent aria-label="Choose travel date" className="rz-calendar" collisionPadding={10} sideOffset={10}>
        <DayPicker mode="single" today={today} selected={selected} defaultMonth={selected || today}
          fromDate={today} disabled={{ before: today }} required initialFocus
          onSelect={day => day && pick(day)} />
        <div className="rz-quick-dates">
          <button type="button" onClick={() => pick(today)}>Today</button>
          <button type="button" onClick={() => pick(addDays(today, 1))}>Tomorrow</button>
          {clearable && <button type="button" onClick={() => pick(null)}>Any date</button>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
