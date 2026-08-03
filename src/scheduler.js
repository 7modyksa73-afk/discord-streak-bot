const db = require('./database');
const { sendReminderDM, STREAK_EXPIRY_MS } = require('./streakManager');

const REMINDER_THRESHOLD_MS = 23 * 60 * 60 * 1000; // 23h → remind 1h before expiry

/**
 * Start the scheduler — runs every minute to:
 *  1. Send reminder DMs 1 hour before streak expiry
 *  2. Reset expired streaks and update nicknames
 */
function startScheduler(client) {
  setInterval(() => tick(client), 60 * 1000);
  console.log('Scheduler started — checking streaks every 60 seconds.');
}

async function tick(client) {
  const users = db.getAllActiveUsers();
  const now = Date.now();

  for (const record of users) {
    if (!record.lastActivity) continue;
    const elapsed = now - record.lastActivity;

    // ── Streak expired ──────────────────────────────────────────────────────
    if (elapsed > STREAK_EXPIRY_MS) {
      db.resetStreak(record.userId, record.guildId);

      // Try to reset nickname
      try {
        const guild  = await client.guilds.fetch(record.guildId);
        const member = await guild.members.fetch(record.userId);
        if (member && member.id !== guild.ownerId) {
          await member.setNickname(record.baseUsername || null, 'Streak Bot — streak expired');
        }
        // Remove milestone roles
        const { MILESTONE_ROLES } = require('./roleManager');
        const milestoneNames = MILESTONE_ROLES.map(m => m.name);
        for (const role of member.roles.cache.values()) {
          if (milestoneNames.includes(role.name)) {
            await member.roles.remove(role).catch(() => {});
          }
        }
      } catch (_) {}

      // Notify user via DM
      try {
        const user = await client.users.fetch(record.userId);
        await user.send({
          embeds: [{
            color: 0xE74C3C,
            title: '💔 انتهى ستريكك!',
            description: [
              `يا **${user.username}**، انقطع ستريكك بعد **${record.streakCount} يوم** متتالي! 😢`,
              '',
              'إذا أردت البدء من جديد، أرسل أي رسالة في أي روم.',
              'اكتب `تفعيل الستريك` إذا كنت قد ألغيته مسبقاً.',
            ].join('\n'),
            footer: { text: 'Streak Bot' },
            timestamp: new Date().toISOString(),
          }],
        });
      } catch (_) {}

      continue;
    }

    // ── Reminder — 1 hour before expiry ────────────────────────────────────
    if (elapsed >= REMINDER_THRESHOLD_MS && !record.reminderSent) {
      db.setReminderSent(record.userId, record.guildId, true);
      try {
        const user = await client.users.fetch(record.userId);
        await sendReminderDM(user, record.streakCount);
      } catch (_) {}
    }
  }
}

module.exports = { startScheduler };
