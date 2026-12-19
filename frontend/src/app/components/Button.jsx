function Button({
  variant = "primary",
  size = "md",
  className = "",
  children,
  ...props
}) {
  const baseStyles = "inline-flex items-center justify-center gap-2 rounded-lg font-medium shadow-sm transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed";
  const variantStyles = {
    primary: "bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-md",
    secondary: "border-2 border-border bg-secondary text-secondary-foreground hover:border-primary/30 hover:bg-accent",
    destructive: "bg-destructive text-destructive-foreground hover:opacity-90",
    ghost: "text-foreground shadow-none hover:bg-accent"
  };
  const sizeStyles = {
    sm: "px-3 py-1.5 text-sm",
    md: "px-4 py-2",
    lg: "px-6 py-3"
  };
  return <button
    className={`${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
    {...props}
  >
      {children}
    </button>;
}
export {
  Button
};
