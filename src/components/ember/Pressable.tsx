import { motion, type HTMLMotionProps } from "motion/react";
import { forwardRef } from "react";
import { haptic } from "@/lib/platform";
import { spring, tap } from "@/lib/motion";

/** Every tappable control: springs down on press and gives a light haptic where supported. */
export const Pressable = forwardRef<HTMLButtonElement, HTMLMotionProps<"button"> & { haptics?: boolean }>(
  function Pressable({ onClick, haptics = true, type = "button", ...props }, ref) {
    return (
      <motion.button
        ref={ref}
        type={type}
        whileTap={props.disabled ? undefined : tap}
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
