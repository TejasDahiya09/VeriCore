import { useEffect, useState } from "react";
import { AlertTriangle, BarChart3, ClipboardCheck, HeartPulse, Scale, Shield, Target, TrendingUp } from "lucide-react";
import { motion } from "motion/react";
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from "../components/Card";
import { StatCard } from "../components/StatCard";
import { Badge } from "../components/Badge";
import { backendFetch } from "../../lib/backendClient";

function clampPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.max(0, Math.min(100, Math.round(number)));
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

function buildConfidenceDistribution(documents) {
  const buckets = [
    { range: "90-100%", count: 0 },
    { range: "80-90%", count: 0 },
    { range: "70-80%", count: 0 },
    { range: "60-70%", count: 0 },
    { range: "<60%", count: 0 },
  ];

  documents.forEach((document) => {
    const confidence = documentConfidence(document);
    if (confidence === null) return;
    if (confidence >= 90) buckets[0].count += 1;
    else if (confidence >= 80) buckets[1].count += 1;
    else if (confidence >= 70) buckets[2].count += 1;
    else if (confidence >= 60) buckets[3].count += 1;
    else buckets[4].count += 1;
  });

  return buckets;
}

function ProgressBar({ value, color = "#4b5dde" }) {
  return (
    <div className="h-3 overflow-hidden rounded-full bg-secondary">
      <div
        className="h-full rounded-full transition-[width] duration-500"
        style={{ width: `${Math.max(4, clampPercent(value))}%`, backgroundColor: color }}
      />
    </div>
  );
}

function SectionHeader({ icon, title, description }) {
  const Icon = icon;
  return (
    <div className="mb-4 flex items-start gap-3">
      <div className="rounded-xl bg-primary/10 p-2 text-primary">
        <Icon className="size-5" />
      </div>
      <div>
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

function Analytics() {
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
        if (active) setError(fetchError.message || "Failed to load analytics");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const documents = dashboard?.documents || [];
  const summary = dashboard?.summary || {};
  const analytics = dashboard?.analytics || {};
  const averageHealth = clampPercent(analytics.average_health_score ?? summary.avg_health_score);
  const averageCoverage = clampPercent(analytics.average_clause_coverage ?? summary.avg_completeness);
  const averageConfidence = clampPercent(summary.avg_confidence);
  const totalClaims = summary.total_claims || 0;
  const riskDistribution = analytics.risk_distribution || { critical: 0, high: 0, medium: 0, low: 0 };
  const riskDistributionData = [
    { name: "Critical", value: riskDistribution.critical || 0, color: "#7f1d1d" },
    { name: "High", value: riskDistribution.high || 0, color: "#d90445" },
    { name: "Medium", value: riskDistribution.medium || 0, color: "#d99800" },
    { name: "Low", value: riskDistribution.low || 0, color: "#43a047" },
  ];
  const totalRiskCount = riskDistributionData.reduce((sum, item) => sum + item.value, 0);
  const hasRiskDistribution = totalRiskCount > 0;
  const healthBreakdown = analytics.health_breakdown || {};
  const healthBreakdownData = [
    { name: "Legal Compliance", color: "#4b5dde", ...(healthBreakdown.legal_compliance || { weighted: 0, max: 40 }) },
    { name: "Completeness", color: "#43a047", ...(healthBreakdown.completeness || { weighted: 0, max: 30 }) },
    { name: "Risk", color: "#d99800", ...(healthBreakdown.risk || { weighted: 0, max: 20 }) },
    { name: "Contradiction", color: "#8b5cf6", ...(healthBreakdown.contradiction || { weighted: 0, max: 10 }) },
  ];
  const verdictData = [
    { name: "Legally Supported", value: summary.safe_count || 0, color: "#43a047" },
    { name: "Requires Review", value: summary.uncertain_count || 0, color: "#d99800" },
    { name: "Potential Issue", value: summary.risky_count || 0, color: "#d90445" },
  ];
  const hasVerdictData = verdictData.some((item) => item.value > 0);
  const confidenceDistribution = buildConfidenceDistribution(documents);
  const verificationTrend = buildVerificationTrend(documents);
  const clauseGap = Math.max(0, 100 - averageCoverage);

  return (
    <div className="min-h-screen bg-background p-4 text-foreground md:p-8">
      <div className="mx-auto max-w-7xl space-y-8">
        <div>
          <h1 className="mb-2 text-3xl font-semibold tracking-tight">Analytics</h1>
          <p className="text-muted-foreground">Detailed legal, risk, quality, and verification analytics for VeriCore.</p>
        </div>

        {error && <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>}

        <section>
          <SectionHeader
            icon={BarChart3}
            title="Portfolio Analytics"
            description="Portfolio-level health, coverage, confidence, and total review volume."
          />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            <StatCard title="Average Health Score" value={loading ? "..." : `${averageHealth}/100`} icon={<HeartPulse className="size-5" />} delay={0} />
            <StatCard title="Average Clause Coverage" value={loading ? "..." : `${averageCoverage}%`} icon={<ClipboardCheck className="size-5" />} delay={0.08} />
            <StatCard title="Average Confidence" value={loading ? "..." : `${averageConfidence}%`} icon={<TrendingUp className="size-5" />} delay={0.16} />
            <StatCard title="Total Claims" value={loading ? "..." : String(totalClaims)} icon={<Shield className="size-5" />} delay={0.24} />
          </div>
        </section>

        <section>
          <SectionHeader
            icon={AlertTriangle}
            title="Risk Analytics"
            description="Severity distribution and the most repeated risk across analyzed clauses."
          />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
              <Card className="shadow-md">
                <CardHeader>
                  <CardTitle>Risk Distribution</CardTitle>
                  <CardDescription>Clause-level risks by severity.</CardDescription>
                </CardHeader>
                <CardContent>
                  {hasRiskDistribution ? (
                    <div className="grid gap-5 md:grid-cols-[220px_1fr] md:items-center">
                      <div className="relative h-56">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={riskDistributionData} cx="50%" cy="50%" innerRadius={58} outerRadius={86} paddingAngle={4} dataKey="value" stroke="none" isAnimationActive={!loading}>
                              {riskDistributionData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                            </Pie>
                            <Tooltip contentStyle={{ backgroundColor: "#111827", border: "1px solid #243041", borderRadius: "0.5rem" }} />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 grid place-items-center text-center">
                          <div>
                            <div className="text-3xl font-semibold">{totalRiskCount}</div>
                            <div className="text-xs text-muted-foreground">risks</div>
                          </div>
                        </div>
                      </div>
                      <div className="space-y-4">
                        {riskDistributionData.map((item) => {
                          const maxValue = Math.max(...riskDistributionData.map((entry) => entry.value), 1);
                          const width = Math.max(8, Math.round((item.value / maxValue) * 100));
                          return (
                            <div key={item.name} className="space-y-2">
                              <div className="flex items-center justify-between text-sm">
                                <div className="flex items-center gap-2">
                                  <span className="size-3 rounded-full" style={{ backgroundColor: item.color }} />
                                  <span>{item.name}</span>
                                </div>
                                <span className="text-muted-foreground">{item.value}</span>
                              </div>
                              <ProgressBar value={width} color={item.color} />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="grid h-[220px] place-items-center text-sm text-muted-foreground">No clause risks detected yet.</div>
                  )}
                </CardContent>
              </Card>
            </motion.div>

            <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: 0.08 }}>
              <Card className="h-full shadow-md">
                <CardHeader>
                  <CardTitle>Most Common Risk</CardTitle>
                  <CardDescription>Most frequent legal or commercial risk pattern.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="rounded-xl border border-border bg-secondary/40 p-5">
                    <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
                      <AlertTriangle className="size-4 text-destructive" />
                      Top recurring issue
                    </div>
                    <div className="text-2xl font-semibold">{analytics.most_common_risk?.name || "None"}</div>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {analytics.most_common_risk?.count ? `${analytics.most_common_risk.count} occurrence${analytics.most_common_risk.count === 1 ? "" : "s"} found across the portfolio.` : "No recurring risk pattern has been detected."}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>
        </section>

        <section>
          <SectionHeader
            icon={ClipboardCheck}
            title="Contract Quality Analytics"
            description="Clause coverage, missing-clause rate, and the most repeated completeness gap."
          />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="shadow-md">
              <CardHeader>
                <CardTitle>Clause Coverage</CardTitle>
                <CardDescription>Average required clause coverage across contracts.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="mb-5 flex items-end justify-between">
                  <div>
                    <div className="text-4xl font-semibold">{loading ? "..." : `${averageCoverage}%`}</div>
                    <p className="mt-1 text-sm text-muted-foreground">Coverage</p>
                  </div>
                  <Badge variant={averageCoverage >= 75 ? "success" : averageCoverage >= 60 ? "warning" : "destructive"}>
                    {averageCoverage >= 75 ? "Strong" : averageCoverage >= 60 ? "Moderate" : "Needs Work"}
                  </Badge>
                </div>
                <ProgressBar value={averageCoverage} color="#43a047" />
                <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl border border-border bg-secondary/40 p-3">
                    <div className="text-muted-foreground">Present Clauses</div>
                    <div className="mt-1 text-xl font-semibold">{averageCoverage}%</div>
                  </div>
                  <div className="rounded-xl border border-border bg-secondary/40 p-3">
                    <div className="text-muted-foreground">Missing Clause Gap</div>
                    <div className="mt-1 text-xl font-semibold">{clauseGap}%</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-md">
              <CardHeader>
                <CardTitle>Most Missing Clause</CardTitle>
                <CardDescription>Most repeated missing clause across uploaded contracts.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="rounded-xl border border-border bg-secondary/40 p-5">
                  <div className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
                    <Target className="size-4 text-warning" />
                    Top completeness gap
                  </div>
                  <div className="text-2xl font-semibold">{analytics.most_missing_clause?.name || "None"}</div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {analytics.most_missing_clause?.count ? `${analytics.most_missing_clause.count} document${analytics.most_missing_clause.count === 1 ? "" : "s"} affected by this missing clause.` : "No repeated missing clause has been detected."}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        <section>
          <SectionHeader
            icon={HeartPulse}
            title="Health Analytics"
            description="Weighted components that make up the contract health score."
          />
          <Card className="shadow-md">
            <CardHeader>
              <CardTitle>Health Score Breakdown</CardTitle>
              <CardDescription>Legal compliance, completeness, risk, and contradiction contribution.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-5 md:grid-cols-2">
                {healthBreakdownData.map((item) => {
                  const width = item.max ? Math.round((Number(item.weighted || 0) / item.max) * 100) : 0;
                  return (
                    <div key={item.name} className="rounded-xl border border-border bg-secondary/40 p-4">
                      <div className="mb-3 flex items-center justify-between text-sm">
                        <span className="font-medium">{item.name}</span>
                        <span className="text-muted-foreground">{item.weighted || 0}/{item.max}</span>
                      </div>
                      <ProgressBar value={width} color={item.color} />
                      {Number.isFinite(item.score) && <div className="mt-2 text-xs text-muted-foreground">Raw component score: {item.score}/100</div>}
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </section>

        <section>
          <SectionHeader
            icon={Scale}
            title="Verification Analytics"
            description="Verdict distribution, confidence bands, and verification activity."
          />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Card className="shadow-md">
              <CardHeader>
                <CardTitle>Verdict Distribution</CardTitle>
                <CardDescription>Overall claim analysis results.</CardDescription>
              </CardHeader>
              <CardContent>
                {hasVerdictData ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie data={verdictData} cx="50%" cy="50%" innerRadius={55} outerRadius={82} paddingAngle={5} dataKey="value" isAnimationActive={false}>
                        {verdictData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                      </Pie>
                      <Tooltip contentStyle={{ backgroundColor: "#111827", border: "1px solid #243041", borderRadius: "0.5rem" }} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="grid h-[260px] place-items-center text-sm text-muted-foreground">Upload a document to populate verdict analytics.</div>
                )}
                <div className="mt-4 space-y-2">
                  {verdictData.map((item) => (
                    <div key={item.name} className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <span className="size-3 rounded-full" style={{ backgroundColor: item.color }} />
                        <span>{item.name}</span>
                      </div>
                      <span className="text-muted-foreground">{item.value}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-md xl:col-span-2">
              <CardHeader>
                <CardTitle>Confidence Distribution</CardTitle>
                <CardDescription>Breakdown of document confidence scores.</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={confidenceDistribution}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#d7dee8" />
                    <XAxis dataKey="range" stroke="#667085" tick={{ fontSize: 12 }} interval={0} />
                    <YAxis stroke="#667085" tick={{ fontSize: 12 }} width={36} />
                    <Tooltip contentStyle={{ backgroundColor: "#111827", border: "1px solid #243041", borderRadius: "0.5rem" }} />
                    <Bar dataKey="count" fill="#4b5dde" radius={[8, 8, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card className="mt-6 shadow-md">
            <CardHeader>
              <CardTitle>Verification Trend</CardTitle>
              <CardDescription>Daily verification activity over the past week.</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={verificationTrend}>
                  <defs>
                    <linearGradient id="analyticsVerified" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#43a047" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#43a047" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="analyticsRisky" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#d90445" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#d90445" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#d7dee8" />
                  <XAxis dataKey="date" stroke="#667085" tick={{ fontSize: 12 }} />
                  <YAxis stroke="#667085" tick={{ fontSize: 12 }} width={36} />
                  <Tooltip contentStyle={{ backgroundColor: "#111827", border: "1px solid #243041", borderRadius: "0.5rem" }} />
                  <Area type="monotone" dataKey="verified" stroke="#43a047" strokeWidth={2} fill="url(#analyticsVerified)" isAnimationActive={false} />
                  <Area type="monotone" dataKey="risky" stroke="#d90445" strokeWidth={2} fill="url(#analyticsRisky)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </section>
      </div>
    </div>
  );
}

export {
  Analytics
};
