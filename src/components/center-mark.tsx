import { centerInitials } from "@/lib/initials";
import { cn } from "@/lib/utils";

export function CenterMark({
  name,
  src,
  className,
}: {
  name: string;
  src?: string | null;
  className?: string;
}) {
  if (src) {
    return <img src={src} alt="" className={cn("size-10 shrink-0 rounded-md bg-white object-contain", className)} />;
  }
  return (
    <span
      className={cn(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-semibold text-primary-foreground ring-2 ring-brand-accent",
        className,
      )}
      aria-hidden
    >
      {centerInitials(name)}
    </span>
  );
}

export function PrintBrand({ name, src }: { name: string; src?: string | null }) {
  if (!name) return null;
  return (
    <div className="mb-4 flex items-center gap-3">
      <CenterMark name={name} src={src} className="size-12 text-base" />
      <p className="text-lg font-semibold">{name}</p>
    </div>
  );
}
