import { Capacitor, registerPlugin } from '@capacitor/core';
import { message } from 'antd';
import { calendarFile } from './calendarFile';

const nativeExport = registerPlugin('CalendarExport');
export async function exportCalendar(event) {
  const contents = calendarFile(event);
  const name = `talentmate-${event.id}.ics`;
  if (Capacitor.getPlatform() === 'android') {
    try { await nativeExport.save({ name, contents }); }
    catch { message.error('日历文件保存失败'); }
    return;
  }
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/calendar;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
