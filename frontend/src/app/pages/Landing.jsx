import { Link } from "react-router";
import {
  ArrowRight,
  Brain,
  CheckCircle,
  FileCheck,
  FileText,
  SearchCheck,
  Shield,
  Sparkles,
  TrendingUp,
  Upload
} from "lucide-react";
import { Button } from "../components/Button";
import { ThemeToggle } from "../components/ThemeToggle";
import { motion } from "motion/react";
const features = [
  {
    icon: Brain,
    title: "AI Claim Detection",
    desc: "Extract factual claims from PDFs, reports, and briefs without manual review."
  },
  {
    icon: SearchCheck,
    title: "Evidence Matching",
    desc: "Compare claims against internal knowledge, metadata, and external sources."
  },
  {
    icon: Shield,
    title: "Confidence Scoring",
    desc: "See verdicts, risk signals, and reasoning traces for every claim."
  },
  {
    icon: FileText,
    title: "Audit Reports",
    desc: "Export clean verification reports for teams, reviewers, and clients."
  },
  {
    icon: TrendingUp,
    title: "Verification Insights",
    desc: "Track document quality, risky patterns, and confidence trends over time."
  },
  {
    icon: Sparkles,
    title: "Fast Review Flow",
    desc: "Move from upload to actionable verification results in minutes."
  }
];
const proofPoints = ["Lightning fast", "Secure review", "Explainable AI"];
function FeatureCard({
  icon: Icon,
  title,
  desc,
  delay
}) {
  return <motion.div
    initial={{ opacity: 0, y: 22, scale: 0.98 }}
    whileInView={{ opacity: 1, y: 0, scale: 1 }}
    whileHover={{ y: -8, scale: 1.015 }}
    transition={{ duration: 0.34, delay, ease: "easeOut" }}
    viewport={{ once: true, amount: 0.25 }}
    className="group rounded-2xl border border-border bg-card p-6 shadow-sm will-change-transform hover:border-primary/50 hover:shadow-xl"
  >
      <motion.div
        className="mb-4 flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary"
        whileHover={{ rotate: 6, scale: 1.08 }}
        transition={{ duration: 0.2 }}
      >
        <Icon className="size-7" />
      </motion.div>
      <h3 className="mb-2 text-xl font-semibold text-foreground">
        {title}
      </h3>
      <p className="text-sm leading-relaxed text-muted-foreground">{desc}</p>
      <div className="mt-4 flex items-center gap-1 text-sm font-medium text-primary">
        <span>Learn more</span>
        <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" />
      </div>
    </motion.div>;
}
function Landing() {
  return <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-50 border-b border-border bg-background/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-12">
          <Link to="/" className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <FileCheck className="size-6" />
            </div>
            <span className="text-xl font-semibold text-foreground">VeriCore</span>
          </Link>
          <div className="flex items-center gap-2 sm:gap-4">
            <ThemeToggle />
            <Link to="/signin" className="hidden sm:block">
              <Button variant="secondary">Sign In</Button>
            </Link>
            <Link to="/signup">
              <Button variant="primary">Register</Button>
            </Link>
          </div>
        </div>
      </header>

      <section className="mx-auto flex max-w-7xl flex-col items-center gap-10 px-4 py-14 sm:px-6 sm:py-16 lg:flex-row lg:gap-16 lg:px-12 lg:py-24">
        <motion.div
    initial={{ opacity: 0, y: 22 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.45, ease: "easeOut" }}
    className="w-full flex-1"
  >
          <span className="mb-6 inline-flex rounded-full border border-border bg-secondary px-3 py-1.5 text-sm font-medium text-primary">
            AI Powered Verification Platform
          </span>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight text-foreground sm:text-5xl lg:text-6xl">
            Verify documents with confidence, evidence, and speed
          </h1>
          <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            VeriCore turns uploaded documents into claim-level verdicts, confidence scores,
            evidence trails, and export-ready reports for teams that need trustworthy content.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-4">
            <Link to="/signin">
              <Button variant="primary" size="lg" className="w-full sm:w-auto">
                <Upload className="size-5" />
                Upload Document
                <ArrowRight className="size-5" />
              </Button>
            </Link>
            <Link to="/signin">
              <Button variant="secondary" size="lg" className="w-full sm:w-auto">
                Sign In
              </Button>
            </Link>
          </div>
          <div className="mt-8 flex flex-wrap gap-5 text-sm font-medium text-muted-foreground">
            {proofPoints.map((point) => <div key={point} className="flex items-center gap-2">
                <CheckCircle className="size-4 text-primary" />
                <span>{point}</span>
              </div>)}
          </div>
        </motion.div>

        <motion.div
    initial={{ opacity: 0, scale: 0.96 }}
    animate={{ opacity: 1, scale: 1 }}
    transition={{ duration: 0.45, delay: 0.08, ease: "easeOut" }}
    className="flex w-full flex-1 justify-center"
  >
          <div className="relative w-full max-w-md">
            <motion.div
              className="relative h-[420px] overflow-hidden rounded-3xl border border-border bg-card shadow-xl will-change-transform"
              whileHover={{ y: -6, scale: 1.01 }}
              transition={{ duration: 0.24 }}
            >
              <div className="absolute inset-0 bg-secondary/45" />
              <div className="relative flex h-full items-center justify-center p-6">
                <motion.div
                  className="relative flex size-72 items-center justify-center rounded-full bg-background shadow-lg"
                  animate={{ y: [0, -8, 0] }}
                  transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
                >
                  <div className="absolute inset-8 rounded-full bg-secondary" />
                  <div className="relative flex size-44 items-center justify-center rounded-3xl bg-primary text-primary-foreground shadow-lg">
                    <FileCheck className="size-24" />
                  </div>
                  <motion.div
                    className="absolute -right-4 top-16 rounded-2xl border border-border bg-card px-4 py-3 shadow-md"
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.35, delay: 0.35 }}
                  >
                    <p className="text-xs font-medium text-muted-foreground">Confidence</p>
                    <p className="text-2xl font-semibold text-foreground">94%</p>
                  </motion.div>
                  <motion.div
                    className="absolute -left-6 bottom-14 rounded-2xl border border-border bg-card px-4 py-3 shadow-md"
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.35, delay: 0.45 }}
                  >
                    <p className="text-xs font-medium text-muted-foreground">Claims</p>
                    <p className="text-2xl font-semibold text-foreground">23</p>
                  </motion.div>
                </motion.div>
              </div>
            </motion.div>
          </div>
        </motion.div>
      </section>

      <section className="mx-auto max-w-7xl border-y border-border bg-secondary/35 px-4 py-14 sm:px-6 sm:py-16 lg:px-12 lg:py-20">
        <div className="mb-12 text-center">
          <h2 className="mb-3 text-3xl font-semibold text-foreground">Powerful Verification Features</h2>
          <p className="text-muted-foreground">Everything you need to check claims, trace evidence, and ship trusted reports.</p>
        </div>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          {features.map((feature, index) => <FeatureCard key={feature.title} {...feature} delay={index * 0.06} />)}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14 text-center sm:px-6 sm:py-16 lg:px-12">
        <motion.div
          className="rounded-2xl bg-primary p-8 shadow-lg sm:p-12"
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          whileHover={{ y: -4 }}
          transition={{ duration: 0.32 }}
          viewport={{ once: true, amount: 0.35 }}
        >
          <h2 className="mb-3 text-3xl font-semibold text-white sm:text-4xl">
            Ready to verify your next document?
          </h2>
          <p className="mb-8 text-primary-foreground/80">
            Upload a PDF and get structured verdicts, evidence, and a professional report.
          </p>
          <Link to="/signin">
            <Button variant="secondary" size="lg" className="bg-primary-foreground text-primary hover:bg-primary-foreground/90">
              Start Verification
            </Button>
          </Link>
        </motion.div>
      </section>

      <footer className="border-t border-border bg-background px-4 py-10 text-center sm:px-6">
        <div className="mb-3 flex justify-center">
          <div className="flex items-center gap-2 text-2xl font-semibold text-foreground">
            <FileCheck className="size-6 text-primary" />
            VeriCore
          </div>
        </div>
        <p className="text-sm font-medium text-muted-foreground">AI powered document verification platform</p>
        <p className="mt-2 text-xs text-muted-foreground">Copyright 2026 VeriCore. All rights reserved.</p>
      </footer>
    </div>;
}
export {
  Landing
};
