import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Heart, Star, UserPlus, UserX } from "lucide-react";
import { submitRating, reportNoShow, saveBuddy } from "@/lib/server-fns";

const TAGS = ["On Time", "Safe Riding", "Polite", "Clean Vehicle"];

// Post-ride rating + feedback tags, with "Save as Regular Commute Buddy" and
// "Report No-Show". Shown once a ride is completed at destination.
export default function RideRating({ booking, otherName, otherId, role }) {
  // role: "rider" (I am the pillion rating the driver) or "host" (rating the pillion)
  const qc = useQueryClient();
  const ratingFn = useServerFn(submitRating);
  const noShowFn = useServerFn(reportNoShow);
  const buddyFn = useServerFn(saveBuddy);

  const already = role === "rider" ? Number(booking.rider_rating) > 0 : Number(booking.driver_rating) > 0;
  const [stars, setStars] = useState(role === "rider" ? Number(booking.rider_rating) || 0 : Number(booking.driver_rating) || 0);
  const [tags, setTags] = useState(
    role === "rider" ? booking.rider_tags || "" : booking.driver_tags || "",
  );
  const [hover, setHover] = useState(0);
  const [thanks, setThanks] = useState(
    (role === "rider" ? booking.rider_tags || "" : booking.driver_tags || "").includes("Good Ride"),
  );

  const rate = useMutation({
    mutationFn: (vars) => ratingFn({ data: vars }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success("Thanks for rating this ride.");
        qc.invalidateQueries({ queryKey: ["my-trips"] });
      } else toast.error("Could not save your rating.");
    },
    onError: () => toast.error("Could not save your rating."),
  });

  const noShow = useMutation({
    mutationFn: () => noShowFn({ data: { booking_id: booking.id } }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success("No-show reported. Our team will review if it continues.");
        qc.invalidateQueries({ queryKey: ["my-trips"] });
      } else if (res.reason === "already") toast.error("You already reported a no-show for this ride.");
      else toast.error("Could not report the no-show.");
    },
    onError: () => toast.error("Could not report the no-show."),
  });

  const buddy = useMutation({
    mutationFn: () => buddyFn({ data: { booking_id: booking.id } }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success(`${otherName} saved as a regular commute buddy.`);
        qc.invalidateQueries({ queryKey: ["my-trips"] });
      } else if (res.reason === "exists") toast.success(`${otherName} is already your commute buddy.`);
      else toast.error("Could not save this buddy.");
    },
    onError: () => toast.error("Could not save this buddy."),
  });

  const submit = () => {
    if (stars < 1) {
      toast.error("Pick a star rating.");
      return;
    }
    const finalTags = thanks
      ? [tags, "Good Ride"].map((s) => s.trim()).filter(Boolean).join(", ")
      : tags;
    rate.mutate({ booking_id: booking.id, role, stars, tags: finalTags });
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5">
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-400">
        {already ? "Your rating" : `Rate ${otherName}`}
      </p>
      <div className="mt-2 flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            type="button"
            disabled={already}
            onClick={() => setStars(i)}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(0)}
            className="disabled:cursor-default"
          >
            <Star
              className={`h-6 w-6 ${(hover || stars) >= i ? "fill-amber-400 text-amber-400" : "text-slate-300"}`}
            />
          </button>
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {TAGS.map((t) => {
          const selected = tags.split(",").map((s) => s.trim()).includes(t);
          return (
            <button
              key={t}
              type="button"
              disabled={already}
              onClick={() => {
                const list = tags.split(",").map((s) => s.trim()).filter(Boolean);
                setTags(selected ? list.filter((x) => x !== t).join(", ") : [...list, t].join(", "));
              }}
              className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors disabled:cursor-default ${
                selected ? "bg-emerald-700 text-white" : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {t}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => setThanks((t) => !t)}
        disabled={already}
        className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition-colors disabled:cursor-default ${
          thanks ? "bg-pink-600 text-white" : "border border-pink-200 bg-white text-pink-600 hover:bg-pink-50"
        }`}
      >
        <Heart className={`h-3.5 w-3.5 ${thanks ? "fill-white" : ""}`} />
        {thanks ? "Good Ride — added" : "Say Thanks / Good Ride"}
      </button>
      {!already && (
        <button
          type="button"
          onClick={submit}
          disabled={rate.isPending}
          className="mt-3 w-full rounded-full bg-emerald-700 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
        >
          {rate.isPending ? "Saving…" : "Submit rating"}
        </button>
      )}
      <div className="mt-2.5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => buddy.mutate()}
          disabled={buddy.isPending || booking.buddy_saved}
          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 disabled:opacity-60"
        >
          <UserPlus className="h-3.5 w-3.5" />
          {booking.buddy_saved ? "Buddy saved" : "Save as Regular Commute Buddy"}
        </button>
        <button
          type="button"
          onClick={() => noShow.mutate()}
          disabled={noShow.isPending || booking.no_show}
          className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-60"
        >
          <UserX className="h-3.5 w-3.5" />
          {booking.no_show ? "No-show reported" : "Report No-Show"}
        </button>
      </div>
    </div>
  );
}