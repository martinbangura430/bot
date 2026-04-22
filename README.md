# Ropeybot

A node-based BC bot based on the old bot-api. Its functionality is divided up into
'games' and you configure the bot to run one of them via its config file.

Most code here is free to use (Apache licensed) but some is taken with
permission from the original bot hub (eg. kidnappers game, roleplay challenge).

We hope that this will be useful for people to make fun and interesting bots
for the club! You're also welcome to run the bots included yourself.

To make a new game, you can copy the 'petspa' game file and use that as a base, and add
your new file into bot.ts.

Usual club ettiquette applies, eg:

- Make sure people know your bot is a bot, not a real player
- Make sure people consent before your bot binds them / changes their clothing etc.
- Watch how many messages your bot sends. Even if it stays under the ratelimit, constantly
  sending messages will affect the server.
- Make bots fun / interesting / useful, rather than to just sit in rooms.

## Code layout

Anything in src/hub is from the original bot hub. This includes the 'kidnappers' game and the
roleplay challenge bot. These are copied in as they were, but with additions since.

Things in src/games use a newer, more event-based API. If you write new bots, they should
probably look like the ones in here.

Some things are unfinished and imperfect, but there should be enough here to make working and
fun bots! Improvements and fixes are always welcome.

## Running

The bot can either be run locally or via the Docker image.

### Running Locally

- Get an environment with NodeJS, pnpm (https://pnpm.io/installation) and git
- Check out the bot's code
  `git clone https://github.com/FriendsOfBC/ropeybot.git`
- Copy `config.sample.json` to `config.json` and customise it: you'll need to provide
  at least a username and password for an account that the bot can log in as. You can
  also choose what game the bot will run.
- Enter the directory and install the dependencies:
  `cd ropeybot`
  `pnpm install`
- Start the bot!
  `pnpm start`

### Running with Docker

- Install docker
- Create a config file as in the steps for running locally
- Run the bot, mapping in the config file you just made:
  `docker run --rm -it -v ${PWD}/config.json:/bot/cfg/config.json ghcr.io/FriendsOfBC/ropeybot:main`
- Alternatively you can build the docker container yourself:
  `docker build --tag ropeybot .`
- And then run said container with the config file mapped in
  `docker run --rm -it -v ${PWD}/config.json:/bot/cfg/config.json ropeybot`

## Games

The bot comes with some built games. In brackets is the value to use for 'game' in the config
file to run that game.

### Dare Game ('dare')

A very simple game where players add dares and then draw them without knowing who added
each dare.
The dares added by players are stored in two files in the bot's working directory:
dares.json and unuseddares.json: delete both of these files to reset the dares.

### Pet Spa ('petspa')

This is an example of how to use the API to make an interactive map room, but also
applies to non map rooms. You can use this file as a base for things like how to react
when players enter areas on a map, adding restraints and setting their properties, sending
and reacting to messages.

### Kidnappers ('kidnappers')

From the original bot hub. Code is mostly unmodified from its original state.

### Roleplay challenge ('roleplay')

Also from the original bot hub.

### Maid's Party Night ('maidspartynight')

Also from the original bot hub, a single player adventure. Needs a second bot account
(user2 and password2 in the config). Probably buggy!

### Discord notifications (`discord` key)

The optional `discord` block enables webhook notifications and (optionally) a bot client
that forwards Discord replies back to players in-game.

```json
"discord": {
    "webhook_url": "https://discord.com/api/webhooks/YOUR_WEBHOOK_ID/YOUR_WEBHOOK_TOKEN",
    "bot_token": "YOUR_DISCORD_BOT_TOKEN"
}
```

| Key | Required | Description |
|-----|----------|-------------|
| `webhook_url` | Yes | Discord webhook URL used to post enforcement notifications. |
| `bot_token` | No | Discord bot token. When set, the bot listens for replies to release-request messages and forwards them in-game to the requesting player. The bot must be a member of the server and have the **Message Content** privileged intent enabled in the Discord Developer Portal. |

> **Note:** Make sure every property in the `discord` object is separated by a comma.
> A common mistake is forgetting the comma after `webhook_url` when adding `bot_token`.

#### Step-by-step: setting up the webhook (required)

1. Open your Discord server, go to the channel where you want enforcement notifications
   to appear (e.g. `#voidprison-log`).
2. Click the ⚙️ gear icon next to the channel name → **Edit Channel**.
3. Choose **Integrations** → **Webhooks** → **New Webhook**.
4. Give it a name (e.g. "Void Prison Bot"), optionally set an avatar, then click
   **Copy Webhook URL**.
5. Paste that URL into your `config.json` as the value of `webhook_url`:
   ```json
   "discord": {
       "webhook_url": "https://discord.com/api/webhooks/123456789/abcdefg..."
   }
   ```
6. Restart the bot — it will now post enforcement events to that channel.

#### Step-by-step: enabling Discord→game reply forwarding (optional)

This lets wardens reply to a 🔓 **Release Request** message on Discord and have their
reply forwarded as an in-game whisper to the player who asked to be released.

**1. Create a Discord application and bot**

1. Go to <https://discord.com/developers/applications> and click **New Application**.
2. Give it a name (e.g. "Void Prison Bot") and click **Create**.
3. In the left sidebar click **Bot**.
4. Click **Add Bot** → **Yes, do it!**
5. Under **Token**, click **Reset Token** then **Copy** — this is your `bot_token`.
   Keep it secret; do not share it publicly.

**2. Enable the Message Content intent**

Still on the **Bot** page, scroll down to **Privileged Gateway Intents** and enable:
- ✅ **Message Content Intent**

Click **Save Changes**.

**3. Invite the bot to your server**

1. In the left sidebar click **OAuth2** → **URL Generator**.
2. Under **Scopes** tick **bot**.
3. Under **Bot Permissions** tick:
   - **Read Messages / View Channels**
   - **Read Message History**
4. Copy the generated URL at the bottom, open it in your browser, select your server,
   and click **Authorise**.

**4. Add the token to config.json**

Edit your `config.json` and add `bot_token` inside the `discord` block.
Make sure there is a **comma** after `webhook_url`:

```json
"discord": {
    "webhook_url": "https://discord.com/api/webhooks/123456789/abcdefg...",
    "bot_token": "your-bot-token-here"
}
```

**5. Restart the bot**

```
systemctl restart voidprison-bot
```

You should see a log line like:
```
[Discord] Bot logged in as Void Prison Bot#1234 — watching for release-request replies.
```

**6. How to use it**

- When a player uses the in-game release-request command, a 🔓 **Release Request**
  embed is posted to your Discord channel.
- A warden clicks **Reply** on that Discord message, types their answer, and sends it.
- The bot instantly whispers the warden's reply to the requesting player in-game.

### Void Prison ('voidprison')

A latex-enforcer bot for a prison-themed room. When a player enters without latex
clothing they receive a whisper warning and have a configurable number of minutes to
dress appropriately before being kicked. Repeat offenders are auto-banned. Room admins
and members on the allowlist are exempt from enforcement.

**Config options** (under the `voidprison` key in `config.json`):

| Key | Default | Description |
|-----|---------|-------------|
| `kick_minutes` | `3` | Minutes after joining before a non-latex player is kicked (or detained in restrain mode). |
| `warn_minutes` | `2` | Minutes after joining before the final warning whisper is sent. |
| `join_delay_seconds` | `4` | Seconds to wait after a player joins before whispering. |
| `allowlist` | `[]` | Member numbers that are never checked for latex. **Hot-reloads** when `config.json` is saved. |
| `home_x` / `home_y` | `0` | Bot home coordinates on the map. |
| `admin_port` | *(disabled)* | Port for the web-based admin panel. |
| `admin_password` | — | Password for the admin panel. |
| `vop_db_path` | *(disabled)* | Path to a VOP SQLite database for automatic warden/inmate sync. |
| `stats_db_path` | *(disabled)* | Path to a SQLite database used to persist offense counts. When set, offense data survives bot restarts and is queryable via the admin panel (`/api/stats/offenses`). Falls back to the JSON flat file when not set. |
| `ban_list` | `[]` | Members permanently banned from the room. Persisted across restarts. **Hot-reloads** when `config.json` is saved. |
| `guard_outfit` | — | LZ-base64 outfit bundle applied via `/bot uniform`. |
| `inmate_outfit` | — | LZ-base64 outfit bundle applied via `/bot inmate`. |
| `restrain_outfit` | — | LZ-base64 outfit bundle applied when a player is detained (restrain mode). |
| `restrain_mode` | `false` | When `true`, non-compliant players are detained (outfit applied) instead of kicked. |
| `approved_keywords` | `[]` | Extra clothing keywords accepted as latex-equivalent (e.g. `"rubber"`). |
| `join_announcement` | — | Message posted to public chat when the bot starts / a player first enters. |
| `join_announcement_enabled` | `false` | Whether to post the join announcement. |
| `map_code` | *(built-in)* | LZ-base64 map code to override the built-in Void Prison map. |
| `lockdown_message` | *(built-in)* | Message posted to room chat when lockdown mode is activated via `/bot lockdown on` or the admin panel. |
| `auto_ban_offenses` | `2` | Number of offenses a member must accumulate before being automatically banned. Configurable in the admin panel's Settings section at runtime. |

**Config hot-reload** — most `voidprison` settings (timers, outfits, keywords, announcement, map code, `allowlist`, `ban_list`, `auto_ban_offenses`) and room settings (name, description, private, locked) are automatically applied when `config.json` is saved while the bot is running. A restart is still required to change `user`, `password`, `game`, `vop_db_path`, or `stats_db_path`.

**In-game commands** — use BC's native `/bot <command>` slash command, or whisper `/bot <command>` to the bot:

| Command | Who can use it | Description |
|---------|---------------|-------------|
| `/bot help` | Everyone | Whispers a list of available commands (admins also see admin commands). |
| `/bot rules` | Everyone | Whispers the room dress-code rules and enforcement timers. |
| `/bot check` | Everyone | Whispers whether you are currently wearing compliant latex. |
| `/bot mytime` | Everyone | Whispers how many seconds you have left before being kicked (if under enforcement). |
| `/bot myoffenses` | Everyone | Whispers your own offense count. |
| `/bot release` | Everyone | Sends a 🔓 Release Request to the configured Discord channel so a warden can reply. |
| `/bot inmate` | Non-admins | Applies the configured inmate outfit. |
| `/bot status` | Room admins | Whispers a live enforcement summary: player count, active enforcements with time remaining, allowlist size, and escaped-inmate count. |
| `/bot stats` | Room admins | Whispers a statistical summary: enforcements in the last 24 h, total offenders tracked, ban count, auto-ban threshold, and the most-offending member. |
| `/bot allowlist add <memberNumber>` | Room admins | Adds the given member number to the allowlist. |
| `/bot allowlist remove <memberNumber>` | Room admins | Removes the given member number from the allowlist. |
| `/bot allowlist list` | Room admins | Whispers the full list of allowlisted member numbers. |
| `/bot ban <memberNumber> [reason]` | Room admins | Bans a member from the room with an optional reason. |
| `/bot unban <memberNumber>` | Room admins | Unbans a previously banned member. |
| `/bot warn <memberNumber>` | Room admins | Manually sends a latex warning whisper to a player currently in the room. |
| `/bot pardon <memberNumber>` | Room admins | Cancels a player's active kick timer and notifies them. |
| `/bot offenses <memberNumber>` | Room admins | Whispers the offense count for the given member number. |
| `/bot set kick <minutes>` | Room admins | Updates the kick timer duration at runtime (no restart needed). |
| `/bot set warn <minutes>` | Room admins | Updates the warn timer duration at runtime (no restart needed). |
| `/bot detain <memberNumber>` | Room admins | Manually applies the configured restrain outfit to a player currently in the room. |
| `/bot lockdown on` | Room admins | Activates lockdown mode: halves kick and warn timers, broadcasts an alert to the room. |
| `/bot lockdown off` | Room admins | Deactivates lockdown mode: restores original timers, broadcasts an all-clear. |
| `/bot uniform` | Room admins | Applies the configured guard uniform outfit. |

**Admin panel features:**

- **Player Notes** — store free-text notes for any member number, persisted in `/tmp/vop_notes.json`. Accessible via the "Player Notes" section in the web panel. Notes are keyed by member number and can be added, edited, or deleted without restarting the bot.
- **Warden activity log** — the Recent Events table now shows the warden's member number alongside their name for all in-game and admin panel actions, making it easy to identify which account performed each action.
- **Search / filter** — the Allowlist, Ban List, and Recent Events tables each have a live filter box that narrows rows client-side as you type.
