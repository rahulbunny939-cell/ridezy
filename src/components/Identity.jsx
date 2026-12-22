import { Link } from "@tanstack/react-router";
import { Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";

export function Brand({to="/"}) {
  return <Link className="rz-brand" to={to} aria-label="Ridezy home">
    <svg viewBox="0 0 44 44" width="40" height="40" aria-hidden="true">
      <rect width="44" height="44" rx="14" fill="#008761"/>
      <path d="M10 34 17 10h11a8 8 0 0 1 0 16l6 8h-9l-7-12 9-2a2 2 0 1 0 0-4h-5l-5 18Z" fill="white"/>
      <path d="M13.8 32.6 19.8 11.4" stroke="#008761" strokeWidth="1.5" strokeDasharray="3.2 3.05"/>
    </svg>Ride<span>zy</span>
  </Link>
}

export function ThemeToggle(){
  const [night,setNight]=useState(false);
  useEffect(()=>{setNight(document.documentElement.classList.contains('night'))},[]);
  function toggle(){
    document.documentElement.classList.toggle('night',!night);
    setNight(!night);
    try {localStorage.setItem('ridezy-theme',night?'light':'dark')} catch { /* optional */ }
  }
  return <button type="button" className="rz-theme" onClick={toggle} aria-label={night?'Light mode':'Dark mode'}>{night?<Sun size={19}/>:<Moon size={19}/>}</button>
}
