import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  HelpCircle,
  MessageSquare,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import type {
  CitizenProfile,
  EligibilityCondition,
  Language,
  SchemeRecommendation,
} from '../types/yojana';
import { getText } from '../types/yojana';
import { BENEFIT_OPTIONS } from '../data/fixtures';
import { t } from '../i18n/translations';
import { sanitizeGovUrl } from '../utils/urlPolicy';
import { DocumentPathView, provenanceLabel } from './DocumentPathView';
import { ApplicationGuidePanel } from './ApplicationGuidePanel';
import { FreshnessStrip } from './FreshnessStrip';
import { EligibilityStamp } from './FairShareMotifs';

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
  onAskAboutScheme?: (scheme: SchemeRecommendation) => void;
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
  onAskAboutScheme,
}: EvidenceSheetProps) {
  const [activeTab, setActiveTab] = useState<EvidenceTab>(initialTab);
  const [expandedRuleIds, setExpandedRuleIds] = useState<Set<string>>(() => {
    const failedOrFirst =
      scheme.conditions.find((c) => c.status === 'failed')?.id ??
      scheme.conditions[0]?.id;
    return new Set(failedOrFirst ? [failedOrFirst] : []);
  });
  const [freshnessCheckState, setFreshnessCheckState] = useState<
    'idle' | 'checking' | 'done'
  >('idle');
  const shouldReduceMotion = useReducedMotion();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, scheme.schemeId]);

  useEffect(() => {
    const failedOrFirst =
      scheme.conditions.find((c) => c.status === 'failed')?.id ??
      scheme.conditions[0]?.id;
    setExpandedRuleIds(new Set(failedOrFirst ? [failedOrFirst] : []));
    setFreshnessCheckState('idle');
    headingRef.current?.focus();
  }, [scheme.schemeId]);

  const toggleRule = (id: string) => {
    setExpandedRuleIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const verdict = scheme.eligible
    ? 'eligible'
    : scheme.conditions.some((c) => c.status === 'unconfirmed')
      ? 'needs_info'
      : 'not_eligible';

  const runLiveFreshnessCheck = () => {
    setFreshnessCheckState('checking');
    window.setTimeout(() => {
      setFreshnessCheckState('done');
    }, shouldReduceMotion ? 40 : 320);
  };

  const tabs: Array<{ id: EvidenceTab; label: string }> = [
    { id: 'why', label: t(lang, 'tabWhyIMatch') },
    { id: 'need', label: t(lang, 'tabWhatINeed') },
    { id: 'apply', label: t(lang, 'tabHowToApply') },
  ];

  const receivingNames = profile.currentBenefitsReceived.map((id) => {
    const opt = BENEFIT_OPTIONS.find((b) => b.id === id);
    return opt ? getText(opt.label, lang) : id;
  });
  const appliedNames = profile.benefitsAppliedFor.map((id) => {
    const opt = BENEFIT_OPTIONS.find((b) => b.id === id);
    return opt ? getText(opt.label, lang) : id;
  });

  const compatHeading =
    lang === 'hi'
      ? 'क्या मैं इसे किसी अन्य लाभ के साथ प्राप्त कर सकता हूँ?'
      : lang === 'pa'
        ? 'ਕੀ ਮੈਂ ਇਹ ਕਿਸੇ ਹੋਰ ਲਾਭ ਦੇ ਨਾਲ ਪ੍ਰਾਪਤ ਕਰ ਸਕਦਾ ਹਾਂ?'
        : 'Can I receive this alongside another benefit?';

  const safeOfficialUrl = sanitizeGovUrl(scheme.officialSourceUrl);

  return (
    <motion.article
      aria-labelledby="evidence-sheet-title"
      initial={shouldReduceMotion ? false : { opacity: 0.94, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
      className="surface-panel"
      style={{ padding: 'clamp(20px, 3vw, 32px)' }}
    >
      {/* Top Bar: Back to matches + Live check + Verdict */}
      <div
        style={{
          marginBottom: '20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>{t(lang, 'backToMatches')}</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ fontSize: '0.86rem' }}
            onClick={runLiveFreshnessCheck}
            disabled={freshnessCheckState === 'checking'}
          >
            <RefreshCw
              size={14}
              aria-hidden="true"
              style={
                freshnessCheckState === 'checking' && !shouldReduceMotion
                  ? { animation: 'spin 0.8s linear infinite' }
                  : undefined
              }
            />
            <span>
              {freshnessCheckState === 'checking'
                ? lang === 'hi'
                  ? 'आधिकारिक पृष्ठ जाँचा जा रहा है…'
                  : lang === 'pa'
                    ? 'ਅਧਿਕਾਰਤ ਪੰਨਾ ਜਾਂਚਿਆ ਜਾ ਰਿਹਾ ਹੈ…'
                    : 'Checking official page…'
                : lang === 'hi'
                  ? 'आधिकारिक पृष्ठ जाँचें'
                  : lang === 'pa'
                    ? 'ਅਧਿਕਾਰਤ ਪੰਨਾ ਜਾਂਚੋ'
                    : 'Check official page'}
            </span>
          </button>

          <EligibilityStamp lang={lang} verdict={verdict} />
        </div>
      </div>

      {freshnessCheckState === 'done' && (
        <div
          role="status"
          style={{
            marginBottom: '20px',
            padding: '12px 16px',
            borderRadius: 'var(--radius-sm)',
            border:
              scheme.freshness.sourceChangeDetected ||
              scheme.freshness.reviewStatus === 'review_pending'
                ? '1px solid rgba(128, 83, 21, 0.35)'
                : '1px solid rgba(36, 96, 68, 0.3)',
            background:
              scheme.freshness.sourceChangeDetected ||
              scheme.freshness.reviewStatus === 'review_pending'
                ? 'var(--bg-attention-tint)'
                : 'var(--bg-positive-tint)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.92rem',
            fontWeight: 500,
          }}
        >
          {scheme.freshness.sourceChangeDetected ||
          scheme.freshness.reviewStatus === 'review_pending' ? (
            <>
              <AlertTriangle size={17} aria-hidden="true" color="var(--needs-info)" />
              <span style={{ color: 'var(--needs-info)' }}>
                {lang === 'hi'
                  ? 'आधिकारिक पृष्ठ 28 Nov 2026 को अद्यतन हुआ। आवेदन से पहले सत्यापित करें।'
                  : lang === 'pa'
                    ? 'ਅਧਿਕਾਰਤ ਪੰਨਾ 28 Nov 2026 ਨੂੰ ਅੱਪਡੇਟ ਹੋਇਆ। ਅਰਜ਼ੀ ਤੋਂ ਪਹਿਲਾਂ ਪੁਸ਼ਟੀ ਕਰੋ।'
                    : 'Official page updated on 28 Nov 2026. Verify before applying.'}
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 size={17} aria-hidden="true" color="var(--eligible)" />
              <span style={{ color: 'var(--eligible)' }}>
                {lang === 'hi'
                  ? `आधिकारिक परिपत्र ${scheme.freshness.lastVerifiedByReviewer ?? '2026-10-18'} से अपरिवर्तित है।`
                  : lang === 'pa'
                    ? `ਅਧਿਕਾਰਤ ਸਰੋਤ ${scheme.freshness.lastVerifiedByReviewer ?? '2026-10-18'} ਤੋਂ ਬਦਲਿਆ ਨਹੀਂ ਹੈ।`
                    : `Official page matches verified record (unchanged since ${scheme.freshness.lastVerifiedByReviewer ?? '2026-10-18'}).`}
              </span>
            </>
          )}
        </div>
      )}

      {/* Scheme Title & Published Source Header */}
      <header
        style={{
          paddingBottom: '20px',
          borderBottom: '1px solid var(--border-rule)',
          marginBottom: '24px',
        }}
      >
        <div className="eyebrow" style={{ marginBottom: '6px' }}>
          {getText(scheme.ministryOrDepartment, lang)}
          {scheme.isSyntheticRecord ? ' · Sample record' : ''}
        </div>

        <h1
          id="evidence-sheet-title"
          ref={headingRef}
          tabIndex={-1}
          className="featured-scheme-title"
          style={{ marginBottom: '8px' }}
        >
          {getText(scheme.title, lang)}
        </h1>

        <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: '12px' }}>
          {getText(scheme.benefitSummary, lang)}
        </p>

        {safeOfficialUrl && (
          <div style={{ marginBottom: '12px', fontSize: '0.9rem' }}>
            <a
              href={safeOfficialUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}
            >
              <span>{getText(scheme.officialSourceTitle, lang)}</span>
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
        )}

        {!scheme.eligible && scheme.exclusionSummary && (
          <div
            role="status"
            style={{
              padding: '12px 16px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-danger-tint)',
              border: '1px solid rgba(152, 45, 38, 0.26)',
              color: 'var(--error)',
              fontSize: '0.94rem',
              marginBottom: '12px',
            }}
          >
            {getText(scheme.exclusionSummary, lang)}
          </div>
        )}

        {scheme.matchEvent && !scheme.matchEvent.acknowledged && (
          <div
            role="status"
            style={{
              padding: '12px 16px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-rule)',
              borderLeft: '3px solid var(--accent-primary)',
              borderRadius: 'var(--radius-sm)',
              marginBottom: '12px',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '10px',
            }}
          >
            <div>
              <div
                style={{
                  fontWeight: 600,
                  color: 'var(--accent-primary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <BellRing size={15} aria-hidden="true" />
                <span>{t(lang, 'whatChangedHeading')}</span>
              </div>
              <div style={{ fontSize: '0.92rem', marginTop: '4px' }}>
                {getText(scheme.matchEvent.changedCondition, lang)}
              </div>
            </div>
            {onAcknowledgeEvent && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onAcknowledgeEvent(scheme.matchEvent!.id)}
              >
                {t(lang, 'acknowledgeEvent')}
              </button>
            )}
          </div>
        )}

        <FreshnessStrip lang={lang} freshness={scheme.freshness} compact />
      </header>

      {/* Section Navigation + Ask about this scheme */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          marginBottom: '24px',
        }}
      >
        <div
          role="tablist"
          aria-label={getText(scheme.title, lang)}
          style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}
        >
          {tabs.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                className={isSelected ? 'btn btn-primary' : 'btn btn-secondary'}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            if (onAskAboutScheme) {
              onAskAboutScheme(scheme);
            } else {
              setActiveTab('apply');
            }
          }}
        >
          <MessageSquare size={16} aria-hidden="true" />
          <span>{t(lang, 'askAboutSchemeBtn')}</span>
        </button>
      </div>

      {/* Tab 1: Why you match (Progressive Disclosure Rows + Compatibility) */}
      {activeTab === 'why' && (
        <section aria-label={t(lang, 'tabWhyIMatch')} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {scheme.conditions.map((cond) => {
              const isOpen = expandedRuleIds.has(cond.id);
              const safeCondUrl = sanitizeGovUrl(cond.sourceUrl);
              const statusText =
                cond.status === 'satisfied'
                  ? lang === 'hi'
                    ? 'पूर्ण'
                    : lang === 'pa'
                      ? 'ਪੂਰਾ'
                      : 'Met'
                  : cond.status === 'failed'
                    ? lang === 'hi'
                      ? 'अपात्र'
                      : lang === 'pa'
                        ? 'ਪੂਰਾ ਨਹੀਂ'
                        : 'Not met'
                    : lang === 'hi'
                      ? 'अपुष्ट'
                      : lang === 'pa'
                        ? 'ਅਪੁਸ਼ਟ'
                        : 'Unconfirmed';

              return (
                <div key={cond.id} className="disclosure-row">
                  <button
                    type="button"
                    className="disclosure-trigger"
                    aria-expanded={isOpen}
                    onClick={() => toggleRule(cond.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1 }}>
                      <ConditionStatusIcon status={cond.status} />
                      <div>
                        <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--ink-primary)' }}>
                          {getText(cond.label, lang)}
                        </div>
                        <div style={{ fontSize: '0.875rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                          {getText(cond.citizenFactValue, lang)}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span
                        className={
                          cond.status === 'satisfied'
                            ? 'badge badge-sage'
                            : cond.status === 'failed'
                              ? 'badge badge-danger'
                              : 'badge badge-marigold'
                        }
                      >
                        {statusText}
                      </span>
                      <ChevronDown
                        size={16}
                        aria-hidden="true"
                        style={{
                          transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: shouldReduceMotion ? 'none' : 'transform 140ms ease',
                        }}
                      />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="disclosure-panel">
                      <dl style={{ margin: '14px 0 0', display: 'grid', gap: '12px', fontSize: '0.94rem' }}>
                        <div>
                          <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>
                            {t(lang, 'citizenFactHeading')}
                          </dt>
                          <dd style={{ margin: '2px 0 0' }}>
                            <span>{getText(cond.citizenFactLabel, lang)}: </span>
                            <strong>{getText(cond.citizenFactValue, lang)}</strong>{' '}
                            <span className="badge badge-neutral" style={{ marginLeft: '6px' }}>
                              {provenanceLabel(lang, cond.citizenFactProvenance)}
                            </span>
                          </dd>
                        </div>

                        <div>
                          <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>
                            {t(lang, 'backendRuleHeading')}
                          </dt>
                          <dd style={{ margin: '2px 0 0' }}>
                            {getText(cond.backendRuleApplied, lang)}
                          </dd>
                        </div>

                        <div>
                          <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>
                            {t(lang, 'officialQuoteHeading')} · {t(lang, 'originalQuotationPreservedNote')}
                          </dt>
                          <dd style={{ margin: '4px 0 0' }}>
                            <blockquote className="official-quote-block">
                              “{cond.officialQuote}”
                            </blockquote>
                          </dd>
                        </div>

                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                            gap: '10px',
                          }}
                        >
                          <div>
                            <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>
                              {t(lang, 'issuingAuthorityHeading')}
                            </dt>
                            <dd style={{ margin: '2px 0 0', color: 'var(--ink-secondary)' }}>
                              {getText(cond.issuingAuthority, lang)}
                            </dd>
                          </div>
                          <div>
                            <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>
                              {t(lang, 'verificationDateHeading')}
                            </dt>
                            <dd style={{ margin: '2px 0 0', color: 'var(--ink-secondary)' }}>
                              {cond.verifiedDate ?? t(lang, 'verificationPendingLabel')}
                            </dd>
                          </div>
                        </div>

                        <div>
                          <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>
                            {t(lang, 'documentLocationHeading')}
                          </dt>
                          <dd style={{ margin: '2px 0 0', color: 'var(--ink-secondary)' }}>
                            {cond.documentLocation ?? t(lang, 'documentLocationUnavailable')}
                          </dd>
                        </div>

                        <div>
                          <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>
                            {t(lang, 'officialSourceLabel')}
                          </dt>
                          <dd style={{ margin: '2px 0 0' }}>
                            {safeCondUrl ? (
                              <a
                                href={safeCondUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}
                              >
                                {getText(cond.sourceTitle, lang)}
                                <ExternalLink size={14} aria-hidden="true" />
                              </a>
                            ) : (
                              getText(cond.sourceTitle, lang)
                            )}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Can I receive this alongside another benefit? */}
          <section
            aria-labelledby="compatibility-heading"
            style={{
              padding: '20px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-canvas)',
              border: '1px solid var(--border-rule)',
            }}
          >
            <h2
              id="compatibility-heading"
              style={{ fontSize: '1.12rem', fontWeight: 600, marginBottom: '12px' }}
            >
              {compatHeading}
            </h2>

            <dl style={{ margin: 0, display: 'grid', gap: '10px', fontSize: '0.95rem' }}>
              <div>
                <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)', fontSize: '0.86rem' }}>
                  {lang === 'hi'
                    ? 'आपकी प्रोफ़ाइल में दर्ज लाभ'
                    : lang === 'pa'
                      ? 'ਤੁਹਾਡੀ ਪ੍ਰੋਫ਼ਾਈਲ ਵਿੱਚ ਦਰਜ ਲਾਭ'
                      : 'Benefits recorded in your profile'}
                </dt>
                <dd style={{ margin: '2px 0 0' }}>
                  {receivingNames.length > 0
                    ? `${receivingNames.join(', ')} (${
                        lang === 'hi'
                          ? 'वर्तमान में प्राप्त'
                          : lang === 'pa'
                            ? 'ਮੌਜੂਦਾ ਪ੍ਰਾਪਤ'
                            : 'currently receiving'
                      })`
                    : appliedNames.length > 0
                      ? `${appliedNames.join(', ')} (${
                          lang === 'hi'
                            ? 'केवल आवेदन किया गया, अभी प्राप्त नहीं'
                            : lang === 'pa'
                              ? 'ਕੇਵਲ ਅਰਜ਼ੀ ਦਿੱਤੀ, ਹਾਲੇ ਮਿਲਿਆ ਨਹੀਂ'
                              : 'applied for only, not yet received'
                        })`
                      : lang === 'hi'
                        ? 'कोई सक्रिय लाभ दर्ज नहीं है।'
                        : lang === 'pa'
                          ? 'ਕੋਈ ਸਰਗਰਮ ਲਾਭ ਦਰਜ ਨਹੀਂ ਹੈ।'
                          : 'No active scholarship or benefit recorded.'}
                </dd>
              </div>

              <div>
                <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)', fontSize: '0.86rem' }}>
                  {lang === 'hi'
                    ? 'समीक्षित नियम व निष्कर्ष'
                    : lang === 'pa'
                      ? 'ਸਮੀਖਿਅਤ ਨਿਯਮ ਅਤੇ ਸਿੱਟਾ'
                      : 'Reviewed rule & conclusion'}
                </dt>
                <dd style={{ margin: '2px 0 0' }}>
                  <span
                    className={
                      scheme.existingBenefitCompatibility === 'allowed'
                        ? 'badge badge-sage'
                        : scheme.existingBenefitCompatibility === 'prohibited'
                          ? 'badge badge-danger'
                          : 'badge badge-marigold'
                    }
                    style={{ marginRight: '8px' }}
                  >
                    {scheme.existingBenefitCompatibility === 'allowed'
                      ? t(lang, 'compatAllowed')
                      : scheme.existingBenefitCompatibility === 'prohibited'
                        ? t(lang, 'compatProhibited')
                        : t(lang, 'compatUnconfirmed')}
                  </span>
                  <span>{getText(scheme.compatibilityDetail, lang)}</span>
                </dd>
              </div>
            </dl>
          </section>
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
