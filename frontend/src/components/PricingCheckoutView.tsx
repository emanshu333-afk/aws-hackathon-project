import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { describeApiError, fairshareApi, generateIdempotencyKey, inrFormat } from '../lib/fairshareApi';
import type {
  BillingCheckoutResponse,
  BillingHistoryResponse,
  BillingPlansResponse,
  BillingStatusResponse,
  MetaResponse,
} from '../types/backend';
import type { DataMode, Language } from '../types/yojana';
import { GlowBorder } from './ui/glow-border';

interface PricingCheckoutViewProps {
  lang: Language;
  mode: DataMode;
  authenticated: boolean;
  isDemoSession: boolean;
  meta: MetaResponse | null;
  onBillingUpdated: (billing: BillingStatusResponse | null) => void;
  onBack: () => void;
  onRequireSignIn: () => void;
}

const ENTITLEMENT_LABELS = {
  aiAssistantDaily: (v: number) => `${v} AI explanations per day (verified answers unlimited)`,
  familyMembers: (v: number) => `Up to ${v} family member${v === 1 ? '' : 's'}`,
  advancedPortfolio: (v: boolean) => (v ? 'Compatible-scheme benefit optimizer' : null),
  householdPlanning: (v: boolean) => (v ? 'Household-wide per-person planning' : null),
  reportExport: (v: boolean) => (v ? 'Downloadable benefit report (.md)' : null),
};

const DEMO_PREVIEW_PLANS: BillingPlansResponse = {
  currency: 'INR',
  alwaysFree: [
    'Scheme discovery & eligibility checks',
    'Document checklists & scam check',
    'Verified official portal links & rule citations',
  ],
  plans: [
    {
      id: 'free',
      name: 'FairShare Free',
      priceInr: 0,
      periodDays: null,
      entitlements: {
        aiAssistantDaily: 5,
        familyMembers: 1,
        advancedPortfolio: false,
        householdPlanning: false,
        reportExport: false,
      },
    },
    {
      id: 'plus',
      name: 'FairShare Plus (Pro)',
      priceInr: 49,
      periodDays: 30,
      prices: [
        { interval: 'monthly', priceInr: 49, periodDays: 30 },
        { interval: 'yearly', priceInr: 499, periodDays: 365 },
      ],
      entitlements: {
        aiAssistantDaily: 100,
        familyMembers: 6,
        advancedPortfolio: true,
        householdPlanning: true,
        reportExport: true,
      },
      fairUse: 'Subject to daily assistant fair-use limits.',
    },
  ],
  pricingNote: 'Demo preview. Sign in to activate FairShare Plus using the verified billing endpoint.',
};

export function PricingCheckoutView({
  lang: _lang,
  mode,
  authenticated,
  isDemoSession,
  meta,
  onBillingUpdated,
  onBack,
  onRequireSignIn,
}: PricingCheckoutViewProps) {
  const [plansData, setPlansData] = useState<BillingPlansResponse | null>(null);
  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [history, setHistory] = useState<BillingHistoryResponse | null>(null);
  const [interval, setInterval] = useState<'monthly' | 'yearly'>('monthly');
  const [checkoutOrder, setCheckoutOrder] = useState<BillingCheckoutResponse | null>(null);
  const [checkoutStatusMsg, setCheckoutStatusMsg] = useState<{ tone: 'sage' | 'danger'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isLiveCitizen = mode === 'api' && authenticated && !isDemoSession;
  const isSandboxBilling = meta?.billing?.sandbox !== false;
  const onBillingUpdatedRef = useRef(onBillingUpdated);
  onBillingUpdatedRef.current = onBillingUpdated;

  const loadBillingData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const publicPlans = await fairshareApi.plans();
      setPlansData(publicPlans);

      if (isLiveCitizen) {
        const [st, hist] = await Promise.all([
          fairshareApi.me.billing.status(),
          fairshareApi.me.billing.history().catch(() => ({ orders: [] })),
        ]);
        setBilling(st);
        setHistory(hist);
        onBillingUpdatedRef.current(st);
      } else {
        setBilling(null);
        setHistory(null);
      }
    } catch (err) {
      if (mode === 'demo') {
        setPlansData(DEMO_PREVIEW_PLANS);
      } else {
        setError(describeApiError(err).text);
      }
    } finally {
      setLoading(false);
    }
  }, [isLiveCitizen, mode]);

  useEffect(() => {
    void loadBillingData();
  }, [loadBillingData]);

  const handleStartCheckout = async (planId: string) => {
    if (!isLiveCitizen) {
      onRequireSignIn();
      return;
    }
    setBusyAction(true);
    setError(null);
    setCheckoutStatusMsg(null);
    try {
      const order = await fairshareApi.me.billing.checkout({
        planId,
        interval,
        idempotencyKey: generateIdempotencyKey(),
      });
      setCheckoutOrder(order);
    } catch (err) {
      setError(describeApiError(err).text);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSandboxComplete = async (outcome: 'success' | 'failure') => {
    if (!checkoutOrder) return;
    setBusyAction(true);
    setError(null);
    setCheckoutStatusMsg(null);
    try {
      const res = await fairshareApi.me.billing.sandboxComplete(
        checkoutOrder.order.id,
        outcome
      );
      // Rule: NEVER switch UI to Plus from checkout or webhook — ONLY refresh GET /me/billing
      const latestStatus = await fairshareApi.me.billing.status();
      const latestHist = await fairshareApi.me.billing.history().catch(() => ({ orders: [] }));
      setBilling(latestStatus);
      setHistory(latestHist);
      onBillingUpdated(latestStatus);

      if (latestStatus.planId === 'plus' && outcome === 'success') {
        setCheckoutStatusMsg({
          tone: 'sage',
          text: `${res.label}: FairShare Plus is active until ${res.periodEnd ? res.periodEnd.slice(0, 10) : 'current period end'}.`,
        });
        setCheckoutOrder(null);
      } else {
        setCheckoutStatusMsg({
          tone: 'danger',
          text: `Payment failed (${res.result}). You are still on ${latestStatus.planName}. You can retry checkout anytime.`,
        });
      }
    } catch (err) {
      setError(describeApiError(err).text);
    } finally {
      setBusyAction(false);
    }
  };

  const handleCancelSubscription = async () => {
    setBusyAction(true);
    setError(null);
    try {
      await fairshareApi.me.billing.cancel();
      await loadBillingData();
    } catch (err) {
      setError(describeApiError(err).text);
    } finally {
      setBusyAction(false);
    }
  };

  const handleResumeSubscription = async () => {
    setBusyAction(true);
    setError(null);
    try {
      await fairshareApi.me.billing.resume();
      await loadBillingData();
    } catch (err) {
      setError(describeApiError(err).text);
    } finally {
      setBusyAction(false);
    }
  };

  const aiUsage = billing?.usage?.features?.aiAssistant;
  const usagePct = aiUsage && aiUsage.limit > 0 ? Math.min(100, Math.round((100 * aiUsage.used) / aiUsage.limit)) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <button type="button" className="btn-quiet-link" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          <span>Back to matches</span>
        </button>

        <button type="button" className="btn btn-secondary" onClick={() => void loadBillingData()} disabled={loading}>
          <RefreshCw size={15} aria-hidden="true" />
          <span>{loading ? 'Refreshing…' : 'Refresh'}</span>
        </button>
      </div>

      <header>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
          <h1 className="page-heading" style={{ marginBottom: 0 }}>
            FairShare Free &amp; Plus
          </h1>
        </div>
        <p className="readable-copy" style={{ color: 'var(--ink-secondary)', marginBottom: 0 }}>
          FairShare Plus is optional. Government schemes, eligibility checks, official links and scam protection are free.
        </p>
      </header>

      {error && (
        <section role="alert" className="surface-panel" style={{ padding: '14px 18px', borderColor: 'var(--error)' }}>
          {error}
        </section>
      )}

      {/* AI Usage Meter when signed in */}
      {isLiveCitizen && billing && aiUsage && (
        <section className="surface-panel" style={{ padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
            <div>
              <span className="eyebrow">Current plan &amp; daily AI meter</span>
              <h2 className="standard-scheme-title" style={{ marginBottom: 0 }}>
                {billing.planName}
                {billing.subscription ? ` · ${billing.subscription.status}` : ''}
              </h2>
            </div>
            <span className={aiUsage.remaining > 0 ? 'badge badge-sage' : 'badge badge-neutral'}>
              {aiUsage.used} / {aiUsage.limit} AI explanations used today ({aiUsage.remaining} left)
            </span>
          </div>

          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={aiUsage.limit}
            aria-valuenow={aiUsage.used}
            style={{
              height: '10px',
              borderRadius: '999px',
              background: 'var(--bg-surface-subtle)',
              overflow: 'hidden',
              marginBottom: '8px',
            }}
          >
            <div
              style={{
                width: `${usagePct}%`,
                height: '100%',
                background: aiUsage.remaining > 0 ? 'var(--accent-primary)' : 'var(--ink-muted)',
                transition: 'width 200ms ease',
              }}
            />
          </div>

          <div style={{ fontSize: '0.86rem', color: 'var(--ink-secondary)' }}>
            {aiUsage.note} Resets at {new Date(billing.usage.resetsAt).toLocaleString()}.
          </div>
        </section>
      )}

      {/* Interval Toggle & Plans */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <span style={{ fontWeight: 600 }}>Billing period:</span>
        <div className="lang-toggle" role="radiogroup" aria-label="Billing interval">
          <button
            type="button"
            aria-pressed={interval === 'monthly'}
            onClick={() => setInterval('monthly')}
          >
            Monthly
          </button>
          <button
            type="button"
            aria-pressed={interval === 'yearly'}
            onClick={() => setInterval('yearly')}
          >
            Yearly
          </button>
        </div>
      </div>

      {!plansData && !loading && (
        <section className="surface-panel" style={{ padding: '20px' }}>
          <p style={{ marginBottom: 0 }}>
            Pricing plans could not be loaded because the server is currently unreachable.
          </p>
        </section>
      )}

      {plansData && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
            {plansData.plans.map((plan) => {
              const priceObj =
                plan.prices?.find((p) => p.interval === interval) ?? {
                  interval,
                  priceInr: plan.priceInr,
                  periodDays: plan.periodDays,
                };
              const isCurrent = billing?.planId === plan.id;
              const isPlus = plan.id === 'plus';
              const featuresList = [
                ENTITLEMENT_LABELS.aiAssistantDaily(plan.entitlements.aiAssistantDaily),
                ENTITLEMENT_LABELS.familyMembers(plan.entitlements.familyMembers),
                ENTITLEMENT_LABELS.advancedPortfolio(plan.entitlements.advancedPortfolio),
                ENTITLEMENT_LABELS.householdPlanning(plan.entitlements.householdPlanning),
                ENTITLEMENT_LABELS.reportExport(plan.entitlements.reportExport),
              ].filter((x): x is string => Boolean(x));

              const cardBody = (
                <article
                  key={plan.id}
                  className={isPlus ? undefined : 'surface-panel'}
                  style={{
                    padding: '22px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '12px',
                    height: '100%',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <h2 className="standard-scheme-title" style={{ marginBottom: 0 }}>{plan.name}</h2>
                    {isCurrent ? (
                      <span className="badge badge-sage">Current plan</span>
                    ) : isPlus ? (
                      <span
                        className="badge"
                        style={{
                          background: 'linear-gradient(90deg, var(--neel), var(--tri-saffron))',
                          color: '#fff',
                          border: 'none',
                        }}
                      >
                        Recommended
                      </span>
                    ) : null}
                  </div>

                  <div style={{ fontSize: '1.85rem', fontWeight: 800 }}>
                    {priceObj.priceInr > 0 ? inrFormat(priceObj.priceInr) : '₹0'}
                    <span style={{ fontSize: '0.92rem', fontWeight: 500, color: 'var(--ink-secondary)' }}>
                      {priceObj.priceInr > 0
                        ? ` / ${interval === 'yearly' ? 'year' : 'month'}`
                        : ' forever'}
                    </span>
                  </div>

                  <ul style={{ margin: 0, paddingLeft: '1.15rem', display: 'grid', gap: '6px', fontSize: '0.92rem' }}>
                    {plan.id === 'free'
                      ? plansData.alwaysFree.map((f, idx) => <li key={`free-${idx}`}>{f}</li>)
                      : <li>Everything in FairShare Free</li>}
                    {featuresList.map((f, idx) => (
                      <li key={`ent-${idx}`}>{f}</li>
                    ))}
                  </ul>

                  {plan.fairUse && (
                    <p style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', marginBottom: 0 }}>
                      {plan.fairUse}
                    </p>
                  )}

                  {plan.id !== 'free' && !isCurrent && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ marginTop: 'auto' }}
                      onClick={() => void handleStartCheckout(plan.id)}
                      disabled={busyAction}
                    >
                      <CreditCard size={15} aria-hidden="true" />
                      <span>{isLiveCitizen ? `Upgrade to ${plan.name}` : 'Sign in to upgrade'}</span>
                    </button>
                  )}
                </article>
              );

              return isPlus ? (
                <GlowBorder
                  key={plan.id}
                  duration={4}
                  width={3.5}
                  radius={18}
                  arc={1}
                  colors={['var(--neel)', 'var(--tri-saffron)', 'var(--tri-green)']}
                  glow={0.55}
                >
                  {cardBody}
                </GlowBorder>
              ) : (
                cardBody
              );
            })}
          </div>

          <p style={{ fontSize: '0.86rem', color: 'var(--ink-muted)', marginBottom: 0 }}>
            <ShieldCheck size={14} aria-hidden="true" style={{ marginRight: '5px' }} />
            {plansData.pricingNote}
          </p>
        </>
      )}

      {/* Checkout Outcome Notice */}
      {checkoutStatusMsg && (
        <div
          role="status"
          className="surface-panel"
          style={{
            padding: '16px',
            borderColor: checkoutStatusMsg.tone === 'sage' ? 'var(--eligible)' : 'var(--error)',
            background: checkoutStatusMsg.tone === 'sage' ? 'var(--bg-positive-tint)' : 'var(--bg-danger-tint)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
            {checkoutStatusMsg.tone === 'sage' ? (
              <CheckCircle2 size={18} aria-hidden="true" />
            ) : (
              <AlertTriangle size={18} aria-hidden="true" />
            )}
            <span>{checkoutStatusMsg.text}</span>
          </div>
          {checkoutStatusMsg.tone === 'danger' && (
            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: '10px' }}
              onClick={() => void handleStartCheckout('plus')}
            >
              Try again (new checkout)
            </button>
          )}
        </div>
      )}

      {/* Pending Sandbox Checkout Card */}
      {checkoutOrder && (
        <section className="featured-match-card" style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
            <h2 className="standard-scheme-title" style={{ marginBottom: 0 }}>
              <CreditCard size={18} aria-hidden="true" style={{ marginRight: '6px' }} />
              Checkout ({checkoutOrder.provider.toUpperCase()})
            </h2>
            <span className="badge badge-neutral">Status: {checkoutOrder.order.status}</span>
          </div>

          <p style={{ marginBottom: '6px', fontWeight: 600 }}>
            Plan: {checkoutOrder.order.planId} · Billing: {checkoutOrder.order.interval} · Server price: {inrFormat(checkoutOrder.order.amountInr)}
          </p>
          <p style={{ fontSize: '0.88rem', color: 'var(--ink-secondary)', marginBottom: '6px' }}>
            {checkoutOrder.sandbox.label}
          </p>
          <p style={{ fontSize: '0.84rem', color: 'var(--ink-muted)', marginBottom: '14px' }}>
            {checkoutOrder.governmentFeesNote}
          </p>

          {isSandboxBilling ? (
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleSandboxComplete('success')}
                disabled={busyAction}
              >
                Simulate successful payment
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void handleSandboxComplete('failure')}
                disabled={busyAction}
              >
                Simulate failed payment
              </button>
            </div>
          ) : (
            <p style={{ marginBottom: 0, color: 'var(--ink-secondary)' }}>
              Sandbox checkout simulation is disabled in production mode.
            </p>
          )}
        </section>
      )}

      {/* Subscription Management & History */}
      {isLiveCitizen && billing && (
        <section className="surface-panel" style={{ padding: '18px', display: 'grid', gap: '14px' }}>
          <h2 className="standard-scheme-title" style={{ marginBottom: 0 }}>
            Subscription Management &amp; Payment History
          </h2>

          {billing.subscription ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ fontSize: '0.92rem' }}>
                <div>
                  <strong>Status:</strong> {billing.subscription.status} · <strong>Interval:</strong> {billing.subscription.interval}
                </div>
                <div style={{ color: 'var(--ink-secondary)' }}>
                  {billing.subscription.cancelAtPeriodEnd ? 'Ends on: ' : 'Current period ends: '}
                  {new Date(billing.subscription.currentPeriodEnd).toLocaleDateString()} ({billing.subscription.provider})
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                {billing.subscription.status === 'ACTIVE' && !billing.subscription.cancelAtPeriodEnd && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void handleCancelSubscription()}
                    disabled={busyAction}
                  >
                    Cancel subscription (keeps Plus until period end)
                  </button>
                )}
                {(billing.subscription.status === 'CANCELED' || billing.subscription.cancelAtPeriodEnd) && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleResumeSubscription()}
                    disabled={busyAction}
                  >
                    Resume subscription
                  </button>
                )}
              </div>
            </div>
          ) : (
            <p style={{ marginBottom: 0, color: 'var(--ink-secondary)' }}>
              No active paid subscription on this account.
            </p>
          )}

          {history && history.orders.length > 0 && (
            <div>
              <h3 style={{ fontSize: '0.98rem', marginBottom: '8px' }}>Order History</h3>
              <div className="compact-scheme-list">
                {history.orders.map((o) => (
                  <div key={o.id} className="compact-scheme-row" style={{ padding: '10px 14px' }}>
                    <div>
                      <strong>{o.planId.toUpperCase()}</strong> ({o.interval ?? 'monthly'}) · {inrFormat(o.amountInr)}
                      <div style={{ fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
                        {new Date(o.createdAt).toLocaleString()} · {o.provider}
                      </div>
                    </div>
                    <span className={o.status === 'SUCCEEDED' ? 'badge badge-sage' : 'badge badge-neutral'}>
                      {o.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
