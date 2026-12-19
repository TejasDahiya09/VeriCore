import React from "react";
import { Card, CardContent } from "../components/Card";
import { Badge } from "../components/Badge";
import { FileText } from "lucide-react";

function LegalDocs() {
  return (
    <div className="min-h-screen p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex size-12 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <FileText className="size-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">VeriCore — Recommended Document Types & Guidance</h1>
            <p className="text-muted-foreground">Positioning, scope, and recommended sources for legal document verification.</p>
          </div>
        </div>

        <Card>
          <CardContent>
            <h3 className="text-lg font-semibold">Positioning</h3>
            <p className="mt-2">“VeriCore is an AI-assisted legal document intelligence and verification platform designed to analyze agreements, contracts, and legal documents using clause validation, semantic analysis, and multi-signal verification.”</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <h3 className="text-lg font-semibold">Best Initial Document Types</h3>
            <ul className="mt-3 space-y-2">
              <li><strong>1. Rent / Lease Agreements</strong> — structured clauses, tenant/landlord, rent, term, deposit, termination.</li>
              <li><strong>2. Employment Contracts</strong> — salary, notice period, confidentiality, working terms.</li>
              <li><strong>3. NDAs</strong> — confidentiality, jurisdiction, term.</li>
              <li><strong>4. Service Agreements</strong> — payment, deliverables, liability.</li>
              <li><strong>5. Sale / Purchase Agreements</strong> — buyer/seller, payment structure, property details.</li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <h3 className="text-lg font-semibold">What to Avoid Initially</h3>
            <p className="mt-2">Court judgments, criminal law, constitutional interpretation, legal advice generation, signature authenticity, forgery detection.</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <h3 className="text-lg font-semibold">Sources for Real Legal Documents</h3>
            <ul className="mt-3 space-y-2">
              <li><strong>Indian Government portals</strong> — templates, public forms.</li>
              <li><strong>Indian Kanoon</strong> — clause examples and wording (use responsibly).</li>
              <li><strong>LawRato, VakilSearch, LegalDesk</strong> — templates and drafting style.</li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <h3 className="text-lg font-semibold">Building a Verified Clause Library</h3>
            <p className="mt-2">Recommended structure under <code>/legal_knowledge_base</code> with per-document-type JSON for required, optional, risky clauses and a folder of valid samples.</p>
            <div className="mt-3">
              <Badge variant="secondary">Example</Badge>
              <pre className="mt-2 text-sm bg-slate-50 p-3 rounded">{
`{
  "document_type": "rent_agreement",
  "required_clauses": [
    { "name": "Parties Clause", "keywords": ["landlord","tenant"] },
    { "name": "Rent Clause", "keywords": ["monthly rent","payment"] }
  ]
}`}
              </pre>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <h3 className="text-lg font-semibold">Checks VeriCore Should Perform</h3>
            <ul className="mt-2 space-y-2">
              <li><strong>Structural verification:</strong> missing clauses/fields, invalid formatting.</li>
              <li><strong>Semantic verification:</strong> contradictory terms, clause inconsistency, unusual wording.</li>
              <li><strong>Legal compliance:</strong> jurisdiction mismatch, missing mandatory clauses.</li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardContent>
            <h3 className="text-lg font-semibold">MVP Roadmap</h3>
            <ol className="mt-2 list-decimal list-inside space-y-1">
              <li>Legal Clause Dataset</li>
              <li>Clause Taxonomy</li>
              <li>Verification Rules Engine</li>
              <li>Legal Embedding Knowledge Base</li>
              <li>Risk Classification System</li>
            </ol>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export { LegalDocs };
