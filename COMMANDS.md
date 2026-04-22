# VoidPrison Bot — `/bot` Command Reference

All commands are sent as a whisper or chat message to the bot, or via the in-game
`/bot <args>` slash command (which BC routes to the bot as a Hidden message).

---

## Player Commands

Available to everyone in the room.

| Command | Description |
|---------|-------------|
| `/bot help` | Show the command list (this menu) |
| `/bot rules` | Display the room dress-code rules |
| `/bot check` | Check whether you are currently wearing compliant latex |
| `/bot mytime` | Show how many seconds you have left before being kicked |
| `/bot myoffenses` | Show your current offense count |
| `/bot release` | Request an early release from restraints; notifies wardens / Discord |
| `/bot queue` | Show your current position in the release queue |
| `/bot wardens` | List the admins currently in the room |
| `/bot time` | Show the current UTC time and, if a schedule is configured, whether the room is open |
| `/bot inmate` | Apply the inmate outfit to yourself |
| `/bot uniform` | Apply the guard/warden uniform to yourself |

---

## Admin / Warden Commands

Available to room admins only (member number must be in the room's admin list).

### Enforcement

| Command | Description |
|---------|-------------|
| `/bot status` | Display an enforcement summary (kick/warn timers, player count, etc.) |
| `/bot stats [days]` | Show offense and ban statistics; optionally limit to the last `days` days |
| `/bot warn <#>` | Manually issue a warning to the player with that member number |
| `/bot pardon <#>` | Cancel the active enforcement timer for a player (stops pending kick/warn) |
| `/bot offenses <#>` | View the recorded offense count for a player |
| `/bot offenses clear <#>` | Reset a player's offense count to zero |
| `/bot kick <#>` | Kick a player from the room without recording an offense or banning |
| `/bot set kick <mins>` | Change the kick timer (minutes after warning before kick) |
| `/bot set warn <mins>` | Change the warn timer (minutes after entry before first warning) |
| `/bot lockdown on` | Activate lockdown mode (halves kick/warn timers, broadcasts announcement) |
| `/bot lockdown off` | Deactivate lockdown mode (restores timers, broadcasts announcement) |
| `/bot lockdown` | Toggle lockdown mode |
| `/bot announce <text>` | Post a one-off public chat message to the room |

### Allowlist

| Command | Description |
|---------|-------------|
| `/bot allowlist list` | List all permanently allowlisted member numbers |
| `/bot allowlist add <#>` | Permanently allowlist a member (exempts them from latex enforcement) |
| `/bot allowlist remove <#>` | Remove a member from the permanent allowlist |
| `/bot tempallow <#> <mins>` | Grant a temporary exemption for `mins` minutes |

### Bans

| Command | Description |
|---------|-------------|
| `/bot ban <#> [reason]` | Ban a member (optional reason recorded in the event log) |
| `/bot unban <#>` | Remove a ban |
| `/bot ban list` | Show the current ban list (member numbers + reasons) |

### Restraints

| Command | Description |
|---------|-------------|
| `/bot detain <#>` | Restrain (detain) a player |
| `/bot unrestrain <#>` | Release a restrained player |
| `/bot restrain-time <#>` | Show how long a player has been detained |
| `/bot inmates` | List all currently detained players with detention duration |

### Trust

| Command | Description |
|---------|-------------|
| `/bot trust add <#>` | Add a member to the trusted-inmate list |
| `/bot trust remove <#>` | Remove a member from the trusted-inmate list |

### Watch List

| Command | Description |
|---------|-------------|
| `/bot watch add <#> [hours]` | Add a member to the watch list; optionally auto-expire after `hours` hours |
| `/bot watch remove <#>` | Remove a member from the watch list |
| `/bot watch list` | Display all members currently on the watch list |

### Notes

| Command | Description |
|---------|-------------|
| `/bot note <#> <text>` | Attach a short note to a player's record |

### Schedule Overrides

| Command | Description |
|---------|-------------|
| `/bot schedule override open` | Force the room into "open" state regardless of schedule |
| `/bot schedule override closed` | Force the room into "closed" state regardless of schedule |
| `/bot schedule override clear` | Clear the manual override and return to the configured schedule |

### VoidPrison Integration

These commands require the VoidPrison PHP backend (`vop_api_url` / `bot_api_key` configured).

| Command | Description |
|---------|-------------|
| `/bot vop lookup <#>` | Look up a member's VoidPrison record |
| `/bot vop intake <#>` | Register a member as a new inmate in VoidPrison |
| `/bot vop release <#>` | Release a member from VoidPrison custody |
