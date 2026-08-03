const db = require('./database');
const { assignMilestoneRole, getMilestoneForStreak } = require('./roleManager');

const STREAK_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Get today's date string YYYY-MM-DD in UTC.
 */
function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Strip any existing streak suffix from a display name.
 * Handles: "Name | 🔥 5" → "Name"
 */
function stripStreakSuffix(name) {
  return name.replace(/\s*\|\s*🔥\s*\d+$/, '').trim();
}

/**
 * Build the new nickname with streak.
 */
function buildNickname(baseName, streakCount) {
  const stripped = stripStreakSuffix(baseName);
  return `${stripped} | 🔥 ${streakCount}`;
}

/**
 * Try to set the member's nickname. Silently skip if no permission.
 */
async function setNickname(member, nickname) {
  try {
    // Bot cannot change nickname of guild owner
    if (member.id === member.guild.ownerId) return;
    await member.setNickname(nickname, 'Streak Bot update');
  } catch (err) {
    console.error(`Cannot set nickname for ${member.user.tag}: ${err.message}`);
  }
}

/**
 * Reset nickname back to base username (remove streak suffix).
 */
async function clearNickname(member, baseUsername) {
  try {
    if (member.id === member.guild.ownerId) return;
    await member.setNickname(baseUsername || null, 'Streak Bot reset');
  } catch (err) {
    console.error(`Cannot clear nickname for ${member.user.tag}: ${err.message}`);
  }
}

/**
 * Main handler — called on every message in any guild channel.
 */
async function handleMessage(message) {
  if (message.author.bot) return;
  if (!message.guild) return;

  const userId  = message.author.id;
  const guildId = message.guild.id;
  const member  = message.member || await message.guild.members.fetch(userId).catch(() => null);
  if (!member) return;

  // ── Command detection ───────────────────────────────────────────────────────
  const content = message.content.trim();

  if (content === 'الغاء الستريك') {
    await handleDisableStreak(message, member, userId, guildId);
    return;
  }
  if (content === 'تفعيل الستريك') {
    await handleEnableStreak(message, member, userId, guildId);
    return;
  }

  // ── Streak update ───────────────────────────────────────────────────────────
  let record = db.getUser(userId, guildId);

  // New user — never tracked before
  if (!record) {
    const baseUsername = stripStreakSuffix(member.displayName);
    db.upsertUser({
      userId, guildId,
      baseUsername,
      streakCount: 1,
      lastActivity: Date.now(),
      lastStreakDay: todayStr(),
      streakEnabled: 1,
      reminderSent: 0,
    });
    await setNickname(member, buildNickname(baseUsername, 1));
    await assignMilestoneRole(member, 1);
    await sendStreakStartDM(message.author, 1);
    return;
  }

  // Streak is disabled for this user
  if (!record.streakEnabled) return;

  const now     = Date.now();
  const today   = todayStr();
  const elapsed = now - record.lastActivity;

  // ── Streak expired ──────────────────────────────────────────────────────────
  if (record.lastActivity > 0 && elapsed > STREAK_EXPIRY_MS) {
    // Start fresh at 1
    const baseUsername = stripStreakSuffix(member.displayName);
    db.upsertUser({
      userId, guildId,
      baseUsername,
      streakCount: 1,
      lastActivity: now,
      lastStreakDay: today,
      streakEnabled: 1,
      reminderSent: 0,
    });
    await setNickname(member, buildNickname(baseUsername, 1));
    await assignMilestoneRole(member, 1);
    await sendStreakResetDM(message.author, record.streakCount);
    return;
  }

  // ── Same day — just refresh lastActivity (extend window, no increment) ──────
  if (record.lastStreakDay === today) {
    db.upsertUser({ userId, guildId, lastActivity: now, reminderSent: 0 });
    return;
  }

  // ── New day — increment streak ──────────────────────────────────────────────
  const newStreak = record.streakCount + 1;
  const baseUsername = record.baseUsername || stripStreakSuffix(member.displayName);

  const prevMilestone = getMilestoneForStreak(record.streakCount);
  const newMilestone  = getMilestoneForStreak(newStreak);
  const milestoneUp   = newMilestone && newMilestone !== prevMilestone;

  db.upsertUser({
    userId, guildId,
    baseUsername,
    streakCount: newStreak,
    lastActivity: now,
    lastStreakDay: today,
    streakEnabled: 1,
    reminderSent: 0,
  });

  await setNickname(member, buildNickname(baseUsername, newStreak));
  await assignMilestoneRole(member, newStreak);

  if (milestoneUp) {
    await sendMilestoneDM(message.author, newStreak, newMilestone.name, newMilestone.color);
  }
}

// ── DM helpers ──────────────────────────────────────────────────────────────

async function sendStreakStartDM(user, count) {
  try {
    await user.send({
      embeds: [{
        color: 0xFF8C00,
        title: '🔥 بدأ الستريك!',
        description: [
          `أهلاً **${user.username}**! 🎉`,
          '',
          `لقد بدأت ستريكك اليومي وأصبح اسمك يحمل **🔥 ${count}**`,
          '',
          '**كيف يعمل الستريك؟**',
          '• أرسل رسالة واحدة على الأقل كل 24 ساعة للحفاظ على الستريك',
          '• كل 10 أيام متتالية تحصل على لون جديد لاسمك 🎨',
          '• ستذكّرك برسالة قبل ساعة من انتهاء الستريك',
          '',
          '**الأوامر:**',
          '`الغاء الستريك` — لإيقاف تتبع الستريك',
          '`تفعيل الستريك` — لإعادة تفعيله',
          '',
          'حظاً موفقاً! 💪',
        ].join('\n'),
        footer: { text: 'Streak Bot' },
        timestamp: new Date().toISOString(),
      }],
    });
  } catch (_) {}
}

async function sendStreakResetDM(user, oldStreak) {
  try {
    await user.send({
      embeds: [{
        color: 0xE74C3C,
        title: '💔 انتهى الستريك!',
        description: [
          `يا **${user.username}**، انقطع ستريكك بعد **${oldStreak} يوم**! 😢`,
          '',
          'لكن لا بأس! بدأنا من جديد بـ 🔥 1',
          'واصل الإرسال يومياً للحفاظ على ستريكك.',
        ].join('\n'),
        footer: { text: 'Streak Bot' },
        timestamp: new Date().toISOString(),
      }],
    });
  } catch (_) {}
}

async function sendReminderDM(user, streakCount) {
  try {
    await user.send({
      embeds: [{
        color: 0xFFD700,
        title: '⚠️ تذكير: ستريكك على وشك الانتهاء!',
        description: [
          `مرحباً **${user.username}**! ⏰`,
          '',
          `ستريكك الحالي **🔥 ${streakCount}** سينتهي خلال **ساعة واحدة**!`,
          '',
          'أرسل أي رسالة في أي روم الآن للحفاظ على ستريكك.',
          'لا تدع جهدك يضيع! 💪',
        ].join('\n'),
        footer: { text: 'Streak Bot' },
        timestamp: new Date().toISOString(),
      }],
    });
  } catch (_) {}
}

async function sendMilestoneDM(user, streakCount, roleName, color) {
  try {
    await user.send({
      embeds: [{
        color,
        title: '🏆 إنجاز جديد!',
        description: [
          `مبروك **${user.username}**! 🎊`,
          '',
          `وصلت إلى **🔥 ${streakCount} يوم** متتالي!`,
          `حصلت على لقب جديد: **${roleName}** ✨`,
          '',
          'استمر في المسيرة! 🚀',
        ].join('\n'),
        footer: { text: 'Streak Bot' },
        timestamp: new Date().toISOString(),
      }],
    });
  } catch (_) {}
}

// ── Command handlers ─────────────────────────────────────────────────────────

async function handleDisableStreak(message, member, userId, guildId) {
  const record = db.getUser(userId, guildId);
  if (record && !record.streakEnabled) {
    await message.reply('الستريك معطّل بالفعل. اكتب `تفعيل الستريك` لإعادة تفعيله.');
    return;
  }
  db.setStreakEnabled(userId, guildId, false);
  if (record) await clearNickname(member, record.baseUsername);
  await message.reply('✅ تم إلغاء الستريك. اكتب `تفعيل الستريك` متى شئت لإعادته.');
}

async function handleEnableStreak(message, member, userId, guildId) {
  const record = db.getUser(userId, guildId);
  if (record && record.streakEnabled) {
    await message.reply('الستريك مفعّل بالفعل!');
    return;
  }
  db.setStreakEnabled(userId, guildId, true);
  const baseUsername = record?.baseUsername || stripStreakSuffix(member.displayName);
  const streakCount = record?.streakCount || 0;
  if (streakCount > 0) {
    await setNickname(member, buildNickname(baseUsername, streakCount));
  }
  await message.reply('✅ تم تفعيل الستريك! سيتم تتبع نشاطك من الآن.');
}

module.exports = {
  handleMessage,
  sendReminderDM,
  STREAK_EXPIRY_MS,
};
