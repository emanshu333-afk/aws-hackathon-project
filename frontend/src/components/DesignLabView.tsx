import { useState } from 'react';
import type { EligibilityCondition, Language, TextScale } from '../types/yojana';
import { t } from '../i18n/translations';
import { BrandMark } from './BrandMark';
import { EligibilityStamp, PathProgressStrip } from './FairShareMotifs';

interface DesignLabViewProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  textScale: TextScale;
  onChangeTextScale: (scale: TextScale) => void;
}

const SAMPLE_CONDITIONS: EligibilityCondition[] = [
  {
    id: 'lab-1',
    label: { en: 'Age >= 18 confirmed', hi: 'आयु >= 18 पुष्ट', pa: 'ਉਮਰ >= 18 ਪੁਸ਼ਟ' },
    status: 'satisfied',
    citizenFactLabel: { en: 'Age', hi: 'आयु', pa: 'ਉਮਰ' },
    citizenFactValue: { en: '19 years', hi: '19 वर्ष', pa: '19 ਸਾਲ' },
    citizenFactProvenance: 'officially_verified',
    backendRuleApplied: { en: 'Age >= 18', hi: 'आयु >= 18', pa: 'ਉਮਰ >= 18' },
    officialQuote: 'Minimum age 18 years on cut-off date.',
    officialQuoteLanguage: 'en',
    issuingAuthority: { en: 'Ministry Sample', hi: 'मंत्रालय नमूना', pa: 'ਮੰਤਰਾਲਾ ਨਮੂਨਾ' },
    sourceTitle: { en: 'Sample Circular', hi: 'नमूना परिपत्र', pa: 'ਨਮੂਨਾ ਪੱਤਰ' },
    sourceUrl: 'https://scholarships.gov.in/',
    verifiedDate: '2026-10-18',
  },
  {
    id: 'lab-2',
    label: { en: 'Income document pending', hi: 'आय प्रमाण लंबित', pa: 'ਆਮਦਨ ਸਬੂਤ ਬਾਕੀ' },
    status: 'unconfirmed',
    citizenFactLabel: { en: 'Income', hi: 'आय', pa: 'ਆਮਦਨ' },
    citizenFactValue: { en: 'Needs confirmation', hi: 'पुष्टि आवश्यक', pa: 'ਪੁਸ਼ਟੀ ਲੋੜੀਂਦੀ' },
    citizenFactProvenance: 'self_reported',
    backendRuleApplied: { en: 'Income <= 4.5L', hi: 'आय <= 4.5L', pa: 'ਆਮਦਨ <= 4.5L' },
    officialQuote: 'Gross parental income up to Rs. 4.5 lakh per annum.',
    officialQuoteLanguage: 'en',
    issuingAuthority: { en: 'Ministry Sample', hi: 'मंत्रालय नमूना', pa: 'ਮੰਤਰਾਲਾ ਨਮੂਨਾ' },
    sourceTitle: { en: 'Sample Circular', hi: 'नमूना परिपत्र', pa: 'ਨਮੂਨਾ ਪੱਤਰ' },
    sourceUrl: 'https://scholarships.gov.in/',
    verifiedDate: '2026-10-18',
  },
  {
    id: 'lab-3',
    label: { en: 'Other scholarship conflict', hi: 'अन्य छात्रवृत्ति टकराव', pa: 'ਹੋਰ ਵਜ਼ੀਫ਼ਾ ਟਕਰਾਅ' },
    status: 'failed',
    citizenFactLabel: { en: 'Benefits', hi: 'लाभ', pa: 'ਲਾਭ' },
    citizenFactValue: { en: 'Receiving State Merit', hi: 'राज्य मेरिट सक्रिय', pa: 'ਰਾਜ ਵਜ਼ੀਫ਼ਾ ਜਾਰੀ' },
    citizenFactProvenance: 'self_reported',
    backendRuleApplied: { en: 'No concurrent scholarship', hi: 'दोहरी छात्रवृत्ति वर्जित', pa: 'ਦੋਹਰਾ ਵਜ਼ੀਫ਼ਾ ਵਰਜਿਤ' },
    officialQuote: 'Not availing benefit of any other scholarship scheme.',
    officialQuoteLanguage: 'en',
    issuingAuthority: { en: 'Ministry Sample', hi: 'मंत्रालय नमूना', pa: 'ਮੰਤਰਾਲਾ ਨਮੂਨਾ' },
    sourceTitle: { en: 'Sample Circular', hi: 'नमूना परिपत्र', pa: 'ਨਮੂਨਾ ਪੱਤਰ' },
    sourceUrl: 'https://scholarships.gov.in/',
    verifiedDate: '2026-10-18',
  },
];

const SWATCHES = [
  { name: 'Warm Ivory Canvas (--bg-canvas)', hex: '#FBF8F2', ink: '#1A1715', ratio: '16.8:1 with Charcoal Ink' },
  { name: 'Header Bone (--bg-header)', hex: '#FAF7F1', ink: '#1A1715', ratio: '16.5:1 with Charcoal Ink' },
  { name: 'Press Sheet (--bg-surface)', hex: '#FFFFFF', ink: '#1A1715', ratio: '17.8:1 with Charcoal Ink' },
  { name: 'Travertine Card (--bg-surface-subtle)', hex: '#EFE7D8', ink: '#1A1715', ratio: '14.5:1 with Charcoal Ink' },
  { name: 'Burnt Terracotta (--accent-primary)', hex: '#B8431B', ink: '#FFFFFF', ratio: '5.4:1 White on Terracotta' },
  { name: 'Positive Outcome (--eligible)', hex: '#1A6343', ink: '#FFFFFF', ratio: '7.1:1 with White' },
  { name: 'Attention (--needs-info)', hex: '#855208', ink: '#FFFFFF', ratio: '5.8:1 on Canvas' },
  { name: 'Blocking Error (--error)', hex: '#982D26', ink: '#FFFFFF', ratio: '6.9:1 on Canvas' },
];

export function DesignLabView({
  lang,
  onChangeLang,
  textScale,
  onChangeTextScale,
}: DesignLabViewProps) {
  const [stampReplayCount, setStampReplayCount] = useState(0);
  const [selectedLabRule, setSelectedLabRule] = useState('lab-1');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <header style={{ borderBottom: '2px solid var(--ink-primary)', paddingBottom: '0.85rem' }}>
        <p className="eyebrow">Design Study · /design-lab</p>
        <h1 className="editorial-heading" style={{ fontSize: '1.85rem', marginBottom: '0.35rem' }}>
          FairShare Visual System & Multi-Script Specimen
        </h1>
        <p style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
          Verify rendered Latin, Devanagari, and Gurmukhi typography, 60/30/10 paper-and-ink tokens, folded-page cards, path strip, and rubber stamp.
        </p>
      </header>

      {/* Brand Mark + Language/Text Scale controls */}
      <section className="surface-panel" style={{ padding: '1.25rem', display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center' }}>
        <BrandMark lang={lang} animated />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
          <div className="lang-toggle" role="group" aria-label="Specimen language">
            <button type="button" aria-pressed={lang === 'en'} onClick={() => onChangeLang('en')}>English</button>
            <button type="button" aria-pressed={lang === 'hi'} onClick={() => onChangeLang('hi')}>हिन्दी</button>
            <button type="button" aria-pressed={lang === 'pa'} onClick={() => onChangeLang('pa')}>ਪੰਜਾਬੀ</button>
          </div>
          <div className="lang-toggle" role="group" aria-label={t(lang, 'settingsTextSizeLabel')}>
            {(['md', 'lg', 'xl'] as const).map((sc) => (
              <button
                key={sc}
                type="button"
                aria-pressed={textScale === sc}
                onClick={() => onChangeTextScale(sc)}
              >
                {sc === 'md' ? 'A' : sc === 'lg' ? 'A+' : 'A++'}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Tri-Script Specimen: Latin + Devanagari + Gurmukhi */}
      <section className="surface-panel" style={{ padding: '1.25rem' }}>
        <h2 style={{ fontSize: '1.15rem', marginBottom: '0.85rem' }}>
          1. Multi-Script Typography Specimen (Source Serif 4, Plus Jakarta Sans, Instrument Serif, Noto Indic)
        </h2>
        <div style={{ display: 'grid', gap: '1rem' }}>
          <div lang="en" style={{ padding: '0.85rem', background: 'var(--bg-surface-subtle)', borderRadius: 'var(--radius-sm)' }}>
            <div className="eyebrow">English · Source Serif 4 &amp; Plus Jakarta Sans</div>
            <div className="editorial-heading" style={{ fontSize: '1.35rem', margin: '0.2rem 0' }}>
              Public schemes, explained with official proof.
            </div>
            <p style={{ marginBottom: 0 }}>
              Annual parental income up to ₹4,50,000 (tabular figures: 0123456789).
            </p>
          </div>

          <div lang="hi" style={{ padding: '0.85rem', background: 'var(--bg-sage-soft)', borderRadius: 'var(--radius-sm)', lineHeight: 1.72, fontFamily: 'var(--font-hi)' }}>
            <div className="eyebrow">हिन्दी · Noto Sans Devanagari</div>
            <div style={{ fontSize: '1.3rem', fontWeight: 700, margin: '0.2rem 0' }}>
              सरकारी योजनाएँ — आधिकारिक प्रमाण और सटीक नियम।
            </div>
            <p style={{ marginBottom: 0 }}>
              अंकतालिका और पारिवारिक आय प्रमाणपत्र की पुष्टि के बाद प्रत्येक पात्र शर्त स्पष्ट रूप से दिखती है।
            </p>
          </div>

          <div lang="pa" style={{ padding: '0.85rem', background: 'var(--bg-sage-soft)', borderRadius: 'var(--radius-sm)', lineHeight: 1.72, fontFamily: 'var(--font-pa)' }}>
            <div className="eyebrow">ਪੰਜਾਬੀ · Noto Sans Gurmukhi</div>
            <div style={{ fontSize: '1.3rem', fontWeight: 700, margin: '0.2rem 0' }}>
              ਸਰਕਾਰੀ ਯੋਜਨਾਵਾਂ — ਅਧਿਕਾਰਤ ਸਬੂਤਾਂ ਅਤੇ ਸਪਸ਼ਟ ਕਦਮਾਂ ਸਮੇਤ।
            </div>
            <p style={{ marginBottom: 0 }}>
              ਆਮਦਨ ਸਰਟੀਫਿਕੇਟ ਅਤੇ ਵਿਦਿਅਕ ਦਸਤਾਵੇਜ਼ਾਂ ਦੀ ਪੁਸ਼ਟੀ ਤੋਂ ਬਾਅਦ ਹਰ ਨਿਯਮ ਸਪਸ਼ਟ ਦਿਖਾਈ ਦਿੰਦਾ ਹੈ।
            </p>
          </div>
        </div>
      </section>

      {/* Colour Swatches */}
      <section className="surface-panel" style={{ padding: '1.25rem' }}>
        <h2 style={{ fontSize: '1.15rem', marginBottom: '0.85rem' }}>
          2. Colour Tokens & Contrast Guardrails
        </h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem' }}>
          {SWATCHES.map((s) => (
            <div
              key={s.name}
              style={{
                background: 'var(--bg-surface)',
                color: 'var(--ink-primary)',
                border: '1px solid var(--border-strong)',
                borderRadius: 'var(--radius-sm)',
                overflow: 'hidden',
              }}
            >
              <div
                aria-hidden="true"
                style={{
                  height: '44px',
                  background: s.hex,
                  borderBottom: '1px solid var(--border-rule)',
                }}
              />
              <div style={{ padding: '0.75rem' }}>
                <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{s.name}</div>
                <div style={{ fontSize: '0.84rem', marginTop: '0.15rem' }}>{s.hex}</div>
                <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginTop: '0.2rem' }}>{s.ratio}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive States, Path Strip, & Verdict Stamp */}
      <section className="surface-panel" style={{ padding: '1.25rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '0.85rem' }}>
          <h2 style={{ fontSize: '1.15rem', marginBottom: 0 }}>
            3. Signature Motifs: Paired-Leaf Mark, Path Strip, &amp; Stamp
          </h2>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setStampReplayCount((c) => c + 1)}
          >
            Replay stamp animation
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', marginBottom: '1rem' }}>
          <EligibilityStamp lang={lang} verdict="eligible" animateKey={`e-${stampReplayCount}`} />
          <EligibilityStamp lang={lang} verdict="needs_info" animateKey={`n-${stampReplayCount}`} />
          <EligibilityStamp lang={lang} verdict="not_eligible" animateKey={`x-${stampReplayCount}`} />
        </div>

        <PathProgressStrip
          lang={lang}
          conditions={SAMPLE_CONDITIONS}
          selectedId={selectedLabRule}
          onSelect={setSelectedLabRule}
        />

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', marginTop: '1rem' }}>
          <button type="button" className="btn btn-primary">Primary action</button>
          <button type="button" className="btn btn-secondary">Secondary action</button>
          <button type="button" className="btn btn-marigold">Gold highlight action</button>
          <button type="button" className="btn btn-ghost">Ghost button</button>
        </div>
      </section>
    </div>
  );
}
