import { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  ExternalLink,
  Info,
  MessageSquareText,
  Send,
} from 'lucide-react';
import type { Language, SchemeRecommendation } from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';
import { getDisplayHost, sanitizeGovUrl } from '../utils/urlPolicy';

interface ApplicationGuidePanelProps {
  lang: Language;
  scheme: SchemeRecommendation;
}

export function ApplicationGuidePanel({
  lang,
  scheme,
}: ApplicationGuidePanelProps) {
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>(
    scheme.guideAnswers[0]?.questionId ?? ''
  );
  const [simulateModelDown, setSimulateModelDown] = useState(false);
  const [customQuery, setCustomQuery] = useState('');
  const [customResponse, setCustomResponse] = useState<{
    question: string;
    answer: string;
    foundInSources: boolean;
  } | null>(null);

  const activeAnswer =
    scheme.guideAnswers.find((q) => q.questionId === selectedQuestionId) ??
    scheme.guideAnswers[0] ??
    null;

  const safeApplyUrl = sanitizeGovUrl(scheme.applyDestinationUrl);

  const handleCustomAsk = (e: React.FormEvent) => {
    e.preventDefault();
    const q = customQuery.trim();
    if (!q) return;
    const lower = q.toLowerCase();

    if (lower.includes('where') || lower.includes('portal') || lower.includes('apply') || lower.includes('कहाँ')) {
      const first = scheme.guideAnswers[0];
      setCustomResponse({
        question: q,
        answer: first
          ? first.steps.map((s) => getText(s.text, lang)).join(' ')
          : getText(scheme.applyDestinationName, lang),
        foundInSources: true,
      });
    } else if (lower.includes('combine') || lower.includes('stack') || lower.includes('other') || lower.includes('साथ')) {
      setCustomResponse({
        question: q,
        answer: getText(scheme.compatibilityDetail, lang),
        foundInSources: true,
      });
    } else {
      setCustomResponse({
        question: q,
        answer:
          lang === 'hi'
            ? `"${q}" के लिए कोई सत्यापित जानकारी आधिकारिक .gov.in परिपत्र में नहीं मिली। साथी अनुमान नहीं लगाता।`
            : lang === 'pa'
              ? `"${q}" ਲਈ ਕੋਈ ਪੁਸ਼ਟ ਜਾਣਕਾਰੀ ਅਧਿਕਾਰਤ .gov.in ਸਰੋਤ ਵਿੱਚ ਨਹੀਂ ਮਿਲੀ। ਸਾਥੀ ਅੰਦਾਜ਼ਾ ਨਹੀਂ ਲਗਾਉਂਦਾ।`
              : `Not found in official sources: no reviewed .gov.in / .nic.in clause answers "${q}".`,
        foundInSources: false,
      });
    }
    setCustomQuery('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Explicit scheme title header in panel */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          paddingBottom: '0.85rem',
          borderBottom: '1px solid var(--border-rule)',
        }}
      >
        <div>
          <div className="eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <MessageSquareText size={15} aria-hidden="true" />
            {t(lang, 'guidePanelTitle')}
          </div>
          <div style={{ fontWeight: 700, fontSize: '1.08rem', marginTop: '0.15rem' }}>
            {t(lang, 'guidePanelSubtitle')} {getText(scheme.title, lang)}
          </div>
        </div>

        <button
          type="button"
          className="btn btn-ghost"
          aria-pressed={simulateModelDown}
          style={{ fontSize: '0.82rem', minHeight: '36px' }}
          onClick={() => setSimulateModelDown((v) => !v)}
        >
          {t(lang, 'guideUnavailableToggle')}
        </button>
      </div>

      {simulateModelDown && (
        <div
          role="status"
          style={{
            padding: '0.8rem 1rem',
            background: 'var(--bg-marigold-tint)',
            border: '1px solid var(--accent-marigold)',
            borderRadius: 'var(--radius-sm)',
            color: 'var(--ink-marigold)',
            fontSize: '0.9rem',
          }}
        >
          {t(lang, 'guideUnavailableNotice')}
        </div>
      )}

      {/* Starter practical questions */}
      <div
        role="group"
        aria-label={t(lang, 'guidePanelTitle')}
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}
      >
        {scheme.guideAnswers.map((item) => {
          const active = activeAnswer?.questionId === item.questionId;
          return (
            <button
              key={item.questionId}
              type="button"
              className={active ? 'btn btn-primary' : 'btn btn-secondary'}
              style={{ minHeight: '40px', fontSize: '0.88rem', textAlign: 'left' }}
              aria-pressed={active}
              onClick={() => setSelectedQuestionId(item.questionId)}
            >
              {getText(item.question, lang)}
            </button>
          );
        })}
      </div>

      {/* Answer steps with citations beside every factual claim */}
      {activeAnswer && (
        <div
          style={{
            background: 'var(--bg-sage-soft)',
            border: '1px solid var(--border-strong)',
            borderRadius: 'var(--radius-md)',
            padding: '1.2rem',
          }}
        >
          <h3 style={{ fontSize: '1.05rem', marginBottom: '0.75rem' }}>
            {getText(activeAnswer.question, lang)}
          </h3>

          <ol style={{ paddingLeft: '1.25rem', margin: 0, display: 'grid', gap: '0.7rem' }}>
            {activeAnswer.steps.map((step, index) => {
              const citeUrl = sanitizeGovUrl(step.citation.url);
              return (
                <li key={index} style={{ fontSize: '0.95rem' }}>
                  <span>{getText(step.text, lang)} </span>
                  {citeUrl ? (
                    <a
                      href={citeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.25rem',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        marginLeft: '0.25rem',
                      }}
                    >
                      [{getText(step.citation.label, lang)}]
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  ) : (
                    <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                      [{getText(step.citation.label, lang)}]
                    </span>
                  )}
                </li>
              );
            })}
          </ol>

          {activeAnswer.missingDetailsNotice && (
            <div
              style={{
                marginTop: '0.9rem',
                padding: '0.7rem 0.85rem',
                background: 'var(--bg-surface)',
                borderLeft: '3px solid var(--accent-marigold)',
                borderRadius: '0 var(--radius-sm) var(--radius-sm) 0',
                fontSize: '0.88rem',
                color: 'var(--ink-secondary)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.45rem',
              }}
            >
              <Info size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{getText(activeAnswer.missingDetailsNotice, lang)}</span>
            </div>
          )}
        </div>
      )}

      {/* Ask Saathi Custom Question (Citations or Silence) */}
      {!simulateModelDown && (
        <div
          className="civic-card"
          style={{ padding: '1rem 1.15rem', background: 'var(--bg-surface-warm)' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.5rem' }}>
            <Bot size={16} aria-hidden="true" color="var(--ink-primary)" />
            <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>
              {lang === 'hi'
                ? 'इस योजना पर साथी से अपना प्रश्न पूछें (उद्धरण या मौन)'
                : lang === 'pa'
                  ? 'ਇਸ ਯੋਜਨਾ ਬਾਰੇ ਸਾਥੀ ਤੋਂ ਆਪਣਾ ਸਵਾਲ ਪੁੱਛੋ (ਹਵਾਲਾ ਜਾਂ ਚੁੱਪ)'
                  : 'Ask Saathi a specific question about this scheme (Citations or Silence)'}
            </span>
          </div>

          <form onSubmit={handleCustomAsk} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <label htmlFor={`guide-ask-${scheme.schemeId}`} className="visually-hidden">
              Ask Saathi about {getText(scheme.title, lang)}
            </label>
            <input
              id={`guide-ask-${scheme.schemeId}`}
              type="text"
              className="field-input"
              style={{ flex: '1 1 240px', minHeight: '42px' }}
              placeholder={
                lang === 'hi'
                  ? 'जैसे: आवेदन कहाँ करें, या क्या अन्य छात्रवृत्ति के साथ चलेगा?'
                  : lang === 'pa'
                    ? 'ਜਿਵੇਂ: ਅਰਜ਼ੀ ਕਿੱਥੇ ਦੇਣੀ ਹੈ, ਜਾਂ ਹੋਰ ਵਜ਼ੀਫ਼ੇ ਨਾਲ ਚੱਲੇਗਾ?'
                    : 'e.g. Where to apply, can I combine with another grant, or hostel mess fee?'
              }
              value={customQuery}
              onChange={(e) => setCustomQuery(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary" style={{ minHeight: '42px' }}>
              <Send size={15} aria-hidden="true" />
              <span>{lang === 'hi' ? 'पूछें' : lang === 'pa' ? 'ਪੁੱਛੋ' : 'Ask'}</span>
            </button>
          </form>

          {customResponse && (
            <div
              role="status"
              style={{
                marginTop: '0.75rem',
                padding: '0.75rem 0.9rem',
                borderRadius: 'var(--radius-sm)',
                background: customResponse.foundInSources
                  ? 'var(--bg-sage)'
                  : 'var(--bg-marigold-tint)',
                border: customResponse.foundInSources
                  ? '1px solid #b4d2c0'
                  : '1px solid var(--accent-marigold)',
                fontSize: '0.88rem',
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: '0.2rem' }}>
                Q: {customResponse.question}
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.45rem' }}>
                {!customResponse.foundInSources && (
                  <AlertTriangle size={15} aria-hidden="true" color="var(--ink-marigold)" style={{ marginTop: '2px', flexShrink: 0 }} />
                )}
                <span>{customResponse.answer}</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Official External Portal Action */}
      <div
        className="civic-card"
        style={{
          padding: '1rem 1.15rem',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.9rem',
        }}
      >
        <div style={{ flex: '1 1 280px' }}>
          <div style={{ fontWeight: 700, fontSize: '0.98rem' }}>
            {getText(scheme.applyDestinationName, lang)}
          </div>
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', margin: '0.25rem 0 0' }}>
            {t(lang, 'guideExternalWarning')}
          </p>
        </div>
        {safeApplyUrl && (
          <a
            href={safeApplyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
          >
            <span>
              {t(lang, 'guideExternalButton')} ({getDisplayHost(safeApplyUrl)})
            </span>
            <ExternalLink size={16} aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}
