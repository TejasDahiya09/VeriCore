import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import {
  FileText,
  Download,
  Filter,
  Search,
  ChevronDown,
  ChevronUp,
  Shield,
  AlertTriangle,
  HelpCircle,
  BookOpen,
  Scale,
  MessageSquareText,
  ExternalLink,
  CheckCircle,
  Send,
  Loader2
} from "lucide-react";
import { Button } from "../components/Button";
import { Card, CardContent } from "../components/Card";
import { Badge } from "../components/Badge";
import { Input } from "../components/Input";
import { motion } from "motion/react";
import { backendFetch } from "../../lib/backendClient";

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

function Results() {
  const { id } = useParams();
  const [searchTerm, setSearchTerm] = useState("");
  const [filterVerdict, setFilterVerdict] = useState("All");
  const [expandedClaim, setExpandedClaim] = useState(null);
  const [documentData, setDocumentData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [chatQuestion, setChatQuestion] = useState("");
  const [chatMessages, setChatMessages] = useState([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState("");

  useEffect(() => {
    let active = true;

    backendFetch(`/api/documents/${id}`)
      .then((response) => {
        if (!active) {
          return;
        }

        const mappedClaims = (response.claims || []).map((claim, mapIndex) => {
          const id = claim.id || claim._id || claim.claim_id || `claim-${mapIndex}`;
          const text = claim.claim_text || claim.input_text || "Untitled claim";
          const metadata = claim.metadata || {};

          // Verdict may already be human-friendly from backend; fall back to original fields
          const verdict = claim.verdict || claim.verdict_code || claim.verdict_text || "UNCERTAIN";
          const verdictLabel = claim.verdict_label || metadata.verdict_label || claim.verdictDisplay || claim.verdict_label_text || verdict;

          // Confidence: backend may return a human string ("High") or a numeric final_score
          let confidenceDisplay = "";
          if (typeof metadata.confidence_label === "string") {
            confidenceDisplay = metadata.confidence_label;
          } else if (typeof claim.confidence === "string") {
            confidenceDisplay = claim.confidence;
          } else if (typeof claim.final_score === "number") {
            confidenceDisplay = `${Math.round(claim.final_score * 100)}%`;
          } else if (typeof claim.confidence_raw === "number") {
            confidenceDisplay = `${Math.round(claim.confidence_raw * 100)}%`;
          } else if (typeof claim.score === "number") {
            confidenceDisplay = `${Math.round(claim.score <= 1 ? claim.score * 100 : claim.score)}%`;
          } else if (typeof claim.confidence === "number") {
            confidenceDisplay = `${Math.round(claim.confidence)}%`;
          } else {
            confidenceDisplay = "n/a";
          }

          const summary = claim.summary || claim.legal_summary || metadata.summary || claim.explanation || "No summary available";
          const reasons = claim.reasons || claim.legal_reasons || metadata.reasons || [];
          const legal_references = claim.legal_references || metadata.legal_references || [];
          const relevantLaws = claim.relevant_laws || metadata.relevant_laws || legal_references || [];
          const legalReasoning = claim.legal_reasoning || metadata.legal_reasoning || summary;
          const plainEnglishExplanation = claim.plain_english_explanation || metadata.plain_english_explanation || "";
          const matchedSections = claim.matched_sections || metadata.matched_sections || legal_references || [];
          const confidenceExplanation = claim.confidence_explanation || metadata.confidence_explanation || "";
          const retrievalExplanations = Array.isArray(claim.retrieval_explanations)
            ? claim.retrieval_explanations
            : Array.isArray(metadata.retrieval_explanations)
              ? metadata.retrieval_explanations
              : legal_references.map((reference) => reference.explanation).filter(Boolean);
          const legalMatchQuality = claim.legal_match_quality || metadata.legal_match_quality || "Weak";
          const risk = claim.risk || metadata.risk || "n/a";
          const risks = Array.isArray(claim.risks)
            ? claim.risks
            : Array.isArray(metadata.risks)
              ? metadata.risks
              : [];
          const recommendations = Array.isArray(claim.recommendations)
            ? claim.recommendations
            : Array.isArray(metadata.recommendations)
              ? metadata.recommendations
              : [];
          const evidenceStrength = claim.evidence_strength || metadata.evidence_strength || "n/a";

          const evidence = [];
          if (response.document?.file_name) evidence.push(`Document: ${response.document.file_name}`);
          if (legal_references.length) evidence.push(...legal_references.map(r => `${r.act || r.act_name || r.actTitle || "Act"} — Section ${r.section || r.section_number || "?"}`));

          return {
            id,
            text,
            verdict,
            verdictLabel,
            confidence: confidenceDisplay,
            reasoning: summary,
            reasons,
            legal_references,
            relevantLaws,
            legalReasoning,
            plainEnglishExplanation,
            matchedSections,
            confidenceExplanation,
            retrievalExplanations,
            legalMatchQuality,
            risk,
            risks,
            recommendations,
            evidenceStrength,
            evidence,
          };
        });

        setDocumentData({
          document: response.document,
          claims: mappedClaims,
        });
      })
      .catch((fetchError) => {
        if (active) {
          setError(fetchError.message || "Failed to load results");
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

  const claims = documentData?.claims || [];
  const documentTitle = documentData?.document?.file_name || "Verification Results";
  const clauseCompleteness = documentData?.document?.metadata?.clause_completeness || null;
  const contractHealth = documentData?.document?.metadata?.contract_health || null;
  const documentRecommendations = documentData?.document?.metadata?.recommendations || [];

  const normalizeVerdict = (verdict) => String(verdict || "").toUpperCase();
  const formatVerdict = (verdict) => {
    const normalized = normalizeVerdict(verdict);
    if (normalized === "SAFE" || normalized === "VERIFIED") {
      return "Verified";
    }
    if (normalized === "RISKY" || normalized === "NOT VERIFIED") {
      return "Risky";
    }
    if (normalized === "UNCERTAIN" || normalized === "PARTIALLY VERIFIED") {
      return "Uncertain";
    }

    return normalized ? normalized[0] + normalized.slice(1).toLowerCase() : "Uncertain";
  };

  const filteredClaims = claims.filter((claim) => {
    const matchesSearch = claim.text.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter = filterVerdict === "All" || formatVerdict(claim.verdict) === filterVerdict;
    return matchesSearch && matchesFilter;
  });
  const verdictCounts = {
    Verified: claims.filter((c) => String(c.verdict).toUpperCase() === "VERIFIED" || String(c.verdict).toUpperCase() === "SAFE").length,
    Risky: claims.filter((c) => String(c.verdict).toUpperCase() === "RISKY" || String(c.verdict).toUpperCase() === "NOT VERIFIED").length,
    Uncertain: claims.filter((c) => String(c.verdict).toUpperCase() === "UNCERTAIN" || String(c.verdict).toUpperCase() === "PARTIALLY VERIFIED").length,
  };

  const extractPercent = (val) => {
    if (typeof val === "number") return val;
    if (!val) return null;
    if (typeof val === "string") {
      const labelScores = {
        "very high": 95,
        high: 85,
        moderate: 70,
        low: 50,
        "very low": 25,
      };
      const normalized = val.trim().toLowerCase();
      if (Object.prototype.hasOwnProperty.call(labelScores, normalized)) {
        return labelScores[normalized];
      }
      const m = val.match(/(\d+)%?/);
      if (m) return Number(m[1]);
    }
    return null;
  };

  const percentValues = claims.map((c) => extractPercent(c.confidence)).filter((v) => v !== null);
  const avgConfidence = percentValues.length ? Math.round(percentValues.reduce((s, v) => s + v, 0) / percentValues.length) : 0;
  const getVerdictIcon = (verdict) => {
    switch (normalizeVerdict(verdict)) {
      case "SAFE":
      case "VERIFIED":
        return <Shield className="size-4" />;
      case "RISKY":
      case "NOT VERIFIED":
        return <AlertTriangle className="size-4" />;
      default:
        return <HelpCircle className="size-4" />;
    }
  };

  const quickActions = [
    {
      label: "Summarize Contract",
      prompt: "Provide a concise summary of this contract. Include parties, obligations, major clauses, and overall health score.",
    },
    {
      label: "Show Risks",
      prompt: "List all detected risks in this contract. Explain severity and potential consequences.",
    },
    {
      label: "Missing Clauses",
      prompt: "Which important clauses are missing from this contract? Explain why they matter.",
    },
    {
      label: "Improve Contract",
      prompt: "Provide the top recommendations to improve this contract. Prioritize by legal impact.",
    },
    {
      label: "Applicable Laws",
      prompt: "List the Indian Contract Act sections used in analysis. Explain why each section was relevant.",
    },
  ];

  const suggestedQuestions = [
    "What is the biggest legal risk?",
    contractHealth?.health_score ? `Why is the health score ${contractHealth.health_score}?` : "Why is this contract's health score important?",
    "Which clause should I add first?",
  ];

  const sendContractQuestion = async (rawQuestion) => {
    const question = String(rawQuestion || "").trim();
    if (!question || chatLoading) {
      return;
    }

    setChatLoading(true);
    setChatError("");
    setChatMessages((messages) => [...messages, { role: "user", content: question }]);
    setChatQuestion("");

    try {
      const response = await backendFetch(`/api/contracts/${id}/chat`, {
        method: "POST",
        body: JSON.stringify({ question }),
      });
      setChatMessages((messages) => [
        ...messages,
        {
          role: "assistant",
          content: response.answer || "No answer was returned.",
          sources: response.sources || [],
        },
      ]);
    } catch (chatFetchError) {
      setChatError(chatFetchError.message || "Contract assistant failed");
    } finally {
      setChatLoading(false);
    }
  };

  const askContractAssistant = async (event) => {
    event.preventDefault();
    await sendContractQuestion(chatQuestion);
  };

  if (loading) {
    return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading results...</div>;
  }
  return <div className="min-h-screen bg-background p-4 text-foreground md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {
    /* Header */
  }
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold mb-2">Verification Results</h1>
            <p className="break-words text-muted-foreground">{documentTitle}</p>
          </div>
          <Link to={`/app/export/${id}`}>
            <Button variant="primary" className="gap-2">
              <Download className="size-5" />
              Export Report
            </Button>
          </Link>
        </div>

        {error && <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>}

        {
    /* Summary Cards */
  }
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3 }}
  >
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm text-muted-foreground">Total Claims</h3>
                  <FileText className="size-5 text-muted-foreground" />
                </div>
                <div className="text-3xl font-bold">{claims.length}</div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, delay: 0.1 }}
  >
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm text-muted-foreground">Verified</h3>
                  <Shield className="size-5 text-success" />
                </div>
                <div className="text-3xl font-bold text-success">{verdictCounts.Verified}</div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, delay: 0.2 }}
  >
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm text-muted-foreground">Risky</h3>
                  <AlertTriangle className="size-5 text-destructive" />
                </div>
                <div className="text-3xl font-bold text-destructive">{verdictCounts.Risky}</div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, delay: 0.3 }}
  >
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm text-muted-foreground">Avg. Confidence</h3>
                </div>
                <div className="text-3xl font-bold">{avgConfidence}%</div>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        <Card>
          <CardContent className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
              <div>
                <p className="text-muted-foreground mb-1">Verdict</p>
                <p className="font-semibold">{claims[0]?.verdictLabel || claims[0]?.verdict || "Uncertain"}</p>
              </div>
              <div>
                <p className="text-muted-foreground mb-1">Risk Level</p>
                <p className="font-semibold">{claims[0]?.risk || "n/a"}</p>
              </div>
              <div>
                <p className="text-muted-foreground mb-1">Evidence Strength</p>
                <p className="font-semibold">{claims[0]?.evidenceStrength || "n/a"}</p>
              </div>
              <div>
                <p className="text-muted-foreground mb-1">Legal Match Quality</p>
                <p className="font-semibold">{claims[0]?.legalMatchQuality || "Weak"}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {contractHealth && (
          <Card>
            <CardContent className="p-6">
              <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h3 className="text-lg font-semibold">Contract Health Score</h3>
                  <p className="text-sm text-muted-foreground">Overall contract quality based on legal compliance, completeness, risks, and contradiction signals.</p>
                </div>
                <div className="text-right">
                  <div className="text-3xl font-bold">{contractHealth.health_score}/100</div>
                  <Badge variant={contractHealth.grade === "Excellent" || contractHealth.grade === "Good" ? "success" : contractHealth.grade === "Needs Review" ? "warning" : "destructive"}>
                    {contractHealth.grade}
                  </Badge>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {Object.entries(contractHealth.components || {}).map(([key, value]) => (
                  <div key={key} className="rounded-lg border border-border bg-secondary/20 p-3">
                    <p className="text-xs capitalize text-muted-foreground">{key.replace(/_/g, " ")}</p>
                    <p className="text-xl font-semibold">{value}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {clauseCompleteness && (
          <Card>
            <CardContent className="p-6">
              <div className="mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h3 className="text-lg font-semibold">Contract Completeness</h3>
                  <p className="text-sm text-muted-foreground">Required contract clauses detected from the uploaded document.</p>
                </div>
                <div className="text-3xl font-bold">{clauseCompleteness.completeness_score}%</div>
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <h4 className="mb-3 flex items-center gap-2 text-sm font-medium">
                    <CheckCircle className="size-4 text-success" />
                    Present Clauses
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {(clauseCompleteness.present_clauses || []).length > 0 ? (
                      clauseCompleteness.present_clauses.map((item) => (
                        <Badge key={item.name} variant="success">{item.name}</Badge>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">No required clauses detected.</p>
                    )}
                  </div>
                </div>
                <div>
                  <h4 className="mb-3 flex items-center gap-2 text-sm font-medium">
                    <AlertTriangle className="size-4 text-warning" />
                    Missing Clauses
                  </h4>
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
              </div>
            </CardContent>
          </Card>
        )}

        {documentRecommendations.length > 0 && (
          <Card>
            <CardContent className="p-6">
              <div className="mb-5">
                <h3 className="text-lg font-semibold">Recommendations</h3>
                <p className="text-sm text-muted-foreground">Template-based suggested improvements from detected risks and missing clauses.</p>
              </div>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {documentRecommendations.slice(0, 6).map((item, index) => (
                  <div key={`${item.type}-${item.category}-${index}`} className="rounded-lg border border-border bg-secondary/20 p-4">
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
        )}

        <Card>
          <CardContent className="p-6">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-xl bg-primary/10 p-2 text-primary">
                <MessageSquareText className="size-5" />
              </div>
              <div>
                <h3 className="text-lg font-semibold">Contract Assistant</h3>
                <p className="text-sm text-muted-foreground">Ask questions about this uploaded contract and its generated analysis.</p>
              </div>
            </div>

            <div className="mb-4">
              <p className="mb-2 text-sm font-medium">Quick actions</p>
              <div className="flex flex-wrap gap-2">
                {quickActions.map((action) => (
                  <Button
                    key={action.label}
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={chatLoading}
                    onClick={() => sendContractQuestion(action.prompt)}
                    className="h-auto whitespace-normal text-left"
                  >
                    {action.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="mb-4">
              <p className="mb-2 text-sm font-medium text-muted-foreground">Suggested questions</p>
              <div className="grid gap-2 md:grid-cols-3">
                {suggestedQuestions.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={chatLoading}
                    onClick={() => sendContractQuestion(prompt)}
                    className="rounded-lg border border-border bg-background p-3 text-left text-sm transition-colors hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-4 space-y-3 rounded-xl border border-border bg-secondary/20 p-4">
              {chatMessages.length === 0 ? (
                <div className="grid min-h-[160px] place-items-center rounded-lg border border-dashed border-border bg-background/60 p-6 text-center">
                  <div>
                    <MessageSquareText className="mx-auto mb-3 size-8 text-primary" />
                    <p className="font-medium">Ask about this contract</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Use a quick action above or type your own question.
                    </p>
                  </div>
                </div>
              ) : (
                chatMessages.map((message, index) => (
                  <div
                    key={`${message.role}-${index}`}
                    className={`rounded-lg border border-border p-3 ${message.role === "user" ? "bg-background" : "bg-card"}`}
                  >
                    <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {message.role === "user" ? "You" : "VeriCore Assistant"}
                    </p>
                    <p className="whitespace-pre-wrap text-sm text-foreground">{message.content}</p>
                    {message.sources?.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {message.sources.map((source) => (
                          <Badge key={source} variant="info">{source}</Badge>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
              {chatLoading && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Reading the contract analysis...
                </div>
              )}
            </div>

            {chatError && <div className="mb-3 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive">{chatError}</div>}

            <form onSubmit={askContractAssistant} className="flex flex-col gap-3 md:flex-row">
              <Input
                value={chatQuestion}
                onChange={(event) => setChatQuestion(event.target.value)}
                placeholder="Ask about risks, missing clauses, payment obligations, recommendations..."
                className="flex-1"
              />
              <Button type="submit" variant="primary" className="gap-2" disabled={chatLoading || !chatQuestion.trim()}>
                {chatLoading ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                Ask
              </Button>
            </form>
          </CardContent>
        </Card>

        {
    /* Filters and Search */
  }
        <Card>
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-muted-foreground" />
                <Input
    placeholder="Search claims..."
    value={searchTerm}
    onChange={(e) => setSearchTerm(e.target.value)}
    className="pl-10"
  />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
    variant={filterVerdict === "All" ? "primary" : "secondary"}
    size="sm"
    onClick={() => setFilterVerdict("All")}
  >
                  All
                </Button>
                <Button
    variant={filterVerdict === "Verified" ? "primary" : "secondary"}
    size="sm"
    onClick={() => setFilterVerdict("Verified")}
  >
                  Verified
                </Button>
                <Button
    variant={filterVerdict === "Risky" ? "primary" : "secondary"}
    size="sm"
    onClick={() => setFilterVerdict("Risky")}
  >
                  Risky
                </Button>
                <Button
    variant={filterVerdict === "Uncertain" ? "primary" : "secondary"}
    size="sm"
    onClick={() => setFilterVerdict("Uncertain")}
  >
                  Uncertain
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {
    /* Claims List */
  }
        <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    transition={{ duration: 0.4, delay: 0.4 }}
    className="space-y-4"
  >
          {filteredClaims.map((claim) => <div key={claim.id}>
              <Card className="overflow-hidden hover:border-primary/50 transition-all">
                <CardContent className="p-0">
                  <div
    className="p-6 cursor-pointer"
    onClick={() => setExpandedClaim(expandedClaim === claim.id ? null : claim.id)}
  >
                    <div className="flex items-start gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start gap-3 mb-3">
                          <div
    className={`size-8 rounded-lg flex items-center justify-center flex-shrink-0 ${normalizeVerdict(claim.verdict) === "SAFE" || normalizeVerdict(claim.verdict) === "VERIFIED" ? "bg-success/20 text-success" : normalizeVerdict(claim.verdict) === "RISKY" || normalizeVerdict(claim.verdict) === "NOT VERIFIED" ? "bg-destructive/20 text-destructive" : "bg-warning/20 text-warning"}`}
  >
                            {getVerdictIcon(claim.verdict)}
                          </div>
                          <div className="flex-1">
                            <p className="mb-2 break-words font-medium">{claim.text}</p>
                            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                              <Badge
                                variant={normalizeVerdict(claim.verdict) === "SAFE" || normalizeVerdict(claim.verdict) === "VERIFIED" ? "success" : normalizeVerdict(claim.verdict) === "RISKY" || normalizeVerdict(claim.verdict) === "NOT VERIFIED" ? "destructive" : "warning"}
                              >
                                {claim.verdictLabel || formatVerdict(claim.verdict)}
                              </Badge>
                              <span>Confidence: {claim.confidence}</span>
                              {claim.risks.length > 0 && (
                                <Badge variant={claim.risks.some((item) => item.severity === "High") ? "destructive" : "warning"}>
                                  {claim.risks.length} clause risk{claim.risks.length > 1 ? "s" : ""}
                                </Badge>
                              )}
                              <Link
    to={`/app/claim/${claim.id}`}
    className="flex items-center gap-1 text-primary hover:underline"
    onClick={(e) => e.stopPropagation()}
  >
                                View details
                                <ExternalLink className="size-3" />
                              </Link>
                            </div>
                          </div>
                        </div>
                      </div>
                      <button className="p-1 hover:bg-accent rounded transition-all">
                        {expandedClaim === claim.id ? <ChevronUp className="size-5 text-muted-foreground" /> : <ChevronDown className="size-5 text-muted-foreground" />}
                      </button>
                    </div>
                  </div>

                  {expandedClaim === claim.id && <motion.div
    initial={{ height: 0, opacity: 0 }}
    animate={{ height: "auto", opacity: 1 }}
    exit={{ height: 0, opacity: 0 }}
    transition={{ duration: 0.2 }}
    className="border-t border-border"
  >
                      <div className="p-6 space-y-4 bg-secondary/20">
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          <div className="rounded-lg border border-border bg-background p-4">
                            <div className="flex items-center gap-2 mb-3">
                              <BookOpen className="size-4 text-primary" />
                              <h4 className="font-medium">Relevant Laws</h4>
                            </div>
                            {claim.relevantLaws?.length > 0 ? (
                              <ul className="space-y-3">
                                {claim.relevantLaws.map((law, idx) => (
                                  <li key={idx} className="text-sm">
                                    <p className="font-medium">
                                      {law.act || law.act_name || "Indian Law"} - Section {law.section_number || law.section || "?"}
                                    </p>
                                    {law.title && <p className="text-muted-foreground">{law.title}</p>}
                                    {law.citation && <p className="text-xs text-muted-foreground mt-1">{law.citation}</p>}
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <p className="text-sm text-muted-foreground">No relevant law was returned for this claim.</p>
                            )}
                          </div>

                          <div className="rounded-lg border border-border bg-background p-4">
                            <div className="flex items-center gap-2 mb-3">
                              <Scale className="size-4 text-primary" />
                              <h4 className="font-medium">Confidence Explanation</h4>
                            </div>
                            <p className="text-sm text-muted-foreground">
                              {claim.confidenceExplanation || `Confidence is ${claim.confidence} based on the available verification signals.`}
                            </p>
                          </div>
                        </div>

                        <div className="rounded-lg border border-border bg-background p-4">
                          <div className="flex items-center gap-2 mb-3">
                            <Scale className="size-4 text-primary" />
                            <h4 className="font-medium">Legal Analysis</h4>
                          </div>
                          <p className="text-sm text-muted-foreground">{claim.legalReasoning || claim.reasoning}</p>
                        </div>

                        <div className="rounded-lg border border-border bg-background p-4">
                          <div className="flex items-center gap-2 mb-3">
                            <AlertTriangle className="size-4 text-warning" />
                            <h4 className="font-medium">Risk Analysis</h4>
                          </div>
                          {claim.risks.length > 0 ? (
                            <div className="space-y-3">
                              {claim.risks.map((item, idx) => (
                                <div key={`${item.category}-${idx}`} className="rounded-lg border border-border bg-secondary/20 p-3">
                                  <div className="mb-2 flex flex-wrap items-center gap-2">
                                    <p className="font-medium">{item.category}</p>
                                    <Badge variant={item.severity === "High" ? "destructive" : "warning"}>
                                      {item.severity}
                                    </Badge>
                                  </div>
                                  <p className="text-sm text-muted-foreground">{item.reason}</p>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground">No clause-level drafting risks were detected by the rule-based analyzer.</p>
                          )}
                        </div>

                        <div className="rounded-lg border border-border bg-background p-4">
                          <div className="flex items-center gap-2 mb-3">
                            <MessageSquareText className="size-4 text-primary" />
                            <h4 className="font-medium">Plain English Explanation</h4>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {claim.plainEnglishExplanation || "No simplified explanation was returned for this claim."}
                          </p>
                        </div>

                        {claim.recommendations.length > 0 && (
                          <div className="rounded-lg border border-border bg-background p-4">
                            <div className="flex items-center gap-2 mb-3">
                              <MessageSquareText className="size-4 text-primary" />
                              <h4 className="font-medium">Suggested Improvements</h4>
                            </div>
                            <div className="space-y-3">
                              {claim.recommendations.map((item, idx) => (
                                <div key={`${item.type}-${item.category}-${idx}`} className="rounded-lg border border-border bg-secondary/20 p-3">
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
                          </div>
                        )}

                        <div>
                          <h4 className="font-medium mb-2">Reasoning</h4>
                          <p className="text-sm text-muted-foreground">{claim.reasoning}</p>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                          <div className="rounded-lg border border-border bg-background p-3">
                            <p className="text-muted-foreground mb-1">Risk</p>
                            <p className="font-medium">{claim.risk}</p>
                          </div>
                          <div className="rounded-lg border border-border bg-background p-3">
                            <p className="text-muted-foreground mb-1">Evidence Strength</p>
                            <p className="font-medium">{claim.evidenceStrength}</p>
                          </div>
                          <div className="rounded-lg border border-border bg-background p-3">
                            <p className="text-muted-foreground mb-1">Legal Match Quality</p>
                            <p className="font-medium">{claim.legalMatchQuality}</p>
                          </div>
                        </div>
                        {claim.legal_references?.length > 0 && (
                          <div>
                            <h4 className="font-medium mb-2">Legal References</h4>
                            <ul className="space-y-2">
                              {claim.legal_references.map((reference, idx) => (
                                <li key={idx} className="text-sm text-muted-foreground">
                                  <span className="font-medium text-foreground">
                                    {reference.act || reference.act_name || "Act"} - Section {reference.section || reference.section_number || "?"}
                                  </span>
                                  {reference.title && <span> - {reference.title}</span>}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {claim.retrievalExplanations?.length > 0 && (
                          <div className="rounded-lg border border-border bg-background p-4">
                            <h4 className="font-medium mb-3">Why this law matched</h4>
                            <div className="space-y-3">
                              {claim.retrievalExplanations.slice(0, 3).map((item, idx) => {
                                const explanation = item.retrieval_explanation || {};
                                const reference = claim.legal_references.find((ref) => sectionValue(ref) === item.selected_section) || {};
                                return (
                                  <div key={`${item.selected_section}-${idx}`} className="rounded-lg border border-border bg-secondary/20 p-3 text-sm">
                                    <div className="mb-2 flex flex-wrap items-center gap-2">
                                      <Badge variant="info">Section {item.selected_section}</Badge>
                                      {reference.title && <span className="font-medium">{reference.title}</span>}
                                    </div>
                                    <p className="text-muted-foreground">{humanLawExplanation(item, reference)}</p>
                                    {explanation.keyword_matches?.length > 0 && <p className="mt-2 text-muted-foreground">Matched concepts: {explanation.keyword_matches.slice(0, 5).join(", ")}</p>}
                                    <details className="mt-3 rounded-lg border border-border bg-background p-3">
                                      <summary className="cursor-pointer font-medium text-foreground">Show Technical Details</summary>
                                      <div className="mt-3 space-y-2 text-muted-foreground">
                                        <p>Retrieval Confidence: {item.confidence}%</p>
                                        <p>Semantic Similarity: {explanation.similarity}%</p>
                                        <p>Retrieval Rank: #{item.retrieval_rank}</p>
                                        <p>Hybrid Score: {explanation.hybrid_score}%</p>
                                        {explanation.keyword_matches?.length > 0 && <p>Keywords: {explanation.keyword_matches.join(", ")}</p>}
                                        {explanation.calibration_rules?.length > 0 && <p>Applied Rules: {explanation.calibration_rules.join(", ")}</p>}
                                        {explanation.match_reasons?.length > 0 && (
                                          <ul className="ml-4 list-disc">
                                            {explanation.match_reasons.map((reason, reasonIdx) => <li key={reasonIdx}>{reason}</li>)}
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
                        {claim.reasons?.length > 0 && (
                          <div>
                            <h4 className="font-medium mb-2">Why this verdict?</h4>
                            <ul className="space-y-2">
                              {claim.reasons.map((reason, idx) => (
                                <li key={idx} className="flex items-start gap-2 text-sm">
                                  <span className="text-primary mt-1">✓</span>
                                  <span className="text-muted-foreground">{reason}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        <div>
                          <h4 className="font-medium mb-2">Supporting Evidence</h4>
                          <ul className="space-y-2 break-words">
                            {claim.evidence.map((item, idx) => <li key={idx} className="flex items-start gap-2 text-sm">
                                <span className="text-primary mt-1">•</span>
                                <span className="text-muted-foreground">{item}</span>
                              </li>)}
                          </ul>
                        </div>
                      </div>
                    </motion.div>}
                </CardContent>
              </Card>
            </div>)}
        </motion.div>

        {filteredClaims.length === 0 && <Card>
            <CardContent className="p-12 text-center">
              <div className="text-muted-foreground">
                <Filter className="size-12 mx-auto mb-4 opacity-50" />
                <p>No claims match your search criteria</p>
              </div>
            </CardContent>
          </Card>}
      </div>
    </div>;
}
export {
  Results
};
