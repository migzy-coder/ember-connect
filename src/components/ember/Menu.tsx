import { Link } from "@tanstack/react-router";
import { Menu as MenuIcon, X } from "lucide-react";
import { useState } from "react";

const items = [
  { to: "/home", label: "Home" },
  { to: "/capture", label: "New capture" },
  { to: "/notes", label: "My Notes" },
  { to: "/categories", label: "My Categories" },
  { to: "/connect", label: "Connect to PC" },
] as const;

export function AppMenu() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button aria-label="Open menu" onClick={() => setOpen(true)} className="p-1 text-foreground">
        <MenuIcon className="size-8" strokeWidth={2.5} />
      </button>
      {open && (
        <div className="fixed inset-0 z-50 bg-background/95 backdrop-blur-sm">
          <div className="mx-auto flex h-full max-w-md flex-col px-6 pt-[max(2rem,env(safe-area-inset-top))]">
            <button aria-label="Close menu" onClick={() => setOpen(false)} className="ml-auto p-1 text-foreground">
              <X className="size-8" />
            </button>
            <nav className="mt-10 flex flex-col gap-2">
              {items.map((i) => (
                <Link
                  key={i.to}
                  to={i.to}
                  onClick={() => setOpen(false)}
                  className="rounded-2xl px-4 py-4 text-2xl font-semibold text-foreground transition-colors hover:bg-card"
                >
                  {i.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
