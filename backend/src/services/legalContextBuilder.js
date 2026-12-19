/**
 * Build a structured legal context string suitable for LLM prompts from an
 * array of retrieved legal sections.
 */
function buildLegalContext(retrievedSections = []) {
  if (!Array.isArray(retrievedSections) || retrievedSections.length === 0) {
    return "";
  }

  const parts = ["Relevant Law:"]; 

  retrievedSections.forEach((s, idx) => {
    const sec = s.section_number || s.section || `#${idx + 1}`;
    const act = s.act_name || s.act || "(Unknown Act)";
    const title = s.title ? ` - ${s.title}` : "";
    const header = `Section ${sec}${title} — ${act}`;
    parts.push(header);
    parts.push(s.official_text || s.text || "(no official text available)");
    if (s.citation) parts.push(`Citation: ${s.citation}`);
    parts.push("\n");
  });

  return parts.join("\n");
}

module.exports = {
  buildLegalContext,
};
