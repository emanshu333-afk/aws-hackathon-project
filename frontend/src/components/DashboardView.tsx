import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileWarning,
  Heart,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import type {
  CitizenProfile,
  DataMode,
  DocumentRequirement,
  Language,
  RecommendationsResponse,
  SchemeRecommendation,
} from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';
import type { EvidenceTab } from './EvidenceSheet';
import { TravertineArchStage, type ArchJourneyStep } from './TravertineArchStage';

interface DashboardViewProps {
  lang: Language;
  mode?: DataMode;
  authenticated?: boolean;
  isDemoSession?: boolean;
  eligibleToConfirmIds?: Set<string>;
  profile: CitizenProfile;
  isTemporaryProfile: boolean;
  recommendations: RecommendationsResponse | null;
  likedSchemeIds: Set<string>;
  onToggleLikeScheme: (schemeId: string) => void;
  isLoading: boolean;
  apiError: string | null;
  hostelPromptDismissed: boolean;
  activePortalStep?: ArchJourneyStep | null;
  onStartTubeTransition?: (
    step: ArchJourneyStep,
    rect: DOMRect | null,
    executeNavigation: () => void
  ) => void;
  onRetryApi: () => void;
  onSwitchToDemo: () => void;
  onRequireSignIn?: () => void;
  onReturnToMyself?: () => void;
  onSwitchDemoCitizen?: (scenarioKey: 'meera_household' | 'aarav_myself') => void;
  onOpenScheme: (schemeId: string, tab?: EvidenceTab, docId?: string) => void;
  onOpenDocuments: () => void;
  onOpenLookup: () => void;
  onOpenScamDetector: () => void;
  onOpenSaathi: (scheme?: SchemeRecommendation) => void;
  onEditProfile: () => void;
  onAnswerHostel: (answer: boolean | 'unsure') => void;
}

interface OneDocOpportunity {
  doc: DocumentRequirement;
  linkedSchemes: SchemeRecommendation[];
  isStrictlyOneDoc: boolean;
}

export function DashboardView({
  lang,
  mode = 'demo',
  authenticated = true,
  isDemoSession = mode === 'demo',
  eligibleToConfirmIds = new Set(),
  profile,
  isTemporaryProfile,
  recommendations,
  likedSchemeIds,
  isLoading,
  apiError,
  hostelPromptDismissed,
  activePortalStep = null,
  onStartTubeTransition,
  onRetryApi,
  onSwitchToDemo,
  onRequireSignIn,
  onReturnToMyself,
  onOpenScheme,
  onOpenDocuments,
  onOpenLookup,
  onOpenScamDetector,
  onOpenSaathi,
  onEditProfile,
  onAnswerHostel,
}: DashboardViewProps) {
  const shouldReduceMotion = useReducedMotion();

  const [trackedProfileId, setTrackedProfileId] = useState(profile.id);
  const [selectedLikedId, setSelectedLikedId] = useState<string | null>(null);
  const [selectedOneDocId, setSelectedOneDocId] = useState<string | null>(null);
  const [hostelSavedNote, setHostelSavedNote] = useState<string | null>(null);
  const [lastHostelChoice, setLastHostelChoice] = useState<boolean | 'unsure' | null>(null);

  useEffect(() => {
    if (profile.id !== trackedProfileId) {
      setTrackedProfileId(profile.id);
      setSelectedLikedId(null);
      setSelectedOneDocId(null);
    }
  }, [profile.id, trackedProfileId]);

  useEffect(() => {
    if (!selectedLikedId && !selectedOneDocId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedLikedId(null);
        setSelectedOneDocId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedLikedId, selectedOneDocId]);

  if (apiError && !recommendations) {
    return (
      <div style={{ padding: '40px 24px', maxWidth: '640px', margin: '0 auto' }}>
        <section role="alert" className="surface-panel" style={{ padding: '24px' }}>
          <h1 className="standard-scheme-title" style={{ marginBottom: '8px' }}>
            {t(lang, 'apiErrorTitle')}
          </h1>
          <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: '20px' }}>
            {t(lang, 'apiErrorBody')} ({apiError})
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
            <button type="button" className="btn btn-primary" onClick={onRetryApi}>
              <RefreshCw size={16} aria-hidden="true" />
              <span>{t(lang, 'retryApi')}</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={onSwitchToDemo}>
              {t(lang, 'switchToDemo')}
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (!recommendations) {
    return (
      <section aria-busy="true" style={{ padding: '48px 24px', maxWidth: '720px', margin: '0 auto' }}>
        <p style={{ fontWeight: 500, color: 'var(--ink-secondary)', marginBottom: 0 }}>
          {lang === 'hi'
            ? 'योजना पात्रता की जाँच हो रही है…'
            : lang === 'pa'
              ? 'ਯੋਜਨਾ ਯੋਗਤਾ ਦੀ ਜਾਂਚ ਹੋ ਰਹੀ ਹੈ…'
              : 'Checking your scheme matches…'}
        </p>
      </section>
    );
  }

  const isGuestPublic = mode === 'api' && !authenticated;
  void isDemoSession;
  void onRequireSignIn;

  const matches = recommendations.matches;
  const likedSchemes = matches.filter((s) => likedSchemeIds.has(s.schemeId));
  const displayedLiked =
    likedSchemes.length > 0
      ? likedSchemes
      : isGuestPublic
        ? matches.slice(0, 3)
        : matches.slice(0, 2);

  // Build One Document Away list prioritizing schemes missing strictly 1 document (also checks needsMoreInformation in API mode)
  const oneDocMap = new Map<string, OneDocOpportunity>();
  const docPool =
    mode === 'api'
      ? [...matches, ...recommendations.nonRecommendableSchemes]
      : matches;
  for (const scheme of docPool) {
    const neededDocs = scheme.documents.filter((d) => d.status === 'needed');
    const isOne = neededDocs.length === 1;
    for (const doc of neededDocs) {
      const existing = oneDocMap.get(doc.id);
      if (existing) {
        if (!existing.linkedSchemes.some((s) => s.schemeId === scheme.schemeId)) {
          existing.linkedSchemes.push(scheme);
        }
        if (isOne) existing.isStrictlyOneDoc = true;
      } else {
        oneDocMap.set(doc.id, {
          doc,
          linkedSchemes: [scheme],
          isStrictlyOneDoc: isOne,
        });
      }
    }
  }
  const oneDocOpportunities = Array.from(oneDocMap.values()).sort((a, b) =>
    a.isStrictlyOneDoc === b.isStrictlyOneDoc ? 0 : a.isStrictlyOneDoc ? -1 : 1
  );

  const activeLiked = selectedLikedId
    ? displayedLiked.find((s) => s.schemeId === selectedLikedId) ?? null
    : null;
  const activeOneDoc = selectedOneDocId
    ? oneDocOpportunities.find((o) => o.doc.id === selectedOneDocId) ?? null
    : null;

  const activeSide: 'center' | 'liked' | 'one_doc' = activeLiked
    ? 'liked'
    : activeOneDoc
      ? 'one_doc'
      : 'center';

  const stagePosition =
    activeSide === 'liked' ? 'right' : activeSide === 'one_doc' ? 'left' : 'center';

  // Unified 156% wide panoramic pavilion wall (left: -28%) pans smoothly +-27vw via GPU translate3d
  // so left wall extends behind Liked schemes, right wall extends behind One Doc Away, and everything shifts together.
  const wallShiftX =
    stagePosition === 'center'
      ? '0%'
      : stagePosition === 'right'
        ? '17.3077%'
        : '-17.3077%';

  const primaryExplorationScheme =
    matches[0] ?? recommendations.nonRecommendableSchemes[0];

  const excludedPmUsp = recommendations.nonRecommendableSchemes.find(
    (s) => s.schemeId === 'pm-usp-csss' && s.exclusionSummary
  );

  const showHostelQuestion =
    mode === 'demo' &&
    profile.occupationOrStatus === 'student' &&
    profile.isHosteller === null &&
    !hostelPromptDismissed;

  const handleHostelPick = (choice: boolean | 'unsure') => {
    setLastHostelChoice(choice);
    onAnswerHostel(choice);
    setHostelSavedNote(
      choice === 'unsure'
        ? lang === 'hi'
          ? 'उत्तर सहेजा गया। आप इसे प्रोफ़ाइल से कभी भी जोड़ सकते हैं।'
          : lang === 'pa'
            ? 'ਜਵਾਬ ਸੁਰੱਖਿਅਤ। ਤੁਸੀਂ ਇਸ ਨੂੰ ਪ੍ਰੋਫ਼ਾਈਲ ਤੋਂ ਕਦੇ ਵੀ ਅੱਪਡੇਟ ਕਰ ਸਕਦੇ ਹੋ।'
            : 'Saved. You can update this later from your profile.'
        : t(lang, 'hostelSavedMsg')
    );
  };

  const handleSelectTube = (step: ArchJourneyStep, rect: DOMRect | null) => {
    const runNav = () => {
      if (step === 'scam') {
        onOpenScamDetector();
      } else if (step === 'eligibility') {
        if (primaryExplorationScheme) {
          onOpenScheme(primaryExplorationScheme.schemeId, 'why');
        } else {
          onOpenLookup();
        }
      } else if (step === 'documents') {
        onOpenDocuments();
      } else {
        onOpenLookup();
      }
    };

    if (onStartTubeTransition) {
      onStartTubeTransition(step, rect, runNav);
    } else {
      runNav();
    }
  };

  const luxEase = [0.22, 1, 0.36, 1] as const;
  const stageGlide = shouldReduceMotion ? { duration: 0 } : { duration: 0.48, ease: luxEase };

  return (
    <div aria-busy={isLoading} data-tour-anchor="mobile-matches">
      {/* Temporary Profile Isolation Strip ONLY when inspecting someone else */}
      {isTemporaryProfile && (
        <div
          style={{
            background: 'var(--bg-attention-tint)',
            borderBottom: '1px solid rgba(133, 82, 8, 0.25)',
            padding: '10px 24px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px', alignItems: 'center' }}>
            <strong style={{ color: 'var(--needs-info)', fontSize: '0.92rem' }}>
              {t(lang, 'checkingFor')} {profile.fullName}
            </strong>
            <span style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
              {t(lang, 'temporaryBannerDesc')}
            </span>
            {excludedPmUsp && (
              <button
                type="button"
                className="btn-quiet-link"
                style={{ minHeight: '32px', fontSize: '0.86rem', color: 'var(--error)' }}
                onClick={() => onOpenScheme(excludedPmUsp.schemeId, 'why')}
              >
                {t(lang, 'resultChangeTitle')} →
              </button>
            )}
          </div>
          {onReturnToMyself && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: '36px', padding: '0.3rem 0.85rem', fontSize: '0.85rem' }}
              onClick={onReturnToMyself}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>{t(lang, 'returnToMeShort')}</span>
            </button>
          )}
        </div>
      )}

      {/* PURE 3-ZONE SHIFTING PAVILION WALL STAGE (Full panoramic wall extends behind both side panels & shifts in lockstep) */}
      <section
        className={`hero-theater-stage hero-theater-stage--${activeSide}`}
        aria-label={t(lang, 'govSchemesHeading')}
        style={{
          transform: activePortalStep ? 'scale(0.98)' : 'scale(1)',
          opacity: activePortalStep ? 0.28 : 1,
          transition: 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease',
        }}
      >
        {/* BACK LAYER: Continuous 2048x682 Sunlit Stucco Wall + 4 Arches + Terracotta Orb */}
        <motion.div
          className="theater-wall-pan-bg"
          aria-hidden="true"
          initial={false}
          animate={{ x: wallShiftX }}
          transition={stageGlide}
        >
          <img
            src="/taj-pavilion-panoramic.png"
            alt=""
            decoding="async"
            className="arch-panoramic-photo"
          />
        </motion.div>

        {/* LEFT ZONE: Liked Schemes (heading stays pinned in exact resting spot; cards expand below) */}
        <aside
          className="theater-side-pane theater-side-pane--left"
          aria-label={t(lang, 'likedSchemesHeading')}
          aria-hidden={activeSide === 'one_doc'}
        >
          {/* Fixed Non-Moving Header (0px translation; only fades cleanly when left zone hides) */}
          <div
            className="theater-fixed-header theater-fixed-header--left"
            style={{
              opacity: activeSide === 'one_doc' ? 0 : 1,
              pointerEvents: activeSide === 'one_doc' ? 'none' : 'auto',
              transition: shouldReduceMotion ? 'none' : 'opacity 240ms ease',
            }}
          >
            <h1 className="theater-pane-title" style={{ fontSize: '1.42rem' }}>
              <Heart size={18} style={{ color: 'var(--accent-primary)', fill: 'var(--accent-primary)' }} aria-hidden="true" />
              <span>{t(lang, 'likedSchemesHeading')}</span>
            </h1>
            <p className="theater-pane-sub">
              {profile.fullName} ·{' '}
              <button
                type="button"
                className="btn-quiet-link"
                style={{ minHeight: '28px', padding: 0, fontSize: '0.86rem', fontWeight: 500 }}
                onClick={onEditProfile}
              >
                {t(lang, 'editProfileLink')}
              </button>
            </p>
          </div>

          <div className="theater-pane-body">
            {/* Layer A: Compact Resting Stack (Cards float right under stationary heading) */}
            <motion.div
              className="theater-compact-layer theater-compact-layer--left"
              initial={false}
              animate={{
                opacity: activeSide === 'center' ? 1 : 0,
                y: activeSide === 'center' ? 0 : 10,
                scale: activeSide === 'center' ? 1 : 0.97,
              }}
              transition={
                shouldReduceMotion ? { duration: 0 } : { duration: 0.32, ease: luxEase }
              }
              style={{
                pointerEvents: activeSide === 'center' ? 'auto' : 'none',
              }}
              aria-hidden={activeSide !== 'center'}
            >
              <div className="theater-pane-scroll">
              {matches.length === 0 ? (
                <div className="theater-expanded-card" style={{ padding: '16px' }}>
                  <div style={{ fontWeight: 700, marginBottom: '6px' }}>{t(lang, 'emptyMatchesTitle')}</div>
                  <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginBottom: '12px' }}>
                    {t(lang, 'emptyMatchesBody')}
                  </p>
                  <button type="button" className="btn btn-primary whole-details-mini-btn" onClick={onEditProfile}>
                    {t(lang, 'editProfileLink')}
                  </button>
                </div>
              ) : (
                <div className="theater-card-stack">
                  {displayedLiked.map((scheme, idx) => (
                    <motion.button
                      key={scheme.schemeId}
                      type="button"
                      className="theater-card"
                      initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      whileHover={shouldReduceMotion ? undefined : { y: -2 }}
                      whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
                      transition={{
                        duration: shouldReduceMotion ? 0 : 0.34,
                        delay: shouldReduceMotion ? 0 : idx * 0.05,
                        ease: luxEase,
                      }}
                      onClick={() => {
                        setSelectedOneDocId(null);
                        setSelectedLikedId(scheme.schemeId);
                      }}
                    >
                      <div className="theater-card-top">
                        <span className="theater-card-code">{scheme.shortCode ?? 'SCHEME'}</span>
                        <ArrowRight size={15} className="theater-card-arrow" aria-hidden="true" />
                      </div>
                      <div className="theater-card-title">
                        {getText(scheme.shortTitle ?? scheme.title, lang)}
                      </div>
                      <div className="theater-card-context">
                        {getText(scheme.homeReasonOneLine ?? scheme.whyMatchedOneLine, lang)}
                      </div>
                    </motion.button>
                  ))}

                  {showHostelQuestion && (
                    <div
                      aria-label={t(lang, 'hostelInlineQuestion')}
                      style={{
                        marginTop: '6px',
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-surface-subtle)',
                        fontSize: '0.86rem',
                      }}
                    >
                      <div style={{ fontWeight: 600, marginBottom: '8px', color: 'var(--ink-primary)' }}>
                        {t(lang, 'hostelInlineQuestion')}
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-secondary whole-details-mini-btn" onClick={() => handleHostelPick(true)}>
                          {t(lang, 'yesLabel')}
                        </button>
                        <button type="button" className="btn btn-secondary whole-details-mini-btn" onClick={() => handleHostelPick(false)}>
                          {t(lang, 'noLabel')}
                        </button>
                        <button type="button" className="btn btn-ghost whole-details-mini-btn" onClick={() => handleHostelPick('unsure')}>
                          {t(lang, 'imNotSureLabel')}
                        </button>
                      </div>
                    </div>
                  )}

                  {hostelSavedNote && !showHostelQuestion && (
                    <div
                      role="status"
                      aria-live="polite"
                      style={{
                        marginTop: '6px',
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        background: apiError ? 'var(--bg-danger-tint)' : 'var(--bg-positive-tint)',
                        color: apiError ? 'var(--error)' : 'var(--eligible)',
                        fontSize: '0.84rem',
                        fontWeight: 500,
                      }}
                    >
                      {apiError ? `${t(lang, 'apiErrorTitle')}: ${apiError}` : hostelSavedNote}
                      {apiError && lastHostelChoice !== null && (
                        <button
                          type="button"
                          className="btn-quiet-link"
                          style={{ marginLeft: '8px', fontSize: '0.84rem' }}
                          onClick={() => handleHostelPick(lastHostelChoice)}
                        >
                          {t(lang, 'retryApi')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>

          {/* Layer B: Expanded Liked Detail View (Full 56% left space, rich details + small Whole details button) */}
          <AnimatePresence>
            {activeLiked && (
              <motion.div
                key="liked-expanded-overlay"
                className="theater-expanded-layer"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 12, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.985 }}
                transition={
                  shouldReduceMotion
                    ? { duration: 0 }
                    : { duration: 0.34, delay: 0.04, ease: luxEase }
                }
              >
                <div className="theater-pane-scroll">
                  <div className="theater-expanded-panel">
                    <div className="theater-expanded-topbar">
                      <div className="theater-tab-pills">
                        {displayedLiked.map((s) => (
                          <button
                            key={s.schemeId}
                            type="button"
                            className={
                              s.schemeId === activeLiked.schemeId
                                ? 'theater-mini-pill theater-mini-pill--active'
                                : 'theater-mini-pill'
                            }
                            onClick={() => setSelectedLikedId(s.schemeId)}
                          >
                            {s.shortCode ?? getText(s.shortTitle ?? s.title, lang)}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: '36px', padding: '0.3rem 0.75rem', fontSize: '0.84rem', flexShrink: 0 }}
                        onClick={() => setSelectedLikedId(null)}
                      >
                        <ArrowLeft size={14} aria-hidden="true" />
                        <span>{t(lang, 'backToStageCenter')}</span>
                      </button>
                    </div>

                    <AnimatePresence mode="wait">
                      <motion.article
                        key={activeLiked.schemeId}
                        initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                        transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease: luxEase }}
                        className="theater-expanded-card"
                      >
                        <div className="theater-code-eyebrow">
                          {activeLiked.shortCode ?? ''} · {getText(activeLiked.ministryOrDepartment, lang)}
                        </div>
                        <h3 className="theater-expanded-title">
                          {getText(activeLiked.title, lang)}
                        </h3>

                        <div className="theater-highlight-strip">
                          <Sparkles size={16} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--accent-primary)' }} />
                          <span>{getText(activeLiked.benefitSummary, lang)}</span>
                        </div>

                        <p className="theater-detail-copy">
                          {getText(activeLiked.whyMatchedOneLine, lang)}
                        </p>

                        <div className="theater-meta-grid">
                          <div className="theater-meta-box">
                            <div className="theater-meta-label">{t(lang, 'statusEligibility')}</div>
                            <div
                              className="theater-meta-val"
                              style={{
                                color: eligibleToConfirmIds.has(activeLiked.schemeId)
                                  ? 'var(--needs-info)'
                                  : 'var(--eligible)',
                              }}
                            >
                              {eligibleToConfirmIds.has(activeLiked.schemeId)
                                ? 'Confirm conditions with office'
                                : `${t(lang, 'statusEligibilityMatch')} (${activeLiked.conditions.filter((c) => c.status === 'satisfied').length}/${activeLiked.conditions.length})`}
                            </div>
                          </div>
                          <div className="theater-meta-box">
                            <div className="theater-meta-label">{t(lang, 'statusWindow')}</div>
                            <div className="theater-meta-val">
                              {getText(activeLiked.windowDetail, lang)}
                            </div>
                          </div>
                          <div className="theater-meta-box">
                            <div className="theater-meta-label">{t(lang, 'statusExistingBenefit')}</div>
                            <div className="theater-meta-val">
                              {getText(activeLiked.compatibilityDetail, lang)}
                            </div>
                          </div>
                        </div>

                        <ul className="theater-check-list">
                          {activeLiked.conditions.map((cond) => (
                            <li key={cond.id}>
                              <CheckCircle2 size={15} aria-hidden="true" style={{ color: 'var(--eligible)', flexShrink: 0 }} />
                              <span>{getText(cond.label, lang)}</span>
                            </li>
                          ))}
                        </ul>

                        <div className="theater-expanded-actions">
                          <button
                            type="button"
                            className="btn btn-primary whole-details-mini-btn"
                            onClick={() => onOpenScheme(activeLiked.schemeId, 'why')}
                          >
                            <span>{t(lang, 'wholeDetailsBtn')}</span>
                            <ArrowRight size={14} className="btn-arrow-glide" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="btn-quiet-link"
                            style={{ minHeight: '36px', fontSize: '0.88rem' }}
                            onClick={() => onOpenScheme(activeLiked.schemeId, 'need')}
                          >
                            {t(lang, 'docChecklistLink')} ({activeLiked.documents.filter((d) => d.status === 'needed').length} needed)
                          </button>
                        </div>
                      </motion.article>
                    </AnimatePresence>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          </div>
        </aside>

        {/* FOREGROUND LAYER: Interactive Rotating Arches & AI Orb synced 1:1 with the Moving Wall */}
        <motion.div
          className="theater-wall-pan-fg"
          data-stage-position={stagePosition}
          initial={false}
          animate={{ x: wallShiftX }}
          transition={stageGlide}
        >
          <TravertineArchStage
            lang={lang}
            activePortalStep={activePortalStep}
            onSelectTube={handleSelectTube}
            onOpenChatbot={() => onOpenSaathi(primaryExplorationScheme)}
          />
        </motion.div>

        {/* RIGHT ZONE: One Document Away (heading stays pinned at exact resting spot; cards expand below) */}
        <aside
          className="theater-side-pane theater-side-pane--right"
          aria-label={t(lang, 'oneDocAwayHeading')}
          aria-hidden={activeSide === 'liked'}
        >
          {/* Fixed Non-Moving Header (0px translation; stays pinned right at 72vw..100vw) */}
          <div
            className="theater-fixed-header theater-fixed-header--right"
            style={{
              opacity: activeSide === 'liked' ? 0 : 1,
              pointerEvents: activeSide === 'liked' ? 'none' : 'auto',
              transition: shouldReduceMotion ? 'none' : 'opacity 240ms ease',
            }}
          >
            <h2 className="theater-pane-title">
              <FileWarning size={18} style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
              <span>{t(lang, 'oneDocAwayHeading')}</span>
            </h2>
            <p className="theater-pane-sub">{t(lang, 'oneDocAwaySub')}</p>
          </div>

          <div className="theater-pane-body">
            {/* Layer A: Compact Resting Stack (Cards float right under stationary heading) */}
            <motion.div
              className="theater-compact-layer theater-compact-layer--right"
              initial={false}
              animate={{
                opacity: activeSide === 'center' ? 1 : 0,
                y: activeSide === 'center' ? 0 : 10,
                scale: activeSide === 'center' ? 1 : 0.97,
              }}
              transition={
                shouldReduceMotion ? { duration: 0 } : { duration: 0.32, ease: luxEase }
              }
              style={{
                pointerEvents: activeSide === 'center' ? 'auto' : 'none',
              }}
              aria-hidden={activeSide !== 'center'}
            >
              <div className="theater-pane-scroll">
              {oneDocOpportunities.length === 0 ? (
                <div className="theater-empty-note">
                  {lang === 'hi'
                    ? 'आपके सभी आवश्यक दस्तावेज़ तैयार चिह्नित हैं।'
                    : lang === 'pa'
                      ? 'ਤੁਹਾਡੇ ਸਾਰੇ ਲੋੜੀਂਦੇ ਦਸਤਾਵੇਜ਼ ਤਿਆਰ ਹਨ।'
                      : 'All required proofs for your active schemes are marked ready.'}
                </div>
              ) : (
                <div className="theater-card-stack">
                  {oneDocOpportunities.map((item, idx) => {
                    const firstScheme = item.linkedSchemes[0];
                    return (
                      <motion.button
                        key={item.doc.id}
                        type="button"
                        className="theater-card"
                        initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        whileHover={shouldReduceMotion ? undefined : { y: -2 }}
                        whileTap={shouldReduceMotion ? undefined : { scale: 0.985 }}
                        transition={{
                          duration: shouldReduceMotion ? 0 : 0.34,
                          delay: shouldReduceMotion ? 0 : idx * 0.05,
                          ease: luxEase,
                        }}
                        onClick={() => {
                          setSelectedLikedId(null);
                          setSelectedOneDocId(item.doc.id);
                        }}
                      >
                        <div className="theater-card-top">
                          <span className="theater-card-code">
                            {firstScheme?.shortCode ?? 'PROOF'}
                          </span>
                          <ArrowRight size={15} className="theater-card-arrow" aria-hidden="true" />
                        </div>
                        <div className="theater-card-title">
                          {getText(item.doc.name, lang)}
                        </div>
                        <div className="theater-card-context">
                          {firstScheme
                            ? `${getText(firstScheme.shortTitle ?? firstScheme.title, lang)} · ${getText(firstScheme.benefitSummary, lang).slice(0, 62)}${getText(firstScheme.benefitSummary, lang).length > 62 ? '…' : ''}`
                            : getText(item.doc.purpose, lang)}
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>

          {/* Layer B: Expanded One Document Away Detail View (About Doc + Schemes Unlocked + Advantages) */}
          <AnimatePresence>
            {activeOneDoc && (
              <motion.div
                key="onedoc-expanded-overlay"
                className="theater-expanded-layer"
                initial={shouldReduceMotion ? false : { opacity: 0, y: 12, scale: 0.985 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.985 }}
                transition={
                  shouldReduceMotion
                    ? { duration: 0 }
                    : { duration: 0.34, delay: 0.04, ease: luxEase }
                }
              >
                <div className="theater-pane-scroll">
                  <div className="theater-expanded-panel">
                    <div className="theater-expanded-topbar">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: '36px', padding: '0.3rem 0.75rem', fontSize: '0.84rem', flexShrink: 0 }}
                        onClick={() => setSelectedOneDocId(null)}
                      >
                        <ArrowLeft size={14} aria-hidden="true" />
                        <span>{t(lang, 'backToStageCenter')}</span>
                      </button>
                      <div className="theater-tab-pills">
                        {oneDocOpportunities.map((item) => (
                          <button
                            key={item.doc.id}
                            type="button"
                            className={
                              item.doc.id === activeOneDoc.doc.id
                                ? 'theater-mini-pill theater-mini-pill--active'
                                : 'theater-mini-pill'
                            }
                            onClick={() => setSelectedOneDocId(item.doc.id)}
                          >
                            {getText(item.doc.name, lang).slice(0, 26)}
                            {getText(item.doc.name, lang).length > 26 ? '…' : ''}
                          </button>
                        ))}
                      </div>
                    </div>

                    <AnimatePresence mode="wait">
                      <motion.article
                        key={activeOneDoc.doc.id}
                        initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                        transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease: luxEase }}
                        className="theater-expanded-card"
                      >
                        <div className="theater-code-eyebrow">
                          {t(lang, 'aboutThisDocHeading')} · {getText(activeOneDoc.doc.issuingAuthority, lang)}
                        </div>
                        <h3 className="theater-expanded-title">
                          {getText(activeOneDoc.doc.name, lang)}
                        </h3>
                        <p className="theater-detail-copy" style={{ marginBottom: '12px' }}>
                          {getText(activeOneDoc.doc.purpose, lang)}
                        </p>

                        <div className="theater-meta-box" style={{ marginBottom: '14px' }}>
                          <div className="theater-meta-label">
                            {t(lang, 'docOfficialSteps')}
                          </div>
                          <ul className="theater-check-list" style={{ marginBottom: 0 }}>
                            {activeOneDoc.doc.officialSteps.map((step, i) => (
                              <li key={i}>
                                <ArrowRight size={14} aria-hidden="true" style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
                                <span>{getText(step, lang)}</span>
                              </li>
                            ))}
                          </ul>
                          {activeOneDoc.doc.acceptedAlternatives && activeOneDoc.doc.acceptedAlternatives.length > 0 && (
                            <div style={{ marginTop: '8px', fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                              <strong>{t(lang, 'docsAlternativesHeading')}:</strong>{' '}
                              {activeOneDoc.doc.acceptedAlternatives.map((a) => getText(a, lang)).join(' · ')}
                            </div>
                          )}
                        </div>

                        <div style={{ marginBottom: '14px' }}>
                          <div className="theater-meta-label" style={{ marginBottom: '8px' }}>
                            {t(lang, 'schemesUnlockedHeading')} &amp; {t(lang, 'advantagesHeading')}
                          </div>
                          <div style={{ display: 'grid', gap: '8px' }}>
                            {activeOneDoc.linkedSchemes.map((s) => (
                              <div key={s.schemeId} className="theater-unlock-box">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
                                  <strong style={{ color: 'var(--ink-primary)' }}>
                                    {getText(s.title, lang)}
                                  </strong>
                                  <span className="theater-card-code">{s.shortCode ?? ''}</span>
                                </div>
                                <div className="theater-highlight-strip" style={{ marginTop: '6px', marginBottom: '4px', padding: '8px 10px' }}>
                                  <Sparkles size={15} aria-hidden="true" style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
                                  <span>{getText(s.benefitSummary, lang)}</span>
                                </div>
                                <div style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
                                  {getText(s.compatibilityDetail, lang)}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="theater-expanded-actions">
                          <button
                            type="button"
                            className="btn btn-primary whole-details-mini-btn"
                            onClick={() =>
                              onOpenScheme(
                                activeOneDoc.linkedSchemes[0]?.schemeId ?? 'pmayg-rural-housing',
                                'need',
                                activeOneDoc.doc.id
                              )
                            }
                          >
                            <span>{t(lang, 'howToGetDocBtn')}</span>
                            <ArrowRight size={14} className="btn-arrow-glide" aria-hidden="true" />
                          </button>
                          {activeOneDoc.linkedSchemes[0] && (
                            <button
                              type="button"
                              className="btn-quiet-link"
                              style={{ minHeight: '36px', fontSize: '0.88rem' }}
                              onClick={() => onOpenScheme(activeOneDoc.linkedSchemes[0].schemeId, 'why')}
                            >
                              {t(lang, 'wholeDetailsBtn')}
                            </button>
                          )}
                        </div>
                      </motion.article>
                    </AnimatePresence>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          </div>
        </aside>
      </section>
    </div>
  );
}
