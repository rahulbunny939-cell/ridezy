import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { deactivateAccount } from "@/lib/account-fns";

export default function DeactivateModal({ open, onClose, onDeactivated }) {
  const fn = useServerFn(deactivateAccount);
  const m = useMutation({
    mutationFn: () => fn({ data: {} }),
    onSuccess: () => {
      toast.success("Account deactivated. You can re-activate anytime by logging back in.");
      onDeactivated?.();
    },
    onError: () => toast.error("Could not deactivate the account. Try again."),
  });
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Deactivate account
          </DialogTitle>
        </DialogHeader>
        <p className="text-[12.5px] leading-relaxed text-slate-600">
          This hides your active rides from search and logs you out. Your saved profile, documents and
          badges are preserved. Log back in with the same email anytime to automatically restore
          everything.
        </p>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={m.isPending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={() => m.mutate()} disabled={m.isPending}>
            {m.isPending ? "Deactivating…" : "Deactivate & log out"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}