import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getProfile, saveProfile } from "@/lib/server-fns";

// Everyone starts as "Commuter" until they give their name.
export const givenName = (profile) => (profile?.name === "Commuter" ? "" : profile?.name || "");

export function useProfile() {
  const load = useServerFn(getProfile);
  return useQuery({ queryKey: ["profile"], queryFn: () => load({ data: {} }) });
}

// Saves only the fields it is given.
export function useSaveProfile() {
  const cache = useQueryClient();
  const save = useServerFn(saveProfile);
  return useMutation({
    mutationFn: (changes) => save({ data: changes }),
    onSuccess: ({ profile }) => {
      cache.setQueryData(["profile"], (old) => old && { ...old, profile });
      cache.invalidateQueries({ queryKey: ["profile"] });
      cache.invalidateQueries({ queryKey: ["my-trips"] });
    },
    onError: () => toast.error("That didn't save. Try again."),
  });
}
