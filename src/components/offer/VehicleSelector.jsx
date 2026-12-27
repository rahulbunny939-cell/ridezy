import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CAR_MAKES, BIKE_MAKES, VEHICLE_COLORS, parseModel, buildModel } from "@/lib/vehicle-data";

const INVALID = "of-bad";

/**
 * Cascading Vehicle Make -> Model dropdowns (based on vehicle type) plus a
 * Vehicle Colour selector. "Other" reveals a free-text Make & Model input.
 * Calls onChange({ model, color }) with a combined "Make Model" string.
 */
export default function VehicleSelector({ vehicleType, modelValue, colorValue, onChange, invalid, children }) {
  const makes = vehicleType === "Bike" ? BIKE_MAKES : CAR_MAKES;
  const parsed = useMemo(() => parseModel(vehicleType, modelValue), [vehicleType, modelValue]);
  // A blank model means nothing is chosen yet, unless "Other" was picked to type one in.
  const [typing, setTyping] = useState(false);
  const make = modelValue || typing ? parsed.make : "";
  const model = parsed.model;
  const isOther = make === "Other";
  const otherText = isOther ? modelValue || "" : "";

  const standardColors = VEHICLE_COLORS.filter((c) => c !== "Other");
  const colorIsStandard = standardColors.includes(colorValue);
  const colorSel = colorIsStandard ? colorValue : colorValue ? "Other" : "";
  const colorCustom = !colorIsStandard ? colorValue || "" : "";

  const borderCls = invalid ? INVALID : "";

  const setMake = (m) => {
    setTyping(m === "Other");
    if (m === "Other") onChange?.({ model: "", color: colorValue });
    else onChange?.({ model: buildModel(m, makes[m][0], ""), color: colorValue });
  };
  const setModel = (mdl) => onChange?.({ model: buildModel(make, mdl, ""), color: colorValue });
  const setOther = (txt) => onChange?.({ model: txt, color: colorValue });
  const setColorSel = (c) => onChange?.({ model: modelValue, color: c === "Other" ? colorCustom : c });
  const setColorCustom = (txt) => onChange?.({ model: modelValue, color: txt });

  return (
    <div className="of-pair">
        <div className="of-field">
          <span>Make</span>
          <Select key={vehicleType} value={make} onValueChange={setMake}>
            <SelectTrigger aria-label="Make" className={borderCls}>
              <SelectValue placeholder="Select make" />
            </SelectTrigger>
            <SelectContent>
              {Object.keys(makes).map((m) => (
                <SelectItem key={m} value={m}>{m}</SelectItem>
              ))}
              <SelectItem value="Other">Other (type it in)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="of-field">
          <span>
            {isOther ? "Make and model" : "Model"}
          </span>
          {isOther ? (
            <Input
              aria-label="Make and model"
              value={otherText}
              onChange={(e) => setOther(e.target.value)}
              placeholder="e.g. Ford EcoSport"
              className={borderCls}
            />
          ) : (
            <Select key={`${vehicleType}-${make}`} value={model} onValueChange={setModel} disabled={!make}>
              <SelectTrigger aria-label="Model" className={borderCls}>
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
        <div className="of-field">
          <span>Colour</span>
          {colorSel === "Other" ? (
            <Input
              aria-label="Colour"
              value={colorCustom}
              onChange={(e) => setColorCustom(e.target.value)}
              placeholder="Enter colour"
              className={borderCls}
            />
          ) : (
            <Select value={colorSel || "none"} onValueChange={(v) => setColorSel(v === "none" ? "" : v)}>
              <SelectTrigger aria-label="Colour" className={borderCls}>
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
        </div>
        {children}
    </div>
  );
}