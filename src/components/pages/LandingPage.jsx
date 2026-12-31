import { useServerFn } from '@tanstack/react-start';
import { useMutation } from '@tanstack/react-query';
import { publicSearch } from '@/lib/server-fns';
import { indiaTime } from '@/lib/departure';
import { CITY_LIMIT } from '@/lib/city-limit';
import { TOO_MANY } from '@/lib/limits';
import { pricingFields } from '@/lib/ride-pricing';
import { useRates } from '@/hooks/use-rates';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { addDays, format, parseISO } from 'date-fns';
import { ArrowUpDown, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Plus, Smartphone } from 'lucide-react';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/dist/style.css';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import ExploreRides from '../home/ExploreRides';
import GetApp from '../home/GetApp';
import { Brand, ThemeToggle } from '../Identity';
import { useAuth } from '@/lib/AuthContext';
import InstallApp from '../pwa/InstallApp';
import LocationAutocomplete from '../locations/LocationAutocomplete';
import { Button } from '../ui/button';
import { Segments } from '../ui/segments';
import { SwapButton } from '../ui/swap-button';
import '@/home.css';

const ONLY={bike:'Bike rides only',women:'Women-only rides'};

const TRIP=[
  ['8:31','Walk to the pickup','It\u2019s 1\u00a0km away at most.'],
  ['8:38','Watch your driver arrive','A live map shows them on the way.'],
  ['8:45','Ride together','Chat in the app if anything changes.'],
  ['9:20','Pay the driver','UPI or cash, straight to them.']
];
// Phones show the titles alone, so the last one names SOS there.
const SAFETY=[
  ['Drivers are checked first','Licence and vehicle registration are reviewed before anyone can offer a ride.'],
  ['Women-only rides','Hosted by verified women, and open only to verified women.'],
  ['Your number stays private','It\u2019s hidden unless you choose to share it.'],
  ['Help on every trip','SOS is on every confirmed trip. Block someone and you won\u2019t be matched again.','SOS on every confirmed trip']
];
const SEATS=['Front seat','Back seat, left','Back seat, middle','Back seat, right'];
const rupees=rate=>'\u20b9'+(Number.isInteger(rate)?rate:rate.toFixed(2));

function SeatPicker({seats,onChange}){
  return <div className="hm-car">
    <svg viewBox="0 0 340 172" preserveAspectRatio="none" aria-hidden="true">
      <g className="hm-wheel"><rect x="54" width="50" height="14" rx="5"/><rect x="232" width="50" height="14" rx="5"/><rect x="54" y="158" width="50" height="14" rx="5"/><rect x="232" y="158" width="50" height="14" rx="5"/></g>
      <path fill="#00835e" d="M34 6H278c40 0 60 30 60 80s-20 80-60 80H34C12 166 2 142 2 86S12 6 34 6Z"/>
      <path className="hm-floor" d="M44 14H236c16 0 24 24 24 72s-8 72-24 72H44c-16 0-24-24-24-72s8-72 24-72Z"/>
      <path fill="#cfe5dd" d="M247 18c14 14 20 38 20 68s-6 54-20 68l18 4c16-16 22-40 22-72s-6-56-22-72Z"/>
    </svg>
    <span className="hm-you">You</span>
    {SEATS.map((name,i)=><button key={name} type="button" aria-label={name} aria-pressed={seats[i]}
      onClick={()=>onChange(seats.map((on,j)=>j===i?!on:on))}>{seats[i]?<Check size={20} strokeWidth={3}/>:<Plus size={18} strokeWidth={3}/>}</button>)}
  </div>;
}

function DeparturePicker({ today, tomorrow, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const todayDate = parseISO(today);
  const tomorrowDate = parseISO(tomorrow);
  const selected = parseISO(value);
  const isToday = value === today;
  const isTomorrow = value === tomorrow;
  const isCustom = !isToday && !isTomorrow;
  const label = isToday ? 'Depart today' : isTomorrow ? 'Depart tomorrow' : format(selected, 'EEE, d MMM yyyy');
  const detail = isToday || isTomorrow ? format(selected, 'EEE, d MMM') : 'Scheduled';

  function choose(next) {
    onChange(next);
    setOpen(false);
    setPicking(false);
  }

  function handleOpenChange(next) {
    setOpen(next);
    if (!next) setPicking(false);
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button type="button" className="hm-when" aria-label={`Departure timing: ${label}, ${detail}`}>
          {isToday ? <Clock size={18} aria-hidden="true" /> : <CalendarDays size={18} aria-hidden="true" />}
          <span className="hm-when-text">
            <strong>{label}</strong>
            <span>{detail}</span>
          </span>
          <ChevronDown size={18} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={8} collisionPadding={12}
        className={`rz-calendar ${picking ? '' : 'hm-when-pop'}`}
        aria-label="Choose departure timing">
        {picking ? (
          <div>
            <div className="hm-when-head">
              <button type="button" onClick={() => setPicking(false)}>
                <ChevronLeft size={16} aria-hidden="true" />Back
              </button>
              <span>Select travel date</span>
            </div>
            <DayPicker mode="single" today={todayDate} selected={selected} defaultMonth={selected}
              fromDate={todayDate} disabled={{ before: todayDate }} required initialFocus
              onSelect={d => d && choose(format(d, 'yyyy-MM-dd'))} />
          </div>
        ) : (
          <div className="hm-when-menu" role="listbox" aria-label="Departure options">
            <button type="button" role="option" aria-selected={isToday} className="hm-when-opt"
              onClick={() => choose(today)}>
              <span className="hm-when-ico"><Clock size={18} aria-hidden="true" /></span>
              <span className="hm-when-copy">
                <strong>Depart today</strong>
                <small>Today, {format(todayDate, 'd MMM')}</small>
              </span>
              {isToday && <Check size={17} className="hm-when-check" aria-hidden="true" />}
            </button>
            <button type="button" role="option" aria-selected={isTomorrow} className="hm-when-opt"
              onClick={() => choose(tomorrow)}>
              <span className="hm-when-ico"><CalendarDays size={18} aria-hidden="true" /></span>
              <span className="hm-when-copy">
                <strong>Depart tomorrow</strong>
                <small>{format(tomorrowDate, 'EEEE, d MMM')}</small>
              </span>
              {isTomorrow && <Check size={17} className="hm-when-check" aria-hidden="true" />}
            </button>
            <button type="button" role="option" aria-selected={isCustom} className="hm-when-opt"
              onClick={() => setPicking(true)}>
              <span className="hm-when-ico"><CalendarDays size={18} aria-hidden="true" /></span>
              <span className="hm-when-copy">
                <strong>Choose a date</strong>
                <small>{isCustom ? `Selected: ${format(selected, 'EEE, d MMM yyyy')}` : 'Pick any upcoming travel date'}</small>
              </span>
              <ChevronRight size={17} className="hm-when-arrow" aria-hidden="true" />
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

export default function LandingPage(){
  const navigate=useNavigate();
  const { user }=useAuth();
  useEffect(()=>{if(user)navigate({to:'/find',replace:true})},[user,navigate]);
  const [driving,setDriving]=useState(false);
  const [seats,setSeats]=useState([true,true,false,true]);
  const [km,setKm]=useState(18);
  const [vehicle,setVehicle]=useState('Car');
  const [mode,setMode]=useState('commute');
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [origin,setOrigin]=useState(),[destination,setDestination]=useState();
  const [date,setDate]=useState('');
  const today=indiaTime().date;
  const tomorrow=format(addDays(parseISO(today),1),'yyyy-MM-dd');
  const day=date||today;
  const find=useServerFn(publicSearch);
  const [only,setOnly]=useState('');
  const results=useMutation({mutationFn: data => find({data})});
  const found=useRef(null);
  useEffect(()=>{if(results.isSuccess)found.current?.scrollIntoView({block:'nearest'})},[results.data,results.isSuccess]);
  const [category,setCategory]=useState("Metro");
  const tables=useRates();
  const rates=tables[category];
  const [low,high]=category==="Intercity" ? [CITY_LIMIT+1,1000] : [2,CITY_LIMIT];
  const rate=rates[vehicle];
  const estimate=pricingFields(km,rate.initial,1,vehicle,rates);
  const price=estimate.price_per_seat;
  const shared=seats.filter(Boolean).length;
  const back=shared ? pricingFields(km,rates.Car.initial,shared,'Car',rates).ride_total : 0;
  const filled=(km-low)/(high-low)*100;
  function submit(e){
    e.preventDefault();
    if (!from.trim() || !to.trim()) return;
    const search={...(mode==="commute" && {origin,destination}),from:from.trim(),to:to.trim(),date:day,mode,...(only==='bike' && {vehicle:'Bike'})};
    // Visitors never see women-only rides, so that search continues after login.
    if (only==='women') return logIn({...search,womenOnly:true});
    results.mutate(search);
  }
  function explore({mode:next=mode,only:kind=''}){
    setDriving(false);setMode(next);setOnly(kind);results.reset();
    document.getElementById('search').scrollIntoView();
  }
  function logIn(search){
    try {sessionStorage.setItem('ridezy-search',JSON.stringify(search))}
    catch { /* Visitors can repeat their search after login. */ }
    navigate({to:'/login',search:{returnTo:'/find'}});
  }
  return <div className="rz-home" id="top">
    <header className="rz-wrap hm-nav">
      <Brand/>
      <nav aria-label="Main">
        <a href="#explore">Explore rides</a><a href="#fare">What it costs</a><a href="#safety">Safety</a>
        <a href="#app"><Smartphone size={18} aria-hidden="true"/>Get the app</a>
      </nav>
      <div className="hm-account"><ThemeToggle/><Link to="/login">Log in</Link><Link to="/register" className="hm-signup">Sign up</Link></div>
    </header>
    <main>
      <section className="hm-hero" id="search">
        <div className="hm-start">
          <div className="hm-pitch">
            <h1>Ride together.<br/><em>Save together.</em></h1>
            <p>Share a car or bike with people on your route, and split what the trip costs.</p>
          </div>
          <div className="hm-card">
            <div className="hm-choices">
              <Segments label="Riding or driving" value={driving} onChange={setDriving} className="flex"
                options={[[false,'I need a ride'],[true,"I'm driving"]]}/>
              {!driving && <div className="hm-modes" role="group" aria-label="Trip type">
                {[['commute','Daily commute'],['intercity','Intercity']].map(([value,name])=>
                  <button type="button" key={value} aria-pressed={mode===value} onClick={()=>setMode(value)}>{name}</button>)}
              </div>}
            </div>
            {driving ? <div className="hm-drive">
              <SeatPicker seats={seats} onChange={setSeats}/>
              <div className="hm-earn">
                <p aria-live="polite"><strong>&#8377;{back}</strong><span>towards your {km} km drive</span></p>
                <p>Tap the seats you&apos;d share. You set the rate and decide who joins.</p>
              </div>
              <Button asChild variant="brand" size="xl" className="w-full"><Link to="/offer">Offer a ride</Link></Button>
            </div> : <form className="hm-fields" onSubmit={submit}>
              <LocationAutocomplete landing="From" value={from} onChange={v=>{setOrigin(undefined);setFrom(v)}} onPick={p=>setOrigin(p?{lat:p.lat,lng:p.lng}:undefined)} placeholder="Pickup location"/>
              <SwapButton className="hm-swap" onClick={()=>{setFrom(to);setTo(from);setOrigin(destination);setDestination(origin)}}><ArrowUpDown size={18} aria-hidden="true"/></SwapButton>
              <LocationAutocomplete landing="To" value={to} onChange={v=>{setDestination(undefined);setTo(v)}} onPick={p=>setDestination(p?{lat:p.lat,lng:p.lng}:undefined)} placeholder="Where to?"/>
              <DeparturePicker today={today} tomorrow={tomorrow} value={day} onChange={setDate}/>
              {only && <p className="hm-only" role="status"><span>{ONLY[only]}{only==='women' && <small>For verified women</small>}</span><button type="button" onClick={()=>setOnly('')}>Show all rides</button></p>}
              <Button variant="brand" size="xl" className="w-full">{only==='women' ? 'Log in to find a ride' : 'Find a ride'}</Button>
            </form>}
          </div>
        </div>
        <picture>
          {/* Phones skip the picture: the empty source stops it downloading. */}
          <source media="(max-width:800px)" srcSet="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="/>
          <img className="hm-scene" src="/home-hero.webp" width="1439" height="1093" fetchPriority="high" alt="A driver and passenger in a green car beside a woman on a yellow scooter, with the Hyderabad metro behind them"/>
        </picture>
      </section>
      {!driving && <div ref={found} aria-live="polite" className="rz-wrap hm-results">
        {mode==='commute' && (from || to) && (!origin || !destination) && <p>Select both locations from suggestions to find pickups within a 1&nbsp;km walk.</p>}
        {results.isPending && <p>Finding rides...</p>}
        {results.isError && <p>{results.error?.message===TOO_MANY ? TOO_MANY : 'Couldn\u2019t load rides. Please search again.'}</p>}
        {results.isSuccess && <>
          <h2>{results.variables.from} &rarr; {results.variables.to}</h2>
          <p>{results.variables.date} &middot; {results.variables.mode === 'commute' ? 'City Commute' : 'Intercity'}{results.variables.vehicle && ' \u00b7 Bike rides only'}</p>
          {!results.data.length && <p>No available rides match this search. Try another date or nearby location.</p>}
          {results.data.map(ride => <article key={ride.id}>
            <div><strong>{ride.time} IST &middot; {ride.vehicle}</strong>
              <p>{ride.seats} {ride.seats === 1 ? 'seat' : 'seats'} available &middot; &#8377;{ride.price} per seat</p>{ride.walkIn!=null && <p>Walk {ride.walkIn} m to pickup &middot; {ride.walkOut} m after drop-off</p>}
            </div>
            <Button type="button" variant="brand" size="xl" className="min-h-12 text-base max-[800px]:w-full" onClick={()=>logIn({...results.variables,rideId:ride.id})}>Log in to book</Button>
          </article>)}
        </>}
      </div>}

      <ExploreRides onPick={explore}/>
      <InstallApp className="hm-install"/>

      <div className="rz-wrap hm-route">
        <div className="hm-rail" aria-hidden="true"><span><ChevronDown size={24} strokeWidth={3.5}/></span></div>
        <section id="fare" className="hm-fare">
          <h2 className="hm-stop">What would your trip cost?</h2>
          <Segments label="Pricing category" value={category} onChange={name=>{setCategory(name);setKm(name==="Intercity"?268:20)}} options={Object.keys(tables).map(name=>[name,name])}/>
          <p>Up to {CITY_LIMIT} km, both ends must be in the same metro zone for Metro rates. Other commutes use Regional rates. Longer routes use Intercity rates.</p>
          <div className="hm-price">
            <p aria-live="polite"><strong>&#8377;{price}</strong> <span>a seat for {km} km</span></p>
            <Segments label="Vehicle" value={vehicle} onChange={setVehicle} className="shrink-0" options={Object.keys(rates).map(name=>[name,name])}/>
          </div>
          <input type="range" min={low} max={high} value={km} aria-label="Trip distance in kilometres" onChange={e=>setKm(Number(e.target.value))}
            style={{background:`linear-gradient(90deg,#00835e ${filled}%,var(--rule) ${filled}%)`}}/>
          <div className="hm-scale"><span>{low} km</span><span>Drag to your distance</span><span>{high} km</span></div>
          <p>Min {rupees(estimate.minimum_fare)} &middot; Recommended {rupees(price)} &middot; Max {rupees(estimate.maximum_fare)} per seat. The suggested rate is {rupees(rate.initial)}/km.</p>
        </section>

        <section id="trip" className="hm-trip hm-wide">
          <h2>A Monday morning, from door to desk</h2>
          <ol>{TRIP.map(([time,title,text])=><li key={time}><time>{time}</time><h3>{title}</h3><p>{text}</p></li>)}</ol>
        </section>

        <section id="safety" className="hm-safety">
          <img src="/home-rider.webp" width="459" height="730" loading="lazy" alt="A woman in a helmet riding a yellow scooter"/>
          <div>
            <h2>Know who you&apos;re riding with</h2>
            <div className="hm-facts">{SAFETY.map(([title,text,phone])=><div key={title}><h3>{phone ? <><span className="max-[800px]:hidden">{title}</span><span className="min-[801px]:hidden">{phone}</span></> : title}</h3><p>{text}</p></div>)}</div>
          </div>
        </section>
      </div>
      <GetApp/>
    </main>
    <footer className="hm-footer"><div className="rz-wrap">
      <span>&copy; {new Date().getFullYear()} Ridezy, car and bike pooling across India</span>
      <a href="#app" className="max-[800px]:!hidden">Get the app</a>
      <Link to="/terms">Terms of use</Link>
      <Link to="/privacy">Privacy policy</Link>
      <a href="mailto:support@ridezy.live">support@ridezy.live</a>
    </div></footer>
  </div>
}
