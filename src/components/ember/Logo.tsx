import logo from "@/assets/ember-logo-medallion.png.asset.json";
import { cn } from "@/lib/utils";

export function Logo({ size = "md", className }: { size?: "sm" | "md" | "lg"; className?: string }) {
  const s = { sm: "h-8 text-2xl", md: "h-12 text-4xl", lg: "h-16 text-5xl" }[size];
  return (
    <div className={cn("flex items-center gap-2 font-semibold text-foreground", className)}>
      <img
        src={logo.url}
        alt=""
        className={cn(s.split(" ")[0], "w-auto rounded-full shadow-float")}
      />
      <span className={s.split(" ")[1]}>Ember</span>
    </div>
  );
}
