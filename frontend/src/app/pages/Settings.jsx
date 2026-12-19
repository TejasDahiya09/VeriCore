import { useState } from "react";
import { useNavigate } from "react-router";
import { LogOut, Moon, ShieldCheck, User } from "lucide-react";
import { motion } from "motion/react";
import { Button } from "../components/Button";
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from "../components/Card";
import { ThemeToggle } from "../components/ThemeToggle";
import { supabase } from "../../lib/supabaseClient";

function Settings() {
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");

  const handleSignOut = async () => {
    setSigningOut(true);
    setError("");

    try {
      await supabase.auth.signOut();
      localStorage.removeItem("vericore_auth");
      navigate("/signin", { replace: true });
    } catch (signOutError) {
      setError(signOutError.message || "Failed to sign out");
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-background p-4 text-foreground md:p-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div>
          <h1 className="mb-2 text-3xl font-semibold tracking-tight">Settings</h1>
          <p className="text-muted-foreground">Manage local preferences and your current VeriCore session.</p>
        </div>

        {error && <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>}

        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Moon className="size-5 text-primary" />
                <CardTitle>Appearance</CardTitle>
              </div>
              <CardDescription>Switch between light and dark mode.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between rounded-xl border border-border p-4">
                <div>
                  <p className="font-medium">Theme</p>
                  <p className="text-sm text-muted-foreground">This setting is saved in your browser.</p>
                </div>
                <ThemeToggle />
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.08 }}>
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <User className="size-5 text-primary" />
                <CardTitle>Account</CardTitle>
              </div>
              <CardDescription>Authentication is handled securely through Supabase.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl border border-border bg-secondary/30 p-4">
                <div className="mb-2 flex items-center gap-2">
                  <ShieldCheck className="size-4 text-success" />
                  <p className="font-medium">Protected Workspace</p>
                </div>
                <p className="text-sm text-muted-foreground">
                  Documents, claims, reports, and contract chat are scoped to your authenticated session.
                </p>
              </div>

              <div className="flex flex-col gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">Sign Out</p>
                  <p className="text-sm text-muted-foreground">End this browser session and return to sign in.</p>
                </div>
                <Button variant="destructive" className="gap-2" onClick={handleSignOut} disabled={signingOut}>
                  <LogOut className="size-5" />
                  {signingOut ? "Signing Out..." : "Sign Out"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}

export {
  Settings
};
