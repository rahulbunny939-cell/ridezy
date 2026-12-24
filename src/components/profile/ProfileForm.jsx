import TrustPanel from "./TrustPanel";
import {mobileDigits,validMobile} from "@/lib/trust";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BadgeCheck, Building2, GraduationCap, Loader2, Lock, Phone, ShieldCheck, Upload } from "lucide-react";
import { checked, supabase } from "@/lib/supabase";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import LocationAutocomplete from "@/components/locations/LocationAutocomplete";
import { saveProfile } from "@/lib/server-fns";
import { validateDL, validateRC, plateHint, isLicenceExpired } from "@/lib/indian-docs";

const FIELD =
  "h-11 rounded-xl border-slate-200 bg-white text-[13.5px] placeholder:text-slate-400 focus-visible:ring-emerald-600/30";

export default function ProfileForm({ profile, fallbackName }) {
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    name: profile?.name || fallbackName || "",
    whatsapp_alerts:profile?.whatsapp_alerts !== false,
    email_alerts:profile?.email_alerts !== false,
    share_direct_calls: profile?.share_direct_calls === true,
    phone: profile?.phone || "",
    gender: profile?.gender || "",
    office_name: profile?.office_name || "",
    upi_id: profile?.upi_id || "",
    emergency_contact_number: profile?.emergency_contact_number || "",
    driving_licence_number: profile?.driving_licence_number || "",
    driving_licence_expiry: profile?.driving_licence_expiry || "",
    vehicle_rc_number: profile?.vehicle_rc_number || "",
    rc_document_uri: profile?.rc_document_uri || "",
    id_card_type: profile?.id_card_type || "company",
    id_card_uri: profile?.id_card_uri || "",
    photo_uri: profile?.photo_uri || "",
  });
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  const genderVerified = Boolean(profile?.gender_verified);

  const save = useServerFn(saveProfile);
  const mutation = useMutation({
    mutationFn: (payload) => save({ data: payload }),
    onSuccess: () => {
      toast.success("Profile saved.");
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["my-trips"] });
    },
    onError: () => toast.error("Could not save your profile. Check your name and phone number."),
  });

  const uploadFile = async (event, field) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { user } = await checked(supabase().auth.getUser());
      const file_uri = user.id + "/" + crypto.randomUUID();
      await checked(supabase().storage.from("ridezy-private").upload(file_uri, file));
      set({ [field]: file_uri });
      toast.success("Document uploaded (stored privately).");
    } catch {
      toast.error("Upload failed. Try a smaller image or PDF.");
    } finally {
      setUploading(false);
    }
  };

  const submit = (event) => {
    event.preventDefault();
    if (!form.name.trim() || !validMobile(form.phone)) {
      toast.error("Add your name and a valid 10-digit Indian mobile number (starts 6–9).");
      return;
    }
    mutation.mutate({
      ...form, phone:mobileDigits(form.phone),
      gender: form.gender || undefined,
      driving_licence_expiry: form.driving_licence_expiry || undefined,
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <section className="rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <h2 className="font-heading text-[15px] font-semibold text-slate-900">Your details</h2>
        <p className="mt-1 text-[11.5px] text-slate-500">Shown to people you pool with, once a seat is confirmed.</p>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Full name</Label>
            <Input value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ananya Iyer" className={FIELD} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Phone number</Label>
            <Input
              value={form.phone}
              onChange={(e) => set({ phone: e.target.value, share_direct_calls: false })}
              placeholder="98765 43210"
              inputMode="tel"
              className={FIELD}
            />
            <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-950">
              <input type="checkbox" role="switch" className="mt-1 h-5 w-5 shrink-0 accent-emerald-700"
                checked={form.share_direct_calls} onChange={e => set({ share_direct_calls: e.target.checked })} />
              Share my phone number for direct calls with confirmed co-riders
            </label>
            <p className="text-xs text-slate-500">Save to apply. Direct calls require a verified phone and are always off for Women-Only rides.</p>
          </div>
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Gender</Label>
            <Select value={form.gender || "unset"} onValueChange={(v) => set({ gender: v === "unset" ? "" : v })} disabled={genderVerified}>
              <SelectTrigger className={FIELD}>
                <SelectValue placeholder="Select" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unset">Prefer not to say</SelectItem>
                <SelectItem value="female">Female</SelectItem>
                <SelectItem value="male">Male</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
            {genderVerified && (
              <p className="text-[10.5px] text-emerald-700">Locked — verified from your ID by a Ridezy Verifier.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Office / college / university</Label>
            <LocationAutocomplete
              value={form.office_name}
              onChange={(v) => set({ office_name: v })}
              onPick={(item) => set({ office_name: item?.label || "" })}
              placeholder="Search office or campus"
              className={`${FIELD} pl-3`}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Emergency contact number</Label>
            <Input
              value={form.emergency_contact_number}
              onChange={(e) => set({ emergency_contact_number: e.target.value })}
              placeholder="98765 12345"
              inputMode="tel"
              className={FIELD}
            />
            <p className="flex items-center gap-1 text-[10.5px] text-slate-400">
              <Lock className="h-3 w-3" /> Private — stored securely in Ridezy Database only, never shown publicly.
            </p>
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">UPI ID (optional)</Label>
            <Input
              value={form.upi_id}
              onChange={(e) => set({ upi_id: e.target.value })}
              placeholder="name@okhdfcbank"
              className={FIELD}
            />
            <p className="flex items-center gap-1 text-[10.5px] text-slate-400">
              <Lock className="h-3 w-3" /> Private — never shown to other riders.
            </p>
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Profile picture (optional)</Label>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-3 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-white ring-1 ring-slate-200">
                {uploading ? <Loader2 className="h-4 w-4 animate-spin text-emerald-700" /> : <Upload className="h-4 w-4 text-emerald-700" />}
              </span>
              <span className="min-w-0">
                <span className="block text-[12.5px] font-semibold text-slate-700">
                  {form.photo_uri ? "Photo uploaded — replace" : "Upload your photo"}
                </span>
                <span className="block truncate text-[11px] text-slate-400">Stored privately — helps co-riders recognise you at pickup</span>
              </span>
              <input type="file" accept="image/*" onChange={(e) => uploadFile(e, "photo_uri")} className="hidden" disabled={uploading} />
            </label>
          </div>
        </div>
      </section>


      <section className="space-y-4 rounded-2xl border bg-white p-5">
        <h2 className="font-semibold">Notification Preferences</h2>
        {Object.entries({whatsapp_alerts:"WhatsApp Alerts (Ride Requests, Acceptances & Cancellations)",email_alerts:"Email Ride Alerts"}).map(([key,label])=>
          <label key={key} className="flex items-center gap-3 text-sm"><input type="checkbox" role="switch" className="h-5 w-5 shrink-0 accent-emerald-700" checked={form[key]} onChange={e=>set({[key]:e.target.checked})}/>{label}</label>)}
      </section>
      <button
        type="submit"
        disabled={mutation.isPending}
        className="w-full rounded-2xl bg-emerald-600 py-3.5 font-heading text-[14px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-400"
      >
        {mutation.isPending ? "Saving…" : "Save profile"}
      </button>
      <TrustPanel profile={profile} phone={form.phone}/>
    </form>
  );
}