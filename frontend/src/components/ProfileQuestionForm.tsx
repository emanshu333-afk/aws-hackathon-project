import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Dispatch, SetStateAction } from 'react';
import type { MetaFieldDef, ProfileQuestionItem } from '../types/backend';
import {
  FORM_SECTIONS,
  QUESTION_OVERRIDES,
  WEALTH_FIELDS,
  WEALTH_LABELS,
  impliedValue,
  isApplicable,
  skipReason,
  valueLabel,
  type Facts,
} from '../utils/profileFormLogic';

interface ProfileQuestionFormProps {
  fields: Record<string, MetaFieldDef>;
  facts: Facts;
  setFacts: Dispatch<SetStateAction<Facts>>;
  fieldErrors: Record<string, string>;
  priority: ProfileQuestionItem[];
}

const has = (v: unknown) => v !== undefined && v !== null && v !== '';

function shownValue(def: MetaFieldDef, v: unknown, field: string): string {
  if (v === true) return 'Yes';
  if (v === false) return 'No';
  if (Array.isArray(v)) return v.map((x) => valueLabel(String(x), field)).join(', ');
  if (def.type === 'enum') return valueLabel(String(v), field);
  return String(v);
}

export function ProfileQuestionForm({ fields, facts, setFacts, fieldErrors, priority }: ProfileQuestionFormProps) {
  const reduce = useReducedMotion();
  const priorityByField = new Map(priority.map((q) => [q.field, q]));
  const set = (k: string, v: unknown) => setFacts((prev) => ({ ...prev, [k]: v }));

  const wealthSet = new Set<string>(WEALTH_FIELDS);
  const placed = new Set<string>([...FORM_SECTIONS.flatMap((s) => s.fields), ...WEALTH_FIELDS]);
  const leftovers = Object.keys(fields).filter((k) => !placed.has(k));
  const sections = [
    ...FORM_SECTIONS,
    ...(leftovers.length ? [{ id: 'other', title: 'Other questions', fields: leftovers }] : []),
  ];

  const reveal = reduce
    ? { initial: false as const, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } }
    : {
        initial: { opacity: 0, height: 0 },
        animate: { opacity: 1, height: 'auto' },
        exit: { opacity: 0, height: 0, transition: { duration: 0.12, ease: [0.4, 0, 1, 1] as const } },
        transition: { duration: 0.18, ease: [0.2, 0.8, 0.2, 1] as const },
      };

  const renderControl = (key: string, def: MetaFieldDef) => {
    const v = facts[key];
    const err = fieldErrors[key];
    const id = `meta-${key}`;
    const describedBy = `${id}-q`;

    if (def.type === 'boolean') {
      const options: Array<[string, boolean | null]> = [
        ['Yes', true],
        ['No', false],
        ['Not sure', null],
      ];
      return (
        <div className="choice-row" role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={describedBy}>
          {options.map(([label, val]) => {
            const checked = val === null ? !has(v) : v === val;
            return (
              <label key={label} className={checked ? 'choice choice--on' : 'choice'}>
                <input type="radio" name={id} checked={checked} onChange={() => set(key, val)} />
                <span>{label}</span>
              </label>
            );
          })}
        </div>
      );
    }

    if (def.type === 'enum' && Array.isArray(def.values) && def.values.length <= 4) {
      return (
        <div className="choice-row" role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={describedBy}>
          {def.values.map((val) => {
            const checked = v === val;
            return (
              <label key={val} className={checked ? 'choice choice--on' : 'choice'}>
                <input type="radio" name={id} checked={checked} onChange={() => set(key, val)} />
                <span>{valueLabel(val, key)}</span>
              </label>
            );
          })}
        </div>
      );
    }

    if (def.type === 'enum' && Array.isArray(def.values)) {
      return (
        <select
          id={id}
          className="field-select"
          aria-invalid={err ? 'true' : undefined}
          aria-describedby={describedBy}
          value={has(v) ? String(v) : ''}
          onChange={(e) => set(key, e.target.value === '' ? null : e.target.value)}
        >
          <option value="">Choose one</option>
          {def.values.map((val) => (
            <option key={val} value={val}>
              {valueLabel(val, key)}
            </option>
          ))}
        </select>
      );
    }

    if (def.type === 'list' && Array.isArray(def.values)) {
      const selected = new Set(Array.isArray(v) ? (v as string[]) : []);
      return (
        <div className="check-list" aria-describedby={describedBy}>
          {def.values.map((val) => (
            <label key={val} className="check-item">
              <input
                type="checkbox"
                checked={selected.has(val)}
                onChange={(e) => {
                  const next = new Set(selected);
                  if (e.target.checked) next.add(val);
                  else next.delete(val);
                  set(key, [...next]);
                }}
              />
              <span>{valueLabel(val, key)}</span>
            </label>
          ))}
        </div>
      );
    }

    return (
      <input
        id={id}
        type={def.type === 'date' ? 'date' : def.type === 'number' ? 'number' : 'text'}
        inputMode={def.type === 'number' ? 'numeric' : undefined}
        className="field-input"
        aria-invalid={err ? 'true' : undefined}
        aria-describedby={describedBy}
        style={def.type === 'number' || def.type === 'date' ? { maxWidth: '260px' } : undefined}
        value={!has(v) ? '' : Array.isArray(v) ? v.join(', ') : String(v)}
        onChange={(e) => set(key, e.target.value)}
      />
    );
  };

  const renderWealth = () => {
    const keys = WEALTH_FIELDS.filter((k) => fields[k] && isApplicable(k, facts));
    if (keys.length === 0) return null;
    const answered = keys.some((k) => has(facts[k]));
    const none = answered && keys.every((k) => facts[k] === false);
    const tick = (k: string, on: boolean) =>
      setFacts((prev) => {
        const next = { ...prev };
        for (const other of keys) if (!has(next[other])) next[other] = false;
        next[k] = on;
        return next;
      });
    return (
      <fieldset className="q q-wealth">
        <legend className="field-label">Does any of these apply to your household?</legend>
        <p className="q-help">Tick all that apply. Some pensions are not given to households with these.</p>
        <div className="check-list">
          {keys.map((k) => (
            <label key={k} className="check-item">
              <input type="checkbox" checked={facts[k] === true} onChange={(e) => tick(k, e.target.checked)} />
              <span>{WEALTH_LABELS[k]}</span>
            </label>
          ))}
          <label className="check-item check-item--none">
            <input
              type="checkbox"
              checked={none}
              onChange={(e) =>
                setFacts((prev) => {
                  const next = { ...prev };
                  for (const k of keys) next[k] = e.target.checked ? false : null;
                  return next;
                })
              }
            />
            <span>None of these</span>
          </label>
        </div>
      </fieldset>
    );
  };

  return (
    <>
      {sections.map((section) => {
        const present = section.fields.filter((k) => fields[k] && !wealthSet.has(k));
        const showWealth = section.id === 'money';
        if (present.length === 0 && !(showWealth && WEALTH_FIELDS.some((k) => fields[k]))) return null;

        const visible = present.filter((k) => isApplicable(k, facts));
        const skipped = present.filter((k) => !isApplicable(k, facts));
        const implied = skipped
          .map((k) => ({ k, v: impliedValue(k, facts) }))
          .filter((x) => x.v !== undefined);
        const reasons = [...new Set(skipped.map((k) => skipReason(k, facts)).filter(Boolean))] as string[];

        return (
          <section key={section.id} className="q-section" aria-labelledby={`sec-${section.id}`}>
            <h2 id={`sec-${section.id}`} className="q-section-title">
              {section.title}
            </h2>

            <AnimatePresence initial={false}>
              {visible.map((key) => {
                const def = fields[key];
                const override = QUESTION_OVERRIDES[key];
                const prio = priorityByField.get(key);
                const err = fieldErrors[key];
                return (
                  <motion.div key={key} className="q-wrap" {...reveal}>
                    <div className="q field-group">
                      <div className="q-head">
                        <label id={`meta-${key}-label`} htmlFor={`meta-${key}`} className="field-label">
                          {def.label}
                        </label>
                        {has(facts[key]) && def.type !== 'boolean' && (
                          <button type="button" className="q-clear" onClick={() => set(key, null)}>
                            Clear
                          </button>
                        )}
                      </div>
                      <p id={`meta-${key}-q`} className="q-help">
                        {override?.question ?? def.question}
                        {override?.hint && <span className="q-hint"> {override.hint}</span>}
                        {prio && prio.schemes.length > 0 && (
                          <span className="q-impact">
                            {' '}
                            Your answer decides {prio.schemes.length === 1 ? '1 scheme' : `${prio.schemes.length} schemes`}.
                          </span>
                        )}
                      </p>
                      {renderControl(key, def)}
                      {err && (
                        <span role="alert" className="field-error">
                          {err}
                        </span>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>

            {showWealth && renderWealth()}

            {reasons.length > 0 && (
              <p className="q-skipped">
                {skipped.length === 1 ? '1 question skipped. ' : `${skipped.length} questions skipped. `}
                {reasons.join(' ')}
                {implied.length > 0 && (
                  <>
                    {' '}
                    Filled in from your answers:{' '}
                    {implied.map(({ k, v }, i) => (
                      <span key={k}>
                        {i > 0 ? ', ' : ''}
                        {fields[k].label.toLowerCase()}: <strong>{shownValue(fields[k], v, k)}</strong>
                      </span>
                    ))}
                    .
                  </>
                )}
              </p>
            )}
          </section>
        );
      })}
    </>
  );
}
