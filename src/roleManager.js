// Milestone roles: every 10 streaks a new color role is assigned
const MILESTONE_ROLES = [
  { milestone: 10,  name: '🔥 Streak 10',  color: 0xFF8C00 }, // Dark Orange
  { milestone: 20,  name: '🌟 Streak 20',  color: 0xFFD700 }, // Gold
  { milestone: 30,  name: '💜 Streak 30',  color: 0x9B59B6 }, // Purple
  { milestone: 40,  name: '💙 Streak 40',  color: 0x3498DB }, // Blue
  { milestone: 50,  name: '💚 Streak 50',  color: 0x2ECC71 }, // Green
  { milestone: 60,  name: '❤️ Streak 60',  color: 0xE74C3C }, // Red
  { milestone: 70,  name: '🩷 Streak 70',  color: 0xFF69B4 }, // Hot Pink
  { milestone: 80,  name: '🩵 Streak 80',  color: 0x00CED1 }, // Dark Turquoise
  { milestone: 90,  name: '🌙 Streak 90',  color: 0x7B68EE }, // Medium Slate Blue
  { milestone: 100, name: '👑 Streak 100', color: 0xF1C40F }, // Yellow (Crown)
];

/**
 * Returns the correct milestone config for the given streak count.
 * E.g. streak=25 → milestone 20 role
 */
function getMilestoneForStreak(streakCount) {
  let current = null;
  for (const m of MILESTONE_ROLES) {
    if (streakCount >= m.milestone) current = m;
    else break;
  }
  return current;
}

/**
 * Ensures all milestone roles exist in the guild.
 * Creates them if missing. Returns a map of milestoneName → Role.
 */
async function ensureMilestoneRoles(guild) {
  const roleMap = {};
  for (const m of MILESTONE_ROLES) {
    let role = guild.roles.cache.find(r => r.name === m.name);
    if (!role) {
      try {
        role = await guild.roles.create({
          name: m.name,
          color: m.color,
          reason: 'Streak Bot — milestone role auto-created',
          hoist: false,
          mentionable: false,
        });
        console.log(`Created role: ${m.name}`);
      } catch (err) {
        console.error(`Failed to create role ${m.name}:`, err.message);
        continue;
      }
    }
    roleMap[m.name] = role;
  }
  return roleMap;
}

/**
 * Assign the correct milestone role to a member, removing all other milestone roles.
 */
async function assignMilestoneRole(member, streakCount) {
  try {
    const guild = member.guild;
    await guild.roles.fetch(); // refresh cache

    const targetMilestone = getMilestoneForStreak(streakCount);

    // Collect all milestone role IDs in the guild
    const allMilestoneRoles = MILESTONE_ROLES
      .map(m => guild.roles.cache.find(r => r.name === m.name))
      .filter(Boolean);

    // Remove all milestone roles the member currently has
    const toRemove = allMilestoneRoles.filter(r => member.roles.cache.has(r.id));
    for (const role of toRemove) {
      await member.roles.remove(role).catch(() => {});
    }

    if (!targetMilestone) return; // streak below 10, no role needed

    // Find or create the target role
    let targetRole = guild.roles.cache.find(r => r.name === targetMilestone.name);
    if (!targetRole) {
      targetRole = await guild.roles.create({
        name: targetMilestone.name,
        color: targetMilestone.color,
        reason: 'Streak Bot — milestone role auto-created',
        hoist: false,
        mentionable: false,
      });
    }

    await member.roles.add(targetRole);
  } catch (err) {
    console.error(`Failed to assign milestone role for ${member.user.tag}:`, err.message);
  }
}

module.exports = { MILESTONE_ROLES, getMilestoneForStreak, ensureMilestoneRoles, assignMilestoneRole };
