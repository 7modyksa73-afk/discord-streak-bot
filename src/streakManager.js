const db = require('./database');
const { assignMilestoneRole, getMilestoneForStreak } = require('./roleManager');

const STREAK_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

function stripStreakSuffix(name) {
  return name.replace(/\s*\|\s*🔥\s*\d+$/, '').trim();
}

function buildNickname(baseName, streakCount) {
  return `${stripStreakSuffix(baseName)} | 🔥 ${streakCount}`;
}

async function setNickname(member, nickname) {
  try {
    if (member.id === member.guild.ownerId) return;
    await member.setNickname(nickname, 'Streak Bot update');
  } catch (err) {
    console.error(`Cannot set nickname for ${member.user.tag}: ${err.message}`);
  }
}

async function clearNickname(member, baseUsername) {
  try {
    if (member.id === member.guild.ownerId) return;
    await member.setNickname(baseUsername || null, 'Streak Bot reset');
  } catch (err) {
    console.error(`Cannot clear nickname for ${member.user.tag}: ${err.message}`);
  }
}

async function handleMessage(message) {
  if (message.author.bot) return;
  if (!message.guild) return;

  const userId  = message.author.id;
  const guildId = message.guild.id;
  const member  = message.member || await message.guild.members.fetch(userId).catch(() => null);
  if (!member) return;

  let record = await db.getUser(userId, guildId);
  const now   = Date.now();
  const today = todayStr();

  // ── New user ──────────────────────────────────────────────────────────────
  if (!record) {
    const baseUsername = stripStreakSuffix(member.displayName);
    await db.upsertUser({
      userId, guildId, baseUsername,
      streakCount: 1, lastActivity: now,
      lastStreakDay: today, streakEnabled: true, reminderSent: false,
    });
    await setNickname(member, buildNickname(baseUsername, 1));
    await assignMilestoneRole(member, 1);
    await sendStreakStartDM(message.author, baseUsername, 1);
    return;
  }

  if (!record.streakEnabled) return;

  const elapsed = now - record.lastActivity;

  // ── Streak expired ────────────────────────────────────────────────────────
  if (record.lastActivity > 0 && elapsed > STREAK_EXPIRY_MS) {
    const baseUsername = stripStreakSuffix(member.displayName);
    await db.upsertUser({
      userId, guildId, baseUsername,
      streakCount: 1, lastActivity: now,
      lastStreakDay: today, streakEnabled: true, reminderSent: false,
    });
    await setNickname(member, buildNickname(baseUsername, 1));
    await assignMilestoneRole(member, 1);
    await sendStreakResetDM(message.author, record.streakCount);
    return;
  }

  // ── Same day — extend window only ─────────────────────────────────────────
  if (record.lastStreakDay === today) {
    await db.upsertUser({ userId, guildId, lastActivity: now, reminderSent: false });
    return;
  }

  // ── New day — increment ───────────────────────────────────────────────────
  const newStreak    = record.streakCount + 1;
  const baseUsername = record.baseUsername || stripStreakSuffix(member.displayName);
  const prevMilestone = getMilestoneForStreak(record.streakCount);
  const newMilestone  = getMilestoneForStreak(newStreak);
  const milestoneUp   = newMilestone && newMilestone !== prevMilestone;

  await db.upsertUser({
    userId, guildId, baseUsername,
    streakCount: newStreak, lastActivity: now,
    lastStreakDay: today, streakEnabled: true, reminderSent: false,
  });

  await setNickname(member, buildNickname(baseUsername, newStreak));
  await assignMilestoneRole(member, newStreak);

  if (milestoneUp) {
    await sendMilestoneDM(message.author, newStreak, newMilestone.name, newMilestone.color);
  }
}

// ── DM helpers ────────────────────────────────────────────────────────────

async function sendStreakStartDM(user, displayName, count) {
  try {
    await user.send({ embeds: [{
      color: 0xFF8C00,
      description: [
        `أهلاً **${displayName}**!`,
        '',
        'لقد بدأت ستريكك اليومي.',
        '',
        '**كيف يعمل الستريك؟**',
        '• أرسل رسالة واحدة على الأقل كل 24 ساعة للحفاظ على الستريك',
        '• كل 10 أيام متتالية تحصل على لون جديد لاسمك 🎨',
        '• ستذكّرك برسالة قبل ساعة من انتهاء الستريك',
        '',
        '**الأوامر:**',
        '`الغاء الستريك` — لإيقاف تتبع الستريك',
        '`تفعيل الستريك` — لإعادة تفعيله',
      ].join('\n'),
      footer: { text: 'Streak Bot' }, timestamp: new Date().toISOString(),
    }] });
  } catch (_) {}
}

async function sendStreakResetDM(user, oldStreak) {
  try {
    await user.send({ embeds: [{
      color: 0xE74C3C, title: '💔 انتهى الستريك!',
      description: [
        `يا **${user.username}**، انقطع ستريكك بعد **${oldStreak} يوم**! 😢`,
        '', 'لكن لا بأس! بدأنا من جديد بـ 🔥 1',
        'واصل الإرسال يومياً للحفاظ على ستريكك.',
      ].join('\n'),
      footer: { text: 'Streak Bot' }, timestamp: new Date().toISOString(),
    }] });
  } catch (_) {}
}

async function sendReminderDM(user, streakCount) {
  try {
    await user.send({ embeds: [{
      color: 0xFFD700, title: '⚠️ تذكير: ستريكك على وشك الانتهاء!',
      description: [
        `مرحباً **${user.username}**! ⏰`,
        '', `ستريكك الحالي **🔥 ${streakCount}** سينتهي خلال **ساعة واحدة**!`,
        '', 'أرسل أي رسالة في أي روم الآن للحفاظ على ستريكك.',
        'لا تدع جهدك يضيع! 💪',
      ].join('\n'),
      footer: { text: 'Streak Bot' }, timestamp: new Date().toISOString(),
    }] });
  } catch (_) {}
}

async function sendMilestoneDM(user, streakCount, roleName, color) {
  try {
    await user.send({ embeds: [{
      color, title: '🏆 إنجاز جديد!',
      description: [
        `مبروك **${user.username}**! 🎊`,
        '', `وصلت إلى **🔥 ${streakCount} يوم** متتالي!`,
        `حصلت على لقب جديد: **${roleName}** ✨`,
        '', 'استمر في المسيرة! 🚀',
      ].join('\n'),
      footer: { text: 'Streak Bot' }, timestamp: new Date().toISOString(),
    }] });
  } catch (_) {}
}

// ── Command handlers ──────────────────────────────────────────────────────

async function handleDisableStreak(message, member, userId, guildId) {
  const record = await db.getUser(userId, guildId);
  if (record && !record.streakEnabled) {
    await message.reply('الستريك معطّل بالفعل. اكتب `تفعيل الستريك` لإعادة تفعيله.');
    return;
  }
  await db.setStreakEnabled(userId, guildId, false);
  if (record) await clearNickname(member, record.baseUsername);
  await message.reply('✅ تم إلغاء الستريك. اكتب `تفعيل الستريك` متى شئت لإعادته.');
}

async function handleEnableStreak(message, member, userId, guildId) {
  const record = await db.getUser(userId, guildId);
  if (record && record.streakEnabled) {
    await message.reply('الستريك مفعّل بالفعل!');
    return;
  }
  await db.setStreakEnabled(userId, guildId, true);
  const baseUsername = record?.baseUsername || stripStreakSuffix(member.displayName);
  const streakCount  = record?.streakCount  || 0;
  if (streakCount > 0) {
    await setNickname(member, buildNickname(baseUsername, streakCount));
  }
  await message.reply('✅ تم تفعيل الستريك! سيتم تتبع نشاطك من الآن.');
}

// ── DM command handler ────────────────────────────────────────────────────
// Handles الغاء الستريك / تفعيل الستريك sent directly to the bot's DMs

async function handleDMMessage(message, client) {
  if (message.author.bot) return;

  const content  = message.content.trim();
  const isDisable = content === 'الغاء الستريك';
  const isEnable  = content === 'تفعيل الستريك';
  if (!isDisable && !isEnable) return;

  const userId = message.author.id;

  // ── جمع كل السيرفرات المشتركة مع المستخدم ──────────────────────────────
  const mutualGuilds = [];
  for (const guild of client.guilds.cache.values()) {
    const member = await guild.members.fetch(userId).catch(() => null);
    if (member) mutualGuilds.push({ guild, member });
  }

  if (mutualGuilds.length === 0) {
    await message.reply({ embeds: [{
      color: 0xE67E22,
      description: '⚠️ لست في أي سيرفر مشترك مع البوت.',
      footer: { text: 'Streak Bot' }, timestamp: new Date().toISOString(),
    }] });
    return;
  }

  // ── تحميل سجلات المستخدم من MongoDB ────────────────────────────────────
  const records = await Promise.all(
    mutualGuilds.map(({ guild }) => db.getUser(userId, guild.id))
  );

  // ── إلغاء الستريك ─────────────────────────────────────────────────────
  if (isDisable) {
    // هل الستريك مُلغى بالفعل في كل السيرفرات؟
    const alreadyAllDisabled = records.every(r => !r || !r.streakEnabled);
    if (alreadyAllDisabled) {
      await message.reply({ embeds: [{
        color: 0x95A5A6,
        title: '🚫 تم الغاء الستريك بالفعل!',
        description: [
          'الستريك الخاص بك مُعطَّل مسبقاً.',
          '',
          'لإعادة تفعيله أرسل:',
          '`تفعيل الستريك`',
        ].join('\n'),
        footer: { text: 'Streak Bot' }, timestamp: new Date().toISOString(),
      }] });
      return;
    }

    // تطبيق الإلغاء على السيرفرات التي لا تزال مفعّلة
    for (let i = 0; i < mutualGuilds.length; i++) {
      const record = records[i];
      if (!record || !record.streakEnabled) continue;
      const { guild, member } = mutualGuilds[i];
      await db.setStreakEnabled(userId, guild.id, false);
      await clearNickname(member, record.baseUsername);
    }

    await message.reply({ embeds: [{
      color: 0xE74C3C,
      title: '🚫 تم إلغاء الستريك',
      description: [
        'تم إيقاف تتبع الستريك الخاص بك.',
        '',
        'لإعادة تفعيله في أي وقت أرسل:',
        '`تفعيل الستريك`',
      ].join('\n'),
      footer: { text: 'Streak Bot' }, timestamp: new Date().toISOString(),
    }] });
    return;
  }

  // ── تفعيل الستريك ─────────────────────────────────────────────────────
  if (isEnable) {
    // هل الستريك مفعّل بالفعل في كل السيرفرات؟
    const alreadyAllEnabled = records.every(r => !r || r.streakEnabled);
    if (alreadyAllEnabled) {
      await message.reply({ embeds: [{
        color: 0x95A5A6,
        title: '✅ الستريك مفعّل بالفعل!',
        description: [
          'الستريك الخاص بك مفعّل مسبقاً.',
          '',
          'أرسل أي رسالة في السيرفر لتواصل ستريكك.',
          '',
          'لإلغائه أرسل:',
          '`الغاء الستريك`',
        ].join('\n'),
        footer: { text: 'Streak Bot' }, timestamp: new Date().toISOString(),
      }] });
      return;
    }

    // تطبيق التفعيل على السيرفرات المُعطَّلة
    for (let i = 0; i < mutualGuilds.length; i++) {
      const record = records[i];
      if (!record || record.streakEnabled) continue;
      const { guild, member } = mutualGuilds[i];
      await db.setStreakEnabled(userId, guild.id, true);
      if (record.streakCount > 0) {
        const base = record.baseUsername || stripStreakSuffix(member.displayName);
        await setNickname(member, buildNickname(base, record.streakCount));
      }
    }

    await message.reply({ embeds: [{
      color: 0x2ECC71,
      title: '✅ تم تفعيل الستريك',
      description: [
        'تم تفعيل تتبع الستريك الخاص بك من جديد! 🔥',
        '',
        'أرسل أي رسالة في السيرفر لتبدأ أو تواصل ستريكك.',
        '',
        'لإلغائه أرسل:',
        '`الغاء الستريك`',
      ].join('\n'),
      footer: { text: 'Streak Bot' }, timestamp: new Date().toISOString(),
    }] });
  }
}

module.exports = { handleMessage, handleDMMessage, sendReminderDM, STREAK_EXPIRY_MS };
