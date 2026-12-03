// Household / family members managed by an account holder.
//
// Access control: every query is scoped by ownerId (the logged-in account holder). A member id
// belonging to another account behaves exactly like a missing id (404), so existence is not leaked.
// Consent: adults are added only with the account holder's attestation that the member agreed;
// minors only with the account holder confirming they are the parent/guardian.
// Data minimisation: display name is optional (a nickname such as "Mother" is enough); minors may
// only hold the fields listed in MINOR_FIELDS. All personal content is encrypted (AES-256-GCM)
// with AAD bound to owner and member id, so rows cannot be swapped between accounts.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { profileSchema, ageOn } from "../engine/fields.js";

export const RELATIONSHIPS = ["SPOUSE", "CHILD", "PARENT", "GRANDPARENT", "SIBLING", "GRANDCHILD", "OTHER_RELATIVE"];
export const ENROLMENT_STATUSES = ["ENROLLED", "APPLIED", "PLANNING", "REJECTED", "WITHDRAWN"];

// Facts that describe the household rather than the individual. A member may inherit these from
// the account holder's profile when the member's own value is not given.
export const HOUSEHOLD_FIELDS = ["state", "district", "areaType", "annualFamilyIncome", "isBpl", "rationCardType", "householdHasLpgConnection", "ownsPuccaHouse", "poorHouseholdDeclaration", "pmuyOtherCategory", "isGovtEmployeeFamily", "receivedGovtHouseLast20Years"];

// The only facts that may be stored for a minor (no employment, loans, marital or tax data).
export const MINOR_FIELDS = new Set([
  "dateOfBirth", "gender", "state", "district", "areaType", "socialCategory", "isBpl", "rationCardType", "annualFamilyIncome",
  "educationLevel", "isStudent", "hasDisability", "disabilityPercent", "severeOrMultipleDisability", "hasDwarfism", "hasMentalDisability",
  "parentDeceasedOrIncapacitated", "documents", "existingBenefits", "ownsPuccaHouse", "householdHasLpgConnection",
]);

export const enrolmentSchema = z.array(z.strictObject({ schemeId: z.string().regex(/^[a-z0-9_]{2,60}$/), status: z.enum(ENROLMENT_STATUSES) })).max(30);
export const memberCreateSchema = z.strictObject({
  relationship: z.enum(RELATIONSHIPS),
  displayName: z.string().trim().min(1).max(40).optional(),
  facts: profileSchema.default({}),
  enrolments: enrolmentSchema.default([]),
  inheritHousehold: z.boolean().default(true),
  consent: z.strictObject({ memberConsented: z.boolean().optional(), guardianConfirmed: z.boolean().optional() }),
});
export const memberPatchSchema = z.strictObject({
  displayName: z.string().trim().min(1).max(40).nullable().optional(),
  facts: profileSchema.optional(),
  enrolments: enrolmentSchema.optional(),
  inheritHousehold: z.boolean().optional(),
});

export class FamilyError extends Error {
  constructor(code, message, fields = []) {
    super(message);
    Object.assign(this, { code, fields });
  }
}

const aad = (ownerId, id) => `member:${ownerId}:${id}`;
const clean = (facts) => Object.fromEntries(Object.entries(facts ?? {}).filter(([, v]) => v !== null && v !== undefined));

/** Minor if under 18 by date of birth; a CHILD/GRANDCHILD without a date of birth is treated as a minor. */
export function isMinor(relationship, facts, now = new Date()) {
  if (facts.dateOfBirth) return ageOn(facts.dateOfBirth, now) < 18;
  return relationship === "CHILD" || relationship === "GRANDCHILD";
}

function checkMinorFields(facts) {
  const extra = Object.keys(facts).filter((k) => !MINOR_FIELDS.has(k));
  if (extra.length) throw new FamilyError("MINOR_FIELD_NOT_ALLOWED", "These details are not collected for children", extra);
}

/** Member facts plus household facts inherited from the account holder (member values win). */
export function effectiveProfile(member, ownerProfile = {}) {
  const profile = { ...member.facts };
  const inheritedFields = [];
  if (member.inheritHousehold !== false)
    for (const f of HOUSEHOLD_FIELDS)
      if (profile[f] === undefined && ownerProfile[f] !== undefined) {
        if (member.isMinor && !MINOR_FIELDS.has(f)) continue;
        profile[f] = ownerProfile[f];
        inheritedFields.push(f);
      }
  return { profile, inheritedFields };
}

export function makeFamilyService(db, vault) {
  const decode = (row) => {
    const data = vault.open(row.dataEnc, aad(row.ownerId, row.id));
    return { id: row.id, relationship: row.relationship, isMinor: row.isMinor, displayName: data.displayName ?? null, facts: data.facts ?? {}, enrolments: data.enrolments ?? [], inheritHousehold: data.inheritHousehold !== false, consentMethod: row.consentMethod, consentRecordedAt: row.consentRecordedAt, createdAt: row.createdAt, updatedAt: row.updatedAt };
  };
  const summary = (m) => ({ id: m.id, relationship: m.relationship, isMinor: m.isMinor, displayName: m.displayName, consentMethod: m.consentMethod, enrolmentCount: m.enrolments.length, factCount: Object.keys(m.facts).length, updatedAt: m.updatedAt });

  async function listFull(ownerId) {
    const rows = await db.householdMember.findMany({ where: { ownerId }, orderBy: { createdAt: "asc" } });
    return rows.map(decode);
  }
  async function get(ownerId, id) {
    const row = await db.householdMember.findFirst({ where: { id, ownerId } });
    return row ? decode(row) : null;
  }

  /** Create a member. `limit` comes from the caller's plan; enforced under a row lock (race-safe). */
  async function create(ownerId, input, { limit, now = new Date() }) {
    const facts = clean(input.facts);
    const minor = isMinor(input.relationship, facts, now);
    if (minor) {
      if (!input.consent.guardianConfirmed) throw new FamilyError("CONSENT_REQUIRED", "Confirm that you are this child's parent or legal guardian");
      checkMinorFields(facts);
    } else if (!input.consent.memberConsented) throw new FamilyError("CONSENT_REQUIRED", "Confirm that this family member agreed to you managing their information");
    const id = randomUUID();
    const dataEnc = vault.seal({ displayName: input.displayName ?? null, facts, enrolments: input.enrolments, inheritHousehold: input.inheritHousehold }, aad(ownerId, id));
    const row = await db.$transaction(async (tx) => {
      // Serialise member creation per account so two parallel requests cannot exceed the limit.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${ownerId}::uuid FOR UPDATE`;
      const count = await tx.householdMember.count({ where: { ownerId } });
      if (count >= limit) throw new FamilyError("MEMBER_LIMIT", `Your plan allows ${limit} family member(s)`);
      return tx.householdMember.create({ data: { id, ownerId, relationship: input.relationship, isMinor: minor, dataEnc, consentMethod: minor ? "GUARDIAN_CONFIRMED_BY_ACCOUNT_HOLDER" : "MEMBER_CONSENT_ATTESTED_BY_HOLDER", consentRecordedAt: now } });
    });
    return decode(row);
  }

  async function update(ownerId, id, patch, { now = new Date() } = {}) {
    return db.$transaction(async (tx) => {
      const rows = await tx.$queryRaw`SELECT id FROM "HouseholdMember" WHERE id = ${id}::uuid AND "ownerId" = ${ownerId}::uuid FOR UPDATE`;
      if (!rows.length) return null;
      const current = decode(await tx.householdMember.findUnique({ where: { id } }));
      const facts = { ...current.facts };
      for (const [k, v] of Object.entries(patch.facts ?? {})) {
        if (v === null) delete facts[k];
        else facts[k] = v;
      }
      const minor = isMinor(current.relationship, facts, now);
      if (minor) {
        // Becoming a minor (e.g. a date of birth added) requires guardian consent to have been given.
        if (!current.isMinor && current.consentMethod !== "GUARDIAN_CONFIRMED_BY_ACCOUNT_HOLDER") throw new FamilyError("CONSENT_REQUIRED", "This member is a child: remove and re-add them with guardian confirmation");
        checkMinorFields(facts);
      }
      const data = {
        displayName: patch.displayName === undefined ? current.displayName : patch.displayName,
        facts,
        enrolments: patch.enrolments ?? current.enrolments,
        inheritHousehold: patch.inheritHousehold ?? current.inheritHousehold,
      };
      const row = await tx.householdMember.update({ where: { id }, data: { isMinor: minor, dataEnc: vault.seal(data, aad(ownerId, id)) } });
      return decode(row);
    });
  }

  async function remove(ownerId, id) {
    const r = await db.householdMember.deleteMany({ where: { id, ownerId } });
    return r.count > 0;
  }

  return { listFull, list: async (ownerId) => (await listFull(ownerId)).map(summary), get, create, update, remove, summary };
}
