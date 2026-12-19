import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Upload as UploadIcon, FileText, CheckCircle, AlertCircle, Loader2 } from "lucide-react";
import { Button } from "../components/Button";
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from "../components/Card";
import { motion, AnimatePresence } from "motion/react";
import { apiBaseUrl, backendFetch, getAccessToken } from "../../lib/backendClient";
const processingSteps = [
  {
    key: "received",
    label: "Request received",
    description: "The backend accepted the upload and initialized the verification job.",
    destination: "Backend API",
  },
  {
    key: "uploading",
    label: "Upload to backend",
    description: "The PDF moves from your browser to the backend API.",
    destination: "Browser -> Backend",
  },
  {
    key: "storing",
    label: "Source storage decision",
    description: "If enabled, the source PDF is uploaded to cloud storage before analysis.",
    destination: "Cloud storage",
  },
  {
    key: "extracting",
    label: "Extract text in memory",
    description: "The backend reads the PDF buffer and extracts text without local temp files.",
    destination: "Backend memory",
  },
  {
    key: "detecting",
    label: "Detect claims",
    description: "Rule-based claim extraction identifies candidate statements from the text.",
    destination: "Rule engine",
  },
  {
    key: "verifying",
    label: "Verify claims",
    description: "Claims are checked with embeddings, evidence search, and NLI scoring.",
    destination: "Embedding service + MongoDB",
  },
  {
    key: "saving",
    label: "Save metadata",
    description: "Document summary data is written to Supabase.",
    destination: "Supabase",
  },
  {
    key: "building",
    label: "Build report",
    description: "A PDF report is generated and can be uploaded to cloud storage if enabled.",
    destination: "Cloud storage + Supabase",
  },
];
function Upload() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const statusPollRef = useRef(null);
  const activeJobIdRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [status, setStatus] = useState("idle");
  const [currentStep, setCurrentStep] = useState("extracting");
  const [fileName, setFileName] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [storeSourceFile, setStoreSourceFile] = useState(false);
  const [storeReport, setStoreReport] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  // LLM feature disabled - detectionMode removed

  useEffect(() => {
    return () => {
      if (statusPollRef.current) {
        clearInterval(statusPollRef.current);
      }
    };
  }, []);

  const clearStatusPoll = () => {
    if (statusPollRef.current) {
      clearInterval(statusPollRef.current);
      statusPollRef.current = null;
    }
  };

  const applyJobStatus = (job) => {
    if (!job) {
      return;
    }

    const normalizedStage = job.stage || "extracting";
    const stageExists = processingSteps.some((step) => step.key === normalizedStage);
    setStatus(job.status === "error" ? "error" : job.status === "complete" ? "complete" : "processing");
    setCurrentStep(stageExists ? normalizedStage : "extracting");
    setProgress(Number.isFinite(job.progress) ? job.progress : 0);

    if (job.status === "complete") {
      clearStatusPoll();
      setProgress(100);
      setCurrentStep("building");
    }

    if (job.status === "error") {
      clearStatusPoll();
      setError(job.detail || job.message || "Verification failed");
    }
  };
  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };
  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFile(files[0]);
    }
  };
  const handleFileInput = (e) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleFile(files[0]);
    }
  };
  const handleFile = async (file) => {
    if (file.type !== "application/pdf" && !file.name.endsWith(".pdf")) {
      setError("Only PDF files are supported");
      setStatus("error");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError("File size must be less than 50MB");
      setStatus("error");
      return;
    }
    setFileName(file.name);
    setError("");
    setStatus("uploading");
    setCurrentStep("uploading");
    setProgress(0);
    try {
      clearStatusPoll();
      const jobId = globalThis.crypto?.randomUUID?.() || `job-${Date.now()}`;
      activeJobIdRef.current = jobId;

      const formData = new FormData();
      formData.append("file", file);
      formData.append("max_claims", "25");
      formData.append("job_id", jobId);
      formData.append("store_source_file", String(storeSourceFile));
      formData.append("store_report", String(storeReport));

      statusPollRef.current = setInterval(async () => {
        try {
          const jobResponse = await backendFetch(`/api/verify-document/status/${jobId}`);
          applyJobStatus(jobResponse.job);
        } catch (pollError) {
          if (pollError.message !== "Job not found") {
            console.warn("[Upload] Status poll failed:", pollError.message);
          }
        }
      }, 1000);

      // Prime the UI immediately.
      applyJobStatus({
        status: "processing",
        stage: "uploading",
        progress: 5,
        message: "Request received",
        detail: "The backend has started processing your file.",
      });

      const response = await backendFetch("/api/verify-document", {
        method: "POST",
        body: formData,
        headers: {
          "x-vericore-job-id": jobId,
        },
      });

      clearStatusPoll();

      setProgress(100);
      setStatus("complete");
      setCurrentStep("building");
      navigate(`/app/results/${response.document_id}`);
    } catch (uploadError) {
      clearStatusPoll();
      setError(uploadError.message || "Verification failed");
      setStatus("error");
    }
  };

  const handleSampleUploadTest = async () => {
    setSampleLoading(true);
    setError("");

    try {
      const accessToken = await getAccessToken();
      const response = await fetch(`${apiBaseUrl}/api/sample-upload-test`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });

      if (!response.ok) {
        throw new Error(`Failed to load sample PDF (${response.status})`);
      }

      const pdfBlob = await response.blob();
      const sampleFile = new File([pdfBlob], "vericore-sample-claims.pdf", {
        type: "application/pdf",
      });

      await handleFile(sampleFile);
    } catch (sampleError) {
      setError(sampleError.message || "Failed to run the sample PDF test");
      setStatus("error");
    } finally {
      setSampleLoading(false);
    }
  };

  const resetUpload = () => {
    setStatus("idle");
    setFileName("");
    setError("");
    setProgress(0);
    setCurrentStep("extracting");
  };
  const currentStepIndex = Math.max(0, processingSteps.findIndex((step) => step.key === currentStep));
  return <div className="min-h-screen bg-background p-4 text-foreground md:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {
    /* Header */
  }
        <div>
          <h1 className="mb-2 text-3xl font-semibold tracking-tight text-foreground">Upload Document</h1>
          <p className="text-muted-foreground">
            Upload a PDF document to verify claims and analyze factual accuracy.
          </p>
        </div>

        {
    /* Upload Area */
  }
        <AnimatePresence mode="wait">
          {status === "idle" || status === "error" ? <motion.div
    key="upload"
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -20 }}
    transition={{ duration: 0.3 }}
  >
              <Card
    className={`shadow-md transition-all ${isDragging ? "border-primary bg-primary/5" : "border-dashed border-slate-300"}`}
    onDragOver={handleDragOver}
    onDragLeave={handleDragLeave}
    onDrop={handleDrop}
  >
                <CardContent className="p-12">
                  <div className="flex flex-col items-center text-center">
                    <div
    className={`mb-6 flex size-20 items-center justify-center rounded-full transition-colors ${isDragging ? "bg-primary text-primary-foreground" : "bg-secondary text-primary"}`}
  >
                      <UploadIcon className="size-10" />
                    </div>

                    <h3 className="text-xl font-semibold mb-2">
                      {isDragging ? "Drop your file here" : "Upload a document"}
                    </h3>
                    <p className="text-muted-foreground mb-6">
                      Drag and drop your PDF file here, or click to browse
                    </p>

                    <input
    ref={fileInputRef}
    type="file"
    accept=".pdf"
    onChange={handleFileInput}
    className="hidden"
  />

                    <Button
    variant="primary"
    onClick={() => fileInputRef.current?.click()}
    className="gap-2"
  >
                      <FileText className="size-5" />
                      Select PDF File
                    </Button>

                    <Button
    variant="secondary"
    onClick={handleSampleUploadTest}
    className="mt-3 gap-2"
    disabled={sampleLoading || status === "uploading" || status === "processing"}
  >
                      {sampleLoading ? <Loader2 className="size-5 animate-spin" /> : <CheckCircle className="size-5" />}
                      Run Sample PDF Test
                    </Button>

                    <div className="mt-6 w-full max-w-md space-y-3 rounded-xl border border-border bg-background/80 p-4 text-left">
                      {/* Detection mode selector disabled - LLM feature disabled for now */}

                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={storeSourceFile}
                          onChange={(e) => setStoreSourceFile(e.target.checked)}
                          className="mt-1"
                        />
                        <div>
                          <p className="text-sm font-medium text-foreground">Store source PDF in cloud</p>
                          <p className="text-xs text-muted-foreground">Only enable this if you want the uploaded file kept in cloud storage.</p>
                        </div>
                      </label>

                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={storeReport}
                          onChange={(e) => setStoreReport(e.target.checked)}
                          className="mt-1"
                        />
                        <div>
                          <p className="text-sm font-medium text-foreground">Store generated report in cloud</p>
                          <p className="text-xs text-muted-foreground">Only enable this if you want the generated PDF report saved to cloud storage.</p>
                        </div>
                      </label>
                    </div>

                    <p className="text-xs text-muted-foreground mt-6">
                      Supported format: PDF • Maximum size: 50MB
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Sample test loads a practical PDF that exercises text extraction, OCR fallback, and hybrid claim verification.
                    </p>
                  </div>
                </CardContent>
              </Card>

              {status === "error" && <motion.div
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    className="flex items-center gap-2 p-4 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive"
  >
                  <AlertCircle className="size-5 flex-shrink-0" />
                  <p>{error}</p>
                </motion.div>}
            </motion.div> : <motion.div
    key="processing"
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -20 }}
    transition={{ duration: 0.3 }}
  >
            <Card className="shadow-md">
                <CardHeader>
                  <CardTitle>Processing Document</CardTitle>
                  <CardDescription>{fileName}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  {
    /* Upload Progress */
  }
                  {(status === "uploading" || status === "processing") && <div>
                      <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                        <div className="flex items-center justify-between text-sm mb-3">
                          <span className="font-medium text-foreground">Processing pipeline</span>
                          <span className="text-muted-foreground">{progress}%</span>
                        </div>
                        <div className="h-2 bg-secondary rounded-full overflow-hidden">
                          <motion.div
    className="h-full bg-primary"
    initial={{ width: 0 }}
    animate={{ width: `${progress}%` }}
    transition={{ duration: 0.3 }}
  />
                        </div>
                          <p className="mt-3 text-sm text-muted-foreground">
                          File uploaded. The backend now extracts text, runs hybrid claim detection with optional LLM refinement, verifies claims, and saves summary data in Supabase. Cloud storage runs only if you enable it above.
                        </p>
                      </div>
                    </div>}

                  {
    /* Processing Steps */
  }
                  {(status === "processing" || status === "complete" || status === "uploading") && <div className="space-y-4">
                      <div className="rounded-xl border bg-card p-4">
                        <div className="flex items-center justify-between gap-3 mb-2">
                          <div>
                            <p className="text-sm font-medium text-foreground">Current step</p>
                            <p className="text-sm text-muted-foreground">
                              {processingSteps[currentStepIndex]?.description || "Preparing verification pipeline..."}
                            </p>
                          </div>
                          <div className="text-right text-xs text-muted-foreground">
                            <div>{processingSteps[currentStepIndex]?.destination || "Pipeline"}</div>
                            <div className="mt-1">{progress}% complete</div>
                          </div>
                        </div>
                      </div>

                      {processingSteps.map((step, index) => {
    const stepIndex = processingSteps.findIndex(
      (s) => s.key === currentStep
    );
    const isComplete = index < stepIndex || status === "complete";
    const isCurrent = step.key === currentStep && (status === "processing" || status === "uploading");
    return <motion.div
      key={step.key}
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, delay: index * 0.1 }}
      className="flex items-center gap-4"
    >
                            <div
      className={`size-10 rounded-full flex items-center justify-center flex-shrink-0 transition-all ${isComplete ? "bg-success/20 text-success" : isCurrent ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"}`}
    >
                              {isComplete ? <CheckCircle className="size-5" /> : isCurrent ? <Loader2 className="size-5 animate-spin" /> : <span className="text-sm">{index + 1}</span>}
                            </div>
                            <div className="flex-1">
                              <p className={`transition-all ${isComplete || isCurrent ? "text-foreground font-medium" : "text-muted-foreground"}`}>
                                {step.label}
                              </p>
                              <p className="text-xs text-muted-foreground mt-1">
                                {step.description}
                              </p>
                              <p className="text-xs text-muted-foreground/80 mt-1">
                                Goes to: {step.destination}
                              </p>
                            </div>
                          </motion.div>;
  })}
                    </div>}

                  {status === "complete" && <motion.div
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    className="flex items-center gap-2 p-4 rounded-lg bg-success/10 border border-success/20 text-success"
  >
                      <CheckCircle className="size-5 flex-shrink-0" />
                      <p>Analysis complete! Redirecting to results...</p>
                    </motion.div>}
                </CardContent>
              </Card>
            </motion.div>}
        </AnimatePresence>

        {
    /* Info Cards */
  }
        {status === "idle" && <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.4, delay: 0.2 }}
    className="grid md:grid-cols-3 gap-4"
  >
            <Card className="shadow-md">
              <CardContent className="p-6">
                <div className="text-center">
                  <div className="text-2xl font-bold text-primary mb-2">30-90s</div>
                  <p className="text-sm text-muted-foreground">Typical processing time</p>
                </div>
              </CardContent>
            </Card>
            <Card className="shadow-md">
              <CardContent className="p-6">
                <div className="text-center">
                  <div className="text-2xl font-bold text-primary mb-2">Legal AI</div>
                  <p className="text-sm text-muted-foreground">Explainable contract review</p>
                </div>
              </CardContent>
            </Card>
            <Card className="shadow-md">
              <CardContent className="p-6">
                <div className="text-center">
                  <div className="text-2xl font-bold text-primary mb-2">AI-Powered</div>
                  <p className="text-sm text-muted-foreground">Multi-signal analysis</p>
                </div>
              </CardContent>
            </Card>
          </motion.div>}
      </div>
    </div>;
}
export {
  Upload
};
