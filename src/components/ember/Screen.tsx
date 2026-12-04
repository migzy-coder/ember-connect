import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Screen({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="min-h-dvh bg-background">
      <main
        className={cn(
          "mx-auto flex min-h-dvh w-full max-w-md flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]",
          className,
        )}
      >
        {children}
      </main>
    </div>
  );
}

export function BackHeader({ title, to = "/home" }: { title: string; to?: "/home" | "/notes" | "/categories" }) {
  return (
    <header className="mt-6 mb-8 flex items-center gap-2">
      <Link to={to} aria-label="Back" className="-ml-1 rounded-full p-1 text-foreground">
        <ArrowLeft className="size-6" />
      </Link>
      <h1 className="text-2xl font-bold text-foreground">{title}</h1>
    </header>
  );
}
