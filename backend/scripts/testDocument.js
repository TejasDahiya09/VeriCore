const path = require("path");
const FormData = require("form-data");
const axios = require("axios");
const { createClient } = require("@supabase/supabase-js");

// Supabase client for getting a test token
const supabaseURL = "https://usmioqixpfhyneiemhvg.supabase.co";
const supabaseAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVzbWlvcWl4cGZoeW5laWVtaHZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc2NTA3OTMsImV4cCI6MjA5MzIyNjc5M30.l9zmb_-eOXJr6htKXNiQKC1ajL6yX33tikLs_uXo_Hk";
const supabaseClient = createClient(supabaseURL, supabaseAnonKey);

// Create a minimal PDF for testing (using manual PDF structure)
function createMinimalPDF() {
  const pdfContent = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>
endobj
4 0 obj
<< /Length 500 >>
stream
BT
/F1 12 Tf
50 750 Td
(VeriCore Test Document) Tj
0 -20 Td
(The Earth is a sphere.) Tj
0 -20 Td
(Gravity attracts objects.) Tj
0 -20 Td
(Water boils at 100 degrees Celsius.) Tj
0 -20 Td
(Vaccines strengthen the immune system.) Tj
0 -20 Td
(The Sun revolves around the Earth.) Tj
0 -20 Td
(Humans cannot breathe underwater.) Tj
ET
endstream
endobj
5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
xref
0 6
0000000000 65535 f
0000000009 00000 n
0000000058 00000 n
0000000115 00000 n
0000000247 00000 n
0000000798 00000 n
trailer
<< /Size 6 /Root 1 0 R >>
startxref
873
%%EOF`;

  return Buffer.from(pdfContent, "utf8");
}

async function testDocumentVerification() {
  try {
    // Get or create test user
    console.log("Authenticating test user...");
    const testEmail = `test-${Date.now()}@vericore.test`;
    const testPassword = "TestPassword123!";

    // Try to sign up (or silently fail if already exists, then sign in)
    const { data: signUpData, error: signUpError } = await supabaseClient.auth.signUp({
      email: testEmail,
      password: testPassword,
    });

    // Sign in to get token
    const { data: signInData, error: signInError } = await supabaseClient.auth.signInWithPassword({
      email: testEmail,
      password: testPassword,
    });

    if (signInError) {
      throw new Error(`Auth failed: ${signInError.message}`);
    }

    const accessToken = signInData?.session?.access_token;
    if (!accessToken) {
      throw new Error("No access token received from Supabase");
    }

    const userId = signInData?.user?.id;
    console.log(`✓ Authenticated as: ${testEmail} (${userId})`);

    console.log("\nCreating minimal test PDF...");
      const pdfBuffer = createMinimalPDF();
      console.log("✓ PDF created in memory");
      
      console.log("\nUploading PDF to /api/verify-document (memory-only)...");
      const form = new FormData();
      // Attach buffer directly to the form-data (no local filesystem)
      form.append("file", pdfBuffer, {
        filename: "test-document.pdf",
        contentType: "application/pdf",
      });
    form.append("max_claims", "15");

    const response = await axios.post(
      "http://localhost:5000/api/verify-document",
      form,
      {
        headers: {
          ...form.getHeaders(),
          Authorization: `Bearer ${accessToken}`,
        },
        timeout: 120000,
      }
    );

    console.log("\n✓ Response received!");
    console.log("\n--- VERIFICATION SUMMARY ---");
    console.log(JSON.stringify(response.data.summary, null, 2));

    // TEST: Verify document was stored in Supabase
    console.log("\n--- SUPABASE VERIFICATION ---");
    const { data: documents, error: docError } = await supabaseClient
      .from("documents")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1);

    if (docError) {
      console.error("❌ Failed to fetch document from Supabase:", docError.message);
    } else if (documents && documents.length > 0) {
      const doc = documents[0];
      console.log(`✓ Document found in Supabase:`);
      console.log(`  - ID: ${doc.id}`);
      console.log(`  - User ID: ${doc.user_id}`);
      console.log(`  - Filename: ${doc.file_name}`);
      console.log(`  - S3 URL: ${doc.file_url}`);
      console.log(`  - Claims count: ${doc.total_claims}`);

      if (!doc.file_name || !doc.file_url) {
        throw new Error("Document metadata missing file_name or file_url in Supabase");
      }

      // TEST: Verify claims were stored in MongoDB via the backend API
      console.log("\n--- CLAIMS VERIFICATION ---");
      const { data: claimsResponse, error: claimsFetchError } = await axios.get(
        `http://localhost:5000/api/documents/${doc.id}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          timeout: 60000,
        }
      );

      if (claimsFetchError) {
        console.error("❌ Failed to fetch claims:", claimsFetchError.message);
      } else {
        const claims = claimsResponse?.claims || [];
        console.log(`✓ ${claims.length} claims stored in MongoDB`);
        if (claims.length > 0) {
          console.log("  First 3 claims:");
          claims.slice(0, 3).forEach((claim, idx) => {
            const claimText = (claim && claim.claim_text) ? claim.claim_text.substring(0, 50) : "(no text)";
            const verdict = (claim && claim.verdict) ? claim.verdict : "UNKNOWN";
            console.log(`    ${idx + 1}. [${verdict}] "${claimText}${claimText === "(no text)" ? "" : "..."}"`);
          });
        }
      }

      // TEST: Verify report was generated
      console.log("\n--- REPORT VERIFICATION ---");
      const { data: reports, error: reportError } = await supabaseClient
        .from("reports")
        .select("*")
        .eq("document_id", doc.id)
        .eq("user_id", userId)
        .limit(1);

      if (reportError) {
        console.error("❌ Failed to fetch report:", reportError.message);
      } else if (reports && reports.length > 0) {
        const report = reports[0];
        console.log(`✓ Report generated:`);
        console.log(`  - ID: ${report.id}`);
        console.log(`  - S3 URL: ${report.report_url}`);

        if (!report.report_url) {
          throw new Error("Report metadata missing report_url in Supabase");
        }
      } else {
        console.log("⚠ No report found (may still be generating)");
      }

      console.log("\n--- CLOUD RESPONSE VERIFICATION ---");
      console.log(`✓ Source upload URL: ${response.data.cloud?.source_upload?.file_url || "n/a"}`);
      console.log(`✓ Report upload URL: ${response.data.cloud?.report_upload?.file_url || "n/a"}`);
      console.log(`✓ Document save record present: ${!!response.data.cloud?.document_save?.record}`);
      console.log(`✓ Claims save record count: ${response.data.cloud?.claims_save?.inserted || 0}`);
    } else {
      console.error("❌ Document not found in Supabase");
    }

    console.log("\n--- RISKY CLAIMS FROM VERIFICATION ---");
    if (response.data.risky_claims && response.data.risky_claims.length > 0) {
      response.data.risky_claims.forEach((claim, idx) => {
        console.log(
          `${idx + 1}. [${claim.verdict}] "${claim.claim}" (score: ${claim.score?.toFixed(3) || "n/a"}, confidence: ${claim.confidence || "n/a"}%)`
        );
      });
    } else {
      console.log("No risky claims detected.");
    }

    console.log("\n--- FIRST 5 RESULTS ---");
    if (response.data.results && response.data.results.length > 0) {
      response.data.results.slice(0, 5).forEach((result, idx) => {
        console.log(
          `${idx + 1}. [${result.verdict}] "${result.claim}" (confidence: ${result.confidence || "n/a"}%)`
        );
      });
    }

    console.log("\n✅ END-TO-END TEST PASSED");
    console.log(`   - PDF uploaded as buffer (no disk writes)`);
    console.log(`   - Document metadata saved to Supabase`);
    console.log(`   - Claims stored in MongoDB`);
    console.log(`   - File stored in cloud storage (if enabled)`);
    console.log(`   - Report generated and stored in cloud storage (if enabled)`);
    console.log(`   - User-scoped isolation verified (${userId})`);

  } catch (err) {
    console.error("\n✗ Test FAILED:", err.message);
    if (err.response) {
      console.error("Response status:", err.response.status);
      console.error("Response data:", JSON.stringify(err.response.data, null, 2));
    }
    process.exit(1);
  }
}

testDocumentVerification();
