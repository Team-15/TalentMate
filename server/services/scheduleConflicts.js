const { createHash } = require('node:crypto');

function timestamp(value) {
  // DATETIME stores local wall time. Use UTC arithmetic to compare it without DST shifts.
  return Date.parse(String(value).replace(' ', 'T') + 'Z');
}

async function checkSchedule(db, userId, proposals, confirmation, excludeId = 0) {
  const conflicts = new Set();
  const previous = [];
  for (const event of proposals) {
    const { title, startTime, endTime } = event;
    const start = timestamp(startTime);
    // A time-only appointment occupies its starting second.
    const end = Math.max(start + 1000, endTime ? timestamp(endTime) : start);
    const [rows] = await db.query(
      `SELECT title, start_time, end_time FROM events WHERE user_id = ? AND id <> ?
       AND start_time < GREATEST(CAST(COALESCE(?, ?) AS DATETIME), DATE_ADD(CAST(? AS DATETIME), INTERVAL 1 SECOND))
       AND GREATEST(COALESCE(end_time, start_time), DATE_ADD(start_time, INTERVAL 1 SECOND)) > CAST(? AS DATETIME)
       ORDER BY start_time, id`,
      [userId, excludeId, endTime || null, startTime, startTime, startTime]
    );
    for (const row of rows) conflicts.add(`${row.start_time}${row.end_time ? " 至 " + row.end_time : ""} · ${row.title}`);
    for (const p of previous) {
      if (p.start < end && start < p.end) conflicts.add(p.label);
    }
    previous.push({ start, end, label: `${startTime} ${title}` });
  }
  if (!conflicts.size) return;
  const token = createHash('sha256').update(JSON.stringify([userId, proposals, [...conflicts]])).digest('hex');
  if (confirmation !== token) {
    const err = new Error('以下日程时间重叠');
    err.scheduleConflict = { code: 'SCHEDULE_CONFLICT', message: err.message, conflicts: [...conflicts], token };
    throw err;
  }
}
module.exports = { checkSchedule };
