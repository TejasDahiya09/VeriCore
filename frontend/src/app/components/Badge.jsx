function Badge({ variant = "default", children, className = "", ...props }) {
  const baseStyles = "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs";
  const variantStyles = {
    default: "bg-muted text-muted-foreground",
    success: "bg-success/20 text-success",
    warning: "bg-warning/20 text-warning",
    destructive: "bg-destructive/20 text-destructive",
    info: "bg-info/20 text-info"
  };
  return <span className={`${baseStyles} ${variantStyles[variant]} ${className}`} {...props}>
      {children}
    </span>;
}
export {
  Badge
};
