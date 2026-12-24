import { useServerFn } from '@tanstack/react-start';
import { useMutation } from '@tanstack/react-query';
import { publicSearch } from '@/lib/server-fns';
import { indiaTime } from '@/lib/departure';
import { createElement, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowRight, ArrowRightLeft, Building2, Search, Route, ArrowUp, Mail, Wallet, Users, PlusCircle, Menu, X } from 'lucide-react';
import TravelDatePicker from '../rides/TravelDatePicker';
import { Brand, ThemeToggle } from '../Identity';
import TermsModal from "../profile/TermsModal";
import LocationAutocomplete from '../locations/LocationAutocomplete';

const steps=[
  [Route,'Plan your trip','Choose where and when you want to travel.'],
  [Users,'Request a seat','Compare rides and choose a driver.'],
  [Wallet,'Share the cost','Meet at pickup and pay your driver directly.']
];
export default function LandingPage(){
  const [terms,setTerms]=useState(false);
  const navigate=useNavigate();
  const [mode,setMode]=useState('commute');
  const [menu,setMenu]=useState(false);
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [origin,setOrigin]=useState(),[destination,setDestination]=useState();
  const [date,setDate]=useState('');
  const today=indiaTime().date;
  const find=useServerFn(publicSearch);
  const results=useMutation({mutationFn: data => find({data})});
  function submit(e){
    e.preventDefault();
    if (!from.trim() || !to.trim()) return;
    results.mutate({...(mode==="commute" && {origin,destination}),from:from.trim(),to:to.trim(),date:date||today,mode});
  }
  function book(rideId){
    try {sessionStorage.setItem('ridezy-search',JSON.stringify({...results.variables,rideId}))}
    catch { /* Visitors can repeat their search after login. */ }
    navigate({to:'/login',search:{returnTo:'/find'}});
  }
  return <div className="rz-public" id="top">
    <header className="rz-nav"><div className="rz-wrap">
      <Brand/>
      <nav className={menu?'is-open':''} onClick={()=>setMenu(false)}>
        <a href="#search">Find a ride</a><Link to="/offer"><PlusCircle size={17}/>Offer a ride</Link><a href="#how">How it works</a>
      </nav>
      <div className="rz-actions"><ThemeToggle/><Link to="/login">Log in</Link><Link to="/register" className="rz-btn">Sign up</Link>
      <button className="rz-menu" aria-expanded={menu} aria-label="Menu" onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button></div>
    </div></header>
    <main>
      <div className="rz-wrap">
        <section className="rz-hero">
          <div>
            <div className="rz-tag"><span/>Car &amp; bike pooling</div>
            <h1>Ride together.<br/><em>Save together.</em></h1>
            <p>Find people going your way and split the cost of your daily commute or next city escape.</p>
          </div>
          <img src="/commute.png" fetchPriority="high" alt="Commuters sharing a car and riding a scooter in Hyderabad"/>
        </section>
        <form className="rz-search" id="search" onSubmit={submit}>
          <div className="rz-modes">
            {[[Building2,'commute','Daily commute'],[Route,'intercity','Intercity']].map(([Icon,value,name])=>
              <button type="button" key={value} aria-pressed={mode===value} onClick={()=>setMode(value)}>{createElement(Icon,{size:18})}{name}</button>)}
          </div>
          <div className="rz-fields">
            <LocationAutocomplete landing="From" value={from} onChange={v=>{setOrigin(undefined);setFrom(v)}} onPick={p=>setOrigin(p?{lat:p.lat,lng:p.lng}:undefined)} placeholder="Pickup location"/>
            <button className="rz-swap" type="button" aria-label="Swap locations" onClick={()=>{setFrom(to);setTo(from);setOrigin(destination);setDestination(origin)}}><ArrowRightLeft size={16}/></button>
            <LocationAutocomplete landing="To" value={to} onChange={v=>{setDestination(undefined);setTo(v)}} onPick={p=>setDestination(p?{lat:p.lat,lng:p.lng}:undefined)} placeholder="Where to?"/>
            <TravelDatePicker landing value={date || today} onChange={setDate} />
            <button className="rz-btn"><Search size={19}/>Search rides</button>
          </div>
        </form>
        <div aria-live="polite" className="my-5">
          {mode==='commute' && (!origin || !destination) && <p className="text-sm text-emerald-800">Select both locations from suggestions to find pickups within an 800 m walk.</p>}
          {results.isPending && <p>Finding rides...</p>}
          {results.isError && <p>Couldn't load rides. Please search again.</p>}
          {results.isSuccess && <>
            <h2 className="text-lg font-semibold">{results.variables.from} &rarr; {results.variables.to}</h2>
            <p className="mb-3 text-sm">{results.variables.date} &middot; {results.variables.mode === 'commute' ? 'City Commute' : 'Intercity'}</p>
            {!results.data.length && <p>No available rides match this search. Try another date or nearby location.</p>}
            {results.data.map(ride => <article key={ride.id} className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4">
              <div><strong>{ride.time} IST &middot; {ride.vehicle}</strong>
                <p>{ride.seats} {ride.seats === 1 ? 'seat' : 'seats'} available &middot; &#8377;{ride.price} per seat</p>{ride.walkIn!=null && <p className="text-xs text-emerald-700">Walk {ride.walkIn} m to pickup &middot; {ride.walkOut} m after drop-off</p>}
              </div>
              <button type="button" className="rz-btn" onClick={()=>book(ride.id)}>Log in to book</button>
            </article>)}
          </>}
        </div>

      </div>
      <section id="how" className="rz-how">
        <div className="rz-wrap">
          <h2>How Ridezy works</h2>
          <ol>
            {steps.map(([Icon,title,text]) => (
              <li key={title}>
                <span>{createElement(Icon,{size:21})}</span>
                <div><h3>{title}</h3><p>{text}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <section className="rz-wrap rz-offer">
        <div><h2>Have a spare seat?</h2><p>Choose your route, set the cost share and decide who joins.</p></div>
        <Link to="/offer" className="rz-btn">Offer a ride <ArrowRight size={18}/></Link>
      </section>
    </main>
    <footer className="rz-footer">
      <div className="rz-wrap">
        <div className="rz-links">
          <div className="rz-about">
            <Brand/>
            <p>Car and bike pooling for everyday trips across India.</p>
            <a href="mailto:support@ridezy.live"><Mail size={16}/>support@ridezy.live</a>
          </div>
          <nav aria-label="Rides">
            <h3>Rides</h3>
            <a href="#search">Find a ride</a>
            <Link to="/offer">Offer a ride</Link>

          </nav>
          <nav aria-label="Account">
            <h3>Account</h3>
            <Link to="/profile">My profile</Link>
            <Link to="/trips">My trips</Link>
            <Link to="/login">Log in</Link>
            <Link to="/register">Sign up</Link>
          </nav>
          <nav aria-label="Help">
            <h3>Help</h3>
            <a href="#how">How it works</a>
            <a href="mailto:support@ridezy.live">Contact us</a>
            <Link to="/forgot-password">Reset password</Link>
          </nav>
        </div>
        <div className="rz-legal">
          <span>&copy; {new Date().getFullYear()} Ridezy</span>
          <button type="button" onClick={()=>setTerms(true)}>Terms, privacy &amp; cost sharing</button>
          <a href="#top">Back to top <ArrowUp size={16}/></a>
        </div>
      </div>
    </footer>
    <TermsModal open={terms} onClose={()=>setTerms(false)}/>
  </div>
}
