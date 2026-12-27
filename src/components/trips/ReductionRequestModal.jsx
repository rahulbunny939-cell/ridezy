import { reductionFloor } from "@/lib/ride-pricing";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Choices } from "@/components/ui/big-input";
import { Button } from "@/components/ui/button";
import { Popup } from "@/components/ui/popup";
import { requestReduction } from "@/lib/server-fns";

export default function ReductionRequestModal({ booking, onClose }) {
  const posted = Number(booking.price_per_seat) || 0;
  const floor = reductionFloor(booking);
  const [amount, setAmount] = useState(floor);
  const request = useServerFn(requestReduction);
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (vars) => request({ data: vars }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success(`You asked to pay ₹${res.requested}. The host has 15 minutes to answer.`);
        queryClient.invalidateQueries({ queryKey: ["reductions"] });
        queryClient.invalidateQueries({ queryKey: ["my-trips"] });
        onClose();
      } else if (res.reason === "pillion_cap") {
        toast.error("You've asked for a lower fare 6 times this month, which is the limit.");
      } else if (res.reason === "exists") {
        toast.error("You already asked for a lower fare on this ride.");
      } else if (res.reason === "not_flexible") {
        toast.error("This host doesn't take lower fares.");
      } else toast.error("Could not send the request.");
    },
    onError: () => toast.error("Could not send the request."),
  });

  const pills = [];
  if (posted > floor) {
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      const a = Math.round(floor + ((posted - floor) * i) / steps);
      if (!pills.includes(a) && a >= floor && a < posted) pills.push(a);
    }
  } else {
    pills.push(posted);
  }

  const submit = (e) => {
    e.preventDefault();
    mutation.mutate({ booking_id: booking.id, requested_amount: amount });
  };

  return (
    <Popup title="Ask for a lower fare" note={`The fare is ₹${posted}. The lowest you can ask for is ₹${floor}.`} onClose={onClose}>
      <form onSubmit={submit}>
        <Choices label="You pay" value={amount} onChange={setAmount} options={pills.map((p) => [p, `₹${p}`])} />
        <Button type="submit" variant="brand" size="xl" className="mt-6 w-full" disabled={mutation.isPending || amount >= posted}>{mutation.isPending ? "Sending…" : `Ask to pay ₹${amount}`}</Button>
        <p className="mt-3 text-[15px] text-hint">The host has 15 minutes to answer. You can ask once per ride, and 6 times a month.</p>
      </form>
    </Popup>
  );
}
