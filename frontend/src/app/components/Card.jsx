function Card({ children, glass = false, className = "", ...props }) {
  const baseStyles = "rounded-2xl border shadow-sm transition-[border-color,box-shadow,transform] duration-200";
  const glassStyles = glass ? "bg-[var(--glass-bg)] border-[var(--glass-border)]" : "bg-card text-card-foreground border-border";
  return <div className={`${baseStyles} ${glassStyles} ${className}`} {...props}>
      {children}
    </div>;
}
function CardHeader({ children, className = "", ...props }) {
  return <div className={`p-6 ${className}`} {...props}>
      {children}
    </div>;
}
function CardContent({ children, className = "", ...props }) {
  return <div className={`p-6 pt-0 ${className}`} {...props}>
      {children}
    </div>;
}
function CardTitle({ children, className = "", ...props }) {
  return <h3 className={`${className}`} {...props}>
      {children}
    </h3>;
}
function CardDescription({ children, className = "", ...props }) {
  return <p className={`text-muted-foreground mt-1 ${className}`} {...props}>
      {children}
    </p>;
}
export {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
};
