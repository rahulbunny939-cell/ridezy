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
import { saveProfile, submitForVerification } from "@/lib/server-fns";
import { validateDL, validateRC, plateHint, isLicenceExpired } from "@/lib/indian-docs";

const FIELD =
  "h-11 rounded-xl border-slate-200 bg-white text-[13.5px] placeholder:text-slate-400 focus-visible:ring-emerald-600/30";

export default function ProfileForm({ profile, fallbackName }) {
  const queryClient = useQueryClient();
  const [uploading, setUploading] = useState(false);
  const [otpOpen, setOtpOpen] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [pendingPhone, setPendingPhone] = useState("");
  const [form, setForm] = useState({
    name: profile?.name || fallbackName || "",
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

  const mobileVerified = Boolean(profile?.mobile_verified && profile.phone === form.phone);
  const verificationStatus = profile?.verification_status || "unverified";
  const genderVerified = Boolean(profile?.gender_verified);

  const rcInvalid = !!form.vehicle_rc_number.trim() && !validateRC(form.vehicle_rc_number);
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

  const otpMutation = useMutation({
    mutationFn: async (token) => {
      await checked(supabase().auth.verifyOtp({ phone: pendingPhone, token, type: "phone_change" }));
    },
    onSuccess: () => {
      setOtpOpen(false);
      setOtpCode("");
      toast.success("Phone number verified. Save your profile to apply the change.");
    },
    onError: (err) => toast.error(err.message),
  });

  const sendOtpMutation = useMutation({
    mutationFn: async (number) => {
      const phone = "+91" + number.replace(/\D/g, "");
      await checked(supabase().auth.updateUser({ phone }));
      return phone;
    },
    onSuccess: (phone) => {
      setPendingPhone(phone);
      setOtpOpen(true);
      toast.success("Verification code sent.");
    },
    onError: (err) => toast.error(err.message),
  });

  const submitVerify = useServerFn(submitForVerification);
  const verifyMutation = useMutation({
    mutationFn: () => submitVerify({ data: {} }),
    onSuccess: (res) => {
      if (res.ok) toast.success("Documents submitted for review. You'll get a notification once approved.");
      else if (res.reason === "incomplete") toast.error("Add your Driving Licence and RC numbers, then save, to submit.");
      else toast.error("Save your profile first.");
      queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: () => toast.error("Could not submit. Save your profile first."),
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
    if (!form.name.trim() || !/^[6-9]\d{9}$/.test(form.phone.replace(/\D/g, ""))) {
      toast.error("Add your name and a valid 10-digit Indian mobile number (starts 6–9).");
      return;
    }
    if (form.driving_licence_number.trim() && !validateDL(form.driving_licence_number)) {
      toast.error("Enter a valid Indian Driving Licence number (e.g. MH-0420110149646).");
      return;
    }
    if (form.vehicle_rc_number.trim() && !validateRC(form.vehicle_rc_number)) {
      toast.error(plateHint);
      return;
    }
    if (form.driving_licence_number.trim() && isLicenceExpired(form.driving_licence_expiry)) {
      toast.error("Your Driving Licence has expired. Renew it before hosting rides.");
      return;
    }
    mutation.mutate({
      ...form,
      gender: form.gender || undefined,
      driving_licence_expiry: form.driving_licence_expiry || undefined,
    });
  };

  const startOtp = () => {
    if (!/^[6-9]\d{9}$/.test(form.phone.replace(/\D/g, ""))) {
      toast.error("Enter a valid 10-digit Indian mobile number (starts 6–9).");
      return;
    }
    sendOtpMutation.mutate(form.phone);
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

      <section className="rounded-[24px] border border-slate-200/80 bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] md:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-[15px] font-semibold text-slate-900">Private verification</h2>
            <p className="mt-1 text-[11.5px] text-slate-500">
              Driving Licence, RC, Company/College ID and emergency contact stay private. Never Aadhaar.
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <span className="rounded-xl bg-emerald-50/70 px-3 py-2 text-[10.5px] leading-relaxed text-emerald-800 ring-1 ring-emerald-100">
                <strong>Pillions:</strong> verify Mobile OTP + Company/College ID to book rides (no Driving Licence needed).
              </span>
              <span className="rounded-xl bg-slate-50 px-3 py-2 text-[10.5px] leading-relaxed text-slate-600 ring-1 ring-slate-200">
                <strong>Hosts:</strong> add a valid Driving Licence + Vehicle RC before publishing rides.
              </span>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold ring-1 ${
              verificationStatus === "verified"
                ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
                : verificationStatus === "pending_review"
                  ? "bg-amber-50 text-amber-700 ring-amber-100"
                  : verificationStatus === "rejected"
                    ? "bg-rose-50 text-rose-700 ring-rose-100"
                    : "bg-slate-50 text-slate-400 ring-slate-200"
            }`}
          >
            <BadgeCheck className="h-3.5 w-3.5" />
            {verificationStatus === "verified"
              ? "Verified commuter"
              : verificationStatus === "pending_review"
                ? "Pending review"
                : verificationStatus === "rejected"
                  ? "Needs update"
                  : mobileVerified
                    ? "Mobile verified"
                    : "Unverified"}
          </span>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Driving licence number</Label>
            <Input
              value={form.driving_licence_number}
              onChange={(e) => set({ driving_licence_number: e.target.value.toUpperCase() })}
              placeholder="DL-0420110149646"
              className={`${FIELD} uppercase tracking-wide`}
            />
            <p className="flex items-center gap-1 text-[10.5px] text-slate-400">
              <Lock className="h-3 w-3" /> Private — never shown publicly. Format: 2-letter state + 13 digits.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Vehicle RC number</Label>
            <Input
              maxLength={20}
              aria-label="Vehicle RC number"
              aria-invalid={rcInvalid}
              aria-describedby="rc-format"
              value={form.vehicle_rc_number}
              onChange={(e) => set({ vehicle_rc_number: e.target.value.toUpperCase() })}
              placeholder="MH02AB1234"
              className={`${FIELD} uppercase tracking-wide ${rcInvalid ? "ring-1 ring-rose-500" : ""}`}
            />
            <p id="rc-format" aria-live="polite" className="text-xs font-semibold text-rose-600">{rcInvalid && "Invalid or incomplete plate. " + plateHint}</p>
            <p className="flex items-center gap-1 text-[10.5px] text-slate-400">
              <Lock className="h-3 w-3" /> Private — never shown publicly. Format: 2 letters + 2 digits + letters + digits.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Driving licence expiry</Label>
            <Input
              type="date"
              value={form.driving_licence_expiry}
              onChange={(e) => set({ driving_licence_expiry: e.target.value })}
              className={FIELD}
            />
            <p className="text-[10.5px] text-slate-400">Expired licences are blocked before review. Hosts only.</p>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-3 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-white ring-1 ring-slate-200">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin text-emerald-700" /> : <Upload className="h-4 w-4 text-emerald-700" />}
            </span>
            <span className="min-w-0">
              <span className="block text-[12.5px] font-semibold text-slate-700">
                {form.rc_document_uri ? "RC document uploaded — replace" : "Upload RC photo or PDF (optional)"}
              </span>
              <span className="block truncate text-[11px] text-slate-400">Stored privately, visible only to you</span>
            </span>
            <input type="file" accept="image/*,application/pdf" onChange={(e) => uploadFile(e, "rc_document_uri")} className="hidden" disabled={uploading} />
          </label>

          <div>
            <Label className="text-[11px] font-medium uppercase tracking-[0.1em] text-slate-400">Company / college ID card</Label>
            <div className="mt-1.5 grid gap-2.5 sm:grid-cols-2">
              <Select value={form.id_card_type} onValueChange={(v) => set({ id_card_type: v })}>
                <SelectTrigger className={FIELD}>
                  <SelectValue placeholder="ID type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="company">
                    <span className="flex items-center gap-2"><Building2 className="h-3.5 w-3.5" /> Company ID</span>
                  </SelectItem>
                  <SelectItem value="college">
                    <span className="flex items-center gap-2"><GraduationCap className="h-3.5 w-3.5" /> College / University ID</span>
                  </SelectItem>
                </SelectContent>
              </Select>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-2 transition-colors hover:border-emerald-300 hover:bg-emerald-50/40">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-white ring-1 ring-slate-200">
                  {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-700" /> : <Upload className="h-3.5 w-3.5 text-emerald-700" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-[12px] font-semibold text-slate-700">
                    {form.id_card_uri ? "ID uploaded — replace" : "Upload ID card"}
                  </span>
                  <span className="block truncate text-[10.5px] text-slate-400">Stored privately</span>
                </span>
                <input type="file" accept="image/*,application/pdf" onChange={(e) => uploadFile(e, "id_card_uri")} className="hidden" disabled={uploading} />
              </label>
            </div>
            <p className="mt-1.5 text-[10.5px] text-slate-400">
              Unlocks the "Verified Commuter" or "Verified Student" badge after admin review. Never ask for Aadhaar.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={startOtp}
            disabled={mobileVerified || sendOtpMutation.isPending}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:bg-slate-300"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            {mobileVerified ? "Mobile verified" : sendOtpMutation.isPending ? "Sending…" : "Verify Mobile via OTP"}
          </button>
          <button
            type="button"
            onClick={() => verifyMutation.mutate()}
            disabled={!form.driving_licence_number?.trim() || !validateRC(form.vehicle_rc_number) || verifyMutation.isPending || verificationStatus === "pending_review"}
            className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-[12px] font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <BadgeCheck className="h-3.5 w-3.5" />
            {verificationStatus === "pending_review" ? "Submitted for review" : "Submit Licence & RC for Review"}
          </button>
        </div>

        {otpOpen && !mobileVerified && (
          <div className="mt-3 space-y-2 rounded-2xl border border-slate-200 bg-slate-50/60 p-3">
            
            <p className="text-[11.5px] text-slate-500">
              We sent a 6-digit code to your phone. Enter it to verify.
            </p>
            <div className="flex gap-2">
              <Input
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter 6-digit OTP"
                className="h-10 max-w-[160px] rounded-xl border-slate-200 bg-white text-[13.5px] tracking-[0.3em] placeholder:tracking-normal focus-visible:ring-emerald-600/30"
              />
              <button
                type="button"
                onClick={() => (otpCode.length < 4 ? toast.error("Enter the OTP code.") : otpMutation.mutate(otpCode))}
                disabled={otpMutation.isPending}
                className="rounded-full bg-emerald-600 px-4 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-60"
              >
                {otpMutation.isPending ? "Verifying…" : "Confirm OTP"}
              </button>
            </div>
          </div>
        )}
      </section>

      <button
        type="submit"
        disabled={mutation.isPending}
        className="w-full rounded-2xl bg-emerald-600 py-3.5 font-heading text-[14px] font-semibold text-white transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-400"
      >
        {mutation.isPending ? "Saving…" : "Save profile"}
      </button>
    </form>
  );
}