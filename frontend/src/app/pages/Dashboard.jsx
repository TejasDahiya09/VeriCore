import { useEffect, useState } from "react";
import { Link } from "react-router";
import { FileCheck, Upload, TrendingUp, Clock, Shield, AlertTriangle, HeartPulse, ClipboardCheck } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { motion } from "motion/react";
import { Button } from "../components/Button";
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from "../components/Card";
import { StatCard } from "../components/StatCard";
import { Badge } from "../components/Badge";
import { backendFetch } from "../../lib/backendClient";

function clampPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(100, Math.round(number)));
}

function healthGrade(score) {
  if (score >= 90) return { label: "Excellent", variant: "success" };
  if (score >= 75) return { label: "Good", variant: "info" };
  if (score >= 60) return { label: "Needs Review", variant: "warning" };
  return { label: "High Risk", variant: "destructive" };
}

function documentConfidence(document) {
  if (Number.isFinite(document?.avg_confidence)) {
    return Math.round(document.avg_confidence);
  }

  const total = Number(document?.total_claims) || 0;
  if (!total) return null;
  return Math.round(((Number(document.safe_count) || 0) / total) * 100);
}

function buildVerificationTrend(documents) {
  const days = [];
  const now = new Date();

  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date(now);
    day.setDate(now.getDate() - offset);
    const key = day.toISOString().slice(0, 10);
    days.push({
      key,
      date: day.toLocaleDateString(undefined, { weekday: "short" }),
      verified: 0,
      risky: 0,
    });
  }

  documents.forEach((document) => {
    if (!document.created_at) return;
    const key = new Date(document.created_at).toISOString().slice(0, 10);
    const bucket = days.find((day) => day.key === key);
    if (!bucket) return;
    bucket.verified += Number(document.safe_count) || 0;
    bucket.risky += Number(document.risky_count) || 0;
  });

  return days;
}

function Dashboard() {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    backendFetch("/api/dashboard")
      .then((data) => {
        if (active) setDashboard(data);
      })
      .catch((fetchError) => {
        if (active) setError(fetchError.message || "Failed to load dashboard");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const documents = dashboard?.documents || [];
  const summary = dashboard?.summary || {
    total_documents: 0,
    total_claims: 0,
    risky_count: 0,
    avg_confidence: 0,
  };
  const analytics = dashboard?.analytics || {};
  const recentDocuments = documents.slice(0, 5);
  const avgConfidence = clampPercent(summary.avg_confidence);
  const portfolioHealth = clampPercent(analytics.average_health_score ?? summary.avg_health_score);
  const clauseCoverage = clampPercent(analytics.average_clause_coverage ?? summary.avg_completeness);
  const healthStatus = healthGrade(portfolioHealth);
  const verificationTrend = buildVerificationTrend(documents);

  return (
    <div className="min-h-screen bg-background p-4 text-foreground md:p-8">
      <div className="mx-auto max-w-7xl space-y-7">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="mb-2 text-3xl font-semibold tracking-tight text-foreground">Dashboard</h1>
            <p className="text-muted-foreground">Executive overview of your contract verification portfolio.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/app/analytics">
              <Button variant="secondary">View Analytics</Button>
            </Link>
            <Link to="/app/upload">
              <Button variant="primary" className="gap-2">
                <Upload className="size-5" />
                Upload Document
              </Button>
            </Link>
          </div>
        </div>

        {error && <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Documents"
            value={loading ? "..." : String(summary.total_documents || 0)}
            icon={<FileCheck className="size-5" />}
            delay={0}
          />
          <StatCard
            title="Claims Verified"
            value={loading ? "..." : String(summary.total_claims || 0)}
            icon={<Shield className="size-5" />}
            delay={0.08}
          />
          <StatCard
            title="Average Confidence"
            value={loading ? "..." : `${avgConfidence}%`}
            icon={<TrendingUp className="size-5" />}
            delay={0.16}
          />
          <StatCard
            title="Risky Claims"
            value={loading ? "..." : String(summary.risky_count || 0)}
            icon={<AlertTriangle className="size-5" />}
            delay={0.24}
          />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.2 }}
        >
          <Card className="shadow-md">
            <CardHeader className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <CardTitle>Portfolio Health Summary</CardTitle>
                <CardDescription>One-glance view of contract quality and recurring issues.</CardDescription>
              </div>
              <Badge variant={healthStatus.variant}>{healthStatus.label}</Badge>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-4">
                <div className="rounded-xl border border-border bg-secondary/40 p-4">
                  <div className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
                    <HeartPulse className="size-4 text-primary" />
                    Portfolio Health
                  </div>
                  <div className="text-3xl font-semibold">{loading ? "..." : `${portfolioHealth}/100`}</div>
                </div>
                <div className="rounded-xl border border-border bg-secondary/40 p-4">
                  <div className="mb-2 flex items-center gap-2 text-sm text-muted-foreground">
                    <ClipboardCheck className="size-4 text-success" />
                    Clause Coverage
                  </div>
                  <div className="text-3xl font-semibold">{loading ? "..." : `${clauseCoverage}%`}</div>
                </div>
                <div className="rounded-xl border border-border bg-secondary/40 p-4">
                  <div className="mb-2 text-sm text-muted-foreground">Most Common Risk</div>
                  <div className="text-lg font-semibold">{loading ? "..." : analytics.most_common_risk?.name || "None"}</div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {analytics.most_common_risk?.count ? `${analytics.most_common_risk.count} occurrence${analytics.most_common_risk.count === 1 ? "" : "s"}` : "No recurring risk yet."}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-secondary/40 p-4">
                  <div className="mb-2 text-sm text-muted-foreground">Most Missing Clause</div>
                  <div className="text-lg font-semibold">{loading ? "..." : analytics.most_missing_clause?.name || "None"}</div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {analytics.most_missing_clause?.count ? `${analytics.most_missing_clause.count} document${analytics.most_missing_clause.count === 1 ? "" : "s"} affected` : "No repeated gap yet."}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.25 }}
            className="xl:col-span-2"
          >
            <Card className="shadow-md">
              <CardHeader>
                <CardTitle>Verification Trend</CardTitle>
                <CardDescription>Daily verification activity over the past week.</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={verificationTrend}>
                    <defs>
                      <linearGradient id="dashboardVerified" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#43a047" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#43a047" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="dashboardRisky" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#d90445" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#d90445" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#d7dee8" />
                    <XAxis dataKey="date" stroke="#667085" tick={{ fontSize: 12 }} />
                    <YAxis stroke="#667085" tick={{ fontSize: 12 }} width={36} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#111827",
                        border: "1px solid #243041",
                        borderRadius: "0.5rem",
                      }}
                    />
                    <Area type="monotone" dataKey="verified" stroke="#43a047" strokeWidth={2} fill="url(#dashboardVerified)" isAnimationActive={false} />
                    <Area type="monotone" dataKey="risky" stroke="#d90445" strokeWidth={2} fill="url(#dashboardRisky)" isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.3 }}
          >
            <Card className="h-full shadow-md">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Recent Activity</CardTitle>
                  <CardDescription>Latest document reviews.</CardDescription>
                </div>
                <Link to="/app/history">
                  <Button variant="ghost" size="sm">View All</Button>
                </Link>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {recentDocuments.length ? recentDocuments.map((item) => (
                    <Link
                      key={item.id}
                      to={`/app/results/${item.id}`}
                      className="block rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h4 className="truncate font-medium">{item.file_name}</h4>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                            <span>{item.total_claims || 0} claims</span>
                            <span>|</span>
                            <span className="flex items-center gap-1">
                              <Clock className="size-3" />
                              {item.created_at ? new Date(item.created_at).toLocaleDateString() : "Recently"}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-semibold">{documentConfidence(item) ?? 0}%</div>
                          <Badge
                            className="mt-2"
                            variant={(item.risky_count || 0) > 0 ? "destructive" : (item.uncertain_count || 0) > 0 ? "warning" : "success"}
                          >
                            {(item.risky_count || 0) > 0 ? "Needs Review" : (item.uncertain_count || 0) > 0 ? "Uncertain" : "Verified"}
                          </Badge>
                        </div>
                      </div>
                    </Link>
                  )) : (
                    <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                      Upload a contract to see recent activity.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

export {
  Dashboard
};
