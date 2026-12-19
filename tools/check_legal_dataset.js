const mongoose = require('mongoose');
require('dotenv').config({ path: './backend/.env' });

const MONGO_URI = process.env.MONGO_URI;
if (!MONGO_URI) {
  console.error('MONGO_URI not found in env');
  process.exit(2);
}

async function main() {
  await mongoose.connect(MONGO_URI, { dbName: 'vericoreDB', useNewUrlParser: true, useUnifiedTopology: true });
  const db = mongoose.connection.db;
  const coll = db.collection('legal_knowledge');

  const tests = [
    { name: 'Section 73', query: { section_number: { $in: ['Section 73', '73', 73] } } },
    { name: 'Section 11', query: { section_number: { $in: ['Section 11', '11', 11] } } },
    { name: 'Section 25', query: { section_number: { $in: ['Section 25', '25', 25] } } },
    { name: 'Sections 172-179', query: { section_number: { $in: [172, '172', 'Section 172'] } } },
    { name: 'Sections 182-188', query: { section_number: { $in: [182, '182', 'Section 182'] } } },
  ];

  for (const t of tests) {
    const count = await coll.countDocuments(t.query);
    console.log(`${t.name}: ${count} documents`);
    if (count > 0) {
      const docs = await coll.find(t.query).limit(5).toArray();
      docs.forEach(d => console.log(' -', d.section_number || d.section, '| act:', d.act_name || d.act || d.act_title));
    }
  }

  await mongoose.disconnect();
}

main().catch((e) => { console.error(e); process.exit(1); });
