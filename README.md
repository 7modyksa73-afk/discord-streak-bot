# 🔥 Discord Streak Bot

بوت ديسكورد لتتبع الستريك اليومي للأعضاء مع تغيير الأسماء والرتب الملونة.

---

## ✨ المميزات

- 🔥 تتبع الستريك اليومي لكل عضو
- 📛 تغيير اسم العضو تلقائياً: `اسم | 🔥 5`
- 📩 رسائل DM عند بدء الستريك وعند الوصول لمراحل جديدة
- ⏰ تذكير عبر DM قبل ساعة من انتهاء الستريك
- 🎨 رتب ملونة عند كل 10 أيام متتالية
- أوامر بالعربي: `الغاء الستريك` و `تفعيل الستريك`

---

## 🎨 رتب الألوان

| المرحلة | الرتبة | اللون |
|---------|--------|-------|
| 10 أيام | 🔥 Streak 10 | برتقالي |
| 20 يوم | 🌟 Streak 20 | ذهبي |
| 30 يوم | 💜 Streak 30 | بنفسجي |
| 40 يوم | 💙 Streak 40 | أزرق |
| 50 يوم | 💚 Streak 50 | أخضر |
| 60 يوم | ❤️ Streak 60 | أحمر |
| 70 يوم | 🩷 Streak 70 | وردي |
| 80 يوم | 🩵 Streak 80 | فيروزي |
| 90 يوم | 🌙 Streak 90 | نيلي |
| 100 يوم | 👑 Streak 100 | أصفر ذهبي |

---

## 🚀 التشغيل

### 1. المتطلبات
- Node.js 18+
- بوت ديسكورد من [Discord Developer Portal](https://discord.com/developers/applications)

### 2. صلاحيات البوت المطلوبة
في Developer Portal → Bot، فعّل:
- `PRESENCE INTENT` ✅
- `SERVER MEMBERS INTENT` ✅
- `MESSAGE CONTENT INTENT` ✅

### 3. صلاحيات دعوة البوت
عند إنشاء رابط الدعوة (OAuth2 → URL Generator):
- **Scopes:** `bot`
- **Bot Permissions:**
  - `Manage Nicknames`
  - `Manage Roles`
  - `Send Messages`
  - `Read Messages / View Channels`
  - `Send Messages in Threads`

### 4. تثبيت وتشغيل

```bash
# نسخ المشروع
git clone https://github.com/YOUR_USERNAME/discord-streak-bot
cd discord-streak-bot

# تثبيت المكتبات
npm install

# إنشاء ملف البيئة
cp .env.example .env
# عدّل .env وأضف توكن البوت

# تشغيل البوت
npm start
```

### 5. محتوى ملف `.env`

```env
DISCORD_TOKEN=your_bot_token_here
```

---

## ⚙️ آلية عمل الستريك

| الحالة | الوصف |
|--------|-------|
| **بداية الستريك** | أول رسالة → الاسم يصبح `اسم \| 🔥 1` + DM ترحيبي |
| **تجديد الستريك** | رسالة في يوم جديد → العداد يزيد بـ 1 |
| **نفس اليوم** | رسائل إضافية نفس اليوم → لا تغيير في العداد، تمديد النافذة |
| **التذكير** | بعد 23 ساعة من آخر رسالة → DM تذكيري |
| **انتهاء الستريك** | بعد 24 ساعة بلا رسالة → الستريك يُصفَّر |

---

## 📂 هيكل المشروع

```
discord-streak-bot/
├── src/
│   ├── index.js          # نقطة البداية وإعداد الكلاينت
│   ├── database.js       # عمليات قاعدة البيانات (SQLite)
│   ├── streakManager.js  # منطق الستريك الأساسي
│   ├── roleManager.js    # إنشاء وتعيين الرتب الملونة
│   └── scheduler.js      # جدولة التذكيرات وانتهاء الستريك
├── data/                 # (يُنشأ تلقائياً) ملفات قاعدة البيانات
├── .env.example
├── package.json
└── README.md
```

---

## 🛠️ الاستضافة

يمكن استضافة البوت على أي خادم يدعم Node.js:
- [Railway](https://railway.app)
- [Render](https://render.com)
- [VPS](https://www.vultr.com) أو أي سيرفر شخصي

---

## 📜 الترخيص

MIT
