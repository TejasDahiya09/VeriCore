import { forwardRef } from "react";
const Input = forwardRef(
  ({ className = "", ...props }, ref) => {
    return <input
      ref={ref}
      className={`w-full px-4 py-2 bg-input-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all ${className}`}
      {...props}
    />;
  }
);
Input.displayName = "Input";
export {
  Input
};
