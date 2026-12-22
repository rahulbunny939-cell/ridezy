import { useMemo } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CAR_MAKES, BIKE_MAKES, VEHICLE_COLORS, parseModel, buildModel } from "@/lib/vehicle-data";

const FIELD = "h-11 rounded-xl border-slate-200 bg-white text-[13.5px] text-slate-800 focus-visible:ring-emerald-600/30";
const INVALID = "border-rose-400 ring-1 ring-rose-200";

/**
 * Cascading Vehicle Make -> Model dropdowns (based on vehicle type) plus a
 * Vehicle Colour selector. "Other" reveals a free-text Make & Model input.
 * Calls onChange({ model, color }) with a combined "Make Model" string.
 */
export default function VehicleSelector({ vehicleType, modelValue, colorValue, onChange, invalid }) {
  const makes = vehicleType === "Bike" ? BIKE_MAKES : CAR_MAKES;
  const parsed = useMemo(() => parseModel(vehicleType, modelValue), [vehicleType, modelValue]);
  const make = parsed.make;
  const model = parsed.model;
  const isOther = make === "Other";
  const otherText = isOther ? modelValue || "" : "";

  const standardColors = VEHICLE_COLORS.filter((c) => c !== "Other");
  const colorIsStandard = standardColors.includes(colorValue);
  const colorSel = colorIsStandard ? colorValue : colorValue ? "Other" : "";
  const colorCustom = !colorIsStandard ? colorValue || "" : "";

  const borderCls = invalid ? INVALID : "";

  const setMake = (m) => {
    if (m === "Other") onChange?.({ model: "", color: colorValue });
    else onChange?.({ model: buildModel(m, makes[m][0], ""), color: colorValue });
  };
  const setModel = (mdl) => onChange?.({ model: buildModel(make, mdl, ""), color: colorValue });
  const setOther = (txt) => onChange?.({ model: txt, color: colorValue });
  const setColorSel = (c) => onChange?.({ model: modelValue, color: c === "Other" ? colorCustom : c });
  const setColorCustom = (txt) => onChange?.({ model: modelValue, color: txt });

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Vehicle make</Label>
          <Select key={vehicleType} value={make} onValueChange={setMake}>
            <SelectTrigger className={`${FIELD} ${borderCls}`}>
              <SelectValue placeholder="Select make" />
            </SelectTrigger>
            <SelectContent>
              {Object.keys(makes).map((m) => (
                <SelectItem key={m} value={m}>{m}</SelectItem>
              ))}
              <SelectItem value="Other">Other (Enter Make & Model)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
            {isOther ? "Enter make & model" : "Vehicle model"}
          </Label>
          {isOther ? (
            <Input
              value={otherText}
              onChange={(e) => setOther(e.target.value)}
              placeholder="e.g. Ford EcoSport"
              className={`${FIELD} ${borderCls}`}
            />
          ) : (
            <Select key={`${vehicleType}-${make}`} value={model} onValueChange={setModel} disabled={!make}>
              <SelectTrigger className={`${FIELD} ${borderCls}`}>
                <SelectValue placeholder="Select model" />
              </SelectTrigger>
              <SelectContent>
                {(makes[make] || []).map((mdl) => (
                  <SelectItem key={mdl} value={mdl}>{mdl}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Vehicle colour</Label>
          {colorSel === "Other" ? (
            <Input
              value={colorCustom}
              onChange={(e) => setColorCustom(e.target.value)}
              placeholder="Enter colour"
              className={`${FIELD} ${invalid ? INVALID : ""}`}
            />
          ) : (
            <Select value={colorSel || "none"} onValueChange={(v) => setColorSel(v === "none" ? "" : v)}>
              <SelectTrigger className={`${FIELD} ${invalid ? INVALID : ""}`}>
                <SelectValue placeholder="Select colour" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Select colour</SelectItem>
                {standardColors.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
                <SelectItem value="Other">Other</SelectItem>
              </SelectContent>
            </Select>
          )}
          <p className="text-[11px] leading-relaxed text-slate-500">Shown publicly on your ride card.</p>
        </div>
      </div>
    </div>
  );
}