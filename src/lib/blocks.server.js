// A block is a report with blocked: true. It works both ways: neither person can book with the other.
export async function isBlocked(db, a, b) {
  if (!a || !b || a === b) return false;
  const [mine, theirs] = await Promise.all([
    db.entities.Report.filter({ created_by_id: a, reported_user_id: b, blocked: true }, { limit: 1 }),
    db.entities.Report.filter({ created_by_id: b, reported_user_id: a, blocked: true }, { limit: 1 }),
  ]);
  return mine.length + theirs.length > 0;
}

export async function blockedIds(db, me) {
  const [mine, theirs] = await Promise.all([
    db.entities.Report.filter({ created_by_id: me, blocked: true }),
    db.entities.Report.filter({ reported_user_id: me, blocked: true }),
  ]);
  const ids = new Set([...mine.map((r) => r.reported_user_id), ...theirs.map((r) => r.created_by_id)]);
  ids.delete(me);
  return ids;
}
