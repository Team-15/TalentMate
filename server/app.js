// Force IPv4 for all outgoing connections (fix ETIMEDOUT on IPv6-only env)
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');

// Load environment variables first
require('dotenv').config({ path: '../.env' });

// JWT_SECRET 必须在启动期就绪（在加载业务模块之前检查），
// 缺失或过短时签发/验签才会在登录时才暴露问题
const jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret || String(jwtSecret).length < 32) {
  console.error('[Auth] JWT_SECRET 未配置或长度不足 32，拒绝启动');
  process.exit(1);
}

const express = require('express');
const path = require('path');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const eventsRoutes = require('./routes/events');
const voiceRoutes = require('./routes/voice');
const { initReminder } = require('./services/reminder');
const { ensureSchema } = require('./services/schema');
const { globalLimiter } = require('./middleware/rateLimit');
const log = require('./services/logger');
const pool = require('./db');

const app = express();
const PORT = process.env.PORT || 3001;

// CORS 白名单：同源部署 + 本地开发 + Capacitor；可通过 CORS_ORIGINS 覆盖
const defaultCorsOrigins = [
  'http://localhost:5173',
  'http://localhost:3001',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3001',
  'capacitor://localhost',
  'http://localhost',
];
const corsOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
  : defaultCorsOrigins;

// --------------- Middleware ---------------
app.use(cors({
  origin(origin, callback) {
    // 同源/非浏览器请求（无 Origin）一律放行；未列入白名单则拒绝（不抛错）
    if (!origin || corsOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(null, false);
  },
}));
// 限制 JSON 体积：CSV 粘贴导入是最大的合法载荷，1MB 足够，
// 同时避免超大请求体拖垮进程（原实现用默认的 100kb，
// 会让「粘贴 CSV 导入」在大批量时直接 413）
app.use(express.json({ limit: '1mb' }));

// 透传真实客户端 IP，让限流能正确区分来源
// （部署在 Nginx 反向代理之后，req.ip 否则会全是 127.0.0.1）
app.set('trust proxy', 1);

// 全局兜底限流，数值宽松，仅用于挡住明显的滥用与爬取
app.use(globalLimiter);

// --------------- API Routes ---------------
app.use('/api/auth', authRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/voice', voiceRoutes);
app.use('/api/contacts', require('./routes/contacts'));
app.use('/api/insights', require('./routes/insights'));
app.use('/api/mail', require('./routes/mail'));
app.get('/api/health', (_req, res) => { res.json({ success: true, message: 'Server is running' }); });

// Serve frontend static files (Vite build output, Docker copies to public/)
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) return res.status(404).json({ success: false, message: 'Not found' });
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Global error handler
app.use((err, _req, res, _next) => {
  // 用脱敏日志，避免 err 里带出连接串、SQL 细节或凭证
  log.error('Unhandled error:', err);
  // 对外只返回通用信息：err.message 可能包含数据库结构或内部路径
  res.status(500).json({
    success: false,
    message: '服务器内部错误',
  });
});

// --------------- Start ---------------
app.listen(PORT, async () => {
  console.log(`[VoiceCalendar] Server running on http://localhost:${PORT}`);

  try {
    await ensureSchema(pool);
    console.log('[Schema] V2 schema ready');
  } catch (err) {
    console.error('[Schema] Failed to ensure schema:', err.message);
  }

  // Initialize reminder scheduler on startup
  initReminder();
});
