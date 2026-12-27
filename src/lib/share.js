import { toast } from "sonner";

// Opens the phone's share menu, or copies the text where there isn't one.
export async function shareText(text, copied = "Copied.") {
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast.success(copied); }
  } catch (error) { if (error?.name !== "AbortError") toast.error("Could not share this."); }
}
