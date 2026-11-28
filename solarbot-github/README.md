# SolarBot: subteam tagging for UBC Solar

Type `@BUS` in any channel the bot is in, and SolarBot replies in a thread
@-mentioning everyone on the BUS subteam. Works for every subteam in the roster:
AER, BMS, BTM, BUS, EMD, Exec, PAS, STC, STG, VDX. Multiple tags in one message
work too (`@BUS and @AER` pings both, deduplicated). The person who typed the tag
is not pinged.

## Hubot path (the one we are using)

SolarBot already exists as a running Hubot, and it may do other important things,
so do not replace it. The tagging is a script added on top of it.

- `hubot/tag-subteams.js`: the Hubot script. Listens for plaintext `@TAG`
  mentions, replies in a thread with the subteam's @-mentions.
- `hubot/subteams.json`: the roster mapping (subteam to Slack user IDs), same
  content as the top-level `subteams.json`.

Install: copy both files into the Hubot project's `scripts/` directory and restart
Hubot. No new dependencies, no new tokens, no config changes. The script uses the
adapter's built-in Slack Web API client (`robot.adapter.client.web`) to post the
threaded reply, with a plain `res.reply()` fallback if that client is unavailable.

How the reply threads: `hubot-slack`'s `res.reply()` only threads when the incoming
message is already in a thread. For a top-level `@BUS`, the script posts explicitly
with `thread_ts` set to the original message, so the mentions land in a thread under
it instead of spamming the channel.

Verified Nov 20, 2026 against the installed `hubot-slack` 4.5.5 adapter source:
`robot.adapter.client.web` exists, `res.message.id` is the message timestamp, and
`res.message.thread_ts` is set when the message is already in a thread. Tag logic
tested with a mock robot: @BUS gives 7 mentions (sender excluded), @BUS plus @AER
gives 17, @Exec gives 4, real user mentions and bot messages are ignored, and
threaded and top-level replies target the right thread.

## Bolt path (fresh-build alternative, not in use)

The top-level `app.js` is the same tagging bot built on Bolt for JS with Socket
Mode, for if SolarBot is ever rebuilt from scratch. The official `hubot-slack`
adapter was archived by Slack on May 27, 2025 and is read-only; Slack recommends
Bolt for new bots. Socket Mode means the app connects out to Slack over a
websocket, so it needs no public URL and can run on a laptop or any small server.
Not used right now because SolarBot already exists as Hubot.

## Files

- `app.js`: the bot. Listens for plaintext `@TAG` mentions, replies in-thread.
- `subteams.json`: subteam to Slack user ID mapping, generated from the filled
  roster and the Slack member CSV on Nov 20, 2026. 84 subteam assignments mapped.
- `generate_subteams.py`: regenerates `subteams.json` when the roster changes.
- `package.json`, `.env.example`: install and token setup.

## Setup (one time, needs a Slack workspace admin or app manager)

1. Create a Slack app at https://api.slack.com/apps, from scratch, name it SolarBot.
2. Enable Socket Mode: Settings > Socket Mode > on. Create an app-level token with
   the `connections:write` scope. Copy it, it starts with `xapp-`.
3. Go to OAuth & Permissions. Add these bot token scopes:
   `app_mentions:read`, `channels:history`, `groups:history`, `chat:write`.
   (History scopes let the bot see messages with tags; `chat:write` lets it reply.)
4. Install the app to the workspace. Copy the Bot User OAuth Token, it starts
   with `xoxb-`.
5. Invite the bot to the channels where tagging should work: `/invite @SolarBot`.

## Run

```sh
npm install
cp .env.example .env
# fill in SLACK_BOT_TOKEN (xoxb-...) and SLACK_APP_TOKEN (xapp-...) in .env
npm start
```

You should see `SolarBot is running. Listening for tags: AER, BMS, BTM, ...`.
Test it in a channel with the bot: type `@BUS test`. The bot replies in a thread
with the 8 BUS members @-mentioned.

## Updating the roster

When members join, leave, or change subteams, update the filled roster
(`Slackbot_Roster_Database_FILLED.xlsx`, OFFICIAL SUBTEAM column), then run:

```sh
python3 generate_subteams.py
```

and restart the bot. The script re-matches roster emails to Slack user IDs and
rewrites `subteams.json`.

## Known gaps (Nov 20, 2026)

9 roster members have a subteam but no matching Slack user, so the bot cannot
@ them yet. Their roster email is not in the Slack member CSV, or the roster has
no email for them:

- Joshua Chung (BTM), Michael Lin (BMS, no email in roster), Pierina Reyes (VDX),
  Hugo Sellmer (AER), Museok Seo (PAS), Benjamin Sheng (AER), Katrina Warren (AER),
  AJ Wong (VDX), Nick Wood (AER).

Christopher Kalitin has no subteam in the roster, so he is in no tag group. Fix by
adding the missing emails to the Slack workspace or the roster, then re-run the
generator. Aarjav Jain is in both BUS and Exec, so he gets pinged by either tag.

## Notes

- Tags are matched case-insensitively (`@bus` works), but only as plaintext. Real
  user mentions arrive as `<@U...>` and are ignored.
- The bot never sends email or messages on its own. It only replies when a message
  contains a known subteam tag.
- Keep `.env` private. Never commit tokens.
