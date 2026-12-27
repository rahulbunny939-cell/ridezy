import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ask } from "@/components/ui/ask";
import { pickupAction } from "@/lib/trip-actions";

// Moves one booking to its next step. Asks first when a question is given.
export function useTripAction(id) {
  const run = useServerFn(pickupAction);
  const cache = useQueryClient();
  const mutation = useMutation({
    mutationFn: (action) => run({ data: { action, id } }),
    onError: () => toast.error("Could not update this trip. Check its status and try again."),
    onSettled: () => { for (const key of ["my-trips", "rides", "notifications"]) cache.invalidateQueries({ queryKey: [key] }); },
  });
  return { busy: mutation.isPending, act: async (action, question) => { if (!question || await ask(question)) mutation.mutate(action); } };
}
