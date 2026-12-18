const express = require('express');
const app = express();

const PORT = process.env.PORT || 3000;

// تخزين حالة البث وآخر إطار لكل جهاز
const streams = new Map();

// استقبال الصور الخام (image/jpeg) حتى 5 ميجابايت
app.use('/upload', express.raw({ type: '*/*', limit: '5mb' }));
app.use(express.json());

// تفعيل أو إيقاف البث بعد موافقة البوت أو أمر الإيقاف
app.post('/status', (req, res) => {
  const { id, active } = req.body || {};
  if (!id) {
    return res.status(400).json({ ok: false, error: 'missing id' });
  }

  const deviceId = String(id).trim();
  const isActive = Boolean(active);
  const current = streams.get(deviceId) || { active: false, frame: null, updatedAt: 0 };

  current.active = isActive;
  if (!isActive) {
    current.frame = null;
  }
  current.updatedAt = Date.now();
  streams.set(deviceId, current);

  return res.json({ ok: true, id: deviceId, active: current.active });
});

// رفع إطار جديد من الموبايل
app.post('/upload', (req, res) => {
  const id = String(req.query.id || '').trim();
  if (!id) {
    return res.status(400).json({ ok: false, error: 'missing id' });
  }

  const current = streams.get(id) || { active: false, frame: null, updatedAt: 0 };
  if (!current.active) {
    return res.status(403).json({ ok: false, error: 'stream not approved/active' });
  }

  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ ok: false, error: 'empty frame' });
  }

  current.frame = req.body;
  current.updatedAt = Date.now();
  streams.set(id, current);

  return res.json({ ok: true });
});

// جلب أحدث إطار للجهاز
app.get('/frame', (req, res) => {
  const id = String(req.query.id || '').trim();
  const entry = streams.get(id);

  if (!entry || !entry.active || !entry.frame) {
    return res.status(204).send();
  }

  res.setHeader('Content-Type', 'image/jpeg');
  res.setHeader('Cache-Control', 'no-store');
  return res.send(entry.frame);
});

// صفحة الويب للمشاهدة المباشرة عند فتح الرابط
app.get('/watch', (req, res) => {
  const id = String(req.query.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>بث الكاميرا - ${id}</title>
  <style>
    body {
      margin: 0;
      background: #111;
      color: #fff;
      font-family: sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      gap: 12px;
    }
    img {
      max-width: 95vw;
      max-height: 75vh;
      border-radius: 10px;
      background: #222;
      border: 1px solid #333;
    }
    .status {
      font-size: 14px;
      color: #bbb;
    }
  </style>
</head>
<body>
  <h3>الجهاز: ${id || 'غير محدد'}</h3>
  <img id="camView" alt="بث الكاميرا" />
  <div id="statusText" class="status">في انتظار بدء البث...</div>

  <script>
    const deviceId = "${id}";
    const imgEl = document.getElementById("camView");
    const statusEl = document.getElementById("statusText");
    let currentObjectUrl = null;

    async function refreshFrame() {
      if (!deviceId) {
        statusEl.textContent = "أضف ?id=رقم_الجهاز في الرابط";
        return;
      }
      try {
        const resp = await fetch("/frame?id=" + encodeURIComponent(deviceId) + "&t=" + Date.now(), {
          cache: "no-store"
        });
        if (resp.status === 200) {
          const blob = await resp.blob();
          const nextUrl = URL.createObjectURL(blob);
          imgEl.src = nextUrl;
          if (currentObjectUrl) {
            URL.revokeObjectURL(currentObjectUrl);
          }
          currentObjectUrl = nextUrl;
          statusEl.textContent = "البث نشط";
        } else {
          if (currentObjectUrl) {
            URL.revokeObjectURL(currentObjectUrl);
            currentObjectUrl = null;
          }
          imgEl.removeAttribute("src");
          statusEl.textContent = "البث متوقف أو في انتظار الإطارات";
        }
      } catch (e) {
        statusEl.textContent = "تعذر الاتصال بالسيرفر";
      }
    }

    setInterval(refreshFrame, 400);
    refreshFrame();
  </script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log("Server running on port " + PORT);
});
