import { useRef, useState } from 'react';
import { Cake, HelpCircle, Users } from 'lucide-react';
import { BENEFIT_OPTIONS, DEMO_PROFILES, WHY_WE_ASK } from '../data/fixtures';
import type { CitizenProfile, DataMode, Language } from '../types/yojana';
import { getText } from '../types/yojana';
import { t } from '../i18n/translations';

interface ProfileDrawerProps {
  lang: Language;
  mode?: DataMode;
  profile: CitizenProfile;
  isTemporaryProfile: boolean;
  birthdaySimulationActive?: boolean;
  onToggleBirthdaySimulation?: () => void;
  onSaveProfile: (updated: CitizenProfile) => void;
  onLoadScenario: (scenarioKey: string) => void;
}

export function ProfileDrawer({
  lang,
  mode = 'demo',
  profile,
  isTemporaryProfile,
  birthdaySimulationActive = false,
  onToggleBirthdaySimulation,
  onSaveProfile,
  onLoadScenario,
}: ProfileDrawerProps) {
  const [draft, setDraft] = useState<CitizenProfile>(profile);
  const [incomeError, setIncomeError] = useState<string | null>(null);
  const [percentileError, setPercentileError] = useState<string | null>(null);
  const [openWhyKey, setOpenWhyKey] = useState<string | null>(null);

  const incomeRef = useRef<HTMLInputElement>(null);
  const percentileRef = useRef<HTMLInputElement>(null);

  // Keep draft synchronized when user switches between Myself & Someone else
  const [trackedId, setTrackedId] = useState(profile.id);
  if (profile.id !== trackedId) {
    setTrackedId(profile.id);
    setDraft(profile);
    setIncomeError(null);
    setPercentileError(null);
  }

  const validateIncome = (val: number | null) => {
    if (val !== null && (Number.isNaN(val) || val < 0)) {
      setIncomeError(t(lang, 'profileValidationIncome'));
      return false;
    }
    setIncomeError(null);
    return true;
  };

  const validatePercentile = (val: number | null) => {
    if (val !== null && (Number.isNaN(val) || val < 0 || val > 100)) {
      setPercentileError(t(lang, 'profileValidationPercentile'));
      return false;
    }
    setPercentileError(null);
    return true;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const okIncome = validateIncome(draft.annualFamilyIncomeInr);
    const okPct = validatePercentile(draft.class12Percentile);
    if (!okIncome) {
      incomeRef.current?.focus();
      return;
    }
    if (!okPct) {
      percentileRef.current?.focus();
      return;
    }
    onSaveProfile(draft);
  };

  const toggleBenefit = (
    listKey: 'currentBenefitsReceived' | 'benefitsAppliedFor',
    benefitId: string
  ) => {
    setDraft((prev) => {
      const current = prev[listKey];
      const next = current.includes(benefitId)
        ? current.filter((x) => x !== benefitId)
        : [...current, benefitId];
      return { ...prev, [listKey]: next };
    });
  };

  return (
    <div style={{ maxWidth: '780px' }}>
      <header style={{ marginBottom: '1.25rem' }}>
        <h1 className="editorial-heading" style={{ fontSize: '1.75rem', marginBottom: '0.3rem' }}>
          {t(lang, 'profileHeading')}
        </h1>
        <p style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
          {t(lang, 'profileSubheading')}
        </p>
      </header>

      {/* Quick Scenarios for Judge / Temporary Profile Testing */}
      {isTemporaryProfile && (
        <section
          aria-labelledby="scenario-presets-heading"
          className="surface-panel"
          style={{ padding: '16px 20px', marginBottom: '20px', background: 'var(--bg-surface-subtle)' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.5rem' }}>
            <Users size={17} aria-hidden="true" />
            <h2 id="scenario-presets-heading" style={{ fontSize: '0.98rem', marginBottom: 0 }}>
              {t(lang, 'scenarioPresetHeading')}
            </h2>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
            {(['priya_other_scholarship', 'rohan_empty_matches'] as const).map((key) => {
              const sc = DEMO_PROFILES[key];
              return (
                <button
                  key={key}
                  type="button"
                  className={
                    draft.scenarioId === key ? 'btn btn-primary' : 'btn btn-secondary'
                  }
                  onClick={() => onLoadScenario(key)}
                >
                  {getText(sc.label, lang)}
                </button>
              );
            })}
          </div>
        </section>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="surface-panel"
        style={{ padding: 'clamp(18px, 3vw, 28px)' }}
      >
        <div className="field-group">
          <label htmlFor="profile-fullname" className="field-label">
            {t(lang, 'fieldFullName')}
          </label>
          <input
            id="profile-fullname"
            name="fullName"
            type="text"
            className="field-input"
            value={draft.fullName}
            onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
          />
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '0 1rem',
          }}
        >
          <div className="field-group">
            <label htmlFor="profile-age" className="field-label">
              {t(lang, 'fieldAge')}
            </label>
            <input
              id="profile-age"
              name="ageYears"
              type="text"
              inputMode="numeric"
              className="field-input"
              value={String(draft.ageYears)}
              onChange={(e) => {
                const n = Number(e.target.value.replace(/[^0-9]/g, ''));
                if (!Number.isNaN(n)) setDraft({ ...draft, ageYears: n });
              }}
            />
          </div>

          <div className="field-group">
            <label htmlFor="profile-state" className="field-label">
              {t(lang, 'fieldState')}
            </label>
            <select
              id="profile-state"
              name="stateCode"
              className="field-select"
              value={draft.stateCode}
              onChange={(e) => setDraft({ ...draft, stateCode: e.target.value })}
            >
              <option value="UP">Uttar Pradesh (UP)</option>
              <option value="MH">Maharashtra (MH)</option>
              <option value="RJ">Rajasthan (RJ)</option>
              <option value="WB">West Bengal (WB)</option>
              <option value="DL">Delhi (DL)</option>
            </select>
          </div>
        </div>

        {/* Income with "Why we ask" */}
        <div className="field-group">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <label htmlFor="profile-income" className="field-label">
              {t(lang, 'fieldIncome')}
            </label>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ minHeight: '34px', padding: '0.2rem 0.55rem', fontSize: '0.82rem' }}
              aria-expanded={openWhyKey === 'annualFamilyIncomeInr'}
              onClick={() =>
                setOpenWhyKey((k) =>
                  k === 'annualFamilyIncomeInr' ? null : 'annualFamilyIncomeInr'
                )
              }
            >
              <HelpCircle size={14} aria-hidden="true" />
              {t(lang, 'whyWeAskBtn')}
            </button>
          </div>
          {openWhyKey === 'annualFamilyIncomeInr' && (
            <div
              style={{
                padding: '0.6rem 0.8rem',
                background: 'var(--bg-sage-soft)',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.86rem',
                color: 'var(--ink-secondary)',
              }}
            >
              {getText(WHY_WE_ASK.annualFamilyIncomeInr, lang)}
            </div>
          )}
          <input
            ref={incomeRef}
            id="profile-income"
            name="annualFamilyIncomeInr"
            type="text"
            inputMode="numeric"
            className="field-input"
            aria-invalid={incomeError ? 'true' : undefined}
            aria-describedby={incomeError ? 'income-err' : undefined}
            value={
              draft.annualFamilyIncomeInr === null
                ? ''
                : String(draft.annualFamilyIncomeInr)
            }
            onChange={(e) => {
              const raw = e.target.value.trim();
              const next = raw === '' ? null : Number(raw);
              setDraft({ ...draft, annualFamilyIncomeInr: next });
              if (incomeError) validateIncome(next);
            }}
            onBlur={() => validateIncome(draft.annualFamilyIncomeInr)}
          />
          {incomeError && (
            <span id="income-err" role="alert" className="field-error">
              {incomeError}
            </span>
          )}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '0 1rem',
          }}
        >
          <div className="field-group">
            <label htmlFor="profile-stage" className="field-label">
              {t(lang, 'fieldEducationStage')}
            </label>
            <select
              id="profile-stage"
              name="educationStage"
              className="field-select"
              value={draft.educationStage}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  educationStage: e.target.value as CitizenProfile['educationStage'],
                })
              }
            >
              <option value="undergraduate">
                {lang === 'hi' ? 'स्नातक (UG / B.Tech)' : 'Undergraduate degree (UG)'}
              </option>
              <option value="postgraduate">
                {lang === 'hi' ? 'स्नातकोत्तर (PG)' : 'Postgraduate degree (PG)'}
              </option>
              <option value="diploma">
                {lang === 'hi' ? 'डिप्लोमा पाठ्यक्रम' : 'Diploma course'}
              </option>
              <option value="class_12_passed">
                {lang === 'hi' ? 'कक्षा 12 उत्तीर्ण' : 'Class XII passed'}
              </option>
              <option value="none">{lang === 'hi' ? 'कोई नहीं' : 'Not enrolled'}</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor="profile-mode" className="field-label">
              {t(lang, 'fieldCourseMode')}
            </label>
            <select
              id="profile-mode"
              name="courseMode"
              className="field-select"
              value={draft.courseMode}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  courseMode: e.target.value as CitizenProfile['courseMode'],
                })
              }
            >
              <option value="regular_full_time">
                {lang === 'hi' ? 'नियमित पूर्णकालिक' : 'Regular full-time'}
              </option>
              <option value="distance_online">
                {lang === 'hi' ? 'दूरस्थ / ऑनलाइन' : 'Distance / correspondence'}
              </option>
              <option value="not_enrolled">
                {lang === 'hi' ? 'नामांकित नहीं' : 'Not enrolled'}
              </option>
            </select>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '0 1rem',
          }}
        >
          <div className="field-group">
            <label htmlFor="profile-percentile" className="field-label">
              {t(lang, 'fieldPercentile')}
            </label>
            <input
              ref={percentileRef}
              id="profile-percentile"
              name="class12Percentile"
              type="text"
              inputMode="decimal"
              className="field-input"
              aria-invalid={percentileError ? 'true' : undefined}
              aria-describedby={percentileError ? 'pct-err' : undefined}
              value={draft.class12Percentile === null ? '' : String(draft.class12Percentile)}
              onChange={(e) => {
                const raw = e.target.value.trim();
                const next = raw === '' ? null : Number(raw);
                setDraft({ ...draft, class12Percentile: next });
                if (percentileError) validatePercentile(next);
              }}
              onBlur={() => validatePercentile(draft.class12Percentile)}
            />
            {percentileError && (
              <span id="pct-err" role="alert" className="field-error">
                {percentileError}
              </span>
            )}
          </div>

          <div className="field-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label htmlFor="profile-category" className="field-label">
                {t(lang, 'fieldCategory')}
              </label>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ minHeight: '30px', padding: '0.1rem 0.5rem', fontSize: '0.8rem' }}
                onClick={() => setOpenWhyKey((k) => (k === 'category' ? null : 'category'))}
              >
                <HelpCircle size={13} aria-hidden="true" />
                {t(lang, 'whyWeAskBtn')}
              </button>
            </div>
            <select
              id="profile-category"
              name="category"
              className="field-select"
              value={draft.category}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  category: e.target.value as CitizenProfile['category'],
                })
              }
            >
              <option value="general">General</option>
              <option value="ews">EWS</option>
              <option value="obc">OBC</option>
              <option value="sc">SC</option>
              <option value="st">ST</option>
            </select>
            {openWhyKey === 'category' && (
              <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
                {getText(WHY_WE_ASK.category, lang)}
              </div>
            )}
          </div>
        </div>

        {/* Gap year & Hostel radio groups */}
        <fieldset style={{ border: 'none', padding: 0, margin: '0 0 1.25rem' }}>
          <legend className="field-label" style={{ marginBottom: '0.4rem' }}>
            {t(lang, 'fieldGapYear')}
          </legend>
          <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap' }}>
            {[
              { val: false, label: t(lang, 'noLabel') },
              { val: true, label: t(lang, 'yesLabel') },
            ].map((opt) => (
              <label
                key={String(opt.val)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', minHeight: '40px' }}
              >
                <input
                  type="radio"
                  name="hasGapYearAfter12"
                  checked={draft.hasGapYearAfter12 === opt.val}
                  onChange={() => setDraft({ ...draft, hasGapYearAfter12: opt.val })}
                />
                <span>{opt.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {/* Benefits currently received vs merely applied for */}
        <fieldset
          style={{
            border: '1px solid var(--border-rule)',
            borderRadius: 'var(--radius-sm)',
            padding: '0.9rem 1rem',
            marginBottom: '1.15rem',
          }}
        >
          <legend className="field-label" style={{ padding: '0 0.35rem' }}>
            {t(lang, 'fieldCurrentBenefits')}
          </legend>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.45rem' }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--ink-secondary)' }}>
              {t(lang, 'fieldCurrentBenefitsNote')}
            </span>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ minHeight: '30px', padding: '0.15rem 0.5rem', fontSize: '0.8rem' }}
              onClick={() =>
                setOpenWhyKey((k) =>
                  k === 'currentBenefitsReceived' ? null : 'currentBenefitsReceived'
                )
              }
            >
              <HelpCircle size={13} aria-hidden="true" />
              {t(lang, 'whyWeAskBtn')}
            </button>
          </div>
          {openWhyKey === 'currentBenefitsReceived' && (
            <div
              style={{
                padding: '0.55rem 0.75rem',
                background: 'var(--bg-sage-soft)',
                borderRadius: 'var(--radius-sm)',
                fontSize: '0.84rem',
                marginBottom: '0.6rem',
              }}
            >
              {getText(WHY_WE_ASK.currentBenefitsReceived, lang)}
            </div>
          )}
          <div style={{ display: 'grid', gap: '0.35rem' }}>
            {BENEFIT_OPTIONS.map((b) => (
              <label
                key={b.id}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', minHeight: '38px' }}
              >
                <input
                  type="checkbox"
                  checked={draft.currentBenefitsReceived.includes(b.id)}
                  onChange={() => toggleBenefit('currentBenefitsReceived', b.id)}
                />
                <span>{getText(b.label, lang)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset
          style={{
            border: '1px solid var(--border-rule)',
            borderRadius: 'var(--radius-sm)',
            padding: '0.9rem 1rem',
            marginBottom: '1.35rem',
          }}
        >
          <legend className="field-label" style={{ padding: '0 0.35rem' }}>
            {t(lang, 'fieldAppliedBenefits')}
          </legend>
          <div style={{ display: 'grid', gap: '0.35rem' }}>
            {BENEFIT_OPTIONS.map((b) => (
              <label
                key={b.id}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', minHeight: '38px' }}
              >
                <input
                  type="checkbox"
                  checked={draft.benefitsAppliedFor.includes(b.id)}
                  onChange={() => toggleBenefit('benefitsAppliedFor', b.id)}
                />
                <span>{getText(b.label, lang)}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <button type="submit" className="btn btn-primary">
          {t(lang, 'saveProfileBtn')}
        </button>
      </form>

      {/* Demo Workspace: Birthday Age-Transition Simulator (only for synthetic demo profile) */}
      {mode === 'demo' && onToggleBirthdaySimulation && (
        <section
          aria-labelledby="demo-birthday-heading"
          className="surface-panel"
          style={{ padding: '20px', marginTop: '24px' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <Cake size={17} aria-hidden="true" color="var(--needs-info)" />
            <h2 id="demo-birthday-heading" style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 0 }}>
              {lang === 'hi'
                ? 'डेमो कार्यक्षेत्र: आयु-सीमा पात्रता सिमुलेशन'
                : lang === 'pa'
                  ? 'ਡੈਮੋ ਵਰਕਸਪੇਸ: ਉਮਰ-ਸੀਮਾ ਯੋਗਤਾ ਸਿਮੂਲੇਸ਼ਨ'
                  : 'Demo Workspace: Age-Reference Transition Simulator'}
            </h2>
          </div>
          <p className="readable-copy" style={{ fontSize: '0.92rem', color: 'var(--ink-secondary)', marginBottom: '14px' }}>
            {lang === 'hi'
              ? 'यह सिमुलेशन केवल कृत्रिम डेमो प्रोफ़ाइल पर यह दिखाता है कि संदर्भ तिथि पर 18 वर्ष पूर्ण होने और अन्य सभी शर्तें पूरी होने पर नई योजना की सूचना कैसे दिखती है।'
              : lang === 'pa'
                ? 'ਇਹ ਸਿਮੂਲੇਸ਼ਨ ਕੇਵਲ ਨਮੂਨਾ ਪ੍ਰੋਫ਼ਾਈਲ ਤੇ ਦਿਖਾਉਂਦਾ ਹੈ ਕਿ 18 ਸਾਲ ਦੀ ਉਮਰ ਅਤੇ ਹੋਰ ਸਾਰੀਆਂ ਸ਼ਰਤਾਂ ਪੂਰੀਆਂ ਹੋਣ ਤੇ ਨਵੀਂ ਯੋਜਨਾ ਦੀ ਸੂਚਨਾ ਕਿਵੇਂ ਦਿਸਦੀ ਹੈ।'
                : 'Synthetic demo control: simulates the backend confirming age 18+ on the reference date alongside all other material conditions for NAPS-2.'}
          </p>
          <button
            type="button"
            className={birthdaySimulationActive ? 'btn btn-primary' : 'btn btn-secondary'}
            aria-pressed={birthdaySimulationActive}
            onClick={onToggleBirthdaySimulation}
          >
            <Cake size={15} aria-hidden="true" />
            <span>
              {birthdaySimulationActive
                ? t(lang, 'birthdaySimActiveLabel')
                : t(lang, 'simulateBirthdayBtn')}
            </span>
          </button>
        </section>
      )}
    </div>
  );
}
