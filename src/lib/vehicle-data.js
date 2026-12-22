// Cascading vehicle make / model catalog for the Offer a Ride selector.
// Selecting "Other" reveals a free-text Make & Model input.

export const VEHICLE_COLORS = ["White", "Black", "Silver", "Grey", "Blue", "Red", "Other"];

export const CAR_MAKES = {
  "Maruti Suzuki": ["Swift", "Baleno", "Dzire", "WagonR", "Brezza", "Ertiga"],
  Hyundai: ["i20", "Grand i10", "Creta", "Venue", "Verna"],
  Tata: ["Nexon", "Punch", "Tiago", "Altroz", "Harrier"],
  Mahindra: ["XUV300", "XUV700", "Scorpio", "Bolero"],
  Honda: ["City", "Amaze"],
  Kia: ["Seltos", "Sonet"],
  Toyota: ["Innova", "Glanza"],
};

export const BIKE_MAKES = {
  Hero: ["Splendor+", "HF Deluxe", "Xtreme 125R", "Glamour"],
  Honda: ["Activa 6G", "Shine", "Unicorn", "SP 125"],
  Bajaj: ["Pulsar 150", "Pulsar NS200", "Platina", "Avenger", "Chetak"],
  TVS: ["Apache RTR 160", "Jupiter", "Raider", "Ntorq"],
  "Royal Enfield": ["Classic 350", "Hunter 350", "Bullet 350"],
  Yamaha: ["FZ-S", "MT-15", "R15"],
  Suzuki: ["Access 125", "Gixxer"],
};

export function makesFor(type) {
  return type === "Bike" ? BIKE_MAKES : CAR_MAKES;
}

// Parse a stored "Make Model" string into { make, model } for the dropdowns.
// Falls back to { make: "Other", model: value } when it isn't in the catalog.
export function parseModel(type, value) {
  const makes = makesFor(type);
  const v = (value || "").trim();
  for (const make of Object.keys(makes)) {
    if (v === make) return { make, model: "" };
    const prefix = make + " ";
    if (v.startsWith(prefix)) {
      const model = v.slice(prefix.length);
      if (makes[make].includes(model)) return { make, model };
    }
  }
  return { make: "Other", model: v };
}

export function buildModel(make, model, otherText) {
  if (make === "Other") return (otherText || "").trim();
  if (!make || !model) return "";
  return `${make} ${model}`;
}