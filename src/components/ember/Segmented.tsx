import { motion } from "motion/react";
import { useId } from "react";
import { haptic } from "@/lib/platform";
import { spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** iOS-style segmented control with a sliding selection pill. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
  label,
}: {
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
  className?: string;
  label: string;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex rounded-xl bg-muted p-0.5", className)}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => {
              if (!on) haptic();
              onChange(o.id);
            }}
            className={cn(
              "relative flex-1 rounded-[10px] py-1.5 text-sm font-medium transition-colors",
              on ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {on && (
              <motion.span
                layoutId={`seg-${id}`}
                transition={spring.indicator}
                className="absolute inset-0 rounded-[10px] bg-elevated shadow-sm"
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
