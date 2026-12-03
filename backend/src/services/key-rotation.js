// Key-rotation migration: re-encrypt every encrypted column under the CURRENT FIELD_ENCRYPTION_KEY.
//
// Procedure (documented in SECURITY.md):
//   1. Generate a new 32-byte key. Set FIELD_ENCRYPTION_KEY=<new> and
//      FIELD_ENCRYPTION_KEYS_PREVIOUS=<old> (the app keeps working: old rows decrypt with the old key).
//   2. Run `npm run keys:reencrypt -- --dry-run` to count rows, then `npm run keys:reencrypt`.
//   3. When the report shows 0 rows remaining on previous keys, remove the old key.
// Each row is updated with a compare-and-set on its old ciphertext, so a concurrent user write is
// never overwritten with stale data (that row is simply left for the next run).
// Plaintext is never logged or returned; the report contains counts only.

// Every encrypted column and the AAD it was sealed with (must match the seal() call sites).
export const ENCRYPTED_COLUMNS = [
  { model: "citizenProfile", key: "userId", owner: "userId", column: "dataEnc", aad: (r) => `profile:${r.userId}` },
  { model: "householdMember", key: "id", owner: "ownerId", column: "dataEnc", aad: (r) => `member:${r.ownerId}:${r.id}`, extra: ["ownerId"] },
  { model: "userDocument", key: "id", owner: "userId", column: "dataEnc", nullable: true, aad: (r) => `doc:${r.userId}`, extra: ["userId"] },
  { model: "documentExtraction", key: "id", owner: "userId", column: "resultEnc", aad: (r) => `extraction:${r.userId}`, extra: ["userId"] },
  { model: "application", key: "id", owner: "userId", column: "notesEnc", nullable: true, aad: (r) => `app:${r.userId}`, extra: ["userId"] },
];

/** @param userIds optional: limit rotation to these account owners (staged rollout, tests). */
export async function reencryptAll(db, vault, { dryRun = false, batch = 200, userIds = null } = {}) {
  const report = {};
  for (const t of ENCRYPTED_COLUMNS) {
    const stats = { scanned: 0, alreadyCurrent: 0, resealed: 0, skippedConcurrentWrite: 0, unreadable: 0 };
    const select = { [t.key]: true, [t.column]: true, ...Object.fromEntries((t.extra ?? []).map((f) => [f, true])) };
    let cursor;
    for (;;) {
      const rows = await db[t.model].findMany({ where: { ...(t.nullable ? { [t.column]: { not: null } } : {}), ...(userIds ? { [t.owner]: { in: userIds } } : {}) }, select, orderBy: { [t.key]: "asc" }, take: batch, ...(cursor ? { skip: 1, cursor: { [t.key]: cursor } } : {}) });
      if (!rows.length) break;
      for (const row of rows) {
        stats.scanned++;
        let fresh;
        try {
          fresh = vault.reseal(row[t.column], t.aad(row));
        } catch {
          stats.unreadable++; // wrong AAD or a key that is no longer configured: never guessed
          continue;
        }
        if (fresh === null) {
          stats.alreadyCurrent++;
          continue;
        }
        if (dryRun) {
          stats.resealed++;
          continue;
        }
        const r = await db[t.model].updateMany({ where: { [t.key]: row[t.key], [t.column]: row[t.column] }, data: { [t.column]: fresh } });
        if (r.count) stats.resealed++;
        else stats.skippedConcurrentWrite++;
      }
      cursor = rows.at(-1)[t.key];
    }
    report[t.model] = stats;
  }
  return { dryRun, report, remainingOnPreviousKeys: dryRun ? Object.values(report).reduce((s, x) => s + x.resealed, 0) : Object.values(report).reduce((s, x) => s + x.skippedConcurrentWrite, 0) };
}
