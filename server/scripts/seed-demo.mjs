/**
 * 演示数据种子：为本机 Demo 账号灌联系人 / 互动 / 日程，
 * 让首页、洞察、名册、日历一眼看出「关系温度」差异。
 *
 * 用法（在 server/ 或仓库根均可）：
 *   node server/scripts/seed-demo.mjs
 *
 * 账号：demo_showcase / Demo123456
 */
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const USER = {
  username: 'demo_showcase',
  email: 'demo_showcase@talentmate.local',
  password: 'Demo123456',
};

function pad(n) {
  return String(n).padStart(2, '0');
}

function fmt(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
}

function daysAgo(n, hour = 10, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function daysFromNow(n, hour = 15, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(hour, minute, 0, 0);
  return d;
}

/** 今年或明年最近的一个月日，落在未来 days 天内 */
function upcomingMonthDay(month, day) {
  const now = new Date();
  let d = new Date(now.getFullYear(), month - 1, day, 9, 0, 0);
  if (d < now) d = new Date(now.getFullYear() + 1, month - 1, day, 9, 0, 0);
  return d;
}

async function main() {
  const pool = await mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'voice_calendar',
  });

  const [existing] = await pool.query('SELECT id FROM users WHERE username = ?', [USER.username]);
  let userId;
  if (existing.length) {
    userId = existing[0].id;
    console.log(`[seed] 复用账号 ${USER.username} (#${userId})，清理旧演示数据…`);
    await pool.query('DELETE FROM interaction_logs WHERE user_id = ?', [userId]);
    await pool.query('DELETE FROM events WHERE user_id = ?', [userId]);
    await pool.query('DELETE FROM contacts WHERE user_id = ?', [userId]);
  } else {
    const hash = await bcrypt.hash(USER.password, 10);
    const [ins] = await pool.query(
      'INSERT INTO users (username, email, password, has_seen_tour) VALUES (?, ?, ?, 1)',
      [USER.username, USER.email, hash]
    );
    userId = ins.insertId;
    console.log(`[seed] 创建账号 ${USER.username} (#${userId})`);
  }

  // —— 联系人（故事角色）——
  // 妈妈 family+high：基准 danger≈13 天，设 20 天未真实联系 → 高优先级
  // 邻居李叔 acquaintance：warn=60，设 70 天 → 需关注
  // 室友小王 friend：近期联系 + 有未来日程 → 已安排
  // 阿明 friend：主线演示对象，有未来约咖啡
  const contacts = [
    {
      key: 'mom',
      name: '妈妈',
      email: 'mom.demo@example.com',
      phone: '13800001111',
      contact_type: 'family',
      department: '家人',
      role: '妈妈',
      birthday: (() => {
        const d = daysFromNow(3);
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      })(),
      onboard_date: '1998-06-01',
      avatar_color: '#F43F5E',
      care_level: 'high',
      notes: '周末常回家吃饭；血压要提醒按时测',
    },
    {
      key: 'aming',
      name: '阿明',
      email: 'aming.demo@example.com',
      phone: '13800002222',
      contact_type: 'friend',
      department: '大学同学',
      role: '好友',
      birthday: null,
      onboard_date: '2016-09-01',
      avatar_color: '#8B5CF6',
      care_level: 'normal',
      notes: '爱喝手冲；聊创业近况',
    },
    {
      key: 'wang',
      name: '小王',
      email: 'wang.demo@example.com',
      phone: '13800003333',
      contact_type: 'friend',
      department: '大学室友',
      role: '室友',
      birthday: null,
      onboard_date: '2016-09-01',
      avatar_color: '#0EA5E9',
      care_level: 'normal',
      notes: '在深圳；偶尔线上局',
    },
    {
      key: 'li',
      name: '李叔',
      email: 'li.demo@example.com',
      phone: '13800004444',
      contact_type: 'acquaintance',
      department: '邻居',
      role: '李叔',
      birthday: null,
      onboard_date: '2022-03-15',
      avatar_color: '#F59E0B',
      care_level: 'normal',
      notes: '同楼栋；帮收过快递',
    },
  ];

  const ids = {};
  for (const c of contacts) {
    const [r] = await pool.query(
      `INSERT INTO contacts
       (user_id, name, email, phone, contact_type, department, role, birthday, onboard_date, avatar_color, care_level, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        c.name,
        c.email,
        c.phone,
        c.contact_type,
        c.department,
        c.role,
        c.birthday,
        c.onboard_date,
        c.avatar_color,
        c.care_level,
        c.notes,
      ]
    );
    ids[c.key] = r.insertId;
  }
  console.log('[seed] 联系人', ids);

  // —— 真实互动（只有 reached_out / mail_sent / contact_record 计入热力）——
  const logs = [
    { contact: 'mom', days: 20, action: 'contact_record', title: '联系记录', detail: '电话聊了身体情况\n下一步：周末回家看看' },
    { contact: 'mom', days: 45, action: 'reached_out', title: '主动联系', detail: '发了问候短信' },
    { contact: 'aming', days: 3, action: 'contact_record', title: '联系记录', detail: '聊了周末安排\n下一步：约咖啡深聊' },
    { contact: 'aming', days: 18, action: 'reached_out', title: '主动联系', detail: '微信问近况' },
    { contact: 'wang', days: 5, action: 'mail_sent', title: '问候邮件已发送', detail: '约了线上叙旧' },
    { contact: 'wang', days: 25, action: 'contact_record', title: '联系记录', detail: '语音聊了工作\n下一步：深圳见面' },
    { contact: 'li', days: 70, action: 'reached_out', title: '主动联系', detail: '楼下碰到打了招呼' },
    { contact: 'li', days: 100, action: 'contact_record', title: '联系记录', detail: '帮收快递道谢' },
  ];

  for (const log of logs) {
    await pool.query(
      `INSERT INTO interaction_logs
       (user_id, contact_id, event_id, action_type, title, detail, occurred_at)
       VALUES (?, ?, NULL, ?, ?, ?, ?)`,
      [userId, ids[log.contact], log.action, log.title, log.detail, fmt(daysAgo(log.days))]
    );
  }

  // —— 日程（本周为主，首页/日历有内容）——
  const events = [
    {
      title: '回家陪妈妈吃饭',
      start: daysFromNow(0, 18, 30),
      end: daysFromNow(0, 20, 0),
      contact: 'mom',
      event_type: 'visit',
      reminder: 30,
      mail_status: 'draft',
      mail_subject: '今晚回家吃饭',
    },
    {
      title: '给妈妈准备生日祝福',
      start: daysFromNow(3, 9, 0),
      end: daysFromNow(3, 10, 0),
      contact: 'mom',
      event_type: 'birthday',
      reminder: 60,
      mail_status: 'draft',
      mail_subject: '生日快乐',
    },
    {
      title: '和阿明喝咖啡',
      start: daysFromNow(1, 15, 0),
      end: daysFromNow(1, 16, 0),
      contact: 'aming',
      event_type: 'catch_up',
      reminder: 10,
      mail_status: 'draft',
      mail_subject: '咖啡叙旧',
    },
    {
      title: '和小王线上叙旧',
      start: daysFromNow(2, 20, 0),
      end: daysFromNow(2, 21, 0),
      contact: 'wang',
      event_type: 'catch_up',
      reminder: 15,
      mail_status: 'none',
      mail_subject: null,
    },
    {
      title: '节日问候邻居李叔',
      start: daysFromNow(5, 10, 0),
      end: null,
      contact: 'li',
      event_type: 'festival',
      reminder: 10,
      mail_status: 'draft',
      mail_subject: '节日问候',
    },
  ];

  for (const ev of events) {
    const [r] = await pool.query(
      `INSERT INTO events
       (user_id, title, start_time, end_time, reminder, contact_id, event_type, mail_status, mail_subject)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        userId,
        ev.title,
        fmt(ev.start),
        ev.end ? fmt(ev.end) : null,
        ev.reminder,
        ids[ev.contact],
        ev.event_type,
        ev.mail_status,
        ev.mail_subject,
      ]
    );
    await pool.query(
      `INSERT INTO interaction_logs
       (user_id, contact_id, event_id, action_type, title, detail, occurred_at)
       VALUES (?, ?, ?, 'event_created', ?, ?, ?)`,
      [
        userId,
        ids[ev.contact],
        r.insertId,
        ev.title,
        `创建了 ${ev.event_type} 日程`,
        fmt(daysAgo(1, 12, 0)),
      ]
    );
  }

  // 额外：一条不绑联系人的个人提醒，日历更满一点
  await pool.query(
    `INSERT INTO events (user_id, title, start_time, end_time, reminder, event_type, mail_status)
     VALUES (?, '整理本周关系跟进', ?, ?, 10, 'general', 'none')`,
    [userId, fmt(daysFromNow(4, 11, 0)), fmt(daysFromNow(4, 11, 30))]
  );

  console.log(`
[seed] 完成。请用以下账号登录 App：

  用户名：${USER.username}
  密码：  ${USER.password}

预期界面效果：
  · 妈妈 → 高优先级（久未真实联系 + 重点家人）
  · 李叔 → 需关注（熟人超时未联系）
  · 小王 / 阿明 → 已安排（有未来关怀日程）
  · 今日安排：回家陪妈妈吃饭
  · 日历本周：拜访 / 生日 / 聊聊 / 节日 等多种类型

冲突弹窗请现场再建一条与「和阿明喝咖啡」重叠的日程演示。
`);

  await pool.end();
}

main().catch((err) => {
  console.error('[seed] 失败:', err.message);
  process.exit(1);
});
