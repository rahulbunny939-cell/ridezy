import { useEffect, useState } from "react";
import { renderSVG } from "uqr";

// While building on this computer the address only works here, so the code points to the live site.
const DEFAULT_SITE = "https://ridezy.live";
const Mark = () => <img src="/icons/icon-192.png" alt="" className="w-full" />;

// Computers only: phones get the Install row instead.
export default function GetApp() {
  const [site, setSite] = useState(DEFAULT_SITE);
  useEffect(() => {
    if (window.location.protocol === "https:") setSite(window.location.origin);
  }, []);
  return (
    <section id="app" className="rz-wrap mb-5 mt-24 grid scroll-mt-6 grid-cols-[minmax(0,1fr)_300px] items-end gap-10 overflow-hidden rounded-[32px] bg-hover px-[clamp(32px,5vw,72px)] max-[800px]:hidden">
      <div className="py-16">
        <h2>Get Ridezy on your phone</h2>
        <p className="mt-3.5 max-w-[460px] text-lg">Get an alert when your seat is confirmed, even when Ridezy is closed.</p>
        <div className="mt-8 flex items-center gap-6">
          <img src={`data:image/svg+xml,${encodeURIComponent(renderSVG(site, { border: 2 }))}`} alt={`QR code that opens ${site.replace("https://", "")}`} width="168" height="168" className="h-[168px] w-[168px] shrink-0 rounded-[20px]" />
          <div className="max-w-[300px]">
            <h3>Scan with your phone&apos;s camera</h3>
            <p className="mt-1.5">Ridezy opens on your phone. Tap Install and it&apos;s on your home screen, with no app store.</p>
          </div>
        </div>
      </div>
      <div aria-hidden="true" className="h-[430px] rounded-t-[46px] border-[10px] border-b-0 border-[#102e29] bg-[#00835e] px-4 pt-6 text-center text-white">
        <div className="font-heading text-[60px] font-bold leading-none tracking-[-.05em]">8:12</div>
        <div className="mt-1.5 text-[15px] font-semibold">Monday</div>
        <div className="mt-6 flex items-center gap-2.5 rounded-[18px] bg-white p-3 text-left text-sm leading-snug text-[#102e29]">
          <span className="w-9 shrink-0"><Mark /></span>
          <span><strong className="block text-[15px]">Your seat is confirmed</strong>Arjun arrives at 8:45&nbsp;AM</span>
        </div>
        <div className="mt-16 grid grid-cols-4 gap-3.5">
          {[1, 2, 3].map((n) => <i key={n} className="aspect-square rounded-[14px] bg-white/25" />)}
          <span className="text-[13px] font-semibold"><span className="block rounded-[14px] bg-white p-1"><Mark /></span>Ridezy</span>
        </div>
      </div>
    </section>
  );
}
