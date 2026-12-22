import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Password input with an inline show/hide eye toggle. Keeps the exact look of
 * the auth Input (with the leading icon passed via `leading`), so the pages
 * don't change visually.
 */
export function PasswordInput({ id, value, onChange, placeholder, autoComplete, disabled, leading, className }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      {leading}
      <Input
        id={id}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        disabled={disabled}
        className={cn("h-12", leading ? "pl-10" : "pl-4", "pr-10", className)}
        required
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        tabIndex={-1}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}