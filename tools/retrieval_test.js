const fs = require('fs');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:5000';
const HEALTH = `${BASE}/api/health`;
const VERIFY = `${BASE}/api/verify`;

const tests = [
  // Contract Law core tests (as requested)
  'Party shall compensate losses caused by breach.',
  'A minor enters into a contract.',
  'Contract formed without consideration.',
  'Agent acting on behalf of principal.',
  'Pledge of goods as security.',

  // Additional related variations to increase coverage
  'The seller shall pay damages for breach of contract.',
  'An agreement is made with a minor.',
  'The agreement was made without any consideration.',
  'An agent binds the principal by signing on their behalf.',
  'Goods are pledged as collateral against the loan.',

  // More diverse legal claims
  'A contract entered into under undue influence is voidable.',
  'A false statement in a contract amounts to fraud.',
  'The termination of the contract requires notice.',
  'The parties may rescind the contract and seek compensation.',
  'A written agreement is required for transfer of immovable property.',

  // Edge cases
  'This agreement is effective immediately upon signature.',
  'The tenant must pay rent every month.',
  'Landlord can evict without notice.',
  'The buyer accepts goods as-is, no warranty.',
  'Parties agree to arbitrate disputes.'
];

async function waitForHealth(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(HEALTH, { method: 'GET' });
      if (r.ok) {
        console.log('Backend health OK');
        return true;
      }
    } catch (e) {
      // ignore
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('Backend did not become healthy in time');
}

async function run() {
  try {
    await waitForHealth();
  } catch (err) {
    console.error('Health check failed:', err.message);
    process.exit(2);
  }

  const results = [];

  for (const q of tests) {
    console.log('Testing:', q);
    let attempt = 0;
    let ok = false;
    let respJson = null;
    while (attempt < 4 && !ok) {
      attempt++;
      try {
        const r = await fetch(VERIFY, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: q }),
        });
        if (!r.ok) {
          const txt = await r.text();
          console.warn('Verify call failed', r.status, txt);
          await new Promise((r) => setTimeout(r, 500 * attempt));
        } else {
          respJson = await r.json();
          ok = true;
        }
      } catch (e) {
        console.warn('Request error, retrying...', e.message);
        await new Promise((r) => setTimeout(r, 500 * attempt));
      }
    }

    const entry = {
      query: q,
      ok: !!respJson,
      verdict: respJson?.verdict || respJson?.verdict_label || null,
      verdict_label: respJson?.verdict_label || null,
      legal_match_quality: respJson?.legal_match_quality || null,
      evidence_strength: respJson?.evidence_strength || null,
      legal_references: Array.isArray(respJson?.legal_references) ? respJson.legal_references.map(l => ({ section: l.section, act: l.act, similarity: l.similarity })) : [],
      top_similarity: 0,
      raw: respJson || null,
    };

    if (entry.legal_references.length) {
      entry.top_similarity = Math.max(...entry.legal_references.map(r => Number(r.similarity || 0)));
    }

    results.push(entry);
    // write intermediate results to file so partial progress is preserved
    fs.writeFileSync('retrieval_report.json', JSON.stringify({ generated_at: new Date().toISOString(), results }, null, 2));
    await new Promise((r) => setTimeout(r, 200));
  }

  console.log('Completed tests. Report written to retrieval_report.json');
}

run().catch((err) => {
  console.error('Test run failed:', err);
  process.exit(1);
});
