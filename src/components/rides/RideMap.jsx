import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CircleMarker, MapContainer, Polyline, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import StreetTiles from "@/components/locations/StreetTiles";
import { osrmRoutes } from "@/lib/server-fns";

const at = (p) => [p.lat, p.lng];

function Fit({ points }) {
  const map = useMap();
  const key = JSON.stringify(points);
  useEffect(() => {
    // The phone sheet changes size as it opens.
    map.invalidateSize();
    map.fitBounds(JSON.parse(key), { padding: [30, 30], maxZoom: 16, animate: false });
  }, [map, key]);
  return null;
}

// host is the car's live position; the map then follows the car and the pickup.
// from/to are the car's part of the trip; origin/destination are where the rider walks from and to.
export default function RideMap({ from, to, origin, destination, host }) {
  const routes = useServerFn(osrmRoutes);
  const { data: road } = useQuery({
    queryKey: ["ride-road", from.lat, from.lng, to.lat, to.lng],
    queryFn: async () => {
      const res = await routes({ data: { startLat: from.lat, startLng: from.lng, endLat: to.lat, endLng: to.lng } });
      return res?.routes?.[0]?.geometry?.map(([lng, lat]) => [lat, lng]) ?? null;
    },
    staleTime: Infinity, retry: false,
  });
  const points = (host ? [host, from] : [origin, from, to, destination]).filter(Boolean).map(at);
  const walk = { color: "#102e29", weight: 5, dashArray: "0.1 10", lineCap: "round" };
  return (
    <MapContainer className="isolate h-[200px] w-full md:h-[230px]" center={points[0]} zoom={13} zoomAnimation={false} scrollWheelZoom={false}>
      <StreetTiles />
      {road && <Polyline positions={road} pathOptions={{ color: "#00835e", weight: 6 }} />}
      {origin && <Polyline positions={[at(origin), at(from)]} pathOptions={walk} />}
      {destination && <Polyline positions={[at(to), at(destination)]} pathOptions={walk} />}
      {[origin, destination].map((p, i) => p && <CircleMarker key={i} center={at(p)} radius={7} pathOptions={{ color: "#102e29", weight: 5, fillColor: "#fff", fillOpacity: 1 }} />)}
      {[from, to].map((p, i) => <CircleMarker key={i} center={at(p)} radius={9} pathOptions={{ color: "#fff", weight: 3, fillColor: "#f2b705", fillOpacity: 1 }} />)}
      {host && <CircleMarker center={at(host)} radius={11} pathOptions={{ color: "#fff", weight: 4, fillColor: "#00835e", fillOpacity: 1 }} />}
      <Fit points={points} />
    </MapContainer>
  );
}
