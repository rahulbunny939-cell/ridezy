import { useRates } from "@/hooks/use-rates";

// Four ways to ride. Picking one sets up the search above it.
export default function ExploreRides({ onPick }) {
  const { Bike } = useRates().Regional;
  const ways = [
    ["commute", "Daily commute", "Walk up to 1 km at each end", { mode: "commute" }],
    ["intercity", "Intercity", "Share the drive to another city", { mode: "intercity" }],
    ["bike", "Bike rides", `One seat, from \u20b9${Bike.min} per km`, { only: "bike" }],
    ["women", "Women-only rides", "Only verified women can join", { only: "women" }],
  ];
  return (
    <section id="explore" className="scroll-mt-6 pt-7 min-[801px]:mx-auto min-[801px]:w-[min(1160px,90%)] min-[801px]:pt-24">
      <h2 className="max-[800px]:mx-auto max-[800px]:max-w-[520px] max-[800px]:px-5 max-[800px]:!text-2xl">Explore rides</h2>
      {/* Phones swipe through these. Two and a half show at once, so it's clear there are more. */}
      <div className="mt-3.5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 py-1 [scrollbar-width:none] max-[800px]:mx-auto max-[800px]:max-w-[520px] min-[801px]:mt-8 min-[801px]:grid min-[801px]:grid-cols-4 min-[801px]:gap-[22px] min-[801px]:overflow-visible min-[801px]:p-0">
        {ways.map(([id, name, text, choice]) => (
          <button key={id} type="button" onClick={() => onPick(choice)} className="group flex min-w-0 flex-none basis-[calc((100%-4px)/2.5)] snap-start flex-col items-stretch text-left">
            <div className="mb-2.5 overflow-hidden rounded-[10px] bg-hover min-[801px]:mb-4 min-[801px]:rounded-[12px]">
              <img
                src={`/explore-${id}.webp`}
                width={700}
                height={500}
                alt=""
                loading="lazy"
                decoding="async"
                className="block aspect-[7/5] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </div>
            <span className="whitespace-nowrap text-[15px] font-bold leading-snug underline-offset-4 group-hover:text-jade group-hover:underline min-[801px]:text-[19px]">{name}</span>
            <span className="text-hint max-[800px]:hidden">{text}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
