import "@/auth.css";
import { Brand, ThemeToggle } from "../Identity";

// Fades into the white page. In dark mode it becomes a rounded frame.
const SCENE = "absolute -right-[5%] bottom-0 hidden h-auto w-[62%] min-[1001px]:block " +
  "dark:bottom-auto dark:right-[4%] dark:top-1/2 dark:h-[min(560px,70svh)] dark:w-[46%] dark:-translate-y-1/2 dark:rounded-3xl dark:object-cover dark:object-[60%_80%]";

// ride: how far the scooter has gone, 0 to 1. Leave it out to hide the route.
export function AuthLayout({ title, subtitle, ride, children }) {
  return <main className="rz-auth relative flex min-h-svh flex-col overflow-hidden bg-paper px-5 text-ink min-[1001px]:px-[7%]">
    <picture>
      {/* Small screens skip the picture: the empty source stops it downloading. */}
      <source media="(max-width:1000px)" srcSet="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="/>
      <img className={SCENE} src="/home-scene.webp" width="1439" height="1093" alt=""/>
    </picture>
    <header className="relative z-[1] flex h-[78px] flex-none items-center justify-between"><Brand/><ThemeToggle/></header>
    <div className="relative z-[1] mx-auto flex w-full max-w-[420px] flex-1 flex-col pb-6 pt-3 min-[601px]:my-auto min-[601px]:block min-[601px]:flex-none min-[601px]:pb-14 min-[601px]:pt-6 min-[1001px]:mx-0">
      {ride !== undefined && <Route at={ride}/>}
      <h1 className="text-center text-[clamp(32px,3.4vw,42px)] font-bold leading-[1.1] tracking-[-.05em] min-[1001px]:text-start">{title}</h1>
      {subtitle && <p className="mt-3 text-center text-[17px] leading-normal text-hint min-[1001px]:text-start">{subtitle}</p>}
      {children}
    </div>
  </main>
}

function Route({ at }) {
  const gone = `(100% - 92px) * ${at}`;
  return <div className="au-ride" aria-hidden="true">
    <i/><i style={{ width: `calc(${gone} + 10px)` }}/><b/>
    <svg className="au-pin" viewBox="0 0 24 32" width="24" height="32">
      <path d="M12 31C5 21 1 17 1 11.5a11 11 0 0 1 22 0C23 17 19 21 12 31Z" className="fill-leaf"/><circle cx="12" cy="11.5" r="4.5" fill="#fff"/>
    </svg>
    <svg className="au-scooter" style={{ left: `calc(${gone} + 12px)` }} viewBox="0 0 64 46" width="58" height="42" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 34h27l8-20" className="stroke-sun" strokeWidth="7"/><path d="M8 32c0-9 5-14 13-14h9v14Z" className="fill-sun"/>
      <path d="M11 17h19" stroke="currentColor" strokeWidth="5"/><path d="M47 14l-2-8h-7" stroke="currentColor" strokeWidth="3.5"/>
      <g className="fill-paper" stroke="currentColor" strokeWidth="5"><circle cx="15" cy="36" r="7"/><circle cx="51" cy="36" r="7"/></g>
    </svg>
  </div>
}
