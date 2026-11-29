import { describe, expect, it } from 'vitest';
import { buildFactsPatch, impliedValue, isApplicable, skipReason } from '../utils/profileFormLogic';

const id = (_k: string, v: unknown) => v;

describe('profile form logic', () => {
  it('asks disability details only after a Yes, and fills them from a No', () => {
    expect(isApplicable('disabilityPercent', {})).toBe(false);
    expect(impliedValue('disabilityPercent', {})).toBeUndefined(); // unanswered gate: nothing guessed
    expect(isApplicable('disabilityPercent', { hasDisability: true })).toBe(true);
    expect(impliedValue('hasDwarfism', { hasDisability: false })).toBe(false);
    expect(impliedValue('disabilityPercent', { hasDisability: false })).toBe(0);
    expect(impliedValue('acidAttackSurvivor', { hasDisability: false })).toBeUndefined();
    expect(skipReason('hasDwarfism', { hasDisability: false })).toMatch(/no disability/i);
  });

  it('never asks a man about pregnancy and records the implied answer', () => {
    expect(isApplicable('isPregnantOrLactating', { gender: 'male' })).toBe(false);
    expect(impliedValue('isPregnantOrLactating', { gender: 'male' })).toBe(false);
    expect(isApplicable('isPregnantOrLactating', { gender: 'transgender' })).toBe(true);
    expect(isApplicable('childIsGirl', { isPregnantOrLactating: true, childOrder: 1 })).toBe(false);
    expect(isApplicable('childIsGirl', { isPregnantOrLactating: true, childOrder: 2 })).toBe(true);
  });

  it('treats the urban-house exclusion as not applying in a rural area', () => {
    expect(isApplicable('hasLargeUrbanHouse', { areaType: 'rural' })).toBe(false);
    expect(impliedValue('hasLargeUrbanHouse', { areaType: 'rural' })).toBe(false);
    expect(isApplicable('hasLargeUrbanHouse', { areaType: 'urban' })).toBe(true);
  });

  it('only asks about regular government jobs when the employment status allows it', () => {
    expect(isApplicable('isRegularGovtOrPsuEmployee', {})).toBe(true);
    expect(impliedValue('isRegularGovtOrPsuEmployee', { employmentStatus: 'daily_wage' })).toBe(false);
    expect(isApplicable('isRegularGovtOrPsuEmployee', { employmentStatus: 'government_employee' })).toBe(true);
  });

  it('builds a patch that fills implied answers and clears stale ones', () => {
    const draft = {
      hasDisability: false,
      breadwinnerDied: false,
      breadwinnerAgeAtDeath: 52, // stale: the gate no longer applies
      areaType: 'rural',
      state: 'PB',
    };
    const patch = buildFactsPatch(
      ['hasDisability', 'disabilityPercent', 'hasDwarfism', 'acidAttackSurvivor', 'breadwinnerDied', 'breadwinnerAgeAtDeath', 'areaType', 'hasLargeUrbanHouse', 'state', 'district'],
      draft,
      id
    );
    expect(patch).toEqual({
      hasDisability: false,
      disabilityPercent: 0,
      hasDwarfism: false,
      breadwinnerDied: false,
      breadwinnerAgeAtDeath: null,
      areaType: 'rural',
      hasLargeUrbanHouse: false,
      state: 'PB',
    });
    expect('acidAttackSurvivor' in patch).toBe(false); // skipped, never guessed
    expect('district' in patch).toBe(false); // untouched questions are not sent
  });
});
