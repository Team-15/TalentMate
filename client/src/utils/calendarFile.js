function escapeText(text) {
  return String(text).replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[,;]/g, '\\$&');
}

function fold(line) {
  let bytes = 0;
  let result = '';
  const encoder = new TextEncoder();
  for (const ch of line) {
    const size = encoder.encode(ch).length;
    if (bytes + size > 75) { result += '\r\n '; bytes = 1; }
    result += ch;
    bytes += size;
  }
  return result;
}

export function calendarFile(event) {
  const time = value => {
    const local = String(value).replace(' ', 'T');
    return (local.length === 16 ? local + ':00' : local).replace(/[-:]/g, '');
  };
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TalentMate//Calendar//ZH', 'BEGIN:VEVENT',
    `UID:${event.id}@talentmate`, 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''),
    'DTSTART:' + time(event.start_time)];
  if (event.end_time && time(event.end_time) > time(event.start_time)) lines.push('DTEND:' + time(event.end_time));
  lines.push('SUMMARY:' + escapeText(event.title), 'END:VEVENT', 'END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
