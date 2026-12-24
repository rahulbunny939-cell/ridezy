import { commuteWeek, DEFAULT_DAYS, WEEKDAYS } from "@/lib/commute-week";
import { suggestStops } from "@/lib/route-suggestions";
import { checkCityRoute, CITY_LIMIT } from "@/lib/city-limit";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { canDepart } from "@/lib/departure";
import { plateHint, validateRC } from "@/lib/indian-docs";
import { useEffect, useRef, useState, lazy, Suspense } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ArrowDownUp, Bike, Building2, Car, HandCoins, MapPin, Minus, Plus, Route, ShieldCheck, TriangleAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/lib/AuthContext";
import TripTypeToggle from "@/components/rides/TripTypeToggle";
import PlanTypeSelector from "@/components/offer/PlanTypeSelector";
import LocationAutocomplete from "@/components/locations/LocationAutocomplete";
import ClockTimePicker from "@/components/offer/ClockTimePicker";
import { RATES, pricingFields } from "@/lib/ride-pricing";
import FuelPricing from "@/components/offer/FuelPricing";
import RouteSuggestions from "@/components/offer/RouteSuggestions";
import WaypointChips from "@/components/offer/WaypointChips";
import VehicleSelector from "@/components/offer/VehicleSelector";
import { createRide, resolveRoute, osrmRoutes, reverseGeocodeBatch, getProfile } from "@/lib/server-fns";
import { cleanWaypointLabel, cityTokenOf } from "@/lib/format";
import TravelDatePicker from "@/components/rides/TravelDatePicker";

const RouteMapPreview = lazy(() => import("@/components/offer/RouteMapPreview"));

const FIELD =
  "h-11 rounded-xl border-slate-200 bg-white text-[13.5px] placeholder:text-slate-400 focus-visible:ring-emerald-600/30";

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
  rate: RATES.Car.initial,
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
  const [step, setStep] = useState(1);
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

  const fare = pricingFields(road?.distance_km, form.rate, form.seats, form.vehicle_type);
  const ring = (name) => (fieldError === name ? "border-rose-400 ring-1 ring-rose-200" : "");

  const fail = (field, msg, action = false) => {
    if (field) setStep(field === "price" ? 3 : ["vehicle", "plate"].includes(field) ? 4 : 2);
    setFieldError(field);
    setError(msg);
    setVerifyAction(action);
    toast.error(msg);
    setTimeout(() => scrollTo(field), 50);
  };

  const mutation = useMutation({
    mutationFn: (payload) => create({ data: payload }),
    onSuccess: (res) => {
      if (res?.status === "invalid_stops") { fail("to", "Check your stops. Choose distinct points within 300 m of the route."); return; }
      if (res?.status === "fare_changed") {
        setRetry(n => n + 1);
        fail("distance", "The route or price changed. Review your route and fare before publishing.");
        return;
      }
      if (res?.status === "city_limit") { setStep(2); setServerLimit(true); setDismissed(false); return; }
      if (res?.status === "no_route") { setRoutes([]); fail("distance", "Could not verify this route. Retry before publishing."); return; }
      if (res?.status === "past") { fail("time", "Choose a future departure time (IST)."); return; }
      if (res?.status === "schedule") { fail("date", "Choose your commute days in Trip details."); return; }
      if (res?.status === "cap") { fail("date", "You already have 4 rides on "+res.date+". Choose another date."); return; }
      if (res?.status === "unverified") { fail("vehicle", "Complete Tier 3 in Profile and use your approved registration.", true); return; }
      toast.success("Ride Published! Redirecting to My Trips…");
      navigate({ to: "/trips" });
    },
    onError: () => fail(null, "Could not publish this ride. Check the route, vehicle and fare, then try again."),
  });

  const validate = () => {
    if (!form.from_location.trim()) return ["from", "Please select a Starting Location from the dropdown."];
    if (form.start_lat == null) return ["from", "Please select a valid Starting Location from the dropdown suggestions."];
    if (!form.to_location.trim()) return ["to", "Please select a valid Destination from the dropdown."];
    if (form.end_lat == null) return ["to", "Please select a valid Destination from the dropdown suggestions."];
    if (!form.date) return ["date", "Please select a Departure Date."];
    if (!form.departure_time) return ["time", "Please select a Departure Time."];
    if (!canDepart(firstDate, form.departure_time)) return ["time", "Choose a future departure time (IST)."];
    if (!(Number(form.route_distance_km) > 0)) return ["distance", "Choose a route with a valid distance."];
    if (!fare) return ["price", "Select a valid route to calculate your price."];
    if (!form.vehicle_model.trim()) return ["vehicle", "Please select a Vehicle Make & Model."];
    if (!form.vehicle_color.trim()) return ["vehicle", "Please select a Vehicle Colour."];
    if (!validateRC(form.number_plate)) return ["plate", plateHint];
    return null;
  };

  const submit = (event) => {
    event.preventDefault();
    const mobile = window.matchMedia("(max-width: 767px)").matches;
    if (mobile && step === 1) { goToStep(2); return; }
    if (overLimit) { setStep(2); setDismissed(false); return; }
    if (routesLoading || noRoute) return;
    const v = validate();
    if (mobile && step < 4 && (!v || (step === 2 && v[0] === "price") || ["vehicle", "plate"].includes(v[0]))) {
      goToStep(step + 1);
      return;
    }
    if (v) { fail(v[0], v[1]); return; }
    if (profile && profile.verification_status !== "verified" && user?.role !== "admin") {
      fail("vehicle", "Complete Tier 3 host verification in Profile before publishing.", true);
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
      rate_per_km: form.rate,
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

  const weeklyDisabled = form.trip_type === "intercity";

  return (
    <form ref={formTop} data-current={step} onSubmit={submit} className="rz-offer-form space-y-5">
      <Dialog open={overLimit && !dismissed && !routesLoading} onOpenChange={open => setDismissed(!open)}>
        <DialogContent className="w-[92vw] max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Switch to Intercity?</DialogTitle>
            <DialogDescription>
              City Commute is limited to {CITY_LIMIT} km. This route is longer.
              Switch to Intercity to offer it as a one-time ride, or choose a shorter route.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <button type="button" className="rounded-xl border px-4 py-3 font-semibold" onClick={() => setDismissed(true)}>No, keep City Commute</button>
            <button type="button" className="rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white" onClick={() => changeType("intercity")}>Switch to Intercity</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <div className="md:hidden" aria-live="polite">
        <div className="flex justify-between text-sm font-semibold">
          <span className="text-emerald-700">Step {step} of 4</span>
          <span className="text-slate-500">{["Trip", "Route", "Pricing", "Vehicle"][step - 1]}</span>
        </div>
        <div className="mt-2 flex gap-1.5" aria-hidden="true">
          {[1,2,3,4].map(i => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-emerald-600" : "bg-slate-200"}`} />)}
        </div>
      </div>
      <div data-step="1" className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm md:rounded-[24px] md:p-6">
        <h2 tabIndex={-1}><span>1</span>Trip details</h2>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Trip type</p>
        <div className="mt-2.5">
          <TripTypeToggle
            value={form.trip_type}
            onChange={changeType}
          />
        </div>


        <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Plan</p>
        <div className="mt-2.5">
          <PlanTypeSelector
            value={form.plan_type}
            onChange={(v) => { if (weeklyDisabled && v === "daily_commute") return; set({ plan_type: v, recurring: v === "daily_commute" }); }}
            dayCount={form.commuteDays.length}
            disableDaily={weeklyDisabled}
          />
        </div>
        {daily ? (
          <fieldset className="mt-4">
            <legend className="mb-2 text-sm font-semibold text-emerald-950">Which days do you travel?</legend>
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {WEEKDAYS.map(day=>{
                const selected=form.commuteDays.includes(day);
                return <button key={day} type="button" aria-pressed={selected}
                  disabled={selected && form.commuteDays.length===1}
                  onClick={()=>set({commuteDays:WEEKDAYS.filter(d=>d===day ? !selected : form.commuteDays.includes(d))})}
                  className={"min-h-11 rounded-xl border text-xs font-semibold focus-visible:ring-2 focus-visible:ring-emerald-500 "+
                    (selected?"bg-emerald-700 border-emerald-700 text-white":"bg-white border-slate-200 text-slate-600")}>
                  {day}
                </button>;
              })}
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-600">Choose at least one day. Repeats weekly until paused. Rides open 7 days ahead. Edit days and times in My Trips.</p>
          </fieldset>
        ) : <p className="mt-2 text-xs text-slate-500">Publishes one ride on your selected date.</p>}

        <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Vehicle</p>
        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
          {[
            { value: "Car", icon: Car, hint: "Up to " + RATES.Car.maxSeats + " seats" },
            { value: "Bike", icon: Bike, hint: "1 pillion seat" },
          ].map((option) => {
            const active = form.vehicle_type === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => set({ vehicle_type: option.value, rate: active ? form.rate : RATES[option.value].initial, seats: option.value === "Bike" ? 1 : Math.max(form.seats, 1) })}
                className={`flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-all duration-200 ${
                  active ? "border-emerald-600 bg-emerald-50/70 ring-1 ring-emerald-600/20" : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <option.icon className={`h-5 w-5 ${active ? "text-emerald-700" : "text-slate-400"}`} />
                <span>
                  <span className={`block text-[13.5px] font-semibold ${active ? "text-emerald-800" : "text-slate-700"}`}>{option.value}</span>
                  <span className="block text-[11px] text-slate-500">{option.hint}</span>
                </span>
              </button>
            );
          })}
        </div>

      </div>
      <div data-step="2" className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm md:rounded-[24px] md:p-6">
        <h2 tabIndex={-1}><span>2</span>Route & schedule</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5" ref={refs.from}>
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Starting location</Label>
            <LocationAutocomplete
              value={form.from_location}
              onChange={(v) => set({ from_location: v, start_lat: null, start_lng: null })}
              onPick={(item) => set({ from_location: item?.label || "", start_lat: item?.lat ?? null, start_lng: item?.lng ?? null })}
              placeholder="Search pickup location"
              className={`${FIELD} pl-3 ${ring("from")}`}
              showGps
            />
          </div>
          <div className="space-y-1.5" ref={refs.to}>
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Destination</Label>
            <LocationAutocomplete
              value={form.to_location}
              onChange={(v) => set({ to_location: v, end_lat: null, end_lng: null })}
              onPick={(item) => set({ to_location: item?.label || "", end_lat: item?.lat ?? null, end_lng: item?.lng ?? null })}
              placeholder="Search destination"
              className={`${FIELD} pl-3 ${ring("to")}`}
            />
          </div>
        </div>

        <div className="mt-2 flex justify-end">
          <button
            type="button"
            onClick={swap}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-[12px] font-semibold text-slate-600 transition-colors hover:border-emerald-300 hover:text-emerald-700"
          >
            <ArrowDownUp className="h-3.5 w-3.5" /> Swap
          </button>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5" ref={refs.date}>
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">{daily ? "Week starting" : "Date"}</Label>
            <TravelDatePicker value={form.date} onChange={date => set({ date, departure_time: canDepart(datesFor(date)[0], form.departure_time) ? form.departure_time : "" })} className={ring("date")} />
          </div>
          <div className="space-y-1.5 md:col-span-1" ref={refs.time}>
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Departure time (IST)</Label>
            <Input type="hidden" value={form.departure_time} />
            <div className={fieldError === "time" ? "rounded-xl ring-1 ring-rose-300" : ""}>
              <ClockTimePicker date={firstDate} value={form.departure_time} onChange={(v) => set({ departure_time: v })} />
            </div>
          </div>
        </div>

        {daily && scheduleText && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900"><strong>First 7 days</strong><br/>{scheduleText}</p>}
        {routes.length > 0 && (
          <div className="mt-5">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">Route preview</p>
            <Suspense fallback={<div className="h-60 animate-pulse rounded-2xl border border-slate-200 bg-slate-50" />}>
              <RouteMapPreview stops={city?[]:waypointOptions} selectedStops={waypoints} onToggleStop={toggleStop} routes={routes} selectedIndex={selectedRoute} onSelect={(i) => selectRoute(routes[i])} />
            </Suspense>
          </div>
        )}

        <div className="mt-5 space-y-2.5">
          <RouteSuggestions routes={routes} selected={selectedRoute} onSelect={selectRoute} loading={routesLoading} />
          {overLimit && !routesLoading ? (
            <div role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              <TriangleAlert className="mr-2 inline h-4 w-4" />
              Choose a route of {CITY_LIMIT} km or less to publish a City Commute.
              <button type="button" className="ml-2 font-semibold underline" onClick={() => setDismissed(false)}>Switch to Intercity</button>
            </div>
          ) : noRoute && (
            <p role="alert">We couldn't verify the driving distance. <button className="underline" type="button" onClick={() => setRetry(n => n + 1)}>Retry route</button></p>
          )}
        </div>

        {city ? <div className="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-900">
          <strong>Automatic route matching</strong>
          <p className="mt-1 text-xs leading-5">Stay on your route. Riders walk up to 800 m at each end and pay only for their section. Review both meeting points before accepting.</p>
        </div> : <div className="mt-5 space-y-2">
          <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
            Pickup and drop-off stops
          </Label>
          <WaypointChips options={waypointOptions} selected={waypoints} onToggle={toggleStop}
            loading={loadingNames} hasRoute={!!road} />
          <p className="text-[11px] leading-relaxed text-slate-500">
            Riders pay for their section. A seat can be booked again from the previous rider's drop-off.
          </p>
        </div>}

        {form.trip_type === "intercity" && (
          <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4">
            <Checkbox
              checked={form.allow_highway_pickups}
              onCheckedChange={(v) => set({ allow_highway_pickups: Boolean(v) })}
              className="mt-0.5 data-[state=checked]:border-emerald-600 data-[state=checked]:bg-emerald-600"
            />
            <span>
              <span className="flex items-center gap-1.5 text-[13px] font-semibold text-emerald-900">
                <MapPin className="h-4 w-4 text-emerald-600" /> Allow On-Route Highway Pickups (within 2 km of route)
              </span>
              <span className="mt-0.5 block text-[11.5px] leading-relaxed text-emerald-900/60">
                Pillions located along your drawn highway route match automatically — no manual pickup stops needed. On by default.
              </span>
            </span>
          </label>
        )}

      </div>
      <div data-step="3" className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm md:rounded-[24px] md:p-6">
        <h2 tabIndex={-1}><span>3</span>Seats & pricing</h2>
        <div ref={refs.distance} className="mb-4 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <Route size={17} className="text-emerald-700" />
          <span>{city ? "City commute" : "Intercity"} &middot; {form.vehicle_type}</span>
          <span className="ml-auto inline-flex items-center gap-1 font-semibold">
            {road?.distance_km ?? <>&mdash;</>}
            km
          </span>
        </div>
        <fieldset className="mb-5">
          <legend className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Passenger seats</legend>
          {isBike ? <p className="flex items-center gap-2 text-sm"><Bike size={19}/>1 pillion seat</p> :
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <button type="button" className="rz-fare-adjust" disabled={form.seats <= 1}
                  aria-label="Decrease seats" onClick={() => set({ seats: form.seats - 1 })}><Minus size={20}/></button>
                <output htmlFor="passenger-seats" className="font-heading text-3xl font-semibold tabular-nums">
                  {form.seats} <span className="text-base font-medium text-slate-500">{form.seats === 1 ? "seat" : "seats"}</span>
                </output>
                <button type="button" className="rz-fare-adjust" disabled={form.seats >= RATES.Car.maxSeats}
                  aria-label="Increase seats" onClick={() => set({ seats: form.seats + 1 })}><Plus size={20}/></button>
              </div>
              <div>
                <input id="passenger-seats" type="range" aria-label="Passenger seats" min={1} max={RATES.Car.maxSeats}
                  step={1} value={form.seats} className="block h-8 w-full cursor-pointer accent-emerald-700"
                  onChange={event => set({ seats: Number(event.target.value) })} />
                <div className="flex justify-between text-xs font-medium text-slate-500">
                  <span>1 seat</span><span>{RATES.Car.maxSeats} seats</span>
                </div>
              </div>
            </div>}
        </fieldset>
        <div ref={refs.price}>
          <FuelPricing limits={RATES[form.vehicle_type]} rate={form.rate} fare={fare} distance={road?.distance_km}
            seats={form.seats} onChange={rate => set({ rate })} />
        </div>
      </div>
      <div data-step="4" className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm md:rounded-[24px] md:p-6">
        <h2 tabIndex={-1}><span>4</span>Vehicle & preferences</h2>
        <div className="mt-5" ref={refs.vehicle}>
          <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Vehicle make, model & colour</p>
          <div className="mt-2.5">
            <VehicleSelector
              vehicleType={form.vehicle_type}
              modelValue={form.vehicle_model}
              colorValue={form.vehicle_color}
              onChange={({ model, color }) => set({ vehicle_model: model, vehicle_color: color })}
              invalid={fieldError === "vehicle"}
            />
          </div>
        </div>

        <div className="mt-5 space-y-1.5" ref={refs.plate}>
          <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Number plate</Label>
          <Input
            maxLength={20}
            aria-label="Number plate"
            aria-invalid={plateInvalid}
            aria-describedby="plate-format"
            value={form.number_plate}
            onChange={(e) => set({ number_plate: e.target.value.toUpperCase() })}
            placeholder="e.g. MH 02 AB 1234"
            className={`${FIELD} uppercase tracking-wide ${plateInvalid ? "ring-1 ring-rose-500" : ""}`}
          />
          <p id="plate-format" aria-live="polite" className={plateInvalid ? "text-xs font-semibold text-rose-600" : "text-xs text-slate-500"}>
            {plateInvalid ? "Invalid or incomplete plate. " + plateHint : form.number_plate ? "Valid plate format" : plateHint}
          </p>
          <p className="text-[11px] leading-relaxed text-slate-500">
            Stored privately — shown only to your confirmed co-rider for safe pickup identification.
          </p>
        </div>

        {isBike && (
          <div className="mt-5 space-y-1.5">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Pillion helmet</Label>
            <div className="grid grid-cols-2 gap-2.5">
              {[
                { value: "extra_helmet", label: "Extra helmet available" },
                { value: "bring_own", label: "Bring own helmet" },
              ].map((opt) => {
                const active = form.helmet_option === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => set({ helmet_option: opt.value })}
                    className={`rounded-2xl border px-4 py-3 text-left text-[12.5px] font-semibold transition-all ${
                      active ? "border-emerald-600 bg-emerald-50/70 text-emerald-800 ring-1 ring-emerald-600/20" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {city && <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">
          <span>{daily ? form.commuteDays.join(", ") : "One-time ride"}</span>
          <button type="button" className="shrink-0 font-semibold underline" onClick={()=>{goToStep(1);formTop.current?.scrollIntoView({block:"start"});}}>Edit plan</button>
        </div>}

        {isVerifiedFemale ? (
          <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-pink-100 bg-pink-50/50 p-4">
            <Checkbox checked={form.women_only} onCheckedChange={(v) => set({ women_only: Boolean(v) })} className="mt-0.5 data-[state=checked]:border-pink-500 data-[state=checked]:bg-pink-500" />
            <span>
              <span className="flex items-center gap-1.5 text-[13px] font-semibold text-pink-900">
                <ShieldCheck className="h-4 w-4 text-pink-600" /> Women co-riders only
              </span>
              <span className="mt-0.5 block text-[11.5px] leading-relaxed text-pink-900/60">
                Only verified female co-riders can view or book this ride. Available because your gender is verified from your ID.
              </span>
            </span>
          </label>
        ) : (
          <p className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-[11.5px] leading-relaxed text-slate-500">
            The “Women co-riders only” toggle is available only to users whose gender is verified as female from their ID. Mixed-gender co-riders can join by default.
          </p>
        )}

        <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4">
          <Checkbox checked={form.office_only} onCheckedChange={(v) => set({ office_only: Boolean(v) })} className="mt-0.5 data-[state=checked]:border-emerald-600 data-[state=checked]:bg-emerald-600" />
          <span>
            <span className="flex items-center gap-1.5 text-[13px] font-semibold text-emerald-900">
              <Building2 className="h-4 w-4 text-emerald-600" /> My office / college only
            </span>
            <span className="mt-0.5 block text-[11.5px] leading-relaxed text-emerald-900/60">
              {hasOffice ? `Only commuters from ${profile.office_name} can view or book this ride.` : "Add your office or college in Profile to restrict this ride to your organisation."}
            </span>
          </span>
        </label>

        <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4">
          <Checkbox checked={form.allow_flexible} onCheckedChange={(v) => set({ allow_flexible: Boolean(v) })} className="mt-0.5 data-[state=checked]:border-emerald-600 data-[state=checked]:bg-emerald-600" />
          <span>
            <span className="flex items-center gap-1.5 text-[13px] font-semibold text-emerald-900">
              <HandCoins className="h-4 w-4 text-emerald-600" /> Allow flexible ride-share requests from co-riders
            </span>
            <span className="mt-0.5 block text-[11.5px] leading-relaxed text-emerald-900/60">
              Co-riders can request a lower fuel share (down to a smart minimum). Off by default — you're never bothered unless you turn this on.
            </span>
          </span>
        </label>
      </div>

      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
          <p className="flex items-center gap-2 text-[12.5px] font-medium text-rose-700">
            <TriangleAlert className="h-4 w-4 shrink-0" /> {error}
          </p>
          {verifyAction && (
            <button type="button" onClick={() => navigate({ to: "/profile" })} className="rounded-full bg-rose-600 px-3 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-rose-700">
              Go to Profile Verification
            </button>
          )}
        </div>
      )}

      {step === 4 && (
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 text-sm md:hidden">
          <p className="font-semibold">{form.from_location} &rarr; {form.to_location}</p>
          {daily && <p className="mt-1 font-semibold text-emerald-800">Repeats weekly. First 7 days: {scheduleText}</p>}
          <p className="mt-1">{!daily && <>{form.date} &middot; </>}{form.departure_time} IST &middot; {form.seats} {form.seats === 1 ? "seat" : "seats"}</p>
          <p className="mt-2 font-semibold">&#8377;{fare?.ride_total} if full &middot; &#8377;{fare?.price_per_seat} per seat</p>
        </div>
      )}
      <p className="hidden text-center text-[11px] text-slate-400 md:block">
        Hosts can publish up to 4 rides per day. {fare && <>&#8377;{fare.ride_total} if full &middot; &#8377;{fare.price_per_seat} per seat</>}
      </p>
      <div className="flex gap-3 md:hidden">
        {step > 1 && <button type="button" disabled={mutation.isPending} className="min-h-12 rounded-xl border border-slate-300 px-5 font-semibold" onClick={() => goToStep(step - 1)}>Back</button>}
        <button type="submit" className="min-h-12 flex-1 rounded-xl bg-emerald-700 px-3 font-semibold text-white disabled:opacity-50"
          disabled={mutation.isPending || (step > 1 && (overLimit || routesLoading || noRoute))}>
          {mutation.isPending ? "Publishing..." : step === 4 ? "Publish ride" : step === 2 && routesLoading ? "Checking route..." : "Continue"}
        </button>
      </div>
      <button
        type="submit"
        disabled={mutation.isPending || overLimit || routesLoading || noRoute}
        className="hidden md:block w-full rounded-2xl bg-emerald-600 py-3.5 font-heading text-[14px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-400"
      >
        {mutation.isPending ? "Publishing…" : "Publish ride"}
      </button>
    </form>
  );
}
