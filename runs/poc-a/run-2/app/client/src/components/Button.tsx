import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";

const variants: Record<Variant, string> = {
  primary: "bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm disabled:hover:bg-indigo-600",
  secondary:
    "bg-white text-slate-800 border border-slate-300 hover:bg-slate-50 shadow-sm disabled:hover:bg-white",
  danger: "bg-rose-600 text-white hover:bg-rose-700 shadow-sm disabled:hover:bg-rose-600",
  ghost: "bg-transparent text-slate-700 hover:bg-slate-100",
};

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <svg
      className={`h-4 w-4 animate-spin ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({
  variant = "primary",
  loading = false,
  icon,
  disabled,
  className = "",
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]} ${className}`}
      {...rest}
    >
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  tone?: "default" | "danger";
  children: ReactNode;
}

/** Square icon-only button; `label` becomes the accessible name. */
export function IconButton({ label, tone = "default", className = "", children, type = "button", ...rest }: IconButtonProps) {
  const toneClass =
    tone === "danger"
      ? "text-slate-600 hover:bg-rose-50 hover:text-rose-700"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900";
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors disabled:opacity-50 ${toneClass} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
