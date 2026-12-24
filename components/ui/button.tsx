import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { twMerge } from "tailwind-merge";
import type { ComponentProps } from "react";
const variants = cva(
  "inline-flex items-center justify-center gap-2 rounded-full font-medium text-sm transition-colors disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-forest text-white hover:bg-[#345648] px-5 h-11",
        outline: "border border-black/25 hover:bg-white/50 h-11 w-11",
        ghost: "hover:bg-black/5 w-10 h-10",
      },
    },
    defaultVariants: { variant: "default" },
  },
);
export function Button({
  asChild,
  variant,
  className,
  ...props
}: ComponentProps<"button"> & {
  asChild?: boolean;
  variant?: "default" | "outline" | "ghost";
}) {
  const Component = asChild ? Slot : "button";
  return (
    <Component
      className={twMerge(variants({ variant }), className)}
      {...props}
    />
  );
}
