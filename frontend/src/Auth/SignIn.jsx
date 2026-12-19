import { Link, useNavigate } from "react-router";
import { FileCheck, Mail, Lock, ArrowLeft } from "lucide-react";
import { Button } from "../app/components/Button";
import { Input } from "../app/components/Input";
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from "../app/components/Card";
import { ThemeToggle } from "../app/components/ThemeToggle";
import { useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { motion } from "motion/react";

function SignIn() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState({ type: "", text: "" });
  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: "", text: "" });
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setLoading(false);
      const isEmailUnconfirmed = /email not confirmed/i.test(error.message || "");
      setMessage({
        type: "error",
        text: isEmailUnconfirmed
          ? "Your account is almost ready. Please confirm the email Supabase sent you, then sign in again."
          : error.message || "Sign in failed",
      });
      return;
    }

    setLoading(false);
    navigate("/app");
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 text-foreground">
      <div className="absolute inset-0 bg-secondary/30" />
      <div className="absolute top-4 right-4 z-10">
        <ThemeToggle />
      </div>

      <div className="absolute top-4 left-4 z-10">
        <Link to="/" className="inline-flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-accent transition-all text-sm">
          <ArrowLeft className="size-4" />
          <span className="font-medium">Back</span>
        </Link>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md relative"
      >
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center gap-2 mb-6">
            <div className="flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-md">
              <FileCheck className="size-7" />
            </div>
            <span className="font-semibold text-2xl">VeriCore</span>
          </Link>
        </div>

        <Card className="shadow-xl">
          <CardHeader className="text-center">
            <CardTitle>Welcome Back</CardTitle>
            <CardDescription>Sign in to your VeriCore account</CardDescription>
          </CardHeader>
          <CardContent>
            {message.text ? (
              <div
                className={`mb-4 rounded-lg border px-3 py-2 text-sm ${
                  message.type === "error"
                    ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
                    : "border-emerald-200 bg-emerald-50 text-emerald-700"
                }`}
              >
                {message.text}
              </div>
            ) : null}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="email" className="block text-sm mb-2">
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label htmlFor="password" className="block text-sm">
                    Password
                  </label>
                  <a href="#" className="text-sm text-primary hover:underline">
                    Forgot?
                  </a>
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-10"
                    required
                  />
                </div>
              </div>

              <Button type="submit" variant="primary" className="w-full" disabled={loading}>
                {loading ? "Signing in..." : "Sign In"}
              </Button>
            </form>

            <div className="mt-6 text-center text-sm">
              <span className="text-muted-foreground">Don't have an account? </span>
              <Link to="/signup" className="text-primary hover:underline">
                Register
              </Link>
            </div>
          </CardContent>
        </Card>

        <p className="text-center text-sm text-muted-foreground mt-6">
          By continuing, you agree to VeriCore's{' '}
          <a href="#" className="text-primary hover:underline">
            Terms of Service
          </a>{' '}
          and{' '}
          <a href="#" className="text-primary hover:underline">
            Privacy Policy
          </a>
          .
        </p>
      </motion.div>
    </div>
  );
}

export { SignIn };
