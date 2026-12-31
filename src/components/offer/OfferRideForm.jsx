import { priceCategory } from "@/lib/pricing-zone";
import { commuteWeek, DEFAULT_DAYS, WEEKDAYS } from "@/lib/commute-week";
import { suggestStops } from "@/lib/route-suggestions";
import { checkCityRoute, CITY_LIMIT } from "@/lib/city-limit";
import { Popup } from "@/components/ui/popup";
import { canDepart } from "@/lib/departure";
import { plateHint, validateRC } from "@/lib/indian-docs";
import { useEffect, useRef, useState, lazy, Suspense } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ChevronLeft } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { Segments } from "@/components/ui/segments";
import { ToggleRow } from "@/components/ui/toggle-row";
import { usePhone } from "@/hooks/use-phone";
import SeatPicker, { countSeats } from "@/components/offer/SeatPicker";
import TripFields from "@/components/locations/TripFields";
import ClockTimePicker from "@/components/offer/ClockTimePicker";
import { useRates } from "@/hooks/use-rates";
import { seatOptions, seatQuote } from "@/lib/ride-pricing";
import FuelPricing from "@/components/offer/FuelPricing";
import RouteSuggestions from "@/components/offer/RouteSuggestions";
import WaypointChips from "@/components/offer/WaypointChips";
import VehicleSelector from "@/components/offer/VehicleSelector";
import { offerAlerts } from "@/lib/ride-alerts";
import { createRide, resolveRoute, osrmRoutes, reverseGeocodeBatch, getProfile } from "@/lib/server-fns";
import { cleanWaypointLabel, cityTokenOf } from "@/lib/format";
import TravelDatePicker from "@/components/rides/TravelDatePicker";

const RouteMapPreview = lazy(() => import("@/components/offer/RouteMapPreview"));

const STEPS = ["Where", "When", "Seats", "Vehicle"];
const STEP_OF = { from: 1, to: 1, distance: 1, date: 2, time: 2, price: 3, vehicle: 4, plate: 4 };
const clock = time => {
  const [hour, minute] = time.split(":");
  return (hour % 12 || 12) + ":" + minute + (hour < 12 ? " am" : " pm");
};

const EMPTY = {
  trip_type: "commute",
  plan_type: "one_time",
  vehicle_type: "Car",
  from_location: "",
  to_location: "",
  start_lat: null,
  start_lng: null,
  end_lat: null,
  end_lng: null,
  date: "",
  departure_time: "",
  seats: 2,
  seatAmount: null,
  route_distance_km: "",
  route_landmarks: "",
  women_only: false,
  office_only: false,
  allow_flexible: false,
  allow_highway_pickups: true,
  recurring: false,
  commuteDays: DEFAULT_DAYS,
  vehicle_model: "",
  vehicle_color: "",
  number_plate: "",
  helmet_option: "extra_helmet",
};

export default function OfferRideForm() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(1);
  const phone = usePhone();
  // Which seats are drawn as free. Only their number is published.
  const [layout, setLayout] = useState({ third: false, seats: [true, true, false, false, false, false] });
  const formTop = useRef(null);
  const goToStep = (next) => {
    setStep(next);
    setError("");
    setFieldError(null);
    setVerifyAction(false);
    requestAnimationFrame(() => {
      formTop.current?.scrollIntoView({ block: "start" });
      formTop.current?.querySelector('[data-step="' + next + '"] h2')?.focus({ preventScroll: true });
    });
  };
  const [form, setForm] = useState(EMPTY);
  const [routes, setRoutes] = useState([]);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const stopVersion = useRef(0);
  const [loadingNames, setLoadingNames] = useState(false);
  const toggleStop = id => setWaypoints(current => current.includes(id)
    ? current.filter(value => value !== id) : [...current, id]);
  const [waypointOptions, setWaypointOptions] = useState([]);
  const [waypoints, setWaypoints] = useState([]);
  const [routesLoading, setRoutesLoading] = useState(false);
  const [fieldError, setFieldError] = useState(null);
  const plateInvalid = (form.number_plate.length > 0 || fieldError === "plate") && !validateRC(form.number_plate);
  const [error, setError] = useState("");
  const [verifyAction, setVerifyAction] = useState(false);
  const navigate = useNavigate();
  const create = useServerFn(createRide);
  const resolve = useServerFn(resolveRoute);
  const osrm = useServerFn(osrmRoutes);
  const reverseBatch = useServerFn(reverseGeocodeBatch);
  const profileFn = useServerFn(getProfile);
  const { data: profileData } = useQuery({ queryKey: ["profile"], queryFn: () => profileFn({ data: {} }) });
  const profile = profileData?.profile;
  const isVerifiedFemale = profile?.gender === "female" && profile?.gender_verified === true;
  const hasOffice = Boolean(profile?.office_name?.trim());
  const isBike = form.vehicle_type === "Bike";
  const category = priceCategory(form, Number(form.route_distance_km));
  const rates = useRates()[category];
  const [dismissed, setDismissed] = useState(false);
  const [serverLimit, setServerLimit] = useState(false);
  const [retry, setRetry] = useState(0);
  const city = form.trip_type === "commute";
  const daily = city && form.recurring;
  const datesFor = date => daily ? commuteWeek(date,form.commuteDays) : [date];
  const scheduled = datesFor(form.date);
  const firstDate = scheduled[0] || form.date;
  const scheduleText = scheduled.map(date=>new Date(date+'T00:00:00Z').toLocaleDateString('en-IN',
    {weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})).join(' \u00b7 ');
  const road = routes.find(r => r.index === selectedRoute);
  const [noRoadAvailable, setNoRoadAvailable] = useState(false);
  const overLimit = city && (serverLimit || ((road || noRoadAvailable) && checkCityRoute(form, road) === "city_limit"));
  const noRoute = !road && !routesLoading && form.start_lat != null && form.end_lat != null;
  const changeType = (trip_type) => {
    setDismissed(false);
    if(road && trip_type!==form.trip_type)selectRoute(road,trip_type);
    set(trip_type === "intercity" ? { trip_type, plan_type: "one_time", recurring: false } : { trip_type, route_distance_km: road ? String(road.distance_km) : form.route_distance_km });
  };
  const timer = useRef(null);

  const refs = {
    from: useRef(null), to: useRef(null), date: useRef(null), time: useRef(null),
    vehicle: useRef(null), plate: useRef(null), distance: useRef(null), price: useRef(null),
  };
  const scrollTo = (name) => refs[name]?.current?.scrollIntoView({ behavior: "smooth", block: "center" });

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch,
    }));
    setFieldError(null);
    setError("");
    setVerifyAction(false);
  };

  const swap = () =>
    set({
      from_location: form.to_location,
      to_location: form.from_location,
      start_lat: form.end_lat,
      start_lng: form.end_lng,
      end_lat: form.start_lat,
      end_lng: form.start_lng,
    });

  // Auto-calculate distance + coordinates whenever both endpoints are set (text typed).
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (form.start_lat != null && form.end_lat != null) return;
    if (form.from_location.trim().length < 3 || form.to_location.trim().length < 3) return;
    let cancelled = false;
    timer.current = setTimeout(async () => {
      try {
        const res = await resolve({ data: { from: form.from_location.trim(), to: form.to_location.trim() } });
        if (!cancelled && res && (res.distance_km > 0 || res.start_lat != null)) {
          setForm((f) => ({
            ...f,
            route_distance_km: res.distance_km ? String(res.distance_km) : f.route_distance_km,
            start_lat: f.start_lat ?? res.start_lat, start_lng: f.start_lng ?? res.start_lng,
            end_lat: f.end_lat ?? res.end_lat, end_lng: f.end_lng ?? res.end_lng,
          }));
        }
      } catch {}
    }, 700);
    return () => { cancelled = true; clearTimeout(timer.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.from_location, form.to_location]);

  // Once both coordinates are known, fetch exact OSRM road routes.
  useEffect(() => {
    setDismissed(false);
    setServerLimit(false);
    setNoRoadAvailable(false);
    setRoutes([]);
    stopVersion.current++;
    setLoadingNames(false);
    setWaypoints([]); setWaypointOptions([]);
    setSelectedRoute(null);
    setForm(f => ({ ...f, route_distance_km: "" }));
    if (typeof form.start_lat !== "number" || typeof form.end_lat !== "number") {
      setRoutes([]);
      setRoutesLoading(false);
      return;
    }
    let alive = true;
    setRoutesLoading(true);
    osrm({ data: { startLat: form.start_lat, startLng: form.start_lng, endLat: form.end_lat, endLng: form.end_lng } })
      .then((res) => {
        if (!alive) return;
        const r = res?.routes ?? [];
        setRoutes(r);
        if (r.length) selectRoute(r[0]);
        else { setNoRoadAvailable(true); setRoutesLoading(false); }
      })
      .catch(() => { if (alive) { setNoRoadAvailable(true); setRoutes([]); setRoutesLoading(false); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.start_lat, form.start_lng, form.end_lat, form.end_lng, retry]);

  const selectRoute = async (route,mode=form.trip_type) => {
    if (route === road && mode===form.trip_type) return;
    setDismissed(false);
    setServerLimit(false);
    const version = ++stopVersion.current;
    setWaypoints([]); setWaypointOptions([]);
    setSelectedRoute(route.index);
    setRoutesLoading(false);
    setForm((f) => ({ ...f, route_distance_km: String(route.distance_km) }));
    if(mode==="commute"){setLoadingNames(false);return;}
    const samples = suggestStops(route);
    setWaypointOptions(samples);
    setLoadingNames(samples.length > 0);
    if (!samples.length) return;
    try {
      const res = await reverseBatch({ data: { points: samples.map(({lat,lng}) => ({lat,lng})) } });
      if (version !== stopVersion.current) return;
      const excludeCities = [cityTokenOf(form.from_location), cityTokenOf(form.to_location)];
      setWaypointOptions(samples.map(point => {
        const match = res?.items?.find(item => item.lat === point.lat && item.lng === point.lng);
        const name = match && cleanWaypointLabel(match.label, { excludeCities });
        return name ? { ...point, name, label: name.slice(0, 140) + " (" + point.distance + ")" } : point;
      }));
    } catch { /* Keep selectable pins if reverse geocoding fails. */ }
    finally { if (version === stopVersion.current) setLoadingNames(false); }
  };

  const options = seatOptions(road?.distance_km, form.seats, form.vehicle_type, rates);
  const fareKey = [category, form.vehicle_type, road?.key, road?.distance_km].join(":");
  const fare = (form.fareKey === fareKey && seatQuote(options, form.seatAmount, road?.distance_km, form.seats)) || options?.suggested;
  const ring = (name) => (fieldError === name ? "of-bad" : "");

  const fail = (field, msg, action = false) => {
    if (field) setStep(STEP_OF[field]);
    setFieldError(field);
    setError(msg);
    setVerifyAction(action);
    setTimeout(() => scrollTo(field), 50);
  };

  const mutation = useMutation({
    mutationFn: (payload) => create({ data: payload }),
    onSuccess: (res) => {
      if (res?.status === "invalid_stops") { fail("to", "Check your stops. Choose distinct points within 300 m of the route."); return; }
      if (res?.status === "fare_changed") {
        setRetry(n => n + 1);
        queryClient.invalidateQueries({ queryKey: ["rates"] });
        fail("distance", "The route or price changed. Review your route and fare before publishing.");
        return;
      }
      if (res?.status === "city_limit") { setStep(1); setServerLimit(true); setDismissed(false); return; }
      if (res?.status === "no_route") { setRoutes([]); fail("distance", "Could not verify this route. Retry before publishing."); return; }
      if (res?.status === "past") { fail("time", "Choose a future departure time (IST)."); return; }
      if (res?.status === "schedule") { fail("date", "Choose the days you drive."); return; }
      if (res?.status === "cap") { fail("date", "You already have 4 rides on "+res.date+". Choose another date."); return; }
      if (res?.status === "unverified") { fail("vehicle", "Verify your licence in Profile, and use the vehicle number we approved.", true); return; }
      toast.success("Ride Published! Redirecting to My Trips…");
      navigate({ to: "/trips" });
      offerAlerts("offered");
    },
    onError: () => fail(null, "Could not publish this ride. Check the route, vehicle and fare, then try again."),
  });

  const validate = () => {
    if (!form.from_location.trim()) return ["from", "Please select a Starting Location from the dropdown."];
    if (form.start_lat == null) return ["from", "Please select a valid Starting Location from the dropdown suggestions."];
    if (!form.to_location.trim()) return ["to", "Please select a valid Destination from the dropdown."];
    if (form.end_lat == null) return ["to", "Please select a valid Destination from the dropdown suggestions."];
    if (!(Number(form.route_distance_km) > 0)) return ["distance", "Choose a route with a valid distance."];
    if (!form.date) return ["date", "Please select a Departure Date."];
    if (!form.departure_time) return ["time", "Please select a Departure Time."];
    if (!canDepart(firstDate, form.departure_time)) return ["time", "Choose a future departure time (IST)."];
    if (!fare) return ["price", "Select a valid route to calculate your price."];
    if (!form.vehicle_model.trim()) return ["vehicle", "Please select a Vehicle Make & Model."];
    if (!form.vehicle_color.trim()) return ["vehicle", "Please select a Vehicle Colour."];
    if (!validateRC(form.number_plate)) return ["plate", plateHint];
    return null;
  };

  const submit = (event) => {
    event.preventDefault();
    if (overLimit) { setStep(1); setDismissed(false); return; }
    if (routesLoading || noRoute) return;
    const v = validate();
    // On a phone, move on once nothing up to this question is missing.
    if (phone && step < 4 && (!v || STEP_OF[v[0]] > step)) { goToStep(step + 1); return; }
    if (v) { fail(v[0], v[1]); return; }
    if (profile && profile.verification_status !== "verified" && user?.role !== "admin") {
      fail("vehicle", "Verify your licence in Profile before you offer a ride.", true);
      return;
    }
    const dist = Number(form.route_distance_km) || 0;
    mutation.mutate({
      ...(city && {route_key:road?.key}),
      route_index: selectedRoute ?? 0,
      trip_type: form.trip_type,
      vehicle_type: form.vehicle_type,
      vehicle_model: form.vehicle_model,
      vehicle_color: form.vehicle_color,
      number_plate: form.number_plate,
      helmet_option: form.helmet_option,
      from_location: form.from_location,
      to_location: form.to_location,
      start_lat: form.start_lat, start_lng: form.start_lng,
      end_lat: form.end_lat, end_lng: form.end_lng,
      date: form.date,
      departure_time: form.departure_time,
      seats: isBike ? 1 : form.seats,
      price_per_seat: fare.price_per_seat,
      stops: city ? [] : waypointOptions.filter(p => waypoints.includes(p.id)).map(({label,lat,lng}) => ({label,lat,lng})),
      route_distance_km: dist,
      recurring: form.recurring,
      ...(daily && {commute_days:form.commuteDays}),
      plan_type: form.plan_type,
      women_only: form.women_only,
      office_only: form.office_only,
      allow_flexible: form.allow_flexible,
      allow_highway_pickups: form.allow_highway_pickups,
    });
  };

  const changeSeats = (next) => { setLayout(next); set({ seats: countSeats(next) }); };
  const changeVehicle = (vehicle_type) => {
    if (vehicle_type === form.vehicle_type) return;
    set({ vehicle_type, vehicle_model: "", seatAmount: null, seats: vehicle_type === "Bike" ? 1 : countSeats(layout) });
  };
  const blocked = mutation.isPending || overLimit || routesLoading || noRoute;
  const days = form.commuteDays.length === 7 ? "Every day"
    : form.commuteDays.join() === "Mon,Tue,Wed,Thu,Fri" ? "Every weekday" : "Every " + form.commuteDays.join(", ");
  const when = daily ? days : form.date ? new Date(form.date + "T00:00:00Z").toLocaleDateString("en-IN",
    { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) : "Choose the day you leave";
  const full = form.seats === 1 ? "if your seat is taken" : form.seats === 2 ? "if both seats fill" : "if all " + form.seats + " seats fill";

  const map = routes.length > 0 && (
    <Suspense fallback={<div className="of-nomap" />}>
      <RouteMapPreview chips={false} height={200} stops={city ? [] : waypointOptions} selectedStops={waypoints} onToggleStop={toggleStop}
        routes={routes} selectedIndex={selectedRoute} onSelect={(i) => selectRoute(routes[i])} />
    </Suspense>
  );
  const errorBox = error && (
    <div role="alert" className="of-error">
      {error}
      {verifyAction && <button type="button" onClick={() => navigate({ to: "/profile", hash: "verify" })}>Go to Profile verification</button>}
    </div>
  );

  return (
    <form ref={formTop} data-current={step} onSubmit={submit} noValidate className="of-form">
      <Popup open={overLimit && !dismissed && !routesLoading} onClose={() => setDismissed(true)} title="Switch to Intercity?"
        note={`Commutes go up to ${CITY_LIMIT} km and this route is longer. Offer it as a one-time Intercity ride, or pick a shorter route.`}>
        <div className="space-y-2 pt-1">
          <Button type="button" variant="brand" size="xl" className="w-full" onClick={() => changeType("intercity")}>Switch to Intercity</Button>
          <Button type="button" variant="quiet" size="xl" className="w-full text-base" onClick={() => setDismissed(true)}>Keep Commute</Button>
        </div>
      </Popup>

      <div>
        <div className="of-pips" role="img" aria-label={"Step " + step + " of 4: " + STEPS[step - 1]}>
          {STEPS.map((name, i) => [
            i > 0 && <b key={name + "-line"} className={i < step ? "done" : ""}/>,
            <i key={name} className={i + 1 === step ? "now" : i < step ? "done" : ""}/>,
          ])}
        </div>

        <section data-step="1" className="of-step">
          <h2 tabIndex={-1}>Where are you driving?</h2>
          <Segments className="mb-4 mt-[18px] max-md:flex" label="Trip type" value={form.trip_type} onChange={changeType}
            options={[["commute", "Commute"], ["intercity", "Intercity"]]}/>
          <TripFields className={ring("from") || ring("to")} fromRef={refs.from} toRef={refs.to} onSwap={swap}
            from={{ value: form.from_location, placeholder: "Starting location",
              onChange: (v) => set({ from_location: v, start_lat: null, start_lng: null }),
              onPick: (item) => set({ from_location: item?.label || "", start_lat: item?.lat ?? null, start_lng: item?.lng ?? null }) }}
            to={{ value: form.to_location, placeholder: "Destination",
              onChange: (v) => set({ to_location: v, end_lat: null, end_lng: null }),
              onPick: (item) => set({ to_location: item?.label || "", end_lat: item?.lat ?? null, end_lng: item?.lng ?? null }) }}/>
          {phone && map && <div className="of-map">{map}</div>}
          <div ref={refs.distance}>
            <RouteSuggestions routes={routes} selected={selectedRoute} onSelect={selectRoute} loading={routesLoading}/>
            {overLimit && !routesLoading ? (
              <div role="alert" className="of-error">
                Choose a route of {CITY_LIMIT} km or less for a Commute.
                <button type="button" onClick={() => setDismissed(false)}>Switch to Intercity</button>
              </div>
            ) : noRoute && (
              <div role="alert" className="of-error">
                We couldn&apos;t check the driving distance.
                <button type="button" onClick={() => setRetry(n => n + 1)}>Try again</button>
              </div>
            )}
          </div>
          {city ? <p className="of-hint">Stay on your route. Riders walk up to 1 km at each end.</p> : <>
            <h3>Stops along the way</h3>
            <WaypointChips options={waypointOptions} selected={waypoints} onToggle={toggleStop} loading={loadingNames} hasRoute={!!road}/>
            <p className="of-hint">Riders pay for their part of the trip. A seat is free again after a rider gets off.</p>
            <div className="mt-4">
              <ToggleRow title="Pick up along the highway" checked={form.allow_highway_pickups} onChange={(v) => set({ allow_highway_pickups: v })}>
                Riders within 2 km of your route can match too, even away from your stops.
              </ToggleRow>
            </div>
          </>}
        </section>

        <section data-step="2" className="of-step">
          <h2 tabIndex={-1}>When do you leave?</h2>
          <Segments className="mb-4 mt-[18px] max-md:flex" label="How often" value={form.plan_type} onChange={(v) => set({ plan_type: v, recurring: v === "daily_commute" })}
            options={[["daily_commute", "Every week", !city], ["one_time", "Just once"]]}/>
          {daily && <div className="of-days" role="group" aria-label="Days you drive">
            {WEEKDAYS.map(day => {
              const selected = form.commuteDays.includes(day);
              return <button key={day} type="button" aria-pressed={selected} disabled={selected && form.commuteDays.length === 1}
                onClick={() => set({ commuteDays: WEEKDAYS.filter(d => d === day ? !selected : form.commuteDays.includes(d)) })}>{day}</button>;
            })}
          </div>}
          <div className="of-pair">
            <div className="of-field" ref={refs.date}>
              <span>{daily ? "Week starting" : "Date"}</span>
              <TravelDatePicker value={form.date} className={ring("date")}
                onChange={date => set({ date, departure_time: canDepart(datesFor(date)[0], form.departure_time) ? form.departure_time : "" })}/>
            </div>
            <div className="of-field" ref={refs.time}>
              <span>Leaving at</span>
              <ClockTimePicker date={firstDate} value={form.departure_time} onChange={(v) => set({ departure_time: v })}/>
            </div>
          </div>
          <p className="of-hint">{daily ? "Repeats until you pause it. Rides open 7 days ahead, and you can change days and times in My Trips."
            : city ? "Publishes one ride on this date." : "Intercity rides are published one at a time."}</p>
          {daily && scheduleText && <p className="of-hint">First 7 days: {scheduleText}</p>}
        </section>

        <section data-step="3" className="of-step">
          <h2 tabIndex={-1}>{isBike ? "Offer your pillion seat" : "Which seats are free?"}</h2>
          <Segments className="mb-4 mt-[18px] max-md:flex" label="Vehicle" value={form.vehicle_type} onChange={changeVehicle} options={[["Car", "Car"], ["Bike", "Bike"]]}/>
          {isBike ? <>
            <svg className="of-bike" viewBox="0 0 300 96" aria-hidden="true">
              <g fill="var(--ink)"><rect x="8" y="36" width="62" height="24" rx="12"/><rect x="232" y="36" width="62" height="24" rx="12"/></g>
              <path d="M46 48H262" stroke="#00835e" strokeWidth="34" strokeLinecap="round"/>
              <path d="M238 8V88" stroke="var(--ink)" strokeWidth="10" strokeLinecap="round"/>
              <rect x="76" y="20" width="60" height="56" rx="14" fill="#f2b705"/>
              <path d="M94 48l8 9 16-18" stroke="#102e29" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
              <rect x="146" y="20" width="60" height="56" rx="14" fill="var(--ink)"/>
              <text x="176" y="54" textAnchor="middle" fill="var(--paper)" fontSize="16" fontWeight="700">You</text>
            </svg>
            <p className="of-hint">A bike has one pillion seat, so there&apos;s nothing to choose.</p>
            <h3>Helmet for your pillion</h3>
            <Segments className="mb-4 mt-[18px] max-md:flex" label="Helmet for your pillion" value={form.helmet_option} onChange={(v) => set({ helmet_option: v })}
              options={[["extra_helmet", "I have a spare"], ["bring_own", "They bring one"]]}/>
          </> : <>
            <SeatPicker value={layout} onChange={changeSeats}/>
            <p className="of-hint">Riders see how many seats are free, not which ones.</p>
          </>}
          <h3>{road ? category + " | " : ""}Price per seat</h3>
          <div ref={refs.price}>
            <FuelPricing options={options} fare={fare} distance={road?.distance_km} onChange={seatAmount => set({ seatAmount, fareKey })}/>
          </div>
        </section>

        <section data-step="4" className="of-step">
          <h2 tabIndex={-1}>What are you driving?</h2>
          <div className="mt-5" ref={refs.vehicle}>
            <VehicleSelector vehicleType={form.vehicle_type} modelValue={form.vehicle_model} colorValue={form.vehicle_color}
              onChange={({ model, color }) => set({ vehicle_model: model, vehicle_color: color })} invalid={fieldError === "vehicle"}>
              <label className="of-field" ref={refs.plate}>
                <span>Number plate</span>
                <Input maxLength={20} autoComplete="off" aria-invalid={plateInvalid} aria-describedby="plate-format" className="uppercase"
                  value={form.number_plate} onChange={(e) => set({ number_plate: e.target.value.toUpperCase() })} placeholder="TS 09 AB 1234"/>
              </label>
            </VehicleSelector>
          </div>
          <p id="plate-format" aria-live="polite" className={"of-hint " + (plateInvalid ? "!text-rose-600" : "")}>
            {plateInvalid ? "This plate isn't complete or valid. " + plateHint : form.number_plate ? "Valid plate format." : plateHint}
          </p>
          <p className="of-hint">Your make, model and colour show on the ride. Your plate is shown only to riders you&apos;ve confirmed.</p>

          <h3>Who can join</h3>
          <ToggleRow title="My office or college only" checked={form.office_only} onChange={(v) => set({ office_only: v })}>
            {hasOffice ? "Only people from " + profile.office_name + " can see or book this ride."
              : "Add your office or college in Profile to use this."}
          </ToggleRow>
          {isVerifiedFemale && <ToggleRow title="Women only" checked={form.women_only} onChange={(v) => set({ women_only: v })}>
            Only women with a verified ID can see or book this ride.
          </ToggleRow>}
          <ToggleRow title="Let riders ask for a lower fare" checked={form.allow_flexible} onChange={(v) => set({ allow_flexible: v })}>
            You can still say no to any request.
          </ToggleRow>
          {!isVerifiedFemale && <p className="of-hint">Women-only rides are for hosts whose ID is verified as female.</p>}

          <div className="of-review">
            <strong>{form.from_location} &rarr; {form.to_location}</strong>
            {when}{form.departure_time && ", " + clock(form.departure_time)}. {form.seats} {form.seats === 1 ? "seat" : "seats"}{fare && <> at &#8377;{fare.price_per_seat} each</>}.
          </div>
        </section>
      </div>

      <aside className="of-box of-side" aria-label="Your ride so far">
        {(!phone && map) || <p className="of-nomap">Your route appears here once you add a start and a destination.</p>}
        <div className="of-sum">
          <p>{form.departure_time && <strong>{clock(form.departure_time)}</strong>}{when}</p>
          <p className="of-total" aria-live="polite">{fare ? <><strong>&#8377;{fare.ride_total}</strong>{full}</> : "Add your route to see what you'd get back."}</p>
          {!phone && errorBox}
          <Button type="submit" variant="brand" size="xl" className="of-go" disabled={blocked}>
            {mutation.isPending ? "Publishing\u2026" : routesLoading ? "Checking route\u2026" : "Publish ride"}
          </Button>
          <small>Nobody joins until you accept them. You can publish up to 4 rides a day.</small>
        </div>
      </aside>

      <div className="of-bar">
        {phone && errorBox}
        <div>
          {step > 1 && <button type="button" className="of-back" aria-label="Back" disabled={mutation.isPending} onClick={() => goToStep(step - 1)}><ChevronLeft size={22}/></button>}
          {fare && <p aria-live="polite"><strong>&#8377;{fare.ride_total}</strong>if full</p>}
          <Button type="submit" variant="brand" size="xl" className="of-go" disabled={blocked}>
            {mutation.isPending ? "Publishing\u2026" : routesLoading ? "Checking route\u2026" : step === 4 ? "Publish ride" : "Continue"}
          </Button>
        </div>
      </div>
    </form>
  );
}
