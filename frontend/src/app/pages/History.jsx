import { useState } from "react";
import { useEffect } from "react";
import { Link } from "react-router";
import {
  Search,
  FileText,
  Download,
  Eye,
  Calendar,
  Filter,
  Upload,
  Clock
} from "lucide-react";
import { Button } from "../components/Button";
import { Card, CardContent } from "../components/Card";
import { Badge } from "../components/Badge";
import { Input } from "../components/Input";
import { motion } from "motion/react";
import { backendFetch } from "../../lib/backendClient";

function documentConfidence(document) {
  if (Number.isFinite(document?.avg_confidence)) {
    return Math.round(document.avg_confidence);
  }

  const total = Number(document?.total_claims) || 0;
  if (!total) return 0;
  return Math.round(((Number(document.safe_count) || 0) / total) * 100);
}

function documentVerdict(document) {
  const safe = Number(document?.safe_count) || 0;
  const risky = Number(document?.risky_count) || 0;
  const uncertain = Number(document?.uncertain_count) || 0;
  const error = Number(document?.error_count) || 0;

  if (risky > 0) return "Risky";
  if (uncertain > 0) return "Uncertain";
  if (safe > 0) return "Verified";
  if (error > 0) return "Error";
  return "Uncertain";
}

function History() {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterVerdict, setFilterVerdict] = useState("All");
  const [sortBy, setSortBy] = useState("date");
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    backendFetch("/api/documents")
      .then((response) => {
        if (active) {
          setDocuments(response.documents || []);
        }
      })
      .catch((fetchError) => {
        if (active) {
          setError(fetchError.message || "Failed to load history");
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
  }, []);

  const visibleDocuments = documents.filter((item) => (Number(item.total_claims) || 0) > 0);

  const historyItems = visibleDocuments.map((item) => ({
    id: item.id,
    fileName: item.file_name || "Untitled.pdf",
    uploadDate: item.created_at,
    claims: item.total_claims || 0,
    verdict: documentVerdict(item),
    confidence: documentConfidence(item),
    processingTime: item.processing_time_ms ? `${Math.round(item.processing_time_ms / 1000)}s` : "n/a",
  }));

  const filteredHistory = historyItems.filter((item) => {
    const matchesSearch = item.fileName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter = filterVerdict === "All" || item.verdict === filterVerdict;
    return matchesSearch && matchesFilter;
  }).sort((a, b) => {
    if (sortBy === "date") {
      return new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime();
    } else {
      return b.confidence - a.confidence;
    }
  });
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const now = /* @__PURE__ */ new Date();
    const diffTime = Math.abs(now.getTime() - date.getTime());
    const diffDays = Math.floor(diffTime / (1e3 * 60 * 60 * 24));
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays} days ago`;
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };
  return <div className="min-h-screen bg-background p-4 text-foreground md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {
    /* Header */
  }
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold mb-2">Analysis History</h1>
            <p className="text-muted-foreground">View and manage your past document verifications</p>
          </div>
          <Link to="/app/upload">
            <Button variant="primary" className="gap-2">
              <Upload className="size-5" />
              New Upload
            </Button>
          </Link>
        </div>

        {
    /* Stats */
  }
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3 }}
  >
            <Card>
              <CardContent className="p-4">
                <div className="text-2xl font-bold mb-1">{loading ? "..." : visibleDocuments.length}</div>
                <div className="text-xs text-muted-foreground">Total Analyses</div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, delay: 0.1 }}
  >
            <Card>
              <CardContent className="p-4">
                <div className="text-2xl font-bold mb-1 text-success">{loading ? "..." : visibleDocuments.filter((item) => documentVerdict(item) === "Verified").length}</div>
                <div className="text-xs text-muted-foreground">Verified</div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, delay: 0.2 }}
  >
            <Card>
              <CardContent className="p-4">
                <div className="text-2xl font-bold mb-1 text-destructive">{loading ? "..." : visibleDocuments.filter((item) => documentVerdict(item) === "Risky").length}</div>
                <div className="text-xs text-muted-foreground">Risky</div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, delay: 0.3 }}
  >
            <Card>
              <CardContent className="p-4">
                <div className="text-2xl font-bold mb-1">{loading ? "..." : Math.round(historyItems.reduce((sum, a) => sum + a.confidence, 0) / Math.max(1, historyItems.length))} %</div>
                <div className="text-xs text-muted-foreground">Avg. Confidence</div>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {
    /* Search and Filters */
  }
        <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, delay: 0.4 }}
  >
          <Card>
            <CardContent className="p-6">
              <div className="flex flex-col lg:flex-row gap-4">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-muted-foreground" />
                  <Input
    placeholder="Search by document name..."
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

                  <div className="hidden h-8 w-px bg-border mx-2 sm:block" />

                  <select
    value={sortBy}
    onChange={(e) => setSortBy(e.target.value)}
    className="min-h-9 rounded-lg border border-border bg-input-background px-3 py-1 text-sm"
  >
                    <option value="date">Sort by Date</option>
                    <option value="confidence">Sort by Confidence</option>
                  </select>
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>

        {
    /* History List */
  }
        {filteredHistory.length > 0 ? <motion.div
    initial={{ opacity: 0 }}
    animate={{ opacity: 1 }}
    transition={{ duration: 0.4, delay: 0.5 }}
    className="space-y-3"
  >
            {filteredHistory.map((item) => <div key={item.id}>
                <Card className="hover:border-primary/50 transition-all">
                  <CardContent className="p-6">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
                      <div className="flex items-start gap-4 flex-1">
                        <div className="size-12 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                          <FileText className="size-6 text-primary" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="mb-2 break-words font-semibold">{item.fileName}</h3>
                          <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Calendar className="size-4" />
                              {formatDate(item.uploadDate)}
                            </span>
                            <span>{item.claims} claims</span>
                            <span className="flex items-center gap-1">
                              <Clock className="size-4" />
                              {item.processingTime}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between lg:flex-shrink-0">
                        <div className="sm:text-right">
                          <div className="text-sm text-muted-foreground mb-1">Confidence</div>
                          <div className="text-lg font-semibold">{item.confidence}%</div>
                        </div>

                        <Badge
    variant={item.verdict === "Verified" ? "success" : item.verdict === "Risky" ? "destructive" : "warning"}
  >
                          {item.verdict}
                        </Badge>

                        <div className="flex flex-wrap gap-2">
                          <Link to={`/app/results/${item.id}`}>
                            <Button variant="secondary" size="sm" className="gap-2">
                              <Eye className="size-4" />
                              View
                            </Button>
                          </Link>
                          <Link to={`/app/export/${item.id}`}>
                            <Button variant="ghost" size="sm" className="gap-2">
                              <Download className="size-4" />
                            </Button>
                          </Link>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>)}
          </motion.div> : <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.4, delay: 0.5 }}
  >
            <Card>
              <CardContent className="p-12 text-center">
                <Filter className="size-16 mx-auto mb-4 text-muted-foreground opacity-50" />
                <h3 className="text-xl font-semibold mb-2">No analyses found</h3>
                <p className="text-muted-foreground mb-6">
                  Try adjusting your search or filters
                </p>
                <Link to="/app/upload">
                  <Button variant="primary" className="gap-2">
                    <Upload className="size-5" />
                    Upload New Document
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </motion.div>}
      </div>
    </div>;
}
export {
  History
};
