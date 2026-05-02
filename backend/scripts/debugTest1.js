const axios = require('axios');
const { createClient } = require('@supabase/supabase-js');

const supabaseURL = 'https://usmioqixpfhyneiemhvg.supabase.co';
const supabaseAnon = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVzbWlvcWl4cGZoeW5laWVtaHZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc2NTA3OTMsImV4cCI6MjA5MzIyNjc5M30.l9zmb_-eOXJr6htKXNiQKC1ajL6yX33tikLs_uXo_Hk';
const supabase = createClient(supabaseURL, supabaseAnon);

(async function(){
  const email = `debug-${Date.now()}@test.local`;
  const password = 'TestPassword123!';
  console.log('Signing up', email);
  await supabase.auth.signUp({ email, password });
  const { data: signIn } = await supabase.auth.signInWithPassword({ email, password });
  console.log('Signed in:', !!signIn?.session?.access_token, signIn?.user?.id);

  const FormData = require('form-data');
  const form = new FormData();
  const pdf = Buffer.from(`%PDF-1.4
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
<< /Length 200 >>
stream
BT
/F1 12 Tf
50 750 Td
(Hello world) Tj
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
0000000523 00000 n
trailer
<< /Size 6 /Root 1 0 R >>
startxref
598
%%EOF`,'utf8');
  form.append('file', pdf, { filename: 'debug.pdf', contentType: 'application/pdf' });
  form.append('max_claims', '10');

  const res = await axios.post('http://localhost:5000/api/verify-document', form, {
    headers: { ...form.getHeaders(), Authorization: `Bearer ${signIn.session.access_token}` },
    timeout: 120000,
  });

  console.log('Verify response summary:', res.data.summary);
  console.log('Cloud info:', Object.keys(res.data.cloud));
  console.log('Document record raw:', res.data.document_record);

  const { data: docs } = await createClient(supabaseURL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY).from('documents').select('*').eq('user_id', signIn.user.id).order('created_at',{ascending:false}).limit(5);
  console.log('Docs lookup via service role:', docs);

  const { data: claims } = await createClient(supabaseURL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY).from('claims').select('*').eq('user_id', signIn.user.id).limit(10);
  console.log('Claims lookup via service role:', claims?.length);

})();
