import { publicSourceUrl, publicTerm } from './web.mjs';

const MEDLINEPLUS_ENDPOINT = 'https://wsearch.nlm.nih.gov/ws/query';

function decodeXmlEntities(raw) {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

function stripHtml(raw) {
  return decodeXmlEntities(raw)
    .replace(/<\/(p|li|h[1-6]|div|br)>/gi, '. ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/\.\s*\./g, '.')
    .replace(/\?\s*\./g, '?')
    .trim();
}

function summarizePlainText(text, maxChars = 420) {
  if (!text) return '';
  // Skip leading rhetorical headings like "¿Qué es una caries?" when followed by the definition.
  const withoutLeadQuestion = text.replace(/^¿[^?]{3,90}\?\s*/u, '').trim() || text;
  const sentences = withoutLeadQuestion.match(/[^.!?]+[.!?]+/g) ?? [withoutLeadQuestion];
  let out = '';
  for (const s of sentences) {
    const clean = s.trim();
    if (!clean) continue;
    const next = out ? `${out} ${clean}` : clean;
    if (next.length > maxChars && out) break;
    out = next;
    if (out.length >= 220) break;
  }
  return out.length > maxChars ? `${out.slice(0, maxChars - 1).trimEnd()}…` : out;
}

export function normalizeMedlinePlusXml(xml, term) {
  const empty = {
    status: 'insufficient_evidence',
    term,
    explanation: '',
    sources: [],
    provider: 'medlineplus-nih-es',
  };
  if (typeof xml !== 'string' || !xml.includes('<nlmSearchResult')) return empty;

  const docs = [...xml.matchAll(/<document\b[^>]*\burl="([^"]+)"[^>]*>([\s\S]*?)<\/document>/gi)];
  if (!docs.length) return empty;

  const sources = [];
  let bestExplanation = '';

  for (const match of docs) {
    const rawUrl = decodeXmlEntities(match[1]);
    const location = publicSourceUrl(rawUrl);
    if (!location || !/(?:^|\.)medlineplus\.gov$/i.test(location.domain)) continue;

    const inner = match[2];
    const readField = (name) => {
      const m = inner.match(new RegExp(`<content\\b[^>]*name="${name}"[^>]*>([\\s\\S]*?)<\\/content>`, 'i'));
      return m ? stripHtml(m[1]) : '';
    };

    const title = readField('title') || readField('altTitle') || term;
    const summary = readField('FullSummary') || readField('snippet');

    if (!bestExplanation && summary) {
      bestExplanation = summarizePlainText(summary);
    }
    if (!sources.some((s) => s.url === location.url)) {
      sources.push({
        id: `M${sources.length + 1}`,
        title: `${title} — MedlinePlus (NIH)`,
        domain: location.domain,
        url: location.url,
      });
    }
    if (sources.length >= 3) break;
  }

  if (!bestExplanation || !sources.length) return empty;
  return {
    status: 'candidate',
    term,
    explanation: bestExplanation,
    sources,
    provider: 'medlineplus-nih-es',
  };
}

export async function runMedlinePlusSpanish({ term: input, fetchImpl = fetch }) {
  const term = publicTerm(input);
  const url = `${MEDLINEPLUS_ENDPOINT}?db=healthTopicsSpanish&term=${encodeURIComponent(term)}&retmax=3`;
  const response = await fetchImpl(url, {
    method: 'GET',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
    headers: { Accept: 'application/xml, text/xml;q=0.9' },
  });
  if (!response.ok) {
    throw new Error(`MedlinePlus API: HTTP ${response.status}.`);
  }
  const xml = await response.text();
  return normalizeMedlinePlusXml(xml, term);
}
