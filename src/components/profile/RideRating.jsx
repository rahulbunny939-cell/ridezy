import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { submitRating, saveBuddy } from "@/lib/server-fns";

const TAGS = ["On Time", "Safe Riding", "Polite", "Clean Vehicle", "Good Ride"];

// Stars and tags after a finished ride. role is who is rating: "rider" rates the host, "host" rates the rider.
export default function RideRating({ booking, otherName, role }) {
  const qc = useQueryClient();
  const ratingFn = useServerFn(submitRating);
  const buddyFn = useServerFn(saveBuddy);
  const given = Number(role === "rider" ? booking.rider_rating : booking.driver_rating) || 0;
  const [picked, setPicked] = useState(0);
  const [tags, setTags] = useState([]);
  const stars = given || picked;

  const rate = useMutation({
    mutationFn: () => ratingFn({ data: { booking_id: booking.id, role, stars: picked, tags: tags.join(", ") } }),
    onSuccess: (res) => {
      if (res.ok) toast.success(`Thanks for rating ${otherName}.`);
      else toast.error("Could not save your rating.");
      qc.invalidateQueries({ queryKey: ["my-trips"] });
    },
    onError: () => toast.error("Could not save your rating."),
  });
  const buddy = useMutation({
    mutationFn: () => buddyFn({ data: { booking_id: booking.id } }),
    onSuccess: (res) => {
      if (res.ok || res.reason === "exists") toast.success(`${otherName} is saved as a commute buddy.`);
      else toast.error("Could not save this buddy.");
      qc.invalidateQueries({ queryKey: ["my-trips"] });
    },
    onError: () => toast.error("Could not save this buddy."),
  });

  return (
    <div className="mt-5">
      <p className="font-bold">{given ? `You rated ${otherName}` : `How was the ride with ${otherName}?`}</p>
      <div role="group" aria-label="Rating" className="-ml-2 mt-1 flex">
        {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" disabled={given > 0} aria-pressed={n === stars} aria-label={`${n} ${n === 1 ? "star" : "stars"}`}
          onClick={() => setPicked(n)} className={`h-[46px] w-[46px] text-[30px] leading-none ${n <= stars ? "text-sun" : "text-edge"}`}>★</button>)}
      </div>
      {!given && picked > 0 && <>
        <div className="mt-2 flex flex-wrap gap-2">
          {TAGS.map((tag) => <button key={tag} type="button" aria-pressed={tags.includes(tag)} onClick={() => setTags(tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag])}
            className={`min-h-11 rounded-xl border px-3.5 text-[15px] font-bold ${tags.includes(tag) ? "border-ink bg-ink text-paper" : "border-rule"}`}>{tag}</button>)}
        </div>
        <Button type="button" variant="brand" size="xl" className="mt-3 w-full" disabled={rate.isPending} onClick={() => rate.mutate()}>{rate.isPending ? "Saving…" : "Send rating"}</Button>
      </>}
      {booking.buddy_saved ? <p className="mt-2 text-[15px] text-hint">Saved as a commute buddy</p>
        : <button type="button" disabled={buddy.isPending} onClick={() => buddy.mutate()} className="min-h-11 font-bold text-jade underline underline-offset-4 disabled:opacity-50">Save as a commute buddy</button>}
    </div>
  );
}
