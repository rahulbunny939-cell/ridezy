import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BigInput, Choices, Field } from "@/components/ui/big-input";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { formatRideDate, shortLocation } from "@/lib/format";
import { updateRide } from "@/lib/server-fns";

export default function EditRideModal({ ride, onClose }) {
  const [time, setTime] = useState(ride.departure_time || "");
  const [seats, setSeats] = useState(Number(ride.seats_available ?? 0));
  const update = useServerFn(updateRide);
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (vars) => update({ data: vars }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success("Ride updated.");
        queryClient.invalidateQueries({ queryKey: ["my-trips"] });
        queryClient.invalidateQueries({ queryKey: ["rides"] });
        onClose();
      } else if (res.reason === "past") toast.error("Choose a time that hasn't passed.");
      else toast.error("Could not update the ride.");
    },
    onError: () => toast.error("Could not update the ride."),
  });
  const submit = (e) => {
    e.preventDefault();
    mutation.mutate({ ride_id: ride.id, ...(!ride.weekly_plan && { departure_time: time }), seats_available: seats });
  };
  const total = Number(ride.seats_total) || 0;
  return (
    <Popup title="Edit ride" note={`${shortLocation(ride.from_location)} to ${shortLocation(ride.to_location)}, ${formatRideDate(ride.date)}`} onClose={onClose}>
      <form onSubmit={submit}>
        {ride.weekly_plan ? <p className="text-[15px] text-hint">This ride is part of your weekly commute. Change its time there.</p>
          : <Field label="Leaving at"><BigInput type="time" required value={time} onChange={(e) => setTime(e.target.value)} /></Field>}
        <Choices label="Free seats" value={seats} onChange={setSeats} options={Array.from({ length: total + 1 }, (_, n) => [n, n || "None"])} />
        <Button type="submit" variant="brand" size="xl" className="mt-6 w-full" disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : "Save changes"}</Button>
      </form>
    </Popup>
  );
}
