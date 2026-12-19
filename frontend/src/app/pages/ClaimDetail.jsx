import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import {
  ArrowLeft,
  AlertTriangle,
  BookOpen,
  CheckCircle,
  ClipboardCheck,
  HeartPulse,
  HelpCircle,
  Scale,
  Shield,
  XCircle,
} from "lucide-react";
import { Button } from "../components/Button";
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from "../components/Card";
import { Badge } from "../components/Badge";
import { motion } from "motion/react";
import { backendFetch } from "../../lib/backendClient";

function normalizeVerdict(verdict) {
  return String(verdict || "UNCERTAIN").toUpperCase();
}

function verdictVariant(verdict) {
  const normalized = normalizeVerdict(verdict);
  if (normalized === "SAFE" || normalized === "VERIFIED") return "success";
  if (normalized === "RISKY" || normalized === "NOT VERIFIED") return "destructive";
  return "warning";
}

function verdictToneClasses(verdict) {
  const normalized = normalizeVerdict(verdict);
  if (normalized === "SAFE" || normalized === "VERIFIED") return "bg-success/20 text-success";
  if (normalized === "RISKY" || normalized === "NOT VERIFIED") return "bg-destructive/20 text-destructive";
  return "bg-warning/20 text-warning";
}

function verdictIcon(verdict) {
  const normalized = normalizeVerdict(verdict);
  if (normalized === "SAFE" || normalized === "VERIFIED") return <Shield className="size-6" />;
  if (normalized === "RISKY" || normalized === "NOT VERIFIED") return <AlertTriangle className="size-6" />;
  return <HelpCircle className="size-6" />;
}

function formatPercent(value) {
  if (!Number.isFinite(value)) return "n/a";
  return `${Math.round(value * 100)}%`;
}

function formatConfidence(value, score) {
  if (typeof value === "string") return value;
  if (Number.isFinite(value)) return value > 1 ? `${Math.round(value)}%` : formatPercent(value);
  if (Number.isFinite(score)) return formatPercent(score);
  return "n/a";
}

function formatLaw(law = {}) {
  const section = law.section_number || law.section || "?";
  const act = law.act || law.act_name || "Indian Law";
  return `${act}, Section ${section}`;
}

function sectionValue(item = {}) {
  return String(item.section || item.section_number || item.selected_section || "").trim();
}

function humanLawExplanation(explanationItem = {}, reference = {}) {
  const section = sectionValue(reference) || sectionValue(explanationItem);
  const explanation = explanationItem.retrieval_explanation || {};
  const keywords = explanation.keyword_matches || [];
  const rules = explanation.calibration_rules || [];
  const title = String(reference.title || "").toLowerCase();
  const hasAny = (...terms) => terms.some((term) => (
    keywords.some((keyword) => String(keyword).toLowerCase().includes(term)) ||
    rules.some((rule) => String(rule).toLowerCase().includes(term)) ||
    title.includes(term)
  ));

  if (section === "73" || hasAny("breach", "damage", "compensation")) {
    return "This clause discusses losses, damages, or compensation arising from breach of contract. Section 73 directly governs compensation for loss caused by contractual breach.";
  }
  if (["11", "12"].includes(section) || hasAny("competenc", "sound mind", "minor", "adult")) {
    return "This clause concerns legal capacity to enter into contracts, including age, soundness of mind, and competency requirements.";
  }
  if (section === "25" || hasAny("consideration")) {
    return "This clause relates to consideration, which is generally required for a valid and enforceable agreement.";
  }
  if (Number(section) >= 182 && Number(section) <= 195 || hasAny("agency", "agent", "principal")) {
    return "This clause concerns agency relationships and the rights, duties, or authority of agents and principals.";
  }
  if (section === "28" || hasAny("dispute", "legal proceedings", "jurisdiction")) {
    return "This clause concerns limits on enforcing legal rights or resolving disputes, which is why Section 28 is relevant.";
  }
  if (section === "29" || hasAny("uncertain", "ambiguous", "vague")) {
    return "This clause concerns uncertainty or ambiguity in contractual terms, which is why Section 29 is relevant.";
  }
  if (section === "23" || hasAny("unlawful", "public policy", "forbidden")) {
    return "This clause concerns whether the object or consideration of an agreement is lawful and consistent with public policy.";
  }

  return "This law was selected because the clause shares legal concepts with the section text and ranked highly in the retrieval analysis.";
}

function signalStatus(score, invert = false) {
  if (!Number.isFinite(score)) return "warn";
  const effective = invert ? 1 - score : score;
  if (effective >= 0.7) return "pass";
  if (effective <= 0.4) return "fail";
  return "warn";
}

function signalIcon(status) {
  if (status === "pass") return <CheckCircle className="size-4" />;
  if (status === "fail") return <XCircle className="size-4" />;
  return <AlertTriangle className="size-4" />;
}

function ClaimDetail() {
  const { id } = useParams();
  const [claim, setClaim] = useState(null);
  const [documentIntelligence, setDocumentIntelligence] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    backendFetch(`/api/claims/${id}`)
      .then((response) => {
        if (active) {
          setClaim(response.claim || null);
          setDocumentIntelligence(response.document_intelligence || null);
        }
      })
      .catch((fetchError) => {
        if (active) {
          setError(fetchError.message || "Failed to load claim");
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [id]);

  const metadata = claim?.metadata || {};
  const verdict = claim?.verdict || "UNCERTAIN";
  const verdictLabel = metadata.verdict_label || verdict;
  const confidence = formatConfidence(claim?.confidence ?? metadata.confidence_label, claim?.score);
  const relevantLaws = metadata.relevant_laws || metadata.legal_references || [];
  const matchedSections = metadata.matched_sections || metadata.legal_references || [];
  const retrievalExplanations = Array.isArray(metadata.retrieval_explanations)
    ? metadata.retrieval_explanations
    : matchedSections.map((section) => section.explanation).filter(Boolean);
  const legalReasoning = metadata.legal_reasoning || metadata.summary || "No legal analysis was returned for this claim.";
  const plainEnglish = metadata.plain_english_explanation || "No simplified explanation was returned for this claim.";
  const reasons = metadata.reasons || [];
  const risks = Array.isArray(metadata.risks) ? metadata.risks : [];
  const recommendations = Array.isArray(metadata.recommendations) ? metadata.recommendations : [];
  const clauseCompleteness = documentIntelligence?.clause_completeness || null;
  const contractHealth = documentIntelligence?.contract_health || null;
  const backPath = claim?.document_id ? `/app/results/${claim.document_id}` : "/app/history";

  const signals = useMemo(() => [
    {
      name: "Legal LLM Reasoning",
      score: claim?.llm_score,
      status: signalStatus(claim?.llm_score),
      details: metadata.summary || legalReasoning,
    },
    {
      name: "Legal Retrieval Match",
      score: claim?.similarity_score,
      status: signalStatus(claim?.similarity_score),
      details: "Semantic match between the claim and the legal knowledge base.",
    },
    {
      name: "External Evidence",
      score: claim?.external_score,
      status: signalStatus(claim?.external_score),
      details: "Supporting external evidence score used by the verification engine.",
    },
    {
      name: "Contradiction Check",
      score: claim?.contradiction_score,
      status: signalStatus(claim?.contradiction_score, true),
      details: "Lower contradiction scores improve confidence in the final verdict.",
      invert: true,
    },
  ], [claim, legalReasoning, metadata.summary]);

  if (loading) {
    return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading claim analysis...</div>;
  }

  if (error || !claim) {
    return (
      <div className="min-h-screen grid place-items-center p-6">
        <div className="max-w-md text-center space-y-4">
          <p className="text-destructive">{error || "Claim not found"}</p>
          <Link to="/app/history">
            <Button variant="secondary">Back to History</Button>
          </Link>
        </div>
      </div>
    );
  }

  return <div className="min-h-screen bg-background p-4 text-foreground md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <Link to={backPath}>
          <Button variant="ghost" className="gap-2">
            <ArrowLeft className="size-4" />
            Back to Results
          </Button>
        </Link>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <Card>
            <CardHeader>
              <div className="flex items-start gap-4">
                <div className={`size-12 rounded-xl flex items-center justify-center flex-shrink-0 ${verdictToneClasses(verdict)}`}>
                  {verdictIcon(verdict)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3 mb-3">
                    <CardTitle className="break-words text-2xl leading-tight">{claim.claim_text}</CardTitle>
                    <Badge variant={verdictVariant(verdict)} className="w-fit">{verdictLabel}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-sm">
                    <span><span className="text-muted-foreground">Confidence: </span><span className="font-semibold">{confidence}</span></span>
                    <span><span className="text-muted-foreground">Risk: </span><span className="font-semibold">{metadata.risk || "n/a"}</span></span>
                    <span><span className="text-muted-foreground">Legal Match: </span><span className="font-semibold">{metadata.legal_match_quality || "n/a"}</span></span>
                    {risks.length > 0 && (
                      <span><span className="text-muted-foreground">Clause Risks: </span><span className="font-semibold">{risks.length}</span></span>
                    )}
                  </div>
                </div>
              </div>
            </CardHeader>
          </Card>
        </motion.div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.1 }}>
            <Card className="h-full">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Scale className="size-5 text-primary" />
                  <CardTitle>Legal Analysis</CardTitle>
                </div>
              </CardHeader>
              <CardContent>
                <p className="break-words text-muted-foreground leading-relaxed">{legalReasoning}</p>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.15 }}>
            <Card className="h-full">
              <CardHeader>
                <CardTitle>Plain English</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="break-words text-muted-foreground leading-relaxed">{plainEnglish}</p>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.18 }}>
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-5 text-warning" />
                <CardTitle>Risk Analysis</CardTitle>
              </div>
              <CardDescription>Rule-based drafting risks detected in this clause.</CardDescription>
            </CardHeader>
            <CardContent>
              {risks.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {risks.map((item, index) => (
                    <div key={`${item.category}-${index}`} className="rounded-lg border border-border p-4">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <p className="font-medium">{item.category}</p>
                        <Badge variant={item.severity === "High" ? "destructive" : "warning"}>{item.severity}</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">{item.reason}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No clause-level drafting risks were detected by the rule-based analyzer.</p>
              )}
            </CardContent>
          </Card>
        </motion.div>

        {clauseCompleteness && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.19 }}>
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="size-5 text-primary" />
                  <CardTitle>Document Intelligence</CardTitle>
                </div>
                <CardDescription>Contract completeness based on required clause coverage.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
                  <div>
                    <p className="font-medium">Completeness Score</p>
                    <p className="text-sm text-muted-foreground">Detected required clauses across this document.</p>
                  </div>
                  <div className="text-3xl font-bold">{clauseCompleteness.completeness_score}%</div>
                </div>
                <div>
                  <h4 className="mb-3 font-medium">Missing Clauses</h4>
                  <div className="flex flex-wrap gap-2">
                    {(clauseCompleteness.missing_clauses || []).length > 0 ? (
                      clauseCompleteness.missing_clauses.map((item) => (
                        <Badge key={item.name} variant={item.importance === "Critical" ? "destructive" : "warning"}>
                          {item.name}
                        </Badge>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">All required clauses are present.</p>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {contractHealth && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.195 }}>
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <HeartPulse className="size-5 text-primary" />
                  <CardTitle>Contract Health</CardTitle>
                </div>
                <CardDescription>Executive score combining legal compliance, completeness, clause risks, and contradiction signals.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
                  <div>
                    <p className="font-medium">Health Score</p>
                    <p className="text-sm text-muted-foreground">Grade: {contractHealth.grade}</p>
                  </div>
                  <div className="text-3xl font-bold">{contractHealth.health_score}/100</div>
                </div>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {Object.entries(contractHealth.components || {}).map(([key, value]) => (
                    <div key={key} className="rounded-lg border border-border p-3">
                      <p className="text-xs capitalize text-muted-foreground">{key.replace(/_/g, " ")}</p>
                      <p className="text-xl font-semibold">{value}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        {recommendations.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.198 }}>
            <Card>
              <CardHeader>
                <CardTitle>Suggested Improvements</CardTitle>
                <CardDescription>Template-based recommendations from risks and legal verification signals.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {recommendations.map((item, index) => (
                    <div key={`${item.type}-${item.category}-${index}`} className="rounded-lg border border-border p-4">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <Badge variant={item.type === "Risk Mitigation" ? "warning" : item.type === "Missing Clause" ? "destructive" : "info"}>
                          {item.type}
                        </Badge>
                        <p className="font-medium">{item.category}</p>
                      </div>
                      <p className="text-sm text-muted-foreground">{item.suggested_text}</p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        )}

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.2 }}>
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <BookOpen className="size-5 text-primary" />
                <CardTitle>Relevant Law</CardTitle>
              </div>
              <CardDescription>Retrieved statutory references used in the verdict.</CardDescription>
            </CardHeader>
            <CardContent>
              {relevantLaws.length > 0 ? (
                <div className="space-y-3">
                  {relevantLaws.map((law, index) => (
                    <div key={index} className="rounded-lg border border-border p-4">
                      <p className="font-medium">{formatLaw(law)}</p>
                      {law.title && <p className="text-sm text-muted-foreground mt-1">{law.title}</p>}
                      {law.citation && <p className="text-xs text-muted-foreground mt-2">{law.citation}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No legal references were returned for this claim.</p>
              )}
            </CardContent>
          </Card>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.25 }}>
          <Card>
            <CardHeader>
              <CardTitle>AI Analysis Signals</CardTitle>
              <CardDescription>Scores used by the verification engine before the human-readable verdict was built.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {signals.map((signal, index) => (
                  <div key={signal.name} className="space-y-3">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className={`size-8 rounded-lg flex items-center justify-center ${signal.status === "pass" ? "bg-success/20 text-success" : signal.status === "fail" ? "bg-destructive/20 text-destructive" : "bg-warning/20 text-warning"}`}>
                          {signalIcon(signal.status)}
                        </div>
                        <h4 className="font-medium">{signal.name}</h4>
                      </div>
                      <div className="font-semibold">{formatPercent(signal.score)}</div>
                    </div>
                    <div className="ml-11">
                      <div className="h-2 bg-secondary rounded-full overflow-hidden mb-2">
                        <div
                          className={`h-full ${signal.status === "pass" ? "bg-success" : signal.status === "fail" ? "bg-destructive" : "bg-warning"}`}
                          style={{ width: Number.isFinite(signal.score) ? `${Math.round((signal.invert ? 1 - signal.score : signal.score) * 100)}%` : "0%" }}
                        />
                      </div>
                      <p className="text-sm text-muted-foreground">{signal.details}</p>
                    </div>
                    {index < signals.length - 1 && <div className="border-b border-border" />}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {(matchedSections.length > 0 || retrievalExplanations.length > 0 || reasons.length > 0 || metadata.confidence_explanation) && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.3 }}>
            <Card>
              <CardHeader>
                <CardTitle>Verdict Basis</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {metadata.confidence_explanation && (
                  <div>
                    <h4 className="font-medium mb-2">Confidence Explanation</h4>
                    <p className="text-sm text-muted-foreground">{metadata.confidence_explanation}</p>
                  </div>
                )}
                {matchedSections.length > 0 && (
                  <div>
                    <h4 className="font-medium mb-2">Matched Citations</h4>
                    <ul className="space-y-2">
                      {matchedSections.map((section, index) => (
                        <li key={index} className="text-sm text-muted-foreground">
                          <span className="font-medium text-foreground">{formatLaw(section)}</span>
                          {section.title && <span> - {section.title}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {retrievalExplanations.length > 0 && (
                  <div>
                    <h4 className="font-medium mb-2">Why this law matched</h4>
                    <div className="space-y-3">
                      {retrievalExplanations.slice(0, 5).map((item, index) => {
                        const explanation = item.retrieval_explanation || {};
                        const reference = matchedSections.find((section) => sectionValue(section) === item.selected_section) || {};
                        return (
                          <div key={`${item.selected_section}-${index}`} className="rounded-lg border border-border p-4">
                            <div className="mb-3 flex flex-wrap items-center gap-2">
                              <Badge variant="info">Section {item.selected_section}</Badge>
                              {reference.title && <span className="font-medium">{reference.title}</span>}
                            </div>
                            <p className="text-sm text-muted-foreground">{humanLawExplanation(item, reference)}</p>
                            {explanation.keyword_matches?.length > 0 && (
                              <div className="mt-3">
                                <p className="mb-2 text-sm font-medium">Matched concepts</p>
                                <div className="flex flex-wrap gap-2">
                                  {explanation.keyword_matches.slice(0, 5).map((keyword) => (
                                    <Badge key={keyword} variant="default">{keyword}</Badge>
                                  ))}
                                </div>
                              </div>
                            )}
                            <details className="mt-4 rounded-lg border border-border bg-secondary/20 p-3">
                              <summary className="cursor-pointer font-medium text-foreground">Show Technical Details</summary>
                              <div className="mt-3 space-y-2 text-sm text-muted-foreground">
                                <p>Retrieval Confidence: {item.confidence}%</p>
                                <p>Semantic Similarity: {explanation.similarity}%</p>
                                <p>Retrieval Rank: #{item.retrieval_rank}</p>
                                <p>Hybrid Score: {explanation.hybrid_score}%</p>
                                {explanation.keyword_matches?.length > 0 && <p>Keywords: {explanation.keyword_matches.join(", ")}</p>}
                                {explanation.calibration_rules?.length > 0 && <p>Applied Rules: {explanation.calibration_rules.join(", ")}</p>}
                                {explanation.match_reasons?.length > 0 && (
                                  <ul className="ml-4 list-disc">
                                    {explanation.match_reasons.map((reason, reasonIndex) => (
                                      <li key={`${reason}-${reasonIndex}`}>{reason}</li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            </details>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
                {reasons.length > 0 && (
                  <div>
                    <h4 className="font-medium mb-2">Reasons</h4>
                    <ul className="space-y-2">
                      {reasons.map((reason, index) => (
                        <li key={index} className="flex items-start gap-2 text-sm">
                          <CheckCircle className="size-4 text-primary mt-0.5 flex-shrink-0" />
                          <span className="text-muted-foreground">{reason}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          </motion.div>
        )}
      </div>
    </div>;
}

export {
  ClaimDetail
};
