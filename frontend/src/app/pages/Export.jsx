import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import {
  ArrowLeft,
  Download,
  FileText,
  CheckCircle,
  Loader2,
  X
} from "lucide-react";
import { Button } from "../components/Button";
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from "../components/Card";
import { Badge } from "../components/Badge";
import { motion } from "motion/react";
import { apiBaseUrl, backendFetch, getAccessToken } from "../../lib/backendClient";

function CloudStorageModal({ isOpen, onYes, onNo, isLoading }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2 }}
        className="bg-card text-card-foreground rounded-lg shadow-lg max-w-sm w-full p-6 space-y-4"
      >
        <div className="flex items-start justify-between mb-2">
          <h2 className="text-xl font-bold">Save Report to Cloud?</h2>
          <button onClick={onNo} disabled={isLoading} className="text-muted-foreground hover:text-foreground">
            <X className="size-5" />
          </button>
        </div>

        <p className="text-sm text-muted-foreground">
          Your report is ready! Would you like to store it in cloud storage for archival and sharing?
        </p>

        <div className="rounded-lg border border-border bg-secondary/40 p-3 text-sm text-muted-foreground">
          <p><strong>💾 Keep a copy:</strong> Store your report permanently in cloud storage</p>
          <p><strong>🎯 Optional:</strong> You can download it now without storing</p>
        </div>

        <div className="flex flex-col gap-3 pt-2 sm:flex-row">
          <Button
            variant="ghost"
            className="flex-1"
            onClick={onNo}
            disabled={isLoading}
          >
            No, just download
          </Button>
          <Button
            variant="primary"
            className="flex-1 gap-2"
            onClick={onYes}
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Download className="size-4" />
                Yes, save to cloud
              </>
            )}
          </Button>
        </div>
      </motion.div>
    </div>
  );
}

function Export() {
  const { id } = useParams();
  const [status, setStatus] = useState("idle");
  const [includeEvidence, setIncludeEvidence] = useState(true);
  const [includeCharts, setIncludeCharts] = useState(true);
  const [includeReasoning, setIncludeReasoning] = useState(true);
  const [reportPdfUrl, setReportPdfUrl] = useState(null);
  const [showCloudStorageModal, setShowCloudStorageModal] = useState(false);
  const [isStoringToCloud, setIsStoringToCloud] = useState(false);
  const [documentData, setDocumentData] = useState(null);
  const [isLoadingDocument, setIsLoadingDocument] = useState(true);
  const [documentError, setDocumentError] = useState("");

  useEffect(() => {
    let active = true;

    setIsLoadingDocument(true);
    setDocumentError("");

    backendFetch(`/api/documents/${id}`)
      .then((response) => {
        if (active) {
          setDocumentData(response);
        }
      })
      .catch((fetchError) => {
        if (active) {
          setDocumentError(fetchError.message || "Failed to load document details");
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingDocument(false);
        }
      });

    return () => {
      active = false;
    };
  }, [id]);

  const documentRecord = documentData?.document || null;
  const claimRows = Array.isArray(documentData?.claims) ? documentData.claims : [];
  const reportResults = claimRows.map((claim) => ({
    claim: claim.claim_text || null,
    verdict: claim.verdict || null,
    confidence: Number.isFinite(claim.confidence) ? claim.confidence : null,
    score: Number.isFinite(claim.score) ? claim.score : null,
    signals: {
      llm_score: Number.isFinite(claim.llm_score) ? claim.llm_score : null,
      similarity_score: Number.isFinite(claim.similarity_score) ? claim.similarity_score : null,
      external_score: Number.isFinite(claim.external_score) ? claim.external_score : null,
      contradiction_score: Number.isFinite(claim.contradiction_score) ? claim.contradiction_score : null,
    },
  }));
  const reportSummary = {
    total_claims: Number(documentRecord?.total_claims) || reportResults.length,
    safe: Number(documentRecord?.safe_count) || 0,
    risky: Number(documentRecord?.risky_count) || 0,
    uncertain: Number(documentRecord?.uncertain_count) || 0,
    errors: 0,
    processing_time_ms: Number(documentRecord?.processing_time_ms) || null,
  };
  const riskyClaims = reportResults
    .filter((result) => String(result.verdict || "").toUpperCase() === "RISKY")
    .slice(0, 5)
    .map((result) => ({
      claim: result.claim,
      verdict: result.verdict,
      score: result.score,
      confidence: result.confidence,
    }));
  const documentTitle = documentRecord?.file_name || "Untitled.pdf";
  const overallVerdict = reportSummary.risky > 0 ? "Risky" : reportSummary.uncertain > 0 ? "Uncertain" : "Verified";
  const confidenceValue = reportResults.length > 0
    ? Math.round(reportResults.reduce((sum, item) => sum + (Number(item.confidence) || 0), 0) / reportResults.length)
    : 0;

  const handleGenerate = async () => {
    setStatus("generating");
    try {
      if (!documentRecord) {
        throw new Error("Document details are still loading. Please try again in a moment.");
      }

      const accessToken = await getAccessToken();
      if (!accessToken) {
        throw new Error("Your session is missing or expired. Please sign in again.");
      }

      const response = await fetch(`${apiBaseUrl}/api/generate-report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          document_id: id,
          file_name: documentTitle,
          generated_at: new Date().toISOString(),
          summary: reportSummary,
          risky_claims: riskyClaims,
          results: reportResults,
          include_evidence: includeEvidence,
          include_charts: includeCharts,
          include_reasoning: includeReasoning,
          store_report: false // Don't store yet, ask user first
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to generate report: ${response.statusText}`);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      setReportPdfUrl(url);
      setStatus("ready");
      setShowCloudStorageModal(true);
    } catch (error) {
      console.error("Report generation failed:", error);
      alert("Failed to generate report. Please try again.");
      setStatus("idle");
    }
  };

  const handleStoreToCloud = async () => {
    setIsStoringToCloud(true);
    try {
      const accessToken = await getAccessToken();
      if (!accessToken) {
        throw new Error("Your session is missing or expired. Please sign in again.");
      }

      const response = await fetch(`${apiBaseUrl}/api/store-report`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          document_id: id,
          file_name: documentTitle,
          generated_at: new Date().toISOString(),
          summary: reportSummary,
          risky_claims: riskyClaims,
          results: reportResults,
          include_evidence: includeEvidence,
          include_charts: includeCharts,
          include_reasoning: includeReasoning
        })
      });

      if (!response.ok) {
        throw new Error(`Failed to store report: ${response.statusText}`);
      }

      console.log("✅ Report stored to cloud successfully");
    } catch (error) {
      console.error("Cloud storage failed:", error);
      alert("Warning: Could not store report to cloud, but your PDF is ready to download.");
    } finally {
      setIsStoringToCloud(false);
      setShowCloudStorageModal(false);
    }
  };

  const handleDownload = () => {
    if (reportPdfUrl) {
      const link = document.createElement("a");
      link.href = reportPdfUrl;
      link.download = "vericore-report.pdf";
      link.click();
    }
  };

  const handleCloseModal = () => {
    setShowCloudStorageModal(false);
  };
  return (
    <>
      <CloudStorageModal
        isOpen={showCloudStorageModal}
        onYes={handleStoreToCloud}
        onNo={handleCloseModal}
        isLoading={isStoringToCloud}
      />

      <div className="min-h-screen bg-background p-4 text-foreground md:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        {documentError ? (
          <div className="rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm text-destructive">
            {documentError}
          </div>
        ) : null}
        {
    /* Back Button */
  }
        <Link to={`/app/results/${id}`}>
          <Button variant="ghost" className="gap-2">
            <ArrowLeft className="size-4" />
            Back to Results
          </Button>
        </Link>

        {
    /* Header */
  }
        <div>
          <h1 className="text-3xl font-bold mb-2">Export Report</h1>
          <p className="text-muted-foreground">
            Generate a professional PDF report of your verification analysis
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {
    /* Configuration */
  }
          <div className="lg:col-span-2 space-y-6">
            <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3 }}
  >
              <Card>
                <CardHeader>
                  <CardTitle>Report Configuration</CardTitle>
                  <CardDescription>Customize what to include in your PDF report</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <label className="flex items-center justify-between p-4 rounded-lg border border-border hover:border-primary/50 transition-all cursor-pointer">
                      <div className="flex items-start gap-3">
                        <input
    type="checkbox"
    checked={includeEvidence}
    onChange={(e) => setIncludeEvidence(e.target.checked)}
    className="mt-1"
  />
                        <div>
                          <h4 className="font-medium mb-1">Include Evidence</h4>
                          <p className="text-sm text-muted-foreground">
                            Add supporting evidence and source references
                          </p>
                        </div>
                      </div>
                    </label>

                    <label className="flex items-center justify-between p-4 rounded-lg border border-border hover:border-primary/50 transition-all cursor-pointer">
                      <div className="flex items-start gap-3">
                        <input
    type="checkbox"
    checked={includeReasoning}
    onChange={(e) => setIncludeReasoning(e.target.checked)}
    className="mt-1"
  />
                        <div>
                          <h4 className="font-medium mb-1">Include Reasoning</h4>
                          <p className="text-sm text-muted-foreground">
                            Add detailed AI reasoning and analysis
                          </p>
                        </div>
                      </div>
                    </label>

                    <label className="flex items-center justify-between p-4 rounded-lg border border-border hover:border-primary/50 transition-all cursor-pointer">
                      <div className="flex items-start gap-3">
                        <input
    type="checkbox"
    checked={includeCharts}
    onChange={(e) => setIncludeCharts(e.target.checked)}
    className="mt-1"
  />
                        <div>
                          <h4 className="font-medium mb-1">Include Charts & Visualizations</h4>
                          <p className="text-sm text-muted-foreground">
                            Add confidence distribution and verdict charts
                          </p>
                        </div>
                      </div>
                    </label>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            {
    /* Report Preview */
  }
            <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, delay: 0.1 }}
  >
              <Card>
                <CardHeader>
                  <CardTitle>Report Preview</CardTitle>
                  <CardDescription>Overview of what will be included</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="p-4 rounded-lg bg-secondary/30 border border-border">
                      <h4 className="font-medium mb-2">Executive Summary</h4>
                      <ul className="space-y-1 text-sm text-muted-foreground">
                        <li>• Document: {isLoadingDocument ? "Loading..." : documentTitle}</li>
                        <li>• Total Claims: {isLoadingDocument ? "Loading..." : reportSummary.total_claims}</li>
                        <li>• Verified: {isLoadingDocument ? "Loading..." : `${reportSummary.safe} | Risky: ${reportSummary.risky} | Uncertain: ${reportSummary.uncertain}`}</li>
                        <li>• Average Confidence: {isLoadingDocument ? "Loading..." : `${confidenceValue}%`}</li>
                      </ul>
                    </div>

                    {includeCharts && <div className="p-4 rounded-lg bg-secondary/30 border border-border">
                        <h4 className="font-medium mb-2">Visualizations</h4>
                        <p className="text-sm text-muted-foreground">
                          Verdict distribution chart, confidence score breakdown
                        </p>
                      </div>}

                    <div className="p-4 rounded-lg bg-secondary/30 border border-border">
                      <h4 className="font-medium mb-2">Detailed Claim Analysis</h4>
                      <p className="text-sm text-muted-foreground">
                        Full breakdown of each claim with verdict and confidence
                      </p>
                    </div>

                    {includeReasoning && <div className="p-4 rounded-lg bg-secondary/30 border border-border">
                        <h4 className="font-medium mb-2">AI Reasoning & Signals</h4>
                        <p className="text-sm text-muted-foreground">
                          LLM reasoning, semantic similarity, NLI analysis
                        </p>
                      </div>}

                    {includeEvidence && <div className="p-4 rounded-lg bg-secondary/30 border border-border">
                        <h4 className="font-medium mb-2">Supporting Evidence</h4>
                        <p className="text-sm text-muted-foreground">
                          External sources, references, and reliability scores
                        </p>
                      </div>}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>

          {
    /* Actions & Status */
  }
          <div className="space-y-6">
            <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, delay: 0.2 }}
  >
              <Card>
                <CardHeader>
                  <CardTitle>Export Actions</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {status === "idle" && <>
                      <Button
    variant="primary"
    className="w-full gap-2"
    onClick={handleGenerate}
    disabled={isLoadingDocument || !documentRecord}
  >
                        <FileText className="size-5" />
                        Generate Report
                      </Button>
                      <p className="text-xs text-muted-foreground text-center">
                        Report data is loaded from saved verification records.
                      </p>
                    </>}

                  {status === "generating" && <div className="text-center py-8">
                      <Loader2 className="size-12 animate-spin text-primary mx-auto mb-4" />
                      <p className="font-medium mb-2">Generating Report...</p>
                      <p className="text-sm text-muted-foreground">
                        Compiling analysis and formatting PDF
                      </p>
                    </div>}

                  {status === "ready" && <motion.div
    initial={{ opacity: 0, scale: 0.95 }}
    animate={{ opacity: 1, scale: 1 }}
    transition={{ duration: 0.3 }}
    className="space-y-4"
  >
                      <div className="p-4 rounded-lg bg-success/10 border border-success/20 text-success text-center">
                        <CheckCircle className="size-12 mx-auto mb-2" />
                        <p className="font-medium">Report Ready!</p>
                      </div>

                      <Button
                        variant="primary"
                        className="w-full gap-2"
                        onClick={handleDownload}
                      >
                        <Download className="size-5" />
                        Download PDF
                      </Button>

                      <Button
    variant="ghost"
    className="w-full"
    onClick={() => setStatus("idle")}
  >
                        Regenerate
                      </Button>
                    </motion.div>}
                </CardContent>
              </Card>
            </motion.div>

            {
    /* Document Info */
  }
            <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, delay: 0.3 }}
  >
              <Card>
                <CardHeader>
                  <CardTitle>Document Info</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Document</div>
                    <div className="text-sm font-medium">{isLoadingDocument ? "Loading..." : documentTitle}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Analyzed</div>
                    <div className="text-sm">
                      {isLoadingDocument || !documentRecord?.created_at
                        ? "Loading..."
                        : new Date(documentRecord.created_at).toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Overall Verdict</div>
                    <Badge variant={overallVerdict === "Risky" ? "destructive" : overallVerdict === "Uncertain" ? "warning" : "success"}>
                      {isLoadingDocument ? "Loading..." : overallVerdict}
                    </Badge>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground mb-1">Confidence</div>
                    <div className="text-sm font-semibold">{isLoadingDocument ? "Loading..." : `${confidenceValue}%`}</div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </div>
        </div>
      </div>
      </div>
    </>
  );
}

export { Export };
