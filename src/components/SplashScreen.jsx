import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Image } from "@/components/ui/image";
import { LOGO_URL } from "@/lib/brand";

// Fast, non-blocking branded splash shown once on app open while the shell
// initializes behind it. Fades out after ~0.95s.
export default function SplashScreen() {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 950);
    return () => clearTimeout(t);
  }, []);
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: "easeOut" }}
          className="fixed inset-0 z-[100] grid place-items-center bg-emerald-600"
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="flex flex-col items-center"
          >
            <span className="block h-16 w-16 overflow-hidden rounded-2xl bg-white shadow-lg ring-1 ring-emerald-300/40">
              <Image src={LOGO_URL} alt="Ridezy" className="h-full w-full" fittingType="fill" />
            </span>
            <p className="mt-4 font-heading text-2xl font-semibold tracking-tight text-white">
              Ride<span className="text-emerald-400">zy</span>
            </p>
            <p className="mt-1 text-[12px] font-medium tracking-wide text-white/55">
              Ride Together. Save Together.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}