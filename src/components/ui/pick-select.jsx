// A small drop-down for sorting or filtering a list. options: [[value, text], ...]
export function PickSelect({ label, value, onChange, options }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
      className="h-11 rounded-[13px] border border-rule bg-paper px-3 text-[15px] font-bold">
      {options.map(([id, text]) => <option key={id} value={id}>{text}</option>)}
    </select>
  );
}
