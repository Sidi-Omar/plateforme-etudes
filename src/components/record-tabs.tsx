import Link from "next/link";

export function RecordTabs({
  tabs,
  current,
}: {
  tabs: { id: string; href: string; label: string }[];
  current: string;
}) {
  return (
    <nav className="mb-4 flex max-w-full snap-x gap-2 overflow-x-auto pb-1" aria-label="tabs">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          aria-current={tab.id === current ? "page" : undefined}
          className={`min-h-11 shrink-0 snap-start rounded-full border px-3 py-2 text-sm ${
            tab.id === current ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
