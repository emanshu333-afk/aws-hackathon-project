import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileCheck2,
  Heart,
  HelpCircle,
  MessageSquare,
  RefreshCw,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import type {
  CitizenProfile,
  DataMode,
  EligibilityCondition,
  Language,
  SchemeRecommendation,
} from '../types/yojana';
import { getText } from '../types/yojana';
import { BENEFIT_OPTIONS } from '../data/fixtures';
import { t } from '../i18n/translations';
import { sanitizeGovUrl } from '../utils/urlPolicy';
import { describeApiError, fairshareApi, windowStatusLabel } from '../lib/fairshareApi';
import { adaptEligibilityDetailToConditions } from '../utils/backendAdapter';
import type {
  ApplicationRecord,
  DecisionReceipt,
  DocumentChecklistResponse,
  EligibilityDetailResponse,
  EligibilitySimulateResponse,
  SchemeDetailResponse,
} from '../types/backend';
import { DocumentPathView, provenanceLabel } from './DocumentPathView';
import { ApplicationGuidePanel } from './ApplicationGuidePanel';
import { FreshnessStrip } from './FreshnessStrip';
import { EligibilityStamp } from './FairShareMotifs';

const SchemeCommentsPanel = lazy(() =>
  import('./SchemeCommentsPanel').then((m) => ({ default: m.SchemeCommentsPanel }))
);

export type EvidenceTab = 'why' | 'need' | 'apply' | 'comments';

interface EvidenceSheetProps {
  lang: Language;
  mode?: DataMode;
  authenticated?: boolean;
  isDemoSession?: boolean;
  uploadMaxMb?: number;
  scheme: SchemeRecommendation;
  profile: CitizenProfile;
  isLiked?: boolean;
  applicationRecord?: ApplicationRecord | null;
  checklist?: DocumentChecklistResponse | null;
  initialTab?: EvidenceTab;
  initialDocId?: string | null;
  onBack: () => void;
  onToggleLikeScheme?: (schemeId: string) => void;
  onTrackApplication?: (schemeId: string, status: ApplicationRecord['status']) => Promise<void>;
  onRefreshBackend?: () => Promise<void>;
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
  mode = 'demo',
  authenticated = false,
  isDemoSession = true,
  uploadMaxMb = 5,
  scheme,
  profile,
  isLiked = false,
  applicationRecord = null,
  checklist = null,
  initialTab = 'why',
  initialDocId = null,
  onBack,
  onToggleLikeScheme,
  onTrackApplication,
  onRefreshBackend,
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
    'idle' | 'checking' | 'done' | 'error'
  >('idle');
  const [freshnessMessage, setFreshnessMessage] = useState<string | null>(null);
  const [freshnessChanged, setFreshnessChanged] = useState<boolean>(false);

  const [schemeDetail, setSchemeDetail] = useState<SchemeDetailResponse | null>(null);
  const [eligDetail, setEligDetail] = useState<EligibilityDetailResponse | null>(null);
  const [simResult, setSimResult] = useState<EligibilitySimulateResponse | null>(null);
  const [simError, setSimError] = useState<string | null>(null);
  const [simBusy, setSimBusy] = useState(false);
  const [receipt, setReceipt] = useState<DecisionReceipt | null>(null);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [appStatusDraft, setAppStatusDraft] = useState<ApplicationRecord['status']>(
    applicationRecord?.status ?? 'PLANNING'
  );
  const [appSaveNotice, setAppSaveNotice] = useState<string | null>(null);

  const shouldReduceMotion = useReducedMotion();
  const headingRef = useRef<HTMLHeadingElement>(null);

  const isLiveApi = mode === 'api';
  const isLiveCitizen = isLiveApi && authenticated && !isDemoSession;

  const loadBackendDetails = useCallback(async () => {
    if (!isLiveApi) return;
    try {
      const pub = await fairshareApi.schemes.get(scheme.schemeId);
      setSchemeDetail(pub);
      if (isLiveCitizen) {
        const elig = await fairshareApi.me.eligibility.get(scheme.schemeId).catch(() => null);
        setEligDetail(elig);
      }
    } catch {
      // keep base scheme fields if detail unavailable
    }
  }, [isLiveApi, isLiveCitizen, scheme.schemeId]);

  useEffect(() => {
    void loadBackendDetails();
  }, [loadBackendDetails]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, scheme.schemeId]);

  useEffect(() => {
    const failedOrFirst =
      scheme.conditions.find((c) => c.status === 'failed')?.id ??
      scheme.conditions[0]?.id;
    setExpandedRuleIds(new Set(failedOrFirst ? [failedOrFirst] : []));
    setFreshnessCheckState('idle');
    setFreshnessMessage(null);
    setSimResult(null);
    setSimError(null);
    setReceipt(null);
    headingRef.current?.focus();
  }, [scheme.schemeId, scheme.conditions]);

  const toggleRule = (id: string) => {
    setExpandedRuleIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const effectiveConditions: EligibilityCondition[] = eligDetail
    ? adaptEligibilityDetailToConditions(eligDetail)
    : scheme.conditions;

  const verdict = eligDetail
    ? eligDetail.status === 'ELIGIBLE'
      ? 'eligible'
      : eligDetail.status === 'NEEDS_MORE_INFORMATION'
        ? 'needs_info'
        : 'not_eligible'
    : scheme.eligible
      ? 'eligible'
      : scheme.conditions.some((c) => c.status === 'unconfirmed')
        ? 'needs_info'
        : 'not_eligible';

  const runLiveFreshnessCheck = async () => {
    setFreshnessCheckState('checking');
    setFreshnessMessage(null);
    if (!isLiveApi) {
      window.setTimeout(() => {
        setFreshnessChanged(
          scheme.freshness.sourceChangeDetected ||
            scheme.freshness.reviewStatus === 'review_pending'
        );
        setFreshnessCheckState('done');
      }, shouldReduceMotion ? 40 : 320);
      return;
    }

    try {
      const res = await fairshareApi.schemes.checkFreshness(scheme.schemeId);
      const changed =
        res.sourceStatus === 'CHANGED' || res.reviewRequired === true;
      setFreshnessChanged(changed);
      setFreshnessMessage(
        changed
          ? `Official portal content changed${res.sourceChangedAt ? ` (${res.sourceChangedAt.slice(0, 10)})` : ''}. Human review pending.`
          : `Official portal checked cleanly (${res.sourceStatus ?? 'OK'}${res.sourceCheckedAt ? ` · ${res.sourceCheckedAt.slice(0, 10)}` : ''}).`
      );
      setFreshnessCheckState('done');
      await loadBackendDetails();
    } catch (err) {
      setFreshnessMessage(describeApiError(err).text);
      setFreshnessCheckState('error');
    }
  };

  const handleSimulateMissingDocs = async () => {
    if (!isLiveCitizen || !eligDetail) return;
    setSimBusy(true);
    setSimError(null);
    try {
      const missingDocs = eligDetail.documentReadiness.missing.map((m) => m.docType);
      const res = await fairshareApi.me.eligibility.simulate(scheme.schemeId, {
        ...(missingDocs.length > 0 ? { documents: missingDocs } : {}),
        ...(eligDetail.correctableBlockers.some((b) => b.field === 'hasBankAccount')
          ? { hasBankAccount: false }
          : {}),
      });
      setSimResult(res);
    } catch (err) {
      setSimError(describeApiError(err).text);
    } finally {
      setSimBusy(false);
    }
  };

  const handleIssueReceipt = async () => {
    if (!isLiveCitizen) return;
    setReceiptBusy(true);
    try {
      const rec = await fairshareApi.me.eligibility.issueReceipt(scheme.schemeId, {
        includeAnswers: true,
      });
      setReceipt(rec);
    } catch (err) {
      setSimError(describeApiError(err).text);
    } finally {
      setReceiptBusy(false);
    }
  };

  const handleSaveApplication = async () => {
    if (!onTrackApplication) return;
    setAppSaveNotice(null);
    try {
      await onTrackApplication(scheme.schemeId, appStatusDraft);
      setAppSaveNotice(`Application status saved as ${appStatusDraft}.`);
    } catch (err) {
      setAppSaveNotice(describeApiError(err).text);
    }
  };

  const tabs: Array<{ id: EvidenceTab; label: string }> = [
    { id: 'why', label: t(lang, 'tabWhyIMatch') },
    { id: 'need', label: t(lang, 'tabWhatINeed') },
    { id: 'apply', label: t(lang, 'tabHowToApply') },
    {
      id: 'comments',
      label: lang === 'hi' ? 'टिप्पणियाँ' : lang === 'pa' ? 'ਟਿੱਪਣੀਆਂ' : 'Comments',
    },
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
  const effectiveWindowStatus = eligDetail?.application?.windowStatus
    ?? schemeDetail?.applicationWindow?.status
    ?? (scheme.windowStatus === 'open' ? 'OPEN' : scheme.windowStatus === 'closed' ? 'CLOSED' : 'UNKNOWN');

  // Map checklist doc items for Documents tab
  const effectiveDocuments =
    eligDetail?.documentReadiness?.items?.length && checklist
      ? eligDetail.documentReadiness.items.map((item) => {
          const ck = checklist.checklist.find((c) => c.docType === item.docType);
          return {
            id: item.docType,
            name: { en: ck?.name ?? item.docType.replace(/_/g, ' '), hi: ck?.name ?? item.docType, pa: ck?.name ?? item.docType },
            purpose: { en: item.purpose, hi: item.purpose, pa: item.purpose },
            status: (item.status === 'AVAILABLE' ? 'have' : 'needed') as 'have' | 'needed',
            acceptedAlternatives: (item.alternatives ?? ck?.alternatives ?? []).map((a) => ({ en: a, hi: a, pa: a })),
            provenance: 'self_reported' as const,
            issuingAuthority: { en: 'Official Authority', hi: 'आधिकारिक प्राधिकरण', pa: 'ਅਧਿਕਾਰਤ ਅਥਾਰਟੀ' },
            prerequisites: [],
            officialSteps: (ck?.howToGet ?? ['Check official guidelines']).map((s) => ({ en: s, hi: s, pa: s })),
            destinationName: { en: ck?.officialLinks?.[0] ?? item.citation?.url ?? scheme.officialSourceUrl, hi: 'पोर्टल', pa: 'ਪੋਰਟਲ' },
            destinationUrl: ck?.officialLinks?.[0] ?? item.citation?.url ?? scheme.officialSourceUrl,
            sourceTitle: { en: 'Official source', hi: 'आधिकारिक स्रोत', pa: 'ਅਧਿਕਾਰਤ ਸਰੋਤ' },
            sourceUrl: item.citation?.url ?? scheme.officialSourceUrl,
          };
        })
      : scheme.documents;

  return (
    <motion.article
      aria-labelledby="evidence-sheet-title"
      initial={shouldReduceMotion ? false : { opacity: 0.94, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: 'easeOut' }}
      className="surface-panel"
      style={{ padding: 'clamp(20px, 3vw, 32px)' }}
    >
      {/* Top Bar: Back to matches + Save/Like + Live check + Verdict */}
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
          {onToggleLikeScheme && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ fontSize: '0.86rem' }}
              aria-pressed={isLiked}
              onClick={() => onToggleLikeScheme(scheme.schemeId)}
            >
              <Heart
                size={14}
                aria-hidden="true"
                style={{
                  color: isLiked ? 'var(--accent-primary)' : 'var(--ink-secondary)',
                  fill: isLiked ? 'var(--accent-primary)' : 'none',
                }}
              />
              <span>{isLiked ? t(lang, 'savedLikedLabel') : t(lang, 'saveToLikedLabel')}</span>
            </button>
          )}

          <button
            type="button"
            className="btn btn-secondary"
            style={{ fontSize: '0.86rem' }}
            onClick={() => void runLiveFreshnessCheck()}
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

      {(freshnessCheckState === 'done' || freshnessCheckState === 'error') && (
        <div
          role="status"
          style={{
            marginBottom: '20px',
            padding: '12px 16px',
            borderRadius: 'var(--radius-sm)',
            border:
              freshnessCheckState === 'error'
                ? '1px solid rgba(152, 45, 38, 0.3)'
                : freshnessChanged
                  ? '1px solid var(--border-strong)'
                  : '1px solid rgba(36, 96, 68, 0.3)',
            background:
              freshnessCheckState === 'error'
                ? 'var(--bg-danger-tint)'
                : freshnessChanged
                  ? 'var(--sheet-sunk)'
                  : 'var(--bg-positive-tint)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.92rem',
            fontWeight: 500,
          }}
        >
          {freshnessMessage ? (
            <span>{freshnessMessage}</span>
          ) : freshnessChanged ? (
            <>
              <AlertTriangle size={17} aria-hidden="true" color="var(--needs-info)" />
              <span style={{ color: 'var(--needs-info)' }}>
                Official page updated on 28 Nov 2026. Verify before applying.
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 size={17} aria-hidden="true" color="var(--eligible)" />
              <span style={{ color: 'var(--eligible)' }}>
                Official page matches verified record (unchanged since{' '}
                {scheme.freshness.lastVerifiedByReviewer ?? '2026-11-28'}).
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

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px', alignItems: 'center', marginBottom: '12px' }}>
          {safeOfficialUrl && (
            <a
              href={safeOfficialUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600, fontSize: '0.9rem' }}
            >
              <span>{getText(scheme.officialSourceTitle, lang)}</span>
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          )}
          {windowStatusLabel(effectiveWindowStatus) && (
            <span
              className={
                effectiveWindowStatus === 'OPEN'
                  ? 'badge badge-sage'
                  : effectiveWindowStatus === 'CLOSED'
                    ? 'badge badge-danger'
                    : 'badge badge-neutral'
              }
            >
              {windowStatusLabel(effectiveWindowStatus)}
            </span>
          )}
        </div>

        {/* Known Gaps / Assurance / Disclaimer when from backend */}
        {eligDetail?.assurance?.knownGaps && eligDetail.assurance.knownGaps.length > 0 && (
          <div
            role="status"
            style={{
              padding: '10px 14px',
              background: 'var(--sheet-sunk)',
              border: '1px solid var(--border-rule)',
              borderRadius: 'var(--radius-sm)',
              marginBottom: '10px',
              fontSize: '0.88rem',
            }}
          >
            <strong>Modelled gaps / unverified scope:</strong> {eligDetail.assurance.knownGaps.join(' ')}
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

        {eligDetail?.disclaimer && (
          <p style={{ margin: '10px 0 0', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
            {eligDetail.disclaimer}
          </p>
        )}

        {/* Application Status Tracker when Live Citizen */}
        {isLiveCitizen && onTrackApplication && (
          <div
            style={{
              marginTop: '14px',
              padding: '10px 14px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-surface-subtle)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '8px',
              alignItems: 'center',
            }}
          >
            <label htmlFor="app-status-select" style={{ fontWeight: 600, fontSize: '0.86rem' }}>
              Track my application:
            </label>
            <select
              id="app-status-select"
              className="field-select"
              style={{ minHeight: '36px', padding: '0.2rem 0.6rem', fontSize: '0.86rem' }}
              value={appStatusDraft}
              onChange={(e) => setAppStatusDraft(e.target.value as ApplicationRecord['status'])}
            >
              <option value="PLANNING">Planning</option>
              <option value="DOCUMENTS_READY">Documents ready</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="APPROVED">Approved (enrolment active)</option>
              <option value="REJECTED">Rejected</option>
              <option value="WITHDRAWN">Withdrawn</option>
            </select>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: '36px', padding: '0.25rem 0.75rem', fontSize: '0.84rem' }}
              onClick={() => void handleSaveApplication()}
            >
              Save status
            </button>
            {appSaveNotice && <span style={{ fontSize: '0.84rem', color: 'var(--eligible)' }}>{appSaveNotice}</span>}
            <span style={{ flexBasis: '100%', fontSize: '0.78rem', color: 'var(--ink-muted)' }}>
              Personal tracking only — saving a status does not submit an application to the government. FairShare helps you prepare; the implementing authority makes the final approval decision.
            </span>
          </div>
        )}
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

      {/* Tab content with smooth transition */}
      <AnimatePresence initial={false}>
        <motion.div
          key={activeTab}
          initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: [0.2, 0, 0, 1] }}
        >
      {/* Tab 1: Why you match (Progressive Disclosure Rows + Simulation + Receipt + Compatibility) */}
      {activeTab === 'why' && (
        <section aria-label={t(lang, 'tabWhyIMatch')} style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {effectiveConditions.map((cond) => {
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
                              : 'badge badge-neutral'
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

                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        className="disclosure-panel"
                        initial={shouldReduceMotion ? false : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={shouldReduceMotion ? undefined : { opacity: 0, height: 0 }}
                        transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: [0.2, 0, 0, 1] }}
                        style={{ overflow: 'hidden' }}
                      >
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
                    </motion.div>
                  )}
                </AnimatePresence>
                </div>
              );
            })}
          </div>

          {/* Live Simulation & Decision Receipt controls when signed into backend */}
          {isLiveCitizen && (
            <section
              className="surface-panel"
              style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void handleSimulateMissingDocs()}
                  disabled={simBusy || !eligDetail}
                >
                  <SlidersHorizontal size={15} aria-hidden="true" />
                  <span>{simBusy ? 'Simulating…' : 'Simulate obtaining missing documents (hypothetical)'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void handleIssueReceipt()}
                  disabled={receiptBusy}
                >
                  <FileCheck2 size={15} aria-hidden="true" />
                  <span>{receiptBusy ? 'Generating…' : 'Issue deterministic decision receipt'}</span>
                </button>
              </div>

              {simError && (
                <div role="alert" className="badge badge-danger" style={{ display: 'block', padding: '8px 10px' }}>
                  {simError}
                </div>
              )}

              {simResult && (
                <div role="status" className="badge badge-neutral" style={{ display: 'block', padding: '10px 12px' }}>
                  <strong>{simResult.label}:</strong> Actual: {simResult.actualStatus} → Hypothetical:{' '}
                  {simResult.hypotheticalStatus} (Document readiness: {simResult.result.documentReadiness.status})
                </div>
              )}

              {receipt && (
                <div role="status" className="badge badge-sage" style={{ display: 'block', padding: '10px 12px' }}>
                  Decision receipt issued (ID: <span className="mono">{receipt.id}</span> · Status: {receipt.status ?? eligDetail?.status}).
                </div>
              )}
            </section>
          )}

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
                  Benefits recorded in your profile
                </dt>
                <dd style={{ margin: '2px 0 0' }}>
                  {receivingNames.length > 0
                    ? `${receivingNames.join(', ')} (currently receiving)`
                    : appliedNames.length > 0
                      ? `${appliedNames.join(', ')} (applied for only, not yet received)`
                      : 'No active scholarship or benefit recorded.'}
                </dd>
              </div>

              <div>
                <dt style={{ fontWeight: 600, color: 'var(--ink-secondary)', fontSize: '0.86rem' }}>
                  Reviewed rule &amp; conclusion
                </dt>
                <dd style={{ margin: '2px 0 0' }}>
                  <span
                    className={
                      scheme.existingBenefitCompatibility === 'allowed'
                        ? 'badge badge-sage'
                        : scheme.existingBenefitCompatibility === 'prohibited'
                          ? 'badge badge-danger'
                          : 'badge badge-neutral'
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
            mode={mode}
            authenticated={authenticated}
            isDemoSession={isDemoSession}
            allowUpload={false}
            uploadMaxMb={uploadMaxMb}
            documents={effectiveDocuments}
            profile={profile}
            initialSelectedDocId={initialDocId}
            onToggleDocReady={onToggleDocReady}
            onConfirmExtractedValue={onConfirmExtractedValue}
            onRefreshBackend={onRefreshBackend}
          />
        </section>
      )}

      {activeTab === 'apply' && (
        <section aria-label={t(lang, 'tabHowToApply')}>
          <ApplicationGuidePanel
            lang={lang}
            mode={mode}
            authenticated={authenticated}
            isDemoSession={isDemoSession}
            scheme={scheme}
          />
        </section>
      )}

      {activeTab === 'comments' && (
        <Suspense fallback={<div style={{ minHeight: '180px' }} aria-busy="true" />}>
          <SchemeCommentsPanel
            schemeId={scheme.schemeId}
            schemeName={getText(scheme.title, lang)}
            lang={lang}
            mode={mode}
            authenticated={authenticated}
            isDemoSession={isDemoSession}
            currentUserName={profile.fullName}
          />
        </Suspense>
      )}
        </motion.div>
      </AnimatePresence>
    </motion.article>
  );
}
