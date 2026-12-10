import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-lg text-xs font-medium transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#858B93] disabled:pointer-events-none disabled:opacity-40 select-none",
  {
    variants: {
      variant: {
        default:
          "bg-[#17191C] text-white border border-[#17191C] hover:bg-[#25292F] active:bg-black shadow-xs",
        charcoal:
          "bg-[#17191C] text-white border border-[#17191C] hover:bg-[#25292F] active:bg-black shadow-xs",
        outline:
          "border border-[#E5E7E9] bg-white text-[#34383D] hover:bg-[#F6F7F8] hover:border-[#D9DCE0] hover:text-[#17191C] shadow-xs",
        secondary:
          "bg-[#F6F7F8] text-[#34383D] border border-[#E5E7E9] hover:bg-[#EAECEF] hover:text-[#17191C]",
        ghost:
          "text-[#777E86] hover:bg-[#F6F7F8] hover:text-[#17191C]",
        destructive:
          "border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 hover:border-rose-300 shadow-xs",
        link:
          "text-[#17191C] dark:text-[#F1F2F3] underline-offset-4 hover:underline",
        pillOutlineWhite:
          "border border-[#E5E7E9] dark:border-[#30353A] bg-white dark:bg-[#1B1E21] text-[#34383D] dark:text-[#F1F2F3] hover:bg-[#F6F7F8] dark:hover:bg-[#25292F]",
        forest:
          "bg-[#17191C] dark:bg-[#F1F2F3] text-white dark:text-[#111315] border border-[#17191C] dark:border-[#F1F2F3] hover:bg-[#25292F] dark:hover:bg-[#E1E4E8]",
        soft:
          "bg-[#F6F7F8] dark:bg-[#212529] text-[#34383D] dark:text-[#E1E4E8] border border-[#E5E7E9] dark:border-[#30353A] hover:bg-[#EAECEF] dark:hover:bg-[#2A2F35]",
      },
      size: {
        default: "h-9 px-3.5 py-1.5",
        sm: "h-8 px-2.5 text-[11px]",
        lg: "h-10 px-5 text-sm font-medium",
        icon: "h-9 w-9",
        "icon-sm": "h-8 w-8",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }), loading && "cursor-wait opacity-70")}
        ref={ref}
        disabled={disabled || loading}
        suppressHydrationWarning
        {...props}
      >
        {loading ? (
          <span className="flex items-center justify-center gap-1.5">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#777E86]" />
            <span>{children}</span>
          </span>
        ) : (
          children
        )}
      </Comp>
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
