import { Outlet, Link, useLocation, useNavigate } from "react-router";
import {
  LayoutDashboard,
  BarChart3,
  Upload,
  History,
  Settings,
  FileCheck,
  Menu,
  X,
  LogOut
} from "lucide-react";
import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ThemeToggle } from "./ThemeToggle";
import { supabase } from "../../lib/supabaseClient";
const navItems = [
  { path: "/app", label: "Dashboard", icon: LayoutDashboard },
  { path: "/app/upload", label: "Upload", icon: Upload },
  { path: "/app/history", label: "History", icon: History },
  { path: "/app/analytics", label: "Analytics", icon: BarChart3 },
  { path: "/app/settings", label: "Settings", icon: Settings }
];
function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const handleSignOut = async (event) => {
    event.preventDefault();
    await supabase.auth.signOut();
    localStorage.removeItem("vericore_auth");
    navigate("/signin", { replace: true });
  };
  return <div className="flex min-h-screen bg-background">
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:flex lg:w-64 lg:flex-col border-r border-sidebar-border bg-sidebar dark:bg-sidebar px-4 py-6 shadow-sm">
        <div className="mb-10 flex items-center gap-3 px-2">
          <Link to="/" className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md">
              <FileCheck className="size-6" />
            </div>
            <span className="truncate text-xl font-semibold text-sidebar-foreground">VeriCore</span>
          </Link>
        </div>

        <nav className="flex-1 space-y-2 overflow-y-auto">
          {navItems.map((item) => {
    const Icon = item.icon;
    const isActive = location.pathname === item.path;
    return <Link
      key={item.path}
      to={item.path}
      className={`relative flex min-h-11 items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-all duration-200 ${isActive ? "bg-sidebar-accent text-sidebar-accent-foreground dark:bg-sidebar-accent dark:text-sidebar-accent-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground dark:text-sidebar-foreground/70 dark:hover:bg-sidebar-accent dark:hover:text-sidebar-accent-foreground"}`}
    >
                {isActive && <span className="absolute left-0 top-0 h-full w-1 rounded-r bg-sidebar-primary" />}
                <Icon className="size-5 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>;
  })}
        </nav>

        <div className="mt-auto space-y-2">
          <div className="flex min-h-11 items-center justify-between rounded-lg px-4 py-2">
            <span className="text-sm font-medium text-muted-foreground">Theme</span>
            <ThemeToggle />
          </div>
          <Link
    to="/"
    onClick={handleSignOut}
    className="flex min-h-11 items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-destructive transition-all hover:bg-destructive/10 dark:hover:bg-destructive/10"
  >
            <LogOut className="size-5" />
            <span>Sign Out</span>
          </Link>
        </div>
      </aside>

      <div className="fixed left-0 right-0 top-0 z-50 flex items-center justify-between border-b border-sidebar-border bg-sidebar dark:bg-sidebar px-4 py-3 lg:hidden">
        <button
    onClick={() => setMobileMenuOpen(true)}
    className="rounded-lg p-2 transition-all hover:bg-sidebar-accent dark:hover:bg-sidebar-accent"
    aria-label="Open menu"
  >
          <Menu className="size-6" />
        </button>
        <Link to="/" className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <FileCheck className="size-5" />
          </div>
          <span className="text-lg font-semibold text-sidebar-foreground">VeriCore</span>
        </Link>
        <ThemeToggle />
      </div>

      <AnimatePresence>
        {mobileMenuOpen && <>
            <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    exit={{ opacity: 0 }}
    className="fixed inset-0 z-50 bg-black/40 lg:hidden"
    onClick={() => setMobileMenuOpen(false)}
  />
            <motion.aside
    initial={{ x: "-100%" }}
    animate={{ x: 0 }}
    exit={{ x: "-100%" }}
    transition={{ duration: 0.22 }}
    className="fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-sidebar-border bg-sidebar dark:bg-sidebar px-4 py-5 shadow-xl lg:hidden"
  >
              <button
    onClick={() => setMobileMenuOpen(false)}
    className="absolute right-4 top-4 rounded-lg p-2 hover:bg-sidebar-accent dark:hover:bg-sidebar-accent"
    aria-label="Close menu"
  >
                <X className="size-5" />
              </button>
              <div className="mb-10 flex items-center gap-3 px-2">
                <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <FileCheck className="size-6" />
                </div>
                <span className="text-xl font-semibold">VeriCore</span>
              </div>
              <nav className="space-y-2">
                {navItems.map((item) => {
    const Icon = item.icon;
    const isActive = location.pathname === item.path;
    return <Link
      key={item.path}
      to={item.path}
      onClick={() => setMobileMenuOpen(false)}
      className={`relative flex min-h-11 items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-all ${isActive ? "bg-sidebar-accent text-sidebar-accent-foreground dark:bg-sidebar-accent dark:text-sidebar-accent-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent dark:text-sidebar-foreground/70 dark:hover:bg-sidebar-accent"}`}
    >
                      {isActive && <span className="absolute left-0 top-0 h-full w-1 rounded-r bg-sidebar-primary" />}
                      <Icon className="size-5" />
                      <span>{item.label}</span>
                    </Link>;
  })}
              </nav>
            </motion.aside>
          </>}
      </AnimatePresence>

      <main className="min-h-screen flex-1 pt-16 lg:ml-64 lg:pt-0">
        <Outlet />
      </main>
    </div>;
}
export {
  AppLayout
};
