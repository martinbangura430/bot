/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *       http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/** A tier in the multi-step offense escalation ladder. */
export interface OffenseTier {
    /** Offense count that activates this tier (inclusive). */
    at: number;
    /** Action to take when this tier is reached. */
    action: "kick" | "detain" | "ban" | "none";
    /**
     * Optional custom whisper message sent to the player when this tier fires.
     * If omitted, the default enforcement message is used.
     * Example: "Second offence — you are now restrained. Contact a warden to be released."
     */
    message?: string;
    /**
     * When set, this tier only triggers if the player re-offended within this many minutes
     * of their *previous* offense.  Prevents stale old offenses from escalating to bans.
     * Absent = always applies regardless of time between offenses.
     */
    within_minutes?: number;
    /**
     * When set, a player's offense count at this tier automatically decays back by one
     * after this many hours of absence (no new offense).  This is finer-grained than
     * the global housekeeping `clear_offenses_after_days` — it allows, for example,
     * a tier-1 offense to reset after 24 hours without completely wiping all history.
     * Absent = offenses at this tier never expire on their own.
     */
    expires_after_hours?: number;
}

/** A one-shot room chat message scheduled for a specific future time. */
export interface ScheduledMessage {
    /** Unique ID (set by the server on creation). */
    id: string;
    /** Message text to post to room chat. */
    text: string;
    /** Unix timestamp (ms) when the message should be sent. */
    send_at: number;
    /** True once the message has been dispatched (or the send time has passed). */
    sent?: boolean;
}

/** A weekly time window for room scheduling. */
export interface ScheduleWindow {
    /** Days of the week (0=Sun … 6=Sat). */
    days: number[];
    /** Opening time in HH:MM (24-hour UTC). */
    open: string;
    /** Closing time in HH:MM (24-hour UTC). */
    close: string;
}

/** Automated housekeeping tasks that run daily in the bot process. */
export interface HousekeepingConfig {
    /**
     * Zero-out offense counts for players not seen in this many days.
     * 0 or absent = disabled.
     */
    clear_offenses_after_days?: number;
    /**
     * Move events older than this many days to a sidecar `.archive.json` file.
     * 0 or absent = disabled.
     */
    archive_events_after_days?: number;
    /**
     * Automatically expire bans older than this many days (only bans that have
     * a numeric `expires_after_days` field set — opt-in per ban).
     * 0 or absent = disabled.
     */
    max_ban_age_days?: number;
}

/** A recurring room announcement that is posted to public chat on a fixed interval. */
export interface RecurringAnnouncement {
    /** Message text to post. */
    text: string;
    /** How often to repeat the announcement, in minutes. */
    interval_minutes: number;
    /** Whether this announcement is currently active. */
    enabled: boolean;
    /** When true, one announcement is chosen at random from the list on each interval tick, instead of each announcement firing independently. */
    random?: boolean;
}

/** A chat-filter rule that triggers enforcement when room chat matches a pattern. */
export interface ChatFilter {
    /** Regex pattern (case-insensitive) or literal phrase matched against the message content. */
    pattern: string;
    /** Action taken when the pattern matches (warn on first hit; kick/ban on repeat). */
    action: "warn" | "kick" | "ban";
    /** Optional reason shown in enforcement logs and whispers. */
    reason?: string;
}

/** A zone on the room map grid representing a cell. */
export interface CellZone {
    /** Unique key used internally and in commands (e.g. "cell1", "maxsec1"). */
    id: string;
    /** User-friendly display name (defaults to id if absent). */
    name?: string;
    /** Top-left X coordinate on the map grid. */
    x: number;
    /** Top-left Y coordinate on the map grid. */
    y: number;
    /** Width of the zone in tiles. Default: 1. */
    width?: number;
    /** Height of the zone in tiles. Default: 1. */
    height?: number;
    /** Maximum simultaneous occupants. 0 or absent = no limit */
    max_occupancy?: number;
    /**
     * Map tile positions of the door(s) belonging to this cell.
     * Used by the cell-door-lock feature: when an inmate is assigned here, the
     * bot swaps these tiles to an admin-only door (object 4012 "WoodLocked") so
     * regular players cannot pass through.  Restored on unassignment.
     */
    door_tiles?: Array<{ x: number; y: number }>;
}

/**
 * A scheduled maintenance window during which the bot kicks all players and
 * locks the room.  The room reopens automatically when the window ends.
 */
export interface MaintenanceWindow {
    /** Whether this maintenance window is currently active. Default: false */
    enabled: boolean;
    /**
     * UTC start time in HH:MM (24-hour).
     * Example: "03:00" — maintenance starts at 03:00 UTC.
     */
    start: string;
    /**
     * UTC end time in HH:MM (24-hour).
     * Example: "04:00" — maintenance ends at 04:00 UTC.
     */
    end: string;
    /** Days of the week this window applies (0=Sun … 6=Sat). Absent = every day. */
    days?: number[];
    /**
     * Message whispered to each player before they are kicked.
     * Defaults to "The room is entering maintenance mode. You have been kicked. Please try again later."
     */
    kick_message?: string;
    /**
     * Message posted to room chat when maintenance starts (before kicking players).
     * Defaults to "⚠️ Maintenance window starting — all players will be removed."
     */
    start_announcement?: string;
}

/** A member banned from the room, with an optional reason and optional expiry. */
export interface BanEntry {
    memberNumber: number;
    reason?: string;
    /** Unix timestamp (ms) when this ban expires. Absent = never expires. */
    expires_at?: number;
    /** Convenience field: ban duration in minutes (used by the admin panel to compute expires_at). Not persisted separately. */
    duration_minutes?: number;
}

export interface VoidPrisonConfig {
    /** Minutes before a non-latex player is kicked. Default: 3 */
    kick_minutes?: number;
    /** Minutes before the final warning whisper. Default: 2 */
    warn_minutes?: number;
    /** Seconds to wait after a player joins before whispering. Default: 4 */
    join_delay_seconds?: number;
    /** Member numbers that are never checked for latex. */
    allowlist?: number[];
    /** Bot home X coordinate on the map. Default: 1 (left side) */
    home_x?: number;
    /** Bot home Y coordinate on the map. Default: 38 (bottom) */
    home_y?: number;
    /**
     * @deprecated Move this to the top-level `admin_port` field in `ConfigFile`.
     * The top-level value takes precedence; this field is kept for back-compat.
     */
    admin_port?: number;
    /**
     * @deprecated Move this to the top-level `admin_password` field in `ConfigFile`.
     * The top-level value takes precedence; this field is kept for back-compat.
     */
    admin_password?: string;
    /**
     * Path to the VOP SQLite database (vop.db).
     * When set, all active (non-retired) wardens whose bc_number is filled in
     * will be added to the room Admin list when the room is created.
     */
    vop_db_path?: string;
    /** Member numbers permanently banned from the room. Persisted across restarts. */
    ban_list?: BanEntry[];
    /** LZ-base64 outfit bundle applied when a guard types !uniform. */
    guard_outfit?: string;
    /** LZ-base64 outfit bundle applied when a non-admin types !inmate. */
    inmate_outfit?: string;
    /** LZ-base64 outfit bundle applied when a player is tied up for not wearing latex. */
    restrain_outfit?: string;
    /**
     * Enforcement mode for players who fail the latex dress-code.
     * - `false` / omitted: kick the player (default)
     * - `true`: tie up the player (restrain_outfit applied)
     * - `"none"`: no enforcement — warn only, no kick or tie-up
     */
    restrain_mode?: boolean | "none";
    /**
     * Additional clothing keywords accepted as "latex-equivalent" beyond the default "latex".
     * E.g. ["rubber", "pvc", "vinyl"]
     */
    approved_keywords?: string[];
    /** Text posted to public room chat when the bot connects (if join_announcement_enabled is true). */
    join_announcement?: string;
    /** Whether to post the join_announcement when the bot starts and when a player first enters. Default: false */
    join_announcement_enabled?: boolean;
    /** LZ-base64 room map code. When set, overrides the built-in map. */
    map_code?: string;
    /**
     * Path to a SQLite database file used to persist offense counts.
     * When set, offense data is stored in SQLite instead of (or in addition to)
     * the JSON flat file. Allows richer queries from the admin panel.
     */
    stats_db_path?: string;
    /**
     * Message posted to public room chat when lockdown mode is activated.
     * Defaults to a built-in warning message.
     */
    lockdown_message?: string;
    /**
     * Number of offenses a member must accumulate before being automatically
     * banned. Default: 2 (banned on the second offense).
     */
    auto_ban_offenses?: number;
    /**
     * Multi-step offense escalation ladder.  When set, replaces the single
     * `auto_ban_offenses` threshold with a configurable action at each offense
     * count (e.g. kick at 1, detain at 2, ban at 3).
     * Falls back to `auto_ban_offenses` behavior when absent.
     */
    offense_tiers?: OffenseTier[];
    /**
     * Minutes before a detained (restrained) player is automatically released.
     * 0 or absent = permanent detention until manually released.
     */
    restrain_minutes?: number;
    /**
     * List of recurring announcements posted to room chat on a fixed interval.
     * Hot-reloads when config.json changes.
     */
    announcements?: RecurringAnnouncement[];
    /**
     * Chat filter rules.  When a non-admin, non-allowlisted player's message
     * matches a pattern the configured action is applied (warn → kick/ban on repeat).
     */
    chat_filters?: ChatFilter[];
    /**
     * Member numbers in the "trusted inmate" tier.  Trusted inmates receive a
     * longer grace period (kick_minutes × trust_multiplier) before enforcement.
     */
    trusted_members?: number[];
    /**
     * Multiplier applied to kick and warn timers for trusted members.  Default: 2.
     */
    trust_multiplier?: number;
    /**
     * When true, the bot posts a public chat message when a warden (admin) enters
     * or leaves the room.  Default: false.
     */
    warden_duty_announcements?: boolean;
    /** Message posted to room chat when a warden enters.  {name} and {number} are substituted. */
    warden_on_duty_message?: string;
    /** Message posted to room chat when a warden leaves.  {name} and {number} are substituted. */
    warden_off_duty_message?: string;
    /**
     * Member numbers on the watch list.  Watched players are not blocked from
     * entry but the bot whispers all on-duty wardens when they join.
     */
    watch_list?: number[];
    /**
     * Weekly open-hours schedule.  When enabled, the bot locks the room outside
     * the configured windows and unlocks it when a window opens.
     */
    schedule?: {
        enabled: boolean;
        /** IANA timezone name or "UTC". Default: "UTC". */
        timezone?: string;
        windows: ScheduleWindow[];
    };
    /**
     * Member numbers (or VOP warden IDs) permitted to log in to the admin panel
     * in read-only mode.  All mutating buttons and API endpoints are disabled
     * for these accounts.
     */
    viewers?: number[];
    /** Automated daily housekeeping tasks. */
    housekeeping?: HousekeepingConfig;
    /**
     * One-shot messages scheduled for a specific time.
     * The bot dispatches them when `send_at` is reached and marks them as `sent`.
     */
    scheduled_messages?: ScheduledMessage[];
    /**
     * Base URL of the VOP PHP web app (no trailing slash).
     * When set together with vop_api_key, the bot will report enforcement
     * events to VOP and support the /bot vop lookup/intake/release commands.
     * Example: "https://your-vop-host.example.com"
     */
    vop_api_url?: string;
    /**
     * API key for the VOP write API.  Must match the API_KEY constant defined
     * in VOP's config.php.
     */
    vop_api_key?: string;
    /**
     * Seconds a player must wait between consecutive `/bot` commands.
     * Default: 3.
     */
    command_cooldown_seconds?: number;
    /**
     * When true, the bot whispers a player who sends a command while still on
     * cooldown instead of silently ignoring it.  Default: false.
     */
    command_cooldown_feedback?: boolean;
    /**
     * Message whispered to a player who types an unrecognised `/bot` command.
     * Defaults to "Unknown command. Type /bot help for the list of commands."
     */
    unknown_command_message?: string;
    /**
     * Message posted to public room chat when the bot receives SIGTERM or
     * SIGINT (graceful shutdown).  If absent, no message is posted.
     * Example: "The prison bot is going offline. See you soon!"
     */
    shutdown_message?: string;
    /**
     * Minutes of "good time" required for parole eligibility.
     * Alias for `parole_threshold_minutes` — both are accepted.
     * When set, inmates accumulate time-in-room and are notified when eligible.
     * 0 or absent = disabled.
     */
    parole_minutes?: number;
    /**
     * Minutes of "good time" required for parole eligibility.
     * When set, inmates accumulate time-in-room and are notified when eligible.
     * 0 or absent = disabled.
     */
    parole_threshold_minutes?: number;
    /**
     * Good-time minutes that must be accumulated before a temp-allowlist reward
     * is automatically granted.  0 or absent = disabled.
     */
    good_time_reward_minutes?: number;
    /**
     * Hours of temp-allowlist access granted when the good-time reward fires.
     * Default: 2.
     */
    good_time_reward_hours?: number;
    /** Cooldown in minutes between appeals from the same player. Default: 30. */
    appeal_cooldown_minutes?: number;
    /** Message posted to public room chat when Code Red (mass lockdown) is activated. */
    lockdown_message_code_red?: string;
    /** Cell zone definitions */
    cell_zones?: CellZone[];
    /** Per-inmate cell assignments: map of memberNumber -> cellId */
    cell_assignments?: Record<string, string>;
    /** Minutes a player has to return to their cell after wandering. Default: 2. */
    cell_return_minutes?: number;
    /**
     * Seconds to wait between whispering an inmate that they will be relocated
     * and actually teleporting them back to their assigned cell when they rejoin
     * in the wrong position. 0 = feature disabled. Default: 10.
     */
    cell_join_relocate_seconds?: number;
    /**
     * When set, the /metrics Prometheus endpoint requires an
     * "Authorization: Bearer <token>" header matching this value.
     * If absent, /metrics is unauthenticated (fine for localhost-only deployments).
     */
    metrics_token?: string;
    /**
     * @deprecated Move this to the top-level `health_port` field in `ConfigFile`.
     * The top-level value takes precedence; this field is kept for back-compat.
     * Port for the bot-process health-check HTTP server (`GET /healthz`).
     * Returns `{ ok: true, queueDepth, uptimeSeconds, roomName }`.
     * If absent, the health-check server is not started.
     */
    health_port?: number;
    /**
     * High-severity alert event types that require at least one warden to
     * acknowledge by typing `/bot ack` in-game.  If no warden ACKs within
     * `ack_timeout_minutes`, the alert is re-sent.
     * Defaults to `["escaped_alert"]` when `ack_timeout_minutes` is set.
     */
    ack_required_events?: string[];
    /**
     * Minutes a high-severity alert waits for a warden ACK before re-alerting.
     * 0 or absent = ACK requirement disabled.
     */
    ack_timeout_minutes?: number;
    /** Max occupancy per cell zone (enforced when players move into the zone). 0=disabled */
    cell_capacity_enabled?: boolean;
    /** Quiet hours: suppress recurring announcements during this window */
    quiet_hours?: { enabled: boolean; start: string; end: string };
    /** When enabled, wardens can relay a private message to any inmate via /bot dm command */
    warden_dm_relay_enabled?: boolean;
    /** When enabled, /bot myinfo includes cell assignment, good-time, appeal status, parole ETA */
    inmate_profile_enabled?: boolean;
    /** When enabled, inmates can request a democratic release poll (/bot poll) */
    release_poll_enabled?: boolean;
    /** Minimum wardens needed to form a release poll quorum. Default: 1 */
    release_poll_min_wardens?: number;
    /** Minutes a release poll stays open. Default: 5 */
    release_poll_duration_minutes?: number;
    /** When enabled, track player tile occupancy and serve a spatial heatmap */
    heatmap_enabled?: boolean;
    /** External URL to call with ?mn=<memberNumber> on player join for identity enrichment */
    identity_lookup_url?: string;
    /** When enabled, call identity_lookup_url on every player join */
    identity_lookup_enabled?: boolean;
    /** When enabled, capture room chat to a file for the admin panel Live Chat Monitor */
    chat_monitor_enabled?: boolean;
    /** When disabled, door-without-key enforcement (warnings and kicks) is suppressed. Default: true */
    door_enforcement_enabled?: boolean;
    /**
     * When enabled, assigning an inmate to a cell will change the cell's door tiles
     * (defined per-zone via `door_tiles`) to admin-only doors so regular players cannot
     * pass through.  The original door type is restored on unassignment.  Default: false.
     */
    cell_door_lock_enabled?: boolean;
    /**
     * Whisper sent to an inmate when they successfully return to their assigned cell.
     * Defaults to "You have returned to your cell. Good."
     */
    cell_return_message?: string;
    /**
     * Whisper sent to an inmate when they wander out of their assigned cell.
     * Supports {cell} and {minutes} placeholders.
     * Defaults to "⚠️ You have left your assigned cell ({cell}). Return within {minutes} minute(s) or you will be kicked."
     */
    cell_violation_warn_message?: string;
    /**
     * Whisper sent when an inmate rejoins the room outside their assigned cell and will be teleported back.
     * Supports {cell} and {seconds} placeholders.
     * Defaults to "⚠️ You have rejoined outside your assigned cell ({cell}). You will be returned to your cell in {seconds} second(s)."
     */
    cell_rejoin_message?: string;
    /**
     * Whisper sent when an inmate is assigned to a cell.
     * Supports {cell} placeholder.
     * Defaults to "You have been assigned to cell \"{cell}\". Please remain in your cell."
     */
    cell_assigned_message?: string;
    /**
     * Directory for persistent runtime data files (offense counts, events, notes, etc.).
     * Defaults to `./data` relative to the working directory when the bot starts.
     * Unlike `/tmp`, files here survive system reboots.
     * Example: "/var/lib/voidprison"
     */
    data_dir?: string;
    /**
     * Scheduled maintenance window.  When enabled and the current UTC time falls
     * within the configured window, the bot kicks all non-admin players and locks
     * the room.  The room reopens automatically when the window ends.
     */
    maintenance_window?: MaintenanceWindow;
    /**
     * When true, a Discord notification is sent (via `discord.webhook_url`) whenever
     * a cell zone reaches its maximum capacity and a player is turned away.
     * Requires `discord.webhook_url` and `cell_capacity_enabled: true`. Default: false.
     */
    discord_cell_capacity_alert?: boolean;
}
