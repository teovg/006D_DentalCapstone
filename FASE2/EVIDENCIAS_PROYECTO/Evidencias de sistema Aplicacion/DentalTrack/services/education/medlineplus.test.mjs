import { describe, it, expect, vi } from 'vitest';
import { normalizeMedlinePlusXml, runMedlinePlusSpanish } from './medlineplus.mjs';

const SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<nlmSearchResult>
  <term>caries</term>
  <count>2</count>
  <list num="2" start="0" per="2">
    <document rank="0" url="https://medlineplus.gov/spanish/toothdecay.html">
      <content name="title">&lt;span class="qt0"&gt;Caries&lt;/span&gt;</content>
      <content name="organizationName">Biblioteca Nacional de Medicina</content>
      <content name="FullSummary">¿Qué es una &lt;span class="qt0"&gt;caries&lt;/span&gt;?&lt;p&gt;La &lt;span class="qt0"&gt;caries&lt;/span&gt; es el daño en la superficie o esmalte de un diente. Ocurre cuando bacterias en la boca fabrican ácido que ataca el esmalte.&lt;/p&gt;</content>
    </document>
    <document rank="1" url="https://evil.example/fake">
      <content name="title">Sitio no oficial</content>
      <content name="FullSummary">No debe aceptarse.</content>
    </document>
  </list>
</nlmSearchResult>`;

describe('MedlinePlus Spanish Web Service parser & client', () => {
  it('extracts clean Spanish summary and accepts only medlineplus.gov HTTPS sources', () => {
    const out = normalizeMedlinePlusXml(SAMPLE_XML, 'Caries');
    expect(out.status).toBe('candidate');
    expect(out.provider).toBe('medlineplus-nih-es');
    expect(out.explanation).toContain('La caries es el daño en la superficie o esmalte de un diente.');
    expect(out.explanation).not.toContain('<span');
    expect(out.sources).toHaveLength(1);
    expect(out.sources[0].url).toBe('https://medlineplus.gov/spanish/toothdecay.html');
    expect(out.sources[0].domain).toBe('medlineplus.gov');
  });

  it('returns insufficient_evidence when MedlinePlus returns zero documents', () => {
    const emptyXml = '<?xml version="1.0"?><nlmSearchResult><count>0</count><list num="0"></list></nlmSearchResult>';
    const out = normalizeMedlinePlusXml(emptyXml, 'Termino inexistente');
    expect(out.status).toBe('insufficient_evidence');
    expect(out.sources).toEqual([]);
  });

  it('queries healthTopicsSpanish with only the sanitized public term', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      text: async () => SAMPLE_XML,
    }));
    const out = await runMedlinePlusSpanish({ term: 'Caries', fetchImpl });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl.mock.calls[0][0]).toContain('db=healthTopicsSpanish&term=Caries');
    expect(out.status).toBe('candidate');
  });

  it('rejects personal/clinical prompt injection before querying MedlinePlus', async () => {
    const fetchImpl = vi.fn();
    await expect(runMedlinePlusSpanish({ term: 'Mi dolor de muela 16', fetchImpl })).rejects.toThrow();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
