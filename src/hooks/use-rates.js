import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CATEGORIES } from "@/lib/ride-pricing";
import { getRates } from "@/lib/server-fns";

// The prices admins set. Until they load, the starting ones.
export function useRates() {
  const load = useServerFn(getRates);
  const { data } = useQuery({ queryKey: ["rates"], queryFn: () => load(), staleTime: 60000 });
  return data ?? CATEGORIES;
}
