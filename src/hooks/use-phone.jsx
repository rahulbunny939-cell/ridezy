import { useSyncExternalStore } from "react";

const query = "(max-width: 767px)";
const watch = (update) => {
  const media = window.matchMedia(query);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
};

// True below Tailwind's md size.
export const usePhone = () => useSyncExternalStore(watch, () => window.matchMedia(query).matches, () => false);
