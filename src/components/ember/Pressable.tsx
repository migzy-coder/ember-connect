import { motion, type HTMLMotionProps } from "motion/react";
import { forwardRef } from "react";
import { haptic } from "@/lib/platform";
import { spring, tap } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Every tappable control: springs down on press and gives a light haptic where supported. */
export const Pressable = forwardRef<HTMLButtonElement, HTMLMotionProps<"button"> & { haptics?: boolean }>(
  function Pressable({ onClick, haptics = true, type = "button", className, ...props }, ref) {
    return (
      <motion.button
        ref={ref}
        type={type}
        className={cn("min-h-11", className)}
        whileTap={props.disabled ? {} : tap}
        transition={spring.snappy}
        onClick={(e) => {
          if (haptics) haptic();
          onClick?.(e);
        }}
        {...props}
      />
    );
  },
);
