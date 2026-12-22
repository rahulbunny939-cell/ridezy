const STYLES = {
  pending: "bg-amber-50 text-amber-700 ring-amber-100",
  accepted: "bg-emerald-50 text-emerald-700 ring-emerald-100",
  declined: "bg-rose-50 text-rose-700 ring-rose-100",
};

const LABELS = { pending: "Pending", accepted: "Confirmed", declined: "Declined" };

export default function StatusPill({ status }) {
  return (
    <span className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold ring-1 ${STYLES[status] || STYLES.pending}`}>
      {LABELS[status] || status}
    </span>
  );
}