require('dotenv').config();
const express = require('express');
const TelegramBot = require('node-telegram-bot-api');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 8080;
const BOT_TOKEN = process.env.BOT_TOKEN;
const DEFAULT_CHAT_ID = process.env.CHAT_ID || '';

if (!BOT_TOKEN) {
  console.error('Error: BOT_TOKEN is missing in environment variables.');
  process.exit(1);
}

// Polling مناسب للبداية السريعة على Koyeb بدون إعداد شهادة Webhook يدوي
const bot = new TelegramBot(BOT_TOKEN, { polling: true });

// مسار فحص الحالة لـ Koyeb والمتصفح
app.get('/', (req, res) => {
  res.status(200).send('Telegram Camera Bot Server is running.');
});

app.get('/health', (req, res) => {
  res.status(200).json({ ok: true, uptime: process.uptime() });
});

// مسار يستقبل إشعارات أو روابط بث من تطبيق الأندرويد
app.post('/notify', async (req, res) => {
  try {
    const { chatId, message, streamUrl } = req.body || {};
    const targetChatId = chatId || DEFAULT_CHAT_ID;

    if (!targetChatId) {
      return res.status(400).json({ ok: false, error: 'Missing chatId and CHAT_ID' });
    }

    const text = [
      message || 'إشعار جديد من تطبيق الكاميرا',
      streamUrl ? `رابط البث: ${streamUrl}` : ''
    ]
      .filter(Boolean)
      .join('\n');

    await bot.sendMessage(targetChatId, text);
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Notify error:', err.message);
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// أوامر البوت في تيليجرام
bot.onText(/\/start/, (msg) => {
  const chatId = msg.chat.id;
  bot.sendMessage(
    chatId,
    `أهلاً بك 👋\nمعرف الشات الخاص بك (CHAT_ID): \`${chatId}\`\nالأوامر المتاحة:\n/status - حالة السيرفر\n/stream - طلب بدء البث`,
    { parse_mode: 'Markdown' }
  );
});

bot.onText(/\/status/, (msg) => {
  bot.sendMessage(msg.chat.id, '✅ السيرفر شغال على Koyeb والبوت متصل.');
});

bot.onText(/\/stream/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    '📹 تم إرسال أمر طلب البث. تأكد من ربط التطبيق بنفس رابط السيرفر.'
  );
});

bot.on('polling_error', (err) => {
  console.error('Polling error:', err.message);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on port ${PORT}`);
});
