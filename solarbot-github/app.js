// SolarBot: subteam tagging bot for UBC Solar, built on Bolt for JS (Socket Mode).
// Listens for plaintext tags like @BUS and replies in-thread @-mentioning everyone
// on that subteam, using the roster mapping in subteams.json.
//
// Why Bolt, not Hubot: the official hubot-slack adapter was archived by Slack on
// May 27, 2025 and is read-only. Slack recommends Bolt for JS with Socket Mode
// for new bots. Socket Mode means the app connects out to Slack over a websocket,
// so it needs no public URL and can run on a laptop or any small server.

require('dotenv').config();
const { App } = require('@slack/bolt');
const fs = require('fs');
const path = require('path');

const mapping = JSON.parse(fs.readFileSync(path.join(__dirname, 'subteams.json'), 'utf8'));
const SUBTEAMS = mapping.subteams; // { BUS: [{ name, slack_id, username }], ... }
const KNOWN = new Set(Object.keys(SUBTEAMS));

const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  appToken: process.env.SLACK_APP_TOKEN,
  socketMode: true,
});

// Lookup by uppercased code, since roster codes are not all uppercase ('Exec').
const BY_UPPER = new Map(Object.keys(SUBTEAMS).map((k) => [k.toUpperCase(), k]));

// Find @TAG tokens in a message and return the matching subteam codes in roster casing.
// Real user mentions arrive as <@U...> and never match this pattern, so only
// plaintext tags like @BUS, @AER, @Exec are picked up.
function findTags(text) {
  const found = new Set();
  const re = /(?:^|[\s(])@([A-Za-z]+)\b/g;
  let m;
  while ((m = re.exec(text || '')) !== null) {
    const key = BY_UPPER.get(m[1].toUpperCase());
    if (key) found.add(key);
  }
  return [...found];
}

app.event('message', async ({ event, say, context }) => {
  const allowedSubtypes = [
    'thread_broadcast',
    'file_share',
    'message_changed',
  ];

  // Ignore unsupported message subtypes.
  if (event.subtype && !allowedSubtypes.includes(event.subtype)) return;

  const isEdit = event.subtype === 'message_changed';

  // Edited messages store their content in event.message.
  const message = isEdit ? event.message : event;

  // Ignore bot messages and our own messages.
  if (!message || !message.user || message.bot_id ||
      message.bot_profile || message.user === context.botUserId) return;

  if (typeof message.text !== 'string') return;

  let tags = findTags(message.text);

  // For edited messages, only ping newly added subteam tags.
  if (isEdit) {
    if (typeof event.previous_message?.text !== 'string') return;

    const previousTags = new Set(
      findTags(event.previous_message.text)
    );

    tags = tags.filter(tag => !previousTags.has(tag));
  }

  if (tags.length === 0) return;

  const ids = new Set();
  for (const tag of tags) {
    for (const member of SUBTEAMS[tag]) ids.add(member.slack_id);
  }
  ids.delete(message.user); // don't ping the person who called the tag
  if (ids.size === 0) return;

  const mentions = [...ids].map((id) => `<@${id}>`).join(' ');
  const label = tags.map((t) => `@${t}`).join(', ');
  await say({
    text: `${label}: ${mentions}`,
    thread_ts: message.thread_ts || message.ts,
  });
});

(async () => {
  if (require.main !== module) return; // imported by a test, do not connect
  await app.start();
  console.log(`SolarBot is running. Listening for tags: ${[...KNOWN].sort().join(', ')}`);
})();

module.exports = { app, findTags, SUBTEAMS };
