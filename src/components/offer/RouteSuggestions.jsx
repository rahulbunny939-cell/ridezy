/** Road routes to choose from. Picking one re-prices the ride for its exact distance. */
export default function RouteSuggestions({ routes, selected, onSelect, loading }) {
  if (loading) return <p role="status" className="of-hint">Finding routes&hellip;</p>;
  if (!routes?.length) return null;
  return <div className="of-ways" role="group" aria-label="Route">
    {routes.map(r => <button key={r.index} type="button" aria-pressed={selected === r.index} onClick={() => onSelect(r)}>
      <i aria-hidden="true"/><span><strong>{r.label}</strong>{r.duration_min} min drive</span><b>{r.distance_km} km</b>
    </button>)}
  </div>;
}
