import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { describeApiError, fairshareApi, formatBenefitRange, windowStatusLabel } from '../lib/fairshareApi';
import type {
  BillingStatusResponse,
  ConflictsResponse,
  FamilyEligibilityResponse,
  FamilyListResponse,
  FamilyMemberSummary,
  HouseholdPlanResponse,
  PortfolioResponse,
} from '../types/backend';
import type { DataMode, Language } from '../types/yojana';

interface FamilyViewProps {
  lang: Language;
  mode: DataMode;
  authenticated: boolean;
  isDemoSession: boolean;
  onBack: () => void;
  onOpenPricing: () => void;
  onOpenSaathiForMember: (memberId: string) => void;
  onRequireSignIn: () => void;
}

const RELATIONSHIPS: Array<FamilyMemberSummary['relationship']> = [
  'SPOUSE',
  'CHILD',
  'PARENT',
  'GRANDPARENT',
  'SIBLING',
  'GRANDCHILD',
  'OTHER_RELATIVE',
];

export function FamilyView({
  lang: _lang,
  mode,
  authenticated,
  isDemoSession,
  onBack,
  onOpenPricing,
  onOpenSaathiForMember,
  onRequireSignIn,
}: FamilyViewProps) {
  const [familyData, setFamilyData] = useState<FamilyListResponse | null>(null);
  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [householdPlan, setHouseholdPlan] = useState<HouseholdPlanResponse | null>(null);
  const [householdLockedMsg, setHouseholdLockedMsg] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [memberElig, setMemberElig] = useState<FamilyEligibilityResponse | null>(null);
  const [memberConflicts, setMemberConflicts] = useState<ConflictsResponse | null>(null);
  const [memberPortfolio, setMemberPortfolio] = useState<PortfolioResponse | null>(null);

  const [relationship, setRelationship] = useState<FamilyMemberSummary['relationship']>('PARENT');
  const [displayName, setDisplayName] = useState('');
  const [dob, setDob] = useState('1960-01-01');
  const [gender, setGender] = useState('');
  const [inheritHousehold, setInheritHousehold] = useState(true);
  const [consentChecked, setConsentChecked] = useState(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [limitUpgradePrompt, setLimitUpgradePrompt] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const isLiveCitizen = mode === 'api' && authenticated && !isDemoSession;

  const isChildRelation = relationship === 'CHILD' || relationship === 'GRANDCHILD';

  const loadFamily = useCallback(async () => {
    if (!isLiveCitizen) return;
    setLoading(true);
    setError(null);
    try {
      const [fam, bil] = await Promise.all([
        fairshareApi.me.family.list(),
        fairshareApi.me.billing.status().catch(() => null),
      ]);
      setFamilyData(fam);
      setBilling(bil);
      try {
        const hp = await fairshareApi.me.family.householdPlan();
        setHouseholdPlan(hp);
        setHouseholdLockedMsg(null);
      } catch (hpErr) {
        const desc = describeApiError(hpErr);
        if (desc.upgrade) {
          setHouseholdPlan(null);
          setHouseholdLockedMsg(desc.text);
        }
      }
    } catch (err) {
      setError(describeApiError(err).text);
    } finally {
      setLoading(false);
    }
  }, [isLiveCitizen]);

  useEffect(() => {
    void loadFamily();
  }, [loadFamily]);

  const inspectMember = async (memberId: string) => {
    setSelectedMemberId(memberId);
    setError(null);
    try {
      const [elig, conf, pf] = await Promise.all([
        fairshareApi.me.family.eligibility(memberId),
        fairshareApi.me.family.conflicts(memberId).catch(() => null),
        fairshareApi.me.family.portfolio(memberId).catch(() => null),
      ]);
      setMemberElig(elig);
      setMemberConflicts(conf);
      setMemberPortfolio(pf);
    } catch (err) {
      setError(describeApiError(err).text);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLimitUpgradePrompt(null);
    setStatusNotice(null);

    if (!consentChecked) {
      setError('Consent is required before adding a family member profile.');
      return;
    }

    setSaving(true);
    try {
      const facts: Record<string, unknown> = {};
      if (dob) facts.dateOfBirth = dob;
      if (gender && !isChildRelation) facts.gender = gender;

      const created = await fairshareApi.me.family.add({
        relationship,
        displayName: displayName.trim() || undefined,
        facts,
        inheritHousehold,
        consent: isChildRelation
          ? { guardianConfirmed: true }
          : { memberConsented: true },
      });
      setStatusNotice(`Added ${created.displayName || created.relationship.toLowerCase()}.`);
      setDisplayName('');
      setConsentChecked(false);
      await loadFamily();
      await inspectMember(created.id);
    } catch (err) {
      const desc = describeApiError(err);
      if (desc.upgrade) {
        setLimitUpgradePrompt(desc.text);
      } else {
        setError(desc.text);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    setError(null);
    try {
      await fairshareApi.me.family.remove(memberId);
      if (selectedMemberId === memberId) {
        setSelectedMemberId(null);
        setMemberElig(null);
        setMemberConflicts(null);
        setMemberPortfolio(null);
      }
      setStatusNotice('Family member profile removed.');
      await loadFamily();
    } catch (err) {
      setError(describeApiError(err).text);
    }
  };

  if (!isLiveCitizen) {
    return (
      <div style={{ maxWidth: '820px', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <button type="button" className="btn-quiet-link" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to matches</span>
        </button>
        <section className="surface-panel" style={{ padding: '24px' }}>
          <h1 className="editorial-heading" style={{ fontSize: '1.65rem', marginBottom: '0.5rem' }}>
            Household &amp; Family Profiles
          </h1>
          <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: '1rem' }}>
            Sign in with your FairShare account to evaluate eligibility, conflicts, and per-person plans for family members with explicit consent.
          </p>
          <button type="button" className="btn btn-primary" onClick={onRequireSignIn}>
            Sign in / Create account
          </button>
        </section>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" className="btn-quiet-link" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to matches</span>
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => void loadFamily()} disabled={loading}>
          <RefreshCw size={15} aria-hidden="true" />
          <span>{loading ? 'Refreshing…' : 'Refresh'}</span>
        </button>
      </div>

      <header>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
          <h1 className="page-heading" style={{ marginBottom: 0 }}>
            Household &amp; Family
          </h1>
          {familyData && (
            <span className="badge badge-neutral">
              {familyData.members.length} of {familyData.limit} members ({familyData.planId} plan)
            </span>
          )}
        </div>
        <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
          Family members are managed by your account holder and do not have separate logins. Household totals are never merged across members unless combinability is officially stated.
        </p>
      </header>

      {error && (
        <section role="alert" className="surface-panel" style={{ padding: '14px 18px', borderColor: 'var(--error)' }}>
          {error}
        </section>
      )}
      {statusNotice && (
        <div role="status" className="badge badge-sage" style={{ padding: '10px 14px' }}>
          {statusNotice}
        </div>
      )}
      {limitUpgradePrompt && (
        <section className="featured-match-card" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <strong>Member limit reached:</strong> {limitUpgradePrompt}
          </div>
          <button type="button" className="btn btn-primary" onClick={onOpenPricing}>
            Upgrade to FairShare Plus ({billing?.plans?.plans?.find((p) => p.id === 'plus')?.entitlements?.familyMembers ?? 6} members)
          </button>
        </section>
      )}

      <div className="evidence-layout">
        {/* Left: Member List + Per-Member Evaluation */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <section className="surface-panel" style={{ padding: '18px' }}>
            <h2 className="standard-scheme-title" style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Users size={18} aria-hidden="true" />
              <span>Household Members</span>
            </h2>
            {!familyData || familyData.members.length === 0 ? (
              <p style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
                No family members added yet. Add a member using the consent form.
              </p>
            ) : (
              <div style={{ display: 'grid', gap: '10px' }}>
                {familyData.members.map((m) => (
                  <div
                    key={m.id}
                    className="compact-scheme-row"
                    style={{
                      padding: '12px 14px',
                      borderColor: selectedMemberId === m.id ? 'var(--accent-primary)' : undefined,
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700 }}>
                        {m.displayName || m.relationship}
                        {m.isMinor ? ' (Minor / Child)' : ''}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                        {m.relationship} · {m.factCount ?? 0} facts · {m.enrolmentCount ?? 0} enrolments
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-secondary" onClick={() => void inspectMember(m.id)}>
                        Evaluate
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => onOpenSaathiForMember(m.id)}
                        title="Ask Saathi AI about this family member"
                      >
                        <Bot size={15} aria-hidden="true" />
                        <span>Ask Saathi</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ color: 'var(--error)' }}
                        aria-label={`Remove ${m.displayName || m.relationship}`}
                        onClick={() => void handleRemoveMember(m.id)}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {memberElig && (
            <section className="surface-panel" style={{ padding: '18px' }}>
              <h2 className="standard-scheme-title" style={{ marginBottom: '6px' }}>
                Member Evaluation: {memberElig.subject.displayName || memberElig.subject.relationship}
              </h2>
              {memberElig.subject.inheritedFields.length > 0 && (
                <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginBottom: '12px' }}>
                  <ShieldCheck size={14} aria-hidden="true" style={{ marginRight: '5px' }} />
                  Using household inherited facts: {memberElig.subject.inheritedFields.join(', ')}.
                </p>
              )}

              <div style={{ display: 'grid', gap: '8px' }}>
                {memberElig.results
                  .filter((r) => r.status !== 'NOT_ELIGIBLE')
                  .map((r) => (
                    <div key={r.schemeId} className="compact-scheme-row" style={{ padding: '10px 12px' }}>
                      <div>
                        <div style={{ fontWeight: 600 }}>{r.name}</div>
                        {windowStatusLabel(r.application?.windowStatus) && (
                          <div style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                            Window: {windowStatusLabel(r.application?.windowStatus)}
                          </div>
                        )}
                      </div>
                      <span className={r.status === 'ELIGIBLE' ? 'badge badge-sage' : 'badge badge-marigold'}>
                        {r.category.replace(/_/g, ' ')}
                      </span>
                    </div>
                  ))}
              </div>

              {memberConflicts && memberConflicts.enrolmentConflicts.length > 0 && (
                <div style={{ marginTop: '14px', padding: '12px', borderRadius: 'var(--radius-sm)', background: 'var(--bg-danger-tint)' }}>
                  <strong>Member Conflicts ({memberConflicts.enrolmentConflicts.length}):</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: '1.1rem', fontSize: '0.86rem' }}>
                    {memberConflicts.enrolmentConflicts.map((c, i) => (
                      <li key={i}>
                        {c.schemeName}: {c.explanation} — <em>{c.withdrawalAdvice}</em>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {memberPortfolio?.totals?.potentialConfirmed && (
                <div style={{ marginTop: '12px', fontSize: '0.88rem', color: 'var(--ink-secondary)' }}>
                  Potential confirmed annual cash range:{' '}
                  <strong>{formatBenefitRange(memberPortfolio.totals.potentialConfirmed.recurringCashPerYear)}</strong>
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right: Add Member Form + Plus Household Plan */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <section className="surface-panel" style={{ padding: '18px' }}>
            <h2 className="standard-scheme-title" style={{ marginBottom: '12px' }}>
              Add Family Member
            </h2>
            <form onSubmit={handleAddMember} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="field-group" style={{ marginBottom: 0 }}>
                <label htmlFor="fam-rel" className="field-label">Relationship</label>
                <select
                  id="fam-rel"
                  className="field-select"
                  value={relationship}
                  onChange={(e) => setRelationship(e.target.value as FamilyMemberSummary['relationship'])}
                >
                  {RELATIONSHIPS.map((rel) => (
                    <option key={rel} value={rel}>{rel.replace(/_/g, ' ')}</option>
                  ))}
                </select>
              </div>

              <div className="field-group" style={{ marginBottom: 0 }}>
                <label htmlFor="fam-name" className="field-label">Nickname / Label (optional — no real ID needed)</label>
                <input
                  id="fam-name"
                  type="text"
                  className="field-input"
                  placeholder="e.g. Mother, Sister, Son"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>

              <div className="field-group" style={{ marginBottom: 0 }}>
                <label htmlFor="fam-dob" className="field-label">Date of birth</label>
                <input
                  id="fam-dob"
                  type="date"
                  className="field-input"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  required
                />
              </div>

              {!isChildRelation && (
                <div className="field-group" style={{ marginBottom: 0 }}>
                  <label htmlFor="fam-gender" className="field-label">Gender (optional)</label>
                  <select
                    id="fam-gender"
                    className="field-select"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                  >
                    <option value="">Not specified</option>
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                    <option value="transgender">Transgender</option>
                  </select>
                </div>
              )}

              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem' }}>
                <input
                  type="checkbox"
                  checked={inheritHousehold}
                  onChange={(e) => setInheritHousehold(e.target.checked)}
                />
                <span>Inherit shared household context (state, rural/urban, BPL)</span>
              </label>

              <label
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '8px',
                  fontSize: '0.9rem',
                  padding: '10px',
                  background: 'var(--bg-surface-subtle)',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  required
                />
                <span>
                  {isChildRelation
                    ? 'I confirm I am the child’s guardian and consent to check child-relevant scheme facts.'
                    : 'This family member has consented to having their scheme eligibility checked under my account.'}
                </span>
              </label>

              <button type="submit" className="btn btn-primary" disabled={saving}>
                <Plus size={16} aria-hidden="true" />
                <span>{saving ? 'Adding…' : 'Add family member'}</span>
              </button>
            </form>
          </section>

          {/* Household Plan (Plus) */}
          {householdPlan ? (
            <section className="featured-match-card" style={{ padding: '18px' }}>
              <h2 className="standard-scheme-title" style={{ marginBottom: '6px' }}>
                Household Action Plan (Plus)
              </h2>
              <p style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)', marginBottom: '12px' }}>
                {householdPlan.note}
              </p>
              <div style={{ display: 'grid', gap: '10px' }}>
                {householdPlan.people.map((person, i) => (
                  <div key={i} className="surface-panel" style={{ padding: '12px 14px' }}>
                    <div style={{ fontWeight: 700, marginBottom: '4px' }}>
                      {person.subject.type === 'SELF'
                        ? 'You (Account Holder)'
                        : `${person.subject.displayName || person.subject.relationship}`}
                    </div>
                    <div style={{ fontSize: '0.84rem', marginBottom: '6px' }}>
                      <strong>Recommended compatible:</strong>{' '}
                      {person.recommended.length > 0 ? person.recommended.join(', ') : 'None yet'}
                    </div>
                    {person.nextActions.slice(0, 2).map((act, idx) => (
                      <div key={idx} style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)' }}>
                        • {act.schemeId}: {act.text}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </section>
          ) : householdLockedMsg ? (
            <section className="featured-match-card" style={{ padding: '18px' }}>
              <div className="badge badge-marigold" style={{ marginBottom: '6px' }}>
                <Lock size={12} aria-hidden="true" />
                <span>FairShare Plus Feature</span>
              </div>
              <h2 className="standard-scheme-title" style={{ marginBottom: '6px' }}>
                Household-wide plan
              </h2>
              <p style={{ fontSize: '0.9rem', color: 'var(--ink-secondary)', marginBottom: '12px' }}>
                {householdLockedMsg} Per-member checks stay available under your member limit.
              </p>
              <button type="button" className="btn btn-primary" onClick={onOpenPricing}>
                <CheckCircle2 size={15} aria-hidden="true" />
                <span>Compare Free vs Plus</span>
              </button>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
