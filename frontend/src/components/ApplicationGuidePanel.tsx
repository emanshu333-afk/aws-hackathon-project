import { useState } from 'react';
import { ExternalLink, Info, MessageSquareText } from 'lucide-react';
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

  const activeAnswer =
    scheme.guideAnswers.find((q) => q.questionId === selectedQuestionId) ??
    scheme.guideAnswers[0] ??
    null;

  const safeApplyUrl = sanitizeGovUrl(scheme.applyDestinationUrl);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {/* Explicit scheme title header in panel */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.75rem',
          paddingBottom: '0.8rem',
          borderBottom: '1px solid var(--border-rule)',
        }}
      >
        <div>
          <div className="eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <MessageSquareText size={15} aria-hidden="true" />
            {t(lang, 'guidePanelTitle')}
          </div>
          <div style={{ fontWeight: 700, fontSize: '1.05rem', marginTop: '0.15rem' }}>
            {t(lang, 'guidePanelSubtitle')} {getText(scheme.title, lang)}
          </div>
        </div>

        <button
          type="button"
          className="btn btn-ghost"
          aria-pressed={simulateModelDown}
          style={{ fontSize: '0.84rem', minHeight: '38px' }}
          onClick={() => setSimulateModelDown((v) => !v)}
        >
          {t(lang, 'guideUnavailableToggle')}
        </button>
      </div>

      {simulateModelDown && (
        <div
          role="status"
          style={{
            padding: '0.75rem 0.95rem',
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
              style={{ minHeight: '42px', fontSize: '0.9rem', textAlign: 'left' }}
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
            padding: '1.1rem',
          }}
        >
          <h3 style={{ fontSize: '1.05rem', marginBottom: '0.7rem' }}>
            {getText(activeAnswer.question, lang)}
          </h3>

          <ol style={{ paddingLeft: '1.25rem', margin: 0, display: 'grid', gap: '0.65rem' }}>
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
                        fontSize: '0.84rem',
                        fontWeight: 700,
                        marginLeft: '0.25rem',
                      }}
                    >
                      [{getText(step.citation.label, lang)}]
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  ) : (
                    <span style={{ fontSize: '0.84rem', fontWeight: 700 }}>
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
                marginTop: '0.85rem',
                padding: '0.65rem 0.8rem',
                background: 'var(--bg-surface)',
                borderLeft: '3px solid var(--accent-marigold)',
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

      {/* Official External Portal Action (never reports external submission success) */}
      <div
        style={{
          padding: '1rem 1.1rem',
          border: '1px solid var(--border-strong)',
          borderRadius: 'var(--radius-md)',
          background: 'var(--bg-surface)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.9rem',
        }}
      >
        <div style={{ flex: '1 1 280px' }}>
          <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
            {getText(scheme.applyDestinationName, lang)}
          </div>
          <p style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)', margin: '0.25rem 0 0' }}>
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
