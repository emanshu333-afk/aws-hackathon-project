import { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, FileWarning, Sparkles, XCircle, ClipboardCheck, ExternalLink } from 'lucide-react';
import type { DashboardResponse, DashboardSchemeItem, DocumentChecklistResponse, DocumentValidityItem, CatalogEntry } from '../types/backend';
import type { Language } from '../types/yojana';
import { fairshareApi } from '../lib/fairshareApi';

/**
 * Personalised organisation of schemes, computed ONLY from the deterministic engine's dashboard
 * (GET /me/dashboard) plus the document checklist. Policy eligibility and document readiness are
 * shown separately: a scheme can be eligible while papers are still missing. Newly discovered
 * catalogue entries are listed with "eligibility not yet verified" and never mixed into
 * eligibility groups. The groups update whenever the dashboard is reloaded (after profile edits or
 * confirmed document extraction).
 */
interface Props {
  lang: Language;
  dashboard: DashboardResponse;
  checklist: DocumentChecklistResponse | null;
  documentValidity: DocumentValidityItem[];
  profileState?: string | null;
  onOpenScheme: (schemeId: string, tab?: 'why' | 'need' | 'apply') => void;
  onOpenDocuments: () => void;
  onOpenProfile: () => void;
  onOpenExplore: () => void;
}

type Txt = Record<'heading' | 'sub' | 'eligible' | 'eligibleSub' | 'confirm' | 'confirmSub' | 'needs' | 'needsSub' | 'docs' | 'docsSub' | 'discovered' | 'discoveredSub' | 'notEligible' | 'ready' | 'missingDocs' | 'docsUnknown' | 'why' | 'apply' | 'answer' | 'getDocs' | 'alternatives' | 'expired' | 'expiring' | 'neededFor' | 'browse' | 'none' | 'reasons' | 'closed' | 'source', string>;
const TXT: Record<'en' | 'hi' | 'pa', Txt> = {
  en: {
    heading: 'Your schemes, organised',
    sub: 'Eligibility comes from official rules checked by FairShare’s rules engine. Having your documents ready is shown separately.',
    eligible: 'Eligible based on modelled rules',
    eligibleSub: 'Ready-to-apply schemes come first.',
    confirm: 'Eligible — confirm additional official conditions',
    confirmSub: 'All modelled rules pass, but some official conditions are not modelled, the source changed, or applications are closed.',
    needs: 'More information required',
    needsSub: 'Answer these questions in your profile and the result updates straight away.',
    docs: 'Missing or expired documents',
    docsSub: 'You may qualify, but these papers are missing or expired. Accepted alternatives are listed.',
    discovered: 'Newly discovered — eligibility not yet verified',
    discoveredSub: 'Found in official registers. FairShare has not verified their rules, so it cannot say whether you qualify.',
    notEligible: 'Currently not eligible',
    ready: 'Documents ready',
    missingDocs: 'Documents missing',
    docsUnknown: 'Document list not established',
    why: 'Why',
    apply: 'How to apply',
    answer: 'Answer in profile',
    getDocs: 'How to get documents',
    alternatives: 'Accepted alternatives',
    expired: 'Expired',
    expiring: 'Expiring soon',
    neededFor: 'Needed for',
    browse: 'Browse the full live catalogue',
    none: 'Nothing here right now.',
    reasons: 'Reasons',
    closed: 'Applications closed',
    source: 'Official source',
  },
  hi: {
    heading: 'आपकी योजनाएँ, व्यवस्थित',
    sub: 'पात्रता FairShare के नियम-इंजन द्वारा सरकारी नियमों से जाँची जाती है। दस्तावेज़ तैयार होना अलग दिखाया गया है।',
    eligible: 'नियमों के अनुसार पात्र',
    eligibleSub: 'आवेदन के लिए तैयार योजनाएँ पहले।',
    confirm: 'पात्र — अतिरिक्त सरकारी शर्तों की पुष्टि करें',
    confirmSub: 'सभी जाँचे गए नियम पूरे हैं, पर कुछ शर्तें जाँची नहीं जातीं, स्रोत बदला है, या आवेदन बंद हैं।',
    needs: 'और जानकारी चाहिए',
    needsSub: 'प्रोफ़ाइल में इन सवालों के जवाब दें, परिणाम तुरंत अपडेट होगा।',
    docs: 'गुम या समाप्त दस्तावेज़',
    docsSub: 'आप पात्र हो सकते हैं, पर ये दस्तावेज़ नहीं हैं या समाप्त हो गए हैं। विकल्प दिए गए हैं।',
    discovered: 'नई मिली योजनाएँ — पात्रता अभी सत्यापित नहीं',
    discoveredSub: 'सरकारी रजिस्टरों में मिलीं। FairShare ने इनके नियम सत्यापित नहीं किए हैं।',
    notEligible: 'अभी पात्र नहीं',
    ready: 'दस्तावेज़ तैयार',
    missingDocs: 'दस्तावेज़ गुम',
    docsUnknown: 'दस्तावेज़ सूची तय नहीं',
    why: 'क्यों',
    apply: 'आवेदन कैसे करें',
    answer: 'प्रोफ़ाइल में जवाब दें',
    getDocs: 'दस्तावेज़ कैसे बनवाएँ',
    alternatives: 'मान्य विकल्प',
    expired: 'समाप्त',
    expiring: 'जल्द समाप्त',
    neededFor: 'इसके लिए ज़रूरी',
    browse: 'पूरी लाइव सूची देखें',
    none: 'अभी यहाँ कुछ नहीं।',
    reasons: 'कारण',
    closed: 'आवेदन बंद',
    source: 'सरकारी स्रोत',
  },
  pa: {
    heading: 'ਤੁਹਾਡੀਆਂ ਸਕੀਮਾਂ, ਵਿਵਸਥਿਤ',
    sub: 'ਯੋਗਤਾ FairShare ਦੇ ਨਿਯਮ-ਇੰਜਣ ਵੱਲੋਂ ਸਰਕਾਰੀ ਨਿਯਮਾਂ ਨਾਲ ਜਾਂਚੀ ਜਾਂਦੀ ਹੈ। ਦਸਤਾਵੇਜ਼ ਤਿਆਰ ਹੋਣਾ ਵੱਖਰਾ ਦਿਖਾਇਆ ਗਿਆ ਹੈ।',
    eligible: 'ਨਿਯਮਾਂ ਅਨੁਸਾਰ ਯੋਗ',
    eligibleSub: 'ਅਰਜ਼ੀ ਲਈ ਤਿਆਰ ਸਕੀਮਾਂ ਪਹਿਲਾਂ।',
    confirm: 'ਯੋਗ — ਵਾਧੂ ਸਰਕਾਰੀ ਸ਼ਰਤਾਂ ਦੀ ਪੁਸ਼ਟੀ ਕਰੋ',
    confirmSub: 'ਸਾਰੇ ਜਾਂਚੇ ਨਿਯਮ ਪੂਰੇ ਹਨ, ਪਰ ਕੁਝ ਸ਼ਰਤਾਂ ਜਾਂਚੀਆਂ ਨਹੀਂ ਜਾਂਦੀਆਂ, ਸਰੋਤ ਬਦਲਿਆ ਹੈ, ਜਾਂ ਅਰਜ਼ੀਆਂ ਬੰਦ ਹਨ।',
    needs: 'ਹੋਰ ਜਾਣਕਾਰੀ ਚਾਹੀਦੀ ਹੈ',
    needsSub: 'ਪ੍ਰੋਫਾਈਲ ਵਿੱਚ ਇਹਨਾਂ ਸਵਾਲਾਂ ਦੇ ਜਵਾਬ ਦਿਓ, ਨਤੀਜਾ ਤੁਰੰਤ ਅੱਪਡੇਟ ਹੋਵੇਗਾ।',
    docs: 'ਗੁੰਮ ਜਾਂ ਮਿਆਦ ਪੁੱਗੇ ਦਸਤਾਵੇਜ਼',
    docsSub: 'ਤੁਸੀਂ ਯੋਗ ਹੋ ਸਕਦੇ ਹੋ, ਪਰ ਇਹ ਦਸਤਾਵੇਜ਼ ਨਹੀਂ ਹਨ ਜਾਂ ਮਿਆਦ ਪੁੱਗ ਗਈ ਹੈ। ਬਦਲ ਦਿੱਤੇ ਗਏ ਹਨ।',
    discovered: 'ਨਵੀਆਂ ਲੱਭੀਆਂ ਸਕੀਮਾਂ — ਯੋਗਤਾ ਹਾਲੇ ਪ੍ਰਮਾਣਿਤ ਨਹੀਂ',
    discoveredSub: 'ਸਰਕਾਰੀ ਰਜਿਸਟਰਾਂ ਵਿੱਚ ਮਿਲੀਆਂ। FairShare ਨੇ ਇਹਨਾਂ ਦੇ ਨਿਯਮ ਪ੍ਰਮਾਣਿਤ ਨਹੀਂ ਕੀਤੇ।',
    notEligible: 'ਹੁਣ ਯੋਗ ਨਹੀਂ',
    ready: 'ਦਸਤਾਵੇਜ਼ ਤਿਆਰ',
    missingDocs: 'ਦਸਤਾਵੇਜ਼ ਗੁੰਮ',
    docsUnknown: 'ਦਸਤਾਵੇਜ਼ ਸੂਚੀ ਤੈਅ ਨਹੀਂ',
    why: 'ਕਿਉਂ',
    apply: 'ਅਰਜ਼ੀ ਕਿਵੇਂ ਦੇਣੀ ਹੈ',
    answer: 'ਪ੍ਰੋਫਾਈਲ ਵਿੱਚ ਜਵਾਬ ਦਿਓ',
    getDocs: 'ਦਸਤਾਵੇਜ਼ ਕਿਵੇਂ ਬਣਵਾਉਣੇ',
    alternatives: 'ਮੰਨਣਯੋਗ ਬਦਲ',
    expired: 'ਮਿਆਦ ਪੁੱਗੀ',
    expiring: 'ਜਲਦੀ ਮਿਆਦ ਪੁੱਗੇਗੀ',
    neededFor: 'ਇਸ ਲਈ ਲੋੜੀਂਦਾ',
    browse: 'ਪੂਰੀ ਲਾਈਵ ਸੂਚੀ ਵੇਖੋ',
    none: 'ਹਾਲੇ ਇੱਥੇ ਕੁਝ ਨਹੀਂ।',
    reasons: 'ਕਾਰਨ',
    closed: 'ਅਰਜ਼ੀਆਂ ਬੰਦ',
    source: 'ਸਰਕਾਰੀ ਸਰੋਤ',
  },
};

function readinessBadge(item: DashboardSchemeItem, T: Txt) {
  if (item.documentReadiness === 'READY') return <span className="badge badge-sage">{T.ready}</span>;
  if (item.documentReadiness === 'MISSING_DOCUMENTS') return <span className="badge badge-marigold">{T.missingDocs}</span>;
  return <span className="badge badge-neutral">{T.docsUnknown}</span>;
}

function SchemeRow({ item, T, onOpenScheme, extra }: { item: DashboardSchemeItem; T: Txt; onOpenScheme: Props['onOpenScheme']; extra?: React.ReactNode }) {
  return (
    <li className="fs-group-row">
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <strong className="fs-group-name">{item.name}</strong>
          {readinessBadge(item, T)}
        </div>
        {item.relevance?.reasons?.length ? <p className="fs-group-note">{item.relevance.reasons.slice(0, 2).join(' · ')}</p> : null}
        {item.note ? <p className="fs-group-note">{item.note}</p> : null}
        {extra}
      </div>
      <div className="fs-group-actions">
        <button type="button" className="btn btn-ghost" onClick={() => onOpenScheme(item.id, 'why')}>{T.why}</button>
        <button type="button" className="btn btn-secondary" onClick={() => onOpenScheme(item.id, 'apply')}>{T.apply}</button>
      </div>
    </li>
  );
}

function Group({ icon, title, sub, count, children, tone }: { icon: React.ReactNode; title: string; sub: string; count: number; children: React.ReactNode; tone: string }) {
  return (
    <section className={`fs-group fs-group-${tone}`} aria-label={title}>
      <h3 className="fs-group-title">
        {icon} {title} <span className="badge badge-neutral">{count}</span>
      </h3>
      <p className="fs-group-sub">{sub}</p>
      {children}
    </section>
  );
}

export function PersonalizedSchemeGroups({ lang, dashboard, checklist, documentValidity, profileState, onOpenScheme, onOpenDocuments, onOpenProfile, onOpenExplore }: Props) {
  const T = TXT[lang as 'en' | 'hi' | 'pa'] ?? TXT.en;
  const [discovered, setDiscovered] = useState<CatalogEntry[] | null>(null);

  useEffect(() => {
    let alive = true;
    fairshareApi.catalog
      .list({ new: true, state: profileState || undefined, pageSize: 5 })
      .then((r) => alive && setDiscovered(r.items))
      .catch(() => alive && setDiscovered([]));
    return () => {
      alive = false;
    };
  }, [profileState]);

  // 1. Eligible: application-ready (documents READY) first.
  const rank = (i: DashboardSchemeItem) => (i.documentReadiness === 'READY' ? 0 : i.documentReadiness === 'MISSING_DOCUMENTS' ? 1 : 2);
  const eligible = [...dashboard.eligible].sort((a, b) => rank(a) - rank(b));
  const confirm = [...dashboard.eligibleToConfirm, ...dashboard.staleReview, ...dashboard.windowClosed.map((w) => ({ ...w, note: w.note ?? T.closed }))];
  const needs = dashboard.needsMoreInformation;
  // 4. Documents: missing papers for schemes you may qualify for + expired/expiring saved papers.
  const missing = (checklist?.checklist ?? []).filter((c) => c.status === 'MISSING' && c.neededFor.some((n) => n.eligibility === 'ELIGIBLE'));
  const expired = documentValidity.filter((d) => d.status === 'EXPIRED' || d.status === 'EXPIRING_SOON');
  const nameOf = (docType: string) => checklist?.checklist.find((c) => c.docType === docType)?.name ?? docType.replaceAll('_', ' ');

  return (
    <section className="panel fs-groups" aria-labelledby="fs-groups-title">
      <h2 id="fs-groups-title" className="dash-section-title">{T.heading}</h2>
      <p className="dash-section-sub">{T.sub}</p>

      <Group icon={<CheckCircle2 size={18} aria-hidden />} title={T.eligible} sub={T.eligibleSub} count={eligible.length} tone="eligible">
        {eligible.length ? (
          <ul className="fs-group-list">{eligible.map((i) => <SchemeRow key={i.id} item={i} T={T} onOpenScheme={onOpenScheme} />)}</ul>
        ) : <p className="fs-group-empty">{T.none}</p>}
      </Group>

      <Group icon={<ClipboardCheck size={18} aria-hidden />} title={T.confirm} sub={T.confirmSub} count={confirm.length} tone="confirm">
        {confirm.length ? (
          <ul className="fs-group-list">
            {confirm.map((i) => (
              <SchemeRow key={i.id} item={i} T={T} onOpenScheme={onOpenScheme} extra={i.knownGaps?.length ? <p className="fs-group-note">{i.knownGaps.slice(0, 2).join(' · ')}</p> : null} />
            ))}
          </ul>
        ) : <p className="fs-group-empty">{T.none}</p>}
      </Group>

      <Group icon={<HelpCircle size={18} aria-hidden />} title={T.needs} sub={T.needsSub} count={needs.length} tone="needs">
        {needs.length ? (
          <>
            <ul className="fs-group-list">
              {needs.map((i) => {
                const qs = (i as DashboardSchemeItem & { questions?: Array<{ question: string }> }).questions ?? [];
                return <SchemeRow key={i.id} item={i} T={T} onOpenScheme={onOpenScheme} extra={qs.length ? <ul className="fs-group-questions">{qs.slice(0, 3).map((q) => <li key={q.question}>{q.question}</li>)}</ul> : null} />;
              })}
            </ul>
            <button type="button" className="btn btn-primary" onClick={onOpenProfile}>{T.answer}</button>
          </>
        ) : <p className="fs-group-empty">{T.none}</p>}
      </Group>

      <Group icon={<FileWarning size={18} aria-hidden />} title={T.docs} sub={T.docsSub} count={missing.length + expired.length} tone="docs">
        {missing.length + expired.length ? (
          <>
            <ul className="fs-group-list">
              {expired.map((d) => (
                <li key={`exp-${d.docType}`} className="fs-group-row">
                  <div><strong>{nameOf(d.docType)}</strong> <span className={`badge ${d.status === 'EXPIRED' ? 'badge-danger' : 'badge-marigold'}`}>{d.status === 'EXPIRED' ? T.expired : T.expiring}{d.expiresOn ? ` · ${d.expiresOn}` : ''}</span></div>
                </li>
              ))}
              {missing.map((c) => (
                <li key={c.docType} className="fs-group-row">
                  <div style={{ minWidth: 0 }}>
                    <strong>{c.name}</strong>
                    <p className="fs-group-note">{T.neededFor}: {c.neededFor.filter((n) => n.eligibility === 'ELIGIBLE').map((n) => n.name).join(', ')}</p>
                    {c.alternatives.length ? <p className="fs-group-note">{T.alternatives}: {c.alternatives.map(nameOf).join(', ')}</p> : null}
                    {c.howToGet[0] ? <p className="fs-group-note">{c.howToGet[0]}</p> : null}
                  </div>
                  {c.officialLinks[0] ? (
                    <a className="btn btn-ghost" href={c.officialLinks[0]} target="_blank" rel="noopener noreferrer">{T.source} <ExternalLink size={13} aria-hidden /></a>
                  ) : null}
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-secondary" onClick={onOpenDocuments}>{T.getDocs}</button>
          </>
        ) : <p className="fs-group-empty">{T.none}</p>}
      </Group>

      <Group icon={<Sparkles size={18} aria-hidden />} title={T.discovered} sub={T.discoveredSub} count={discovered?.length ?? 0} tone="discovered">
        {discovered === null ? <p className="fs-group-empty" aria-busy="true">…</p> : discovered.length ? (
          <ul className="fs-group-list">
            {discovered.map((e) => (
              <li key={e.id} className="fs-group-row">
                <div style={{ minWidth: 0 }}>
                  <strong className="fs-group-name">{e.name}</strong> <span className="badge badge-marigold">{e.level === 'STATE' ? e.state : 'Central'}</span>
                  {e.ministry ? <p className="fs-group-note">{e.ministry}</p> : null}
                </div>
                <a className="btn btn-ghost" href={e.sourceUrl} target="_blank" rel="noopener noreferrer">{T.source} <ExternalLink size={13} aria-hidden /></a>
              </li>
            ))}
          </ul>
        ) : <p className="fs-group-empty">{T.none}</p>}
        <button type="button" className="btn btn-secondary" onClick={onOpenExplore}>{T.browse}</button>
      </Group>

      <details className="fs-group fs-group-not">
        <summary className="fs-group-title">
          <XCircle size={18} aria-hidden /> {T.notEligible} <span className="badge badge-neutral">{dashboard.notEligible.length}</span>
        </summary>
        {dashboard.notEligible.length ? (
          <ul className="fs-group-list">
            {dashboard.notEligible.map((n) => (
              <li key={n.id} className="fs-group-row">
                <div style={{ minWidth: 0 }}>
                  <strong>{n.name}</strong>
                  <p className="fs-group-note">{T.reasons}: {n.failed.join(' · ')}</p>
                </div>
                <button type="button" className="btn btn-ghost" onClick={() => onOpenScheme(n.id, 'why')}>{T.why}</button>
              </li>
            ))}
          </ul>
        ) : <p className="fs-group-empty">{T.none}</p>}
      </details>
    </section>
  );
}
