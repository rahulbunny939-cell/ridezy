import { useState } from "react";

function Photo({ name, href, onBroken }) {
  const [broken, setBroken] = useState(false);
  return (
    <figure className="min-w-0">
      <figcaption className="mb-1.5 text-[15px] font-bold text-ink">{name}</figcaption>
      {href && !broken
        ? <a href={href} target="_blank" rel="noreferrer" aria-label={`Open ${name} full size`}><img src={href} alt={name} referrerPolicy="no-referrer" onError={() => { setBroken(true); onBroken(href); }} className="h-[clamp(150px,30vw,320px)] w-full rounded-[14px] border border-rule bg-hover object-contain" /></a>
        : <p className="grid h-[clamp(150px,30vw,320px)] place-items-center rounded-[14px] border border-rule bg-hover p-3 text-center text-[15px] text-hint">This photo didn&apos;t load. Reload the page.</p>}
    </figure>
  );
}

// Both photos next to each other, so they can be compared. The links stop working after five minutes.
// onBroken gets the link of a photo that didn't open.
export default function IdPhotos({ tier, links, onBroken }) {
  const names = tier === 2 ? ["Photo ID", "Selfie"] : ["Licence", "Registration certificate"];
  return <div className="mt-4 grid grid-cols-2 gap-3">{names.map((name, i) => <Photo key={links[i] || name} name={name} href={links[i]} onBroken={onBroken} />)}</div>;
}
