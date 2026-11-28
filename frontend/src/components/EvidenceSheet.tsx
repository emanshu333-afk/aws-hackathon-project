import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  MessageSquareText,
  XCircle,
} from 'lucide-react';
import type {
  CitizenProfile,
  EligibilityCondition,
  Language,
  SchemeRecommendation,
} from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';
import { sanitizeGovUrl } from '../utils/urlPolicy';
import { DocumentPathView, provenanceLabel } from './DocumentPathView';
import { ApplicationGuidePanel } from './ApplicationGuidePanel';
import { FreshnessStrip } from './FreshnessStrip';
import { EligibilityStamp, PathProgressStrip } from './FairShareMotifs';

export type EvidenceTab = 'why' | 'need' | 'apply';

interface EvidenceSheetProps {
  lang: Language;
  scheme: SchemeRecommendation;
  profile: CitizenProfile;
  initialTab?: EvidenceTab;
  initialDocId?: string | null;
  onBack: () => void;
  onToggleDocReady: (docId: string) => void;
  onConfirmExtractedValue: (
    field: 'annualFamilyIncomeInr' | 'class12Percentile',
    value: number
  ) => void;
  onAcknowledgeEvent?: (eventId: string) => void;
}

function ConditionStatusIcon({ status }: { status: EligibilityCondition['status'] }) {
  if (status === 'satisfied') {
    return <CheckCircle2 size={18} aria-hidden="true" color="var(--eligible)" />;
  }
  if (status === 'failed') {
    return <XCircle size={18} aria-hidden="true" color="var(--error)" />;
  }
  return <HelpCircle size={18} aria-hidden="true" color="var(--needs-info)" />;
}

export function EvidenceSheet({
  lang,
  scheme,
  profile,
  initialTab = 'why',
  initialDocId = null,
  onBack,
  onToggleDocReady,
  onConfirmExtractedValue,
  onAcknowledgeEvent,
}: EvidenceSheetProps) {
  const [activeTab, setActiveTab] = useState<EvidenceTab>(initialTab);
  const [selectedCondId, setSelectedCondId] = useState<string>(
    scheme.conditions.find((c) => c.status === 'failed')?.id ??
      scheme.conditions[0]?.id ??
      ''
  );
  const shouldReduceMotion = useReducedMotion();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, scheme.schemeId]);

  useEffect(() => {
    const failed = scheme.conditions.find((c) => c.status === 'failed');
    setSelectedCondId(failed?.id ?? scheme.conditions[0]?.id ?? '');
    headingRef.current?.focus();
  }, [scheme.schemeId]);

  const selectedCondition =
    scheme.conditions.find((c) => c.id === selectedCondId) ??
    scheme.conditions[0] ??
    null;

  const safeCondUrl = selectedCondition
    ? sanitizeGovUrl(selectedCondition.sourceUrl)
    : null;

  const verdict = scheme.eligible
    ? 'eligible'
    : scheme.conditions.some((c) => c.status === 'unconfirmed')
      ? 'needs_info'
      : 'not_eligible';

  return (
    <motion.article
      aria-labelledby="evidence-sheet-title"
      initial={
        shouldReduceMotion ? { opacity: 1 } : { opacity: 0.94, y: 6, scale: 0.996 }
      }
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.14, ease: 'easeOut' }}
      className="folded-sheet folded-sheet--accent"
      style={{ padding: 'clamp(1.1rem, 3vw, 2rem)' }}
    >
      <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{t(lang, 'backToMatches')}</span>
        </button>

        <EligibilityStamp
          lang={lang}
          verdict={verdict}
          animateKey={`${scheme.schemeId}-${verdict}`}
        />
      </div>

      <header
        style={{
          paddingBottom: '1rem',
          borderBottom: '1px solid var(--border-rule)',
          marginBottom: '1.15rem',
        }}
      >
        <p className="eyebrow" style={{ marginBottom: '0.3rem' }}>
          {getText(scheme.ministryOrDepartment, lang)}
        </p>
        <h1
          id="evidence-sheet-title"
          ref={headingRef}
          tabIndex={-1}
          className="editorial-heading"
          style={{ fontSize: 'clamp(1.4rem, 2.8vw, 1.95rem)', marginBottom: '0.4rem' }}
        >
          {getText(scheme.title, lang)}
        </h1>
        <p style={{ fontSize: '0.98rem', color: 'var(--ink-secondary)', marginBottom: '0.7rem' }}>
          {getText(scheme.benefitSummary, lang)}
        </p>

        {!scheme.eligible && scheme.exclusionSummary && (
          <div
            role="status"
            className="badge badge-danger"
            style={{ display: 'block', padding: '0.7rem 0.9rem', marginBottom: '0.75rem', fontSize: '0.92rem' }}
          >
            {getText(scheme.exclusionSummary, lang)}
          </div>
        )}

        {/* What changed explanation shown cleanly inside the scheme view */}
        {scheme.matchEvent && !scheme.matchEvent.acknowledged && (
          <div
            role="status"
            style={{
              padding: '0.75rem 0.95rem',
              background: 'var(--bg-marigold-tint)',
              border: '1px solid var(--accent-marigold)',
              borderRadius: 'var(--radius-sm)',
              marginBottom: '0.75rem',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.6rem',
            }}
          >
            <div>
              <div style={{ fontWeight: 700, color: 'var(--ink-marigold)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <BellRing size={15} aria-hidden="true" />
                <span>{t(lang, 'whatChangedHeading')}</span>
              </div>
              <div style={{ fontSize: '0.9rem', marginTop: '0.2rem' }}>
                {getText(scheme.matchEvent.changedCondition, lang)}
              </div>
            </div>
            {onAcknowledgeEvent && (
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: '34px', fontSize: '0.82rem' }}
                onClick={() => onAcknowledgeEvent(scheme.matchEvent!.id)}
              >
                {t(lang, 'acknowledgeEvent')}
              </button>
            )}
          </div>
        )}

        <FreshnessStrip lang={lang} freshness={scheme.freshness} compact />
      </header>

      {/* Three explicit sections + Ask Saathi trigger */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '0.6rem',
          marginBottom: '1.25rem',
        }}
      >
        <div
          role="tablist"
          aria-label={getText(scheme.title, lang)}
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'why'}
            className={activeTab === 'why' ? 'btn btn-primary' : 'btn btn-secondary'}
            onClick={() => setActiveTab('why')}
          >
            {t(lang, 'tabWhyIMatch')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'need'}
            className={activeTab === 'need' ? 'btn btn-primary' : 'btn btn-secondary'}
            onClick={() => setActiveTab('need')}
          >
            {t(lang, 'tabWhatINeed')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'apply'}
            className={activeTab === 'apply' ? 'btn btn-primary' : 'btn btn-secondary'}
            onClick={() => setActiveTab('apply')}
          >
            {t(lang, 'tabHowToApply')}
          </button>
        </div>

        {activeTab !== 'apply' && (
          <button
            type="button"
            className="btn btn-marigold"
            onClick={() => setActiveTab('apply')}
          >
            <MessageSquareText size={16} aria-hidden="true" />
            <span>{t(lang, 'askAboutSchemeBtn')}</span>
          </button>
        )}
      </div>

      {activeTab === 'why' && (
        <section aria-label={t(lang, 'tabWhyIMatch')}>
          <p style={{ fontSize: '0.94rem', color: 'var(--ink-secondary)', marginBottom: '0.65rem' }}>
            {t(lang, 'whyMatchPrompt')}
          </p>

          <PathProgressStrip
            lang={lang}
            conditions={scheme.conditions}
            selectedId={selectedCondition?.id ?? null}
            onSelect={setSelectedCondId}
          />

          <div className="evidence-layout" style={{ marginTop: '0.85rem' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {scheme.conditions.map((cond) => {
                const isSelected = selectedCondition?.id === cond.id;
                return (
                  <div key={cond.id}>
                    <button
                      type="button"
                      className="condition-item-btn"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedCondId(cond.id)}
                    >
                      <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'flex-start' }}>
                        <div style={{ marginTop: '2px', flexShrink: 0 }}>
                          <ConditionStatusIcon status={cond.status} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                            {getText(cond.label, lang)}
                          </div>
                          <div
                            style={{
                              fontSize: '0.84rem',
                              color: 'var(--ink-secondary)',
                              marginTop: '0.2rem',
                            }}
                          >
                            {getText(cond.citizenFactValue, lang)}
                          </div>
                        </div>
                      </div>
                      <span
                        className={
                          cond.status === 'satisfied'
                            ? 'badge badge-sage'
                            : cond.status === 'failed'
                              ? 'badge badge-danger'
                              : 'badge badge-marigold'
                        }
                      >
                        {cond.status === 'satisfied'
                          ? lang === 'hi'
                            ? 'पूर्ण'
                            : lang === 'pa'
                              ? 'ਪੂਰਾ'
                              : 'Pass'
                          : cond.status === 'failed'
                            ? lang === 'hi'
                              ? 'अपवर्जित'
                              : lang === 'pa'
                                ? 'ਬਾਹਰ'
                                : 'Fail'
                            : lang === 'hi'
                              ? 'अपुष्ट'
                              : lang === 'pa'
                                ? 'ਬਾਕੀ'
                                : 'Check'}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>

            {selectedCondition && (
              <aside
                aria-live="polite"
                aria-label={t(lang, 'officialQuoteHeading')}
                style={{
                  background: 'var(--bg-sage-soft)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 'var(--radius-md)',
                  padding: '1.15rem',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    gap: '0.4rem',
                    marginBottom: '0.65rem',
                  }}
                >
                  <span className="eyebrow">{t(lang, 'officialQuoteHeading')}</span>
                  <span className="badge badge-marigold">
                    {t(lang, 'originalQuotationPreservedNote')}
                  </span>
                </div>

                <dl style={{ margin: 0, display: 'grid', gap: '0.8rem', fontSize: '0.92rem' }}>
                  <div>
                    <dt style={{ fontWeight: 700 }}>{t(lang, 'citizenFactHeading')}</dt>
                    <dd style={{ margin: '0.2rem 0 0' }}>
                      <span>{getText(selectedCondition.citizenFactLabel, lang)}: </span>
                      <strong>{getText(selectedCondition.citizenFactValue, lang)}</strong>{' '}
                      <span className="badge badge-sage" style={{ marginLeft: '0.35rem' }}>
                        {provenanceLabel(lang, selectedCondition.citizenFactProvenance)}
                      </span>
                    </dd>
                  </div>

                  <div>
                    <dt style={{ fontWeight: 700 }}>{t(lang, 'backendRuleHeading')}</dt>
                    <dd style={{ margin: '0.2rem 0 0', color: 'var(--ink-secondary)' }}>
                      {getText(selectedCondition.backendRuleApplied, lang)}
                    </dd>
                  </div>

                  <div>
                    <dt style={{ fontWeight: 700 }}>{t(lang, 'officialQuoteHeading')}</dt>
                    <dd style={{ margin: '0.2rem 0 0' }}>
                      <blockquote className="official-quote-block">
                        “{selectedCondition.officialQuote}”
                      </blockquote>
                    </dd>
                  </div>

                  <div>
                    <dt style={{ fontWeight: 700 }}>{t(lang, 'issuingAuthorityHeading')}</dt>
                    <dd style={{ margin: '0.15rem 0 0', color: 'var(--ink-secondary)' }}>
                      {getText(selectedCondition.issuingAuthority, lang)}
                    </dd>
                  </div>

                  <div>
                    <dt style={{ fontWeight: 700 }}>{t(lang, 'documentLocationHeading')}</dt>
                    <dd style={{ margin: '0.15rem 0 0', color: 'var(--ink-secondary)' }}>
                      {selectedCondition.documentLocation ??
                        t(lang, 'documentLocationUnavailable')}
                    </dd>
                  </div>

                  <div>
                    <dt style={{ fontWeight: 700 }}>{t(lang, 'verificationDateHeading')}</dt>
                    <dd style={{ margin: '0.15rem 0 0', color: 'var(--ink-secondary)' }}>
                      {selectedCondition.verifiedDate ?? '—'}
                    </dd>
                  </div>

                  <div>
                    <dt style={{ fontWeight: 700 }}>{t(lang, 'officialSourceLabel')}</dt>
                    <dd style={{ margin: '0.15rem 0 0' }}>
                      {safeCondUrl ? (
                        <a
                          href={safeCondUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            fontWeight: 600,
                          }}
                        >
                          {getText(selectedCondition.sourceTitle, lang)}
                          <ExternalLink size={14} aria-hidden="true" />
                        </a>
                      ) : (
                        getText(selectedCondition.sourceTitle, lang)
                      )}
                    </dd>
                  </div>
                </dl>
              </aside>
            )}
          </div>
        </section>
      )}

      {activeTab === 'need' && (
        <section aria-label={t(lang, 'tabWhatINeed')}>
          <DocumentPathView
            lang={lang}
            documents={scheme.documents}
            profile={profile}
            initialSelectedDocId={initialDocId}
            onToggleDocReady={onToggleDocReady}
            onConfirmExtractedValue={onConfirmExtractedValue}
          />
        </section>
      )}

      {activeTab === 'apply' && (
        <section aria-label={t(lang, 'tabHowToApply')}>
          <ApplicationGuidePanel lang={lang} scheme={scheme} />
        </section>
      )}
    </motion.article>
  );
}
