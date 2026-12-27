import { Toaster as Sonner } from "sonner";

// Short alerts in Ridezy's colours, in light and dark.
export const Toaster = () => (
  <Sonner position="top-center" style={{ "--normal-bg": "var(--ink)", "--normal-text": "var(--paper)", "--normal-border": "var(--ink)", "--border-radius": "14px", fontFamily: "inherit" }}
    toastOptions={{
      style: { fontSize: 15, padding: "14px 16px", pointerEvents: "auto" },
      classNames: { description: "!text-paper", actionButton: "!h-9 !rounded-[10px] !bg-paper !px-3.5 !text-[15px] !font-bold !text-ink" },
    }} />
);
