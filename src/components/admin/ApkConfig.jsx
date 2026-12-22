import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { getAppConfig, setAppConfig } from "@/lib/server-fns";

// Admin-configurable, cross-device Android APK download URL stored in the
// shared AppConfig database record (public-read, admin-write) so every mobile
// visitor sees the live "Download APK" button on the Install banner.
export default function ApkConfig() {
  const qc = useQueryClient();
  const getConfig = useServerFn(getAppConfig);
  const setConfig = useServerFn(setAppConfig);
  const { data, isLoading } = useQuery({
    queryKey: ["app-config"],
    queryFn: () => getConfig({ data: {} }),
  });
  const [apk, setApk] = useState("");
  const [hydrated, setHydrated] = useState(false);

  if (!hydrated && data) {
    setApk(data.apk_download_url || "");
    setHydrated(true);
  }

  const save = useMutation({
    mutationFn: () => setConfig({ data: { apk_download_url: apk } }),
    onSuccess: (res) => {
      if (res.ok) {
        toast.success("APK download URL saved. Live for all visitors now.");
        qc.invalidateQueries({ queryKey: ["app-config"] });
      } else toast.error("Only admins can update this setting.");
    },
    onError: () => toast.error("Could not save. Try again."),
  });

  return (
    <div className="mt-3 space-y-3">
      {isLoading && (
        <p className="flex items-center gap-2 text-[11.5px] text-slate-400">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading live setting…
        </p>
      )}
      <div>
        <label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">
          Android APK download URL
        </label>
        <input
          value={apk}
          onChange={(e) => setApk(e.target.value)}
          placeholder="https://ridezy.live/ridezy.apk"
          className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[12.5px] text-slate-700 placeholder:text-slate-400 focus-visible:ring-emerald-600/30"
        />
        <p className="mt-1 text-[10.5px] text-slate-400">
          Saved to the shared config and shown on the Install banner for every visitor.
        </p>
      </div>
      <button
        type="button"
        onClick={() => save.mutate()}
        disabled={save.isPending}
        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-[12px] font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
      >
        <Save className="h-3.5 w-3.5" />
        {save.isPending ? "Saving…" : "Save URL"}
      </button>
    </div>
  );
}