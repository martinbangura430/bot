# Ropeybot — Comprehensive Guide

A Node.js bot for [Bondage Club](https://bondage-europe.com/). It logs in as a BC account, creates or joins a room, and runs one of several built-in games. Everything is configured through a single JSON file.

Licensed under the [Apache License 2.0](LICENSE). Some game logic (Kidnappers, Roleplay Challenge, Maid's Party Night) was originally written for the FriendsOfBC bot hub and is used with permission.

---

## Table of Contents

1. [Requirements](#requirements)
2. [Quick Start](#quick-start)
3. [Running with Docker](#running-with-docker)
4. [Running as a systemd Service](#running-as-a-systemd-service)
5. [📡 Independent Room Instances](#-independent-room-instances)
6. [Configuration Reference](#configuration-reference)
7. [Games](#games)
   - [Dare](#dare-game-dare)
   - [Pet Spa](#pet-spa-petspa)
   - [Kidnappers](#kidnappers-kidnappers)
   - [Roleplay Challenge](#roleplay-challenge-roleplay)
   - [Maid's Party Night](#maids-party-night-maidspartynight)
   - [Casino](#casino-casino)
   - [Void Prison](#void-prison-voidprison)
8. [Discord Integration](#discord-integration)
9. [Void Prison Admin Panel](#void-prison-admin-panel)
10. [Code Layout](#code-layout)
11. [Writing a New Game](#writing-a-new-game)

---

## Requirements

| Tool | Version |
|------|---------|
| Node.js | 18 or later (20 recommended) |
| pnpm | any recent version — <https://pnpm.io/installation> |
| git | any |

---

## Quick Start

```bash
# 1. Clone
git clone https://github.com/khiles/Bot.git
cd Bot

# 2. Install dependencies
pnpm install

# 3. Create a config file
cp config.sample.json config.json
# Edit config.json: set user, password, game, room details …

# 4. Start the bot
pnpm start
# or pass a different config path:
pnpm start /path/to/config.json
```

The bot connects to the BC server specified by `env` (`"live"` or `"test"`), joins or creates the configured room, and starts the chosen game.

---

## Running with Docker

```bash
# Build the bundle, then the image
pnpm docker

# Run — map your config file into /bot/cfg/
docker run --rm -it \
  -v ${PWD}/config.json:/bot/cfg/config.json \
  ropeybot

# Or pull the pre-built image and run:
docker run --rm -it \
  -v ${PWD}/config.json:/bot/cfg/config.json \
  ghcr.io/FriendsOfBC/ropeybot:main
```

---

## Running as a systemd Service

Three unit files are included:

| File | Service name | Purpose |
|------|-------------|---------|
| `voidprison-bot.service` | `voidprison-bot` | The main game bot (single-room mode) |
| `voidprison-admin.service` | `voidprison-admin` | The standalone admin web panel |
| `voidprison-room@.service` | `voidprison-room@<name>` | **Per-room instance** — runs independently of the main bot |

Install steps (as root, bot files in `/root/voidprison-bot`):

```bash
cp voidprison-bot.service    /etc/systemd/system/
cp voidprison-admin.service  /etc/systemd/system/
cp voidprison-room@.service  /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now voidprison-bot voidprison-admin
```

The admin service is designed to stay running even when the bot is stopped so that wardens can still manage settings and restart the bot from the web panel.

View logs:

```bash
journalctl -u voidprison-bot  -f
journalctl -u voidprison-admin -f
```

---

## 📡 Independent Room Instances

Each room can be run as its **own independent process** so that stopping or crashing the main bot has no effect on running rooms.

### How it works

The `bin/room.ts` entry point starts a single room from a dedicated config file and keeps the process alive. It is completely decoupled from `main.ts` — neither process knows about the other.

```bash
# Start a single room directly
pnpm start:room config.combat.json
pnpm start:room config.casino.json
```

### Per-room config file format

Create one JSON file per room. It uses the same structure as a single entry inside the `rooms[]` array — a flat object (not the top-level `ConfigFile`):

```json
{
  "id": "combat",
  "user": "CombatBot",
  "password": "secret",
  "env": "live",
  "game": "combat",
  "room": {
    "Name": "D&D Arena",
    "Description": "Turn-based combat room.",
    "Background": "KidnapperBasement",
    "Private": true,
    "Locked": false,
    "Space": "X",
    "Ban": [],
    "Limit": 10,
    "Language": "EN",
    "Admin": []
  },
  "combat": {
    "default_max_hp": 10,
    "turn_timeout_seconds": 120
  }
}
```

The `"id"` field is required and must be unique across all running rooms. Every other field mirrors its counterpart in `ConfigFile`.

### Managing rooms with systemd

Use the **template unit** `voidprison-room@.service`. The instance name (`%i`) is the base name of the config file (without the `config.` prefix and `.json` suffix).

```bash
# Install the template unit (once)
cp voidprison-room@.service /etc/systemd/system/
systemctl daemon-reload

# Start individual rooms — each reads config.<name>.json
systemctl start   voidprison-room@combat
systemctl start   voidprison-room@casino

# Enable rooms to auto-start on boot
systemctl enable  voidprison-room@combat
systemctl enable  voidprison-room@casino

# Stop / restart a single room without touching anything else
systemctl stop    voidprison-room@combat
systemctl restart voidprison-room@casino

# View logs for a specific room
journalctl -u voidprison-room@combat -f
journalctl -u voidprison-room@casino -f
```

The expected config file path is `/root/voidprison-bot/config.<name>.json`. Edit `voidprison-room@.service` to change the `WorkingDirectory` or path if your setup differs.

### Summary

| Scenario | What to run |
|----------|------------|
| Main Void Prison bot | `systemctl start voidprison-bot` |
| Admin panel | `systemctl start voidprison-admin` |
| Extra room (combat, casino, …) | `systemctl start voidprison-room@<name>` |

Rooms started via `voidprison-room@` are fully independent — stopping `voidprison-bot` leaves them untouched, and vice versa.

---

## Configuration Reference

Copy `config.sample.json` to `config.json` and fill in the values. The full set of available keys:

### Top-level keys

| Key | Type | Required | Description |
|-----|------|----------|-------------|
| `user` | string | ✅ | BC account username the bot logs in as. |
| `password` | string | ✅ | BC account password. |
| `env` | `"live"` \| `"test"` | ✅ | Which BC server to connect to. |
| `url` | string | ❌ | Override the server URL (ignores `env`). |
| `game` | string | ✅ | Which game to run (see [Games](#games)). |
| `superusers` | number[] | ❌ | BC member numbers with super-admin rights (not currently used by all games). |
| `members` | number[] | ❌ | Additional member list used by some hub games. |
| `room` | RoomDefinition | ✅ | Room configuration passed directly to BC (see below). |
| `mongo_uri` | string | ❌ | MongoDB connection string (required for Casino). |
| `mongo_db` | string | ❌ | MongoDB database name (required for Casino). |
| `user2` | string | ❌ | Second bot account username (required for Maid's Party Night). |
| `password2` | string | ❌ | Second bot account password. |
| `discord` | DiscordConfig | ❌ | Discord webhook/bot settings (see [Discord Integration](#discord-integration)). |
| `casino` | CasinoConfig | ❌ | Casino-specific settings. |
| `voidprison` | VoidPrisonConfig | ❌ | Void Prison-specific settings (see [Void Prison](#void-prison-voidprison)). |

### `room` object

Standard BC room definition. Key fields:

| Field | Example | Description |
|-------|---------|-------------|
| `Name` | `"Void Prison"` | Room display name. |
| `Description` | `"A latex-enforced prison."` | Room description shown in the room list. |
| `Background` | `"PrisonCells"` | BC background name. |
| `Private` | `true` | Whether the room is hidden from the room list. |
| `Locked` | `false` | Whether the room is locked to whitelist only. |
| `Space` | `"X"` | BC space (`"X"`, `"S"`, etc.). |
| `Ban` | `[]` | Array of member numbers banned at creation. |
| `Limit` | `10` | Maximum number of players. |
| `Language` | `"EN"` | Room language. |
| `Admin` | `[]` | Member numbers pre-assigned as room admins. |

### `discord` object

See [Discord Integration](#discord-integration) for full setup instructions.

| Key | Required | Description |
|-----|----------|-------------|
| `webhook_url` | ✅ | Discord webhook URL for posting notifications. |
| `bot_token` | ❌ | Discord bot token. Enables reply forwarding from Discord back to in-game players. |

### `casino` object

| Key | Description |
|-----|-------------|
| `cocktail` | Name of the cocktail of the day (see `bin/games/casino/cocktails.ts` for valid names). |

### `voidprison` object

| Key | Default | Description |
|-----|---------|-------------|
| `kick_minutes` | `3` | Minutes after joining before a non-latex player is kicked (or detained). |
| `warn_minutes` | `2` | Minutes after joining before the final warning whisper is sent. |
| `join_delay_seconds` | `4` | Seconds to wait after joining before the first warning whisper. |
| `allowlist` | `[]` | Member numbers that are always exempt from enforcement. |
| `home_x` | `0` | Bot home X coordinate on the map. |
| `home_y` | `0` | Bot home Y coordinate on the map. |
| `admin_port` | *(disabled)* | HTTP port for the web admin panel. Omit to disable. |
| `admin_password` | — | Fallback password for the admin panel (used when `vop_db_path` is not set). |
| `vop_db_path` | — | Path to a VOP SQLite database (`vop.db`). When set, active wardens are automatically synced as room admins every minute, and escaped inmates are tracked. |
| `ban_list` | `[]` | Permanent ban list. Each entry is `{ memberNumber, reason? }`. |
| `guard_outfit` | — | LZ-base64 outfit bundle applied when a guard types `/bot uniform`. |
| `inmate_outfit` | — | LZ-base64 outfit bundle applied when a non-admin types `/bot inmate`. |
| `restrain_outfit` | — | LZ-base64 outfit bundle applied when a player is detained (restrain mode). |
| `restrain_mode` | `false` | When `true`, players who fail the dress-code are detained (outfit applied) instead of kicked. |
| `approved_keywords` | `[]` | Extra clothing keywords accepted as latex-equivalent (e.g. `["rubber","pvc"]`). |
| `join_announcement` | — | Text posted to public room chat when the bot starts and when a player first enters. |
| `join_announcement_enabled` | `false` | Enable/disable the join announcement. |
| `map_code` | *(built-in)* | LZ-base64 map code overriding the built-in Void Prison map. |

---

## Games

Set `"game"` in your config to one of the values in parentheses.

---

### Dare Game (`dare`)

A fun anonymous dare-card game. Players privately add dares to the bot's deck, then take turns drawing them in public without knowing who wrote each card.

**Persistence:** Dares survive bot restarts. They are saved to `dares.json` and `unuseddares.json` in the bot's working directory. Delete both files to reset the deck.

#### Commands

| Command | Who | Description |
|---------|-----|-------------|
| `!dare` | Everyone | Announces how many dares remain. |
| `!dare add <dare text>` | Everyone | Adds a dare card. **Whisper this to the bot** to keep your dare secret. |
| `!dare draw` | Everyone | Draws a random unused dare card and announces it. |
| `!dare reset` | Everyone | Reshuffles all dares back into the deck. |
| `!pick` | Everyone | Randomly selects another player in the room (for dares that involve someone else). |

#### Game rules (from the bot's bio)

1. Everyone rolls `/dice 100` and is placed in order from lowest to highest.
2. Players take turns drawing a dare, left to right.
3. Dares last 10 minutes unless stated otherwise.
4. For dares involving another person, use `!pick` to choose randomly. Re-pick if the target already has a dare.
5. Dares may not name a specific person — "tie a random person" is allowed; "tie Alice" is not.
6. No free-pass cards.

---

### Pet Spa (`petspa`)

An example of the map-room API. The bot acts as a receptionist for a pet spa — visitors can sign up to become "pets" for a minimum 30-minute stay, during which human speech is prohibited.

**This game is mainly a reference implementation** for map triggers, tile events, door logic, and item manipulation.

#### Commands

| Command | Who | Description |
|---------|-----|-------------|
| `/bot residents` | Everyone | Lists current spa residents and their remaining time. |
| `/bot freeandleave` | Everyone | Removes your spa suit and kicks you from the room immediately. |

#### Map interactions

| Trigger | What happens |
|---------|-------------|
| Enter reception area | Bot greets the visitor and explains the spa. |
| Step on dressing pad | Bot applies a spa suit (pet suit + ears + tail) and sets a 30-minute timer. |
| Step on redressing pad | Bot removes the spa suit if your minimum stay has elapsed; otherwise tells you how long remains. |
| Approach hallway-to-pet-area door | Bot opens the door if you are wearing a spa suit. |
| Exhibition paintings (4 spots) | Bot whispers a description of the painting and its plaque. |

#### Human-speech enforcement

While registered as a pet, any public chat message that contains a word (token of more than 3 letters) that is not a permitted pet sound adds 2 minutes to your minimum stay. Trailing repeated letters are collapsed first, so `awoooooo` is treated as `awoo` and accepted. Permitted sounds: `meow`, `mew`, `nya`, `purr`, `hiss`, `woof`, `bark`, `growl`, `grrr`, `awoo`.

---

### Kidnappers (`kidnappers`)

Ported from the original FriendsOfBC bot hub. A group roleplay game where players can kidnap each other. The code is largely unchanged from the original hub version.

No additional config is needed beyond the standard bot config. Refer to the original hub documentation for full game rules.

---

### Roleplay Challenge (`roleplay`)

Also ported from the FriendsOfBC bot hub. A challenge-based roleplay game. No additional config is needed.

---

### Maid's Party Night (`maidspartynight`)

A single-player adventure ported from the FriendsOfBC bot hub. Requires a **second bot account** to act as a secondary character.

Add `user2` and `password2` to your config file:

```json
{
  "user": "main_bot",
  "password": "main_password",
  "user2": "second_bot",
  "password2": "second_password",
  "game": "maidspartynight"
}
```

> **Note:** This game may have bugs. It is included as-is from the original hub.

---

### Casino (`casino`)

A chip-based casino room. Players earn free chips on a daily cooldown and can bet chips or forfeits at roulette or blackjack.

**Requires MongoDB.** Set `mongo_uri` and `mongo_db` in the top-level config.

#### How chips work

- Every player receives **20 free chips** when they enter the room (once every 20 hours).
- Chips are earned by winning bets and can be spent in the shop.

#### Betting forfeits

Instead of betting chips you can bet a forfeit keyword. If you lose, the forfeit is applied for 20 minutes. If you win, you gain chips equal to the forfeit's value.

| Keyword | Name | Chip value |
|---------|------|-----------|
| `boots` | Ballet heels | 5 |
| `legbinder` | Leg binder | 7 |
| `frogtie` | Frogtie straps | 8 |
| `gag` | Harness ball gag | 7 |
| `blindfold` | Latex blindfold | 7 |
| `mittens` | Latex bondage mitts | 9 |
| `paws` | Elbow-length mittens | 9 |
| `armbinder` | Armbinder | 10 |

#### Shop — `/bot remove <restraint>`

Pay chips (4× the forfeit's value) to remove a casino-applied restraint early.

#### Shop — `/bot buy <service>`

| Service keyword | Description |
|-----------------|-------------|
| `cocktail` | Receive a crafted cocktail item. |
| `player` | Buy another player out of the kennel (if applicable). |
| Other services | Generates a voucher redeemable with the casino owner. |

#### In-game commands

All commands are prefixed with `/bot` (BC's native bot command) or can be whispered to the bot.

| Command | Who | Description |
|---------|-----|-------------|
| `/bot help` | Everyone | Whispers the help message for the current game. |
| `/bot commands` | Everyone | Whispers the list of betting commands for the current game. |
| `/bot forfeits` | Everyone | Whispers the full forfeit table. |
| `/bot chips` | Everyone | Whispers your current chip balance. |
| `/bot chips <name>` | Admins | Whispers the chip balance of another player. |
| `/bot give <name> <amount>` | Everyone | Transfers chips to another player. |
| `/bot remove <restraint>` | Everyone | Pays 4× the forfeit value to remove a casino-applied restraint. |
| `/bot buy <service>` | Everyone | Purchases a service or voucher from the shop. |
| `/bot vouchers` | Admins | Lists all unredeemed vouchers. |
| `/bot addfriend <name>` | Admins | Adds the player to the bot's friend list. |
| `/bot bonus [multiplier]` | Admins | Starts a bonus round where forfeit bets are worth `multiplier`× (default: 2×). |
| `/bot game roulette` | Admins | Switches the current game to roulette. |
| `/bot game blackjack` | Admins | Switches the current game to blackjack. |

#### Beep commands (sent via BC's beep/DM system)

| Beep message | Who | Description |
|-------------|-----|-------------|
| `outfit add <name> <code>` | Anyone | Saves an outfit bundle to the casino store. |
| `end game` | Anyone | Ends the current game after the active round. |

#### Games

**Blackjack** — Default game. Standard blackjack rules. Bet chips or a forfeit keyword. If you bust or the dealer beats you, the forfeit is applied / chips are deducted.

**Roulette** — Spin the wheel. Bet chips or a forfeit keyword on a colour, number, or range.

---

### Void Prison (`voidprison`)

A latex dress-code enforcer for a prison-themed map room. Players who enter without latex clothing are warned and given a configurable window to dress before being kicked. Repeat offenders are auto-banned.

#### Enforcement flow

1. Player enters the room.
2. After `join_delay_seconds` the bot whispers a warning.
3. After `warn_minutes` a final warning is sent.
4. After `kick_minutes` the player is kicked (or detained in `restrain_mode`).
5. On a second (or later) offense the player is automatically added to the ban list.

Room admins and members on the allowlist are **always exempt**.

#### Additional automated enforcement

| Behaviour | Description |
|-----------|-------------|
| **Wall-phase detection** | If a player lands on a wall/void tile the bot whispers a warning. A second offence results in a kick. |
| **Locked-door enforcement** | The map has bronze/silver/gold key tiles. Passing through a locked door without the right key earns a warning. After 3 warnings the player is kicked. |
| **Escaped inmate tracking** | When `vop_db_path` is set, BC members whose DB status is `escaped` trigger an alert whisper to all on-duty wardens when they enter the room. |
| **Wooden sign logging** | When a non-admin/non-allowlisted player places a wooden sign on another player, the sign text is logged to the event history. |
| **Guard count in description** | The room description is automatically updated with the current number of on-duty guards. |

#### VOP database sync (`vop_db_path`)

When a VOP SQLite database path is configured, the bot:

- Reads active wardens (non-retired rows with a `bc_number`) and promotes them as BC room admins at startup and every 60 seconds.
- Demotes wardens who were active on the previous cycle but no longer are.
- Reads the `escaped` inmates list and alerts on-duty guards when one of them enters the room.

#### In-game commands

Commands are issued using BC's native `/bot` slash command, or by whispering `/bot <command>` to the bot. In public chat use `/bot <command>`.

##### Player commands (everyone)

| Command | Description |
|---------|-------------|
| `/bot help` | Whispers a list of available commands. Admins also see the admin command list. |
| `/bot rules` | Whispers the room dress-code rules and enforcement timers. |
| `/bot check` | Whispers whether you are currently wearing compliant latex. |
| `/bot mytime` | Whispers how many seconds you have left before being kicked (if under enforcement). |
| `/bot myoffenses` | Whispers your own offense count. |
| `/bot release` | Sends a 🔓 Release Request to the configured Discord channel so a warden can reply. |
| `/bot inmate` | Applies the configured inmate outfit (non-admins only). |

##### Admin commands (room admins only)

| Command | Description |
|---------|-------------|
| `/bot status` | Whispers a live enforcement summary: player count, active enforcements with seconds remaining, allowlist size, and escaped-inmate count. |
| `/bot allowlist add <memberNumber>` | Adds the member to the allowlist (exempt from enforcement). |
| `/bot allowlist remove <memberNumber>` | Removes the member from the allowlist. |
| `/bot allowlist list` | Whispers the full allowlist. |
| `/bot ban <memberNumber> [reason]` | Bans a member with an optional reason. They are kicked immediately if present. |
| `/bot unban <memberNumber>` | Removes a ban. |
| `/bot warn <memberNumber>` | Manually sends a latex warning whisper to a player currently in the room. |
| `/bot pardon <memberNumber>` | Cancels a player's active kick timer and notifies them. |
| `/bot offenses <memberNumber>` | Whispers the offense count for the given member number. |
| `/bot set kick <minutes>` | Updates the kick timer duration at runtime (no restart needed). |
| `/bot set warn <minutes>` | Updates the warn timer duration at runtime (no restart needed). |
| `/bot detain <memberNumber>` | Manually applies the configured restrain outfit to a player. |
| `/bot uniform` | Applies the configured guard uniform outfit to the calling admin. |

---

## Discord Integration

The optional `discord` block enables webhook notifications and (optionally) a bot client that forwards Discord replies back to players in-game.

```json
"discord": {
    "webhook_url": "https://discord.com/api/webhooks/YOUR_WEBHOOK_ID/YOUR_WEBHOOK_TOKEN",
    "bot_token": "YOUR_DISCORD_BOT_TOKEN"
}
```

> **Common mistake:** always put a comma after `webhook_url` when adding `bot_token`.

### Events posted to Discord

| Event | Colour | Description |
|-------|--------|-------------|
| 👢 Player Kicked | Orange | Non-latex player kicked. |
| 🔗 Player Detained | Red/Orange | Non-latex player detained (restrain mode). |
| 🚫 Auto-Ban | Red | Player auto-banned for repeat offenses. |
| ⚠️ Escaped Inmate Alert | Red | Known escaped inmate entered the room. |
| 🧱 Wall Phase — Warning | Orange | Player received a wall-phase warning. |
| 🧱 Wall Phase — Kicked | Red | Player kicked for phasing through walls. |
| 🚪 Door Violation — Warning | Orange | Player passed through a locked door without a key. |
| 🚪 Door Violation — Kicked | Red | Player kicked for door violations. |
| ✅ Allowlist Add | Green | Member added to the allowlist. |
| 🔶 Allowlist Remove | Orange | Member removed from the allowlist. |
| 🚫 Member Banned | Red | Member banned by a warden. |
| ✅ Member Unbanned | Green | Member unbanned. |
| ⚠️ Manual Warning | Orange | Warden manually warned a player. |
| 🟢 Pardon | Green | Warden cleared a player's enforcement timer. |
| 🔓 Release Request | Yellow | Player requested to be released. |

### Setting up the webhook (required)

1. In your Discord server, go to the notification channel → ⚙️ **Edit Channel** → **Integrations** → **Webhooks** → **New Webhook**.
2. Name it, optionally set an avatar, then click **Copy Webhook URL**.
3. Paste the URL as `webhook_url` in `config.json`.
4. Restart the bot.

### Setting up reply forwarding (optional)

This lets wardens reply to a 🔓 **Release Request** embed on Discord and have the reply whispered to the requesting player in-game.

1. Go to <https://discord.com/developers/applications> → **New Application** → give it a name → **Create**.
2. In the sidebar click **Bot** → **Add Bot**.
3. Under **Token** click **Reset Token** then **Copy** — this is your `bot_token`. Keep it private.
4. Scroll down to **Privileged Gateway Intents** → enable **Message Content Intent** → **Save Changes**.
5. Go to **OAuth2** → **URL Generator** → tick **bot** under Scopes → tick **Read Messages / View Channels** and **Read Message History** under Bot Permissions → copy the URL → open it → invite the bot to your server.
6. Add `"bot_token": "your-token-here"` to the `discord` block in `config.json`.
7. Restart the bot. You will see a log line confirming the bot is online.

---

## Void Prison Admin Panel

The standalone admin server (`bin/adminServer.ts`) provides a web panel to manage the bot without restarting it. It runs as a separate process from the game bot.

**Start it:**

```bash
pnpm admin                   # uses ./config.json
pnpm admin /path/to/config.json
```

Or with the provided systemd unit:

```bash
systemctl start voidprison-admin
```

### Authentication

- **With VOP database:** Wardens log in with their VOP username/password (bcrypt-hashed in `vop.db`). Sessions last 24 hours.
- **Without VOP database:** Use the `admin_password` from `config.json`. Set a username of anything.

### Panel features

| Section | What you can do |
|---------|----------------|
| **Status** | View bot service status (active/inactive), live player list, latex compliance, active enforcements with countdown timers, and escaped inmate count. |
| **Service control** | Start, stop, or restart the `voidprison-bot` systemd service. |
| **Bot logs** | View the last 80 lines of the bot's journald logs. |
| **Allowlist** | Add or remove members by number. Changes are sent to the running bot in real time. |
| **Ban list** | Add (with optional reason) or remove bans. Changes are applied immediately. |
| **Settings** | Update kick/warn timers, join delay, guard outfit, inmate outfit, restrain outfit, restrain mode, approved keywords, and join announcement at runtime without restarting. |
| **Room settings** | Update room name, description, private flag, and locked flag. |
| **Map code** | Paste a new LZ-base64 map code to replace the live map. |
| **Offense management** | Clear offense counts for a specific member or for everyone. |
| **Event history** | View the last 200 enforcement/audit events with timestamps. |

### IPC mechanism

The admin panel communicates with the running bot through two JSON files in `/tmp`:

| File | Direction | Purpose |
|------|-----------|---------|
| `/tmp/voidprison-status.json` | Bot → Admin | Live game state (refreshed every 5 seconds). |
| `/tmp/voidprison-cmds.json` | Admin → Bot | Command queue (processed every 2 seconds). |

The bot also persists state across restarts:

| File | Contents |
|------|---------|
| `/tmp/vop_offenses.json` | Offense counts per member number. |
| `/tmp/vop_events.json` | Up to 200 recent enforcement events. |
| `/tmp/vop_keys.json` | Key pickup state per session. |

---

## Code Layout

```
Bot/
├── src/                     # bc-bot API library (compiled from TypeScript)
│   ├── api.ts               # Main API exports
│   ├── apiConnector.ts      # Connection and message handling
│   ├── apiCharacter.ts      # Character/appearance API
│   ├── apiChatroom.ts       # Chatroom API
│   ├── apiMap.ts            # Map / tile / region API
│   ├── commandParser.ts     # Simple command dispatch helper
│   ├── logicBase.ts         # Base class for event-based games
│   └── …
├── bin/                     # Bot application code
│   ├── main.ts              # Entry point — reads config, starts chosen game
│   ├── config.ts            # TypeScript types for the config file
│   ├── discord.ts           # Discord webhook + bot client
│   ├── adminServer.ts       # Standalone Void Prison admin web server
│   ├── adminPanel.ts        # HTML/CSS/JS for the admin web panel
│   ├── utils.ts             # Shared utilities (password generator, time string)
│   ├── games/
│   │   ├── dare.ts          # Dare card game
│   │   ├── petspa.ts        # Pet Spa map room
│   │   ├── voidprison.ts    # Void Prison enforcer
│   │   └── casino/          # Casino game components
│   │       ├── game.ts      # Abstract game base
│   │       ├── blackjack.ts # Blackjack implementation
│   │       ├── roulette.ts  # Roulette implementation
│   │       ├── forfeits.ts  # Forfeit definitions
│   │       ├── cocktails.ts # Cocktail definitions
│   │       └── casinostore.ts # MongoDB persistence layer
│   └── hub/                 # Games ported from the original bot hub
│       ├── logic/
│       │   ├── kidnappersGameRoom.ts
│       │   ├── roleplaychallengeGameRoom.ts
│       │   ├── maidsPartyNightSinglePlayerAdventure.ts
│       │   ├── administrationLogic.ts
│       │   └── loggingLogic.ts
│       └── utils.ts
├── config.sample.json       # Template config file
├── Dockerfile               # Docker image definition
├── voidprison-bot.service   # systemd unit for the game bot
├── voidprison-admin.service # systemd unit for the admin server
└── package.json
```

---

## Writing a New Game

1. Copy `bin/games/petspa.ts` to a new file, e.g. `bin/games/mygame.ts`.
2. Export a class that extends `LogicBase` (event-driven, recommended) or manages connections directly.
3. Add a `case "mygame":` block in the `switch` statement in `bin/main.ts`.
4. Add a `static description` string to your class — it will be set as the bot's in-game bio.
5. Set `"game": "mygame"` in your config and run `pnpm start`.

The bc-bot API provides:

- `conn.on("CharacterEntered", handler)` — fired when a player joins the room.
- `conn.on("CharacterLeft", handler)` — fired when a player leaves.
- `conn.on("Message", handler)` — fired for all chat messages.
- `conn.chatRoom.map.addTileTrigger(pos, handler)` — tile-based map trigger.
- `conn.chatRoom.map.addEnterRegionTrigger(region, handler)` — region entry trigger.
- `character.Appearance.AddItem(asset)` / `RemoveItem(group)` — add/remove items.
- `character.Tell("Whisper", text)` — whisper to a character.
- `conn.SendMessage("Chat", text)` — send a public room message.
- `CommandParser` — simple prefix-based command dispatcher.

---

*Contributions and improvements are welcome! This project is open-source under the Apache 2.0 license.*
