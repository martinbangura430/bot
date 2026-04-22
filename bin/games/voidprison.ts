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

import {
    API_Connector,
    API_Character,
    AnyCharacterEvent,
    LogicBase,
    importBundle,
    BC_Server_ChatRoomMessage,
    MessagePriority,
    splitMessage,
} from "bc-bot";
import { decompressFromBase64 } from "lz-string";
import {
    writeFileSync,
    readFileSync,
    unlinkSync,
    existsSync,
    mkdirSync,
    renameSync,
    watch,
} from "fs";
import { dirname } from "path";
import { VoidPrisonConfig, BanEntry, ConfigFile, OffenseTier, RecurringAnnouncement, ChatFilter, ScheduleWindow, ScheduledMessage, CellZone, MaintenanceWindow } from "../config";
import { DiscordNotifier } from "../discord";
import { VopApiClient } from "./vopApi";
import { buildMinimapFromMapCode, buildMinimapFromMapData } from "../minimap";
import initSqlJs from "sql.js";
import {
    initStatsDb,
    getAllOffenses,
    saveStatsDb,
    getStatsDb,
    getGoodTimeMinutes,
    addGoodTimeMinutes,
    recordSession,
} from "./voidprison/stats";

// ── Persistence module (Phase 1a) ──────────────────────────────────────────
// All file I/O helpers and file-path variables live in the persistence module.
// Re-export them here so that adminServer.ts and other importers continue to
// use the same import path ("./games/voidprison") without change.
import {
    initDataDir,
    STATUS_FILE,
    CMD_FILE,
    OFFENSES_FILE,
    KEYS_FILE,
    EVENTS_FILE,
    NOTES_FILE,
    NOTEHISTORY_FILE,
    PLAYERS_FILE,
    WATCH_FILE,
    RELEASE_QUEUE_FILE,
    SCHEDULED_MESSAGES_FILE,
    CELL_ASSIGNMENTS_FILE,
    FEEDBACK_FILE,
    APPEALS_FILE,
    PREFS_FILE,
    SHIFT_NOTES_FILE,
    ALERTS_FILE,
    MAX_EVENTS,
    MAX_FEEDBACK,
    FEEDBACK_COOLDOWN_MS,
    atomicWriteFile,
    EnforcementEvent,
    loadEvents,
    appendEvent,
    NoteEntry,
    loadNotes,
    saveNote,
    loadNoteHistory,
    appendNoteHistory,
    PlayerEntry,
    loadKnownPlayers,
    saveKnownPlayers,
    recordPlayer,
    setPlayerTags,
    compileChatFilters,
    WatchEntry,
    loadWatchListFile,
    saveWatchList,
    ReleaseRequest,
    loadReleaseQueue,
    addToReleaseQueue,
    respondToReleaseRequest,
    PersistedAppeal,
    persistAppeal,
    isWithinSchedule,
    loadScheduledMessages,
    saveScheduledMessages,
    loadCellAssignments,
    saveCellAssignments,
    FeedbackEntry,
    loadFeedback,
    appendFeedback,
    dismissFeedbackEntry,
    AlertRecord,
    loadAlerts,
    appendAlert,
} from "./voidprison/persistence";

// Re-export stats helpers so existing importers (`adminServer.ts`, `main.ts`, etc.)
// can continue using the same import path without change.
export { initStatsDb, getAllOffenses } from "./voidprison/stats";

import { isInCellZone, isInOrNearCellZone } from "./voidprison/cells";
export { isInCellZone, isInOrNearCellZone } from "./voidprison/cells";

export {
    initDataDir,
    STATUS_FILE,
    CMD_FILE,
    OFFENSES_FILE,
    KEYS_FILE,
    EVENTS_FILE,
    NOTES_FILE,
    NOTEHISTORY_FILE,
    PLAYERS_FILE,
    WATCH_FILE,
    RELEASE_QUEUE_FILE,
    SCHEDULED_MESSAGES_FILE,
    CELL_ASSIGNMENTS_FILE,
    FEEDBACK_FILE,
    APPEALS_FILE,
    PREFS_FILE,
    SHIFT_NOTES_FILE,
    ALERTS_FILE,
    MAX_EVENTS,
    MAX_FEEDBACK,
    FEEDBACK_COOLDOWN_MS,
    EnforcementEvent,
    loadEvents,
    appendEvent,
    NoteEntry,
    loadNotes,
    saveNote,
    loadNoteHistory,
    appendNoteHistory,
    PlayerEntry,
    loadKnownPlayers,
    saveKnownPlayers,
    recordPlayer,
    setPlayerTags,
    compileChatFilters,
    WatchEntry,
    loadWatchListFile,
    saveWatchList,
    ReleaseRequest,
    loadReleaseQueue,
    addToReleaseQueue,
    respondToReleaseRequest,
    PersistedAppeal,
    persistAppeal,
    isWithinSchedule,
    loadScheduledMessages,
    saveScheduledMessages,
    loadCellAssignments,
    saveCellAssignments,
    FeedbackEntry,
    loadFeedback,
    appendFeedback,
    dismissFeedbackEntry,
    AlertRecord,
    loadAlerts,
    appendAlert,
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Map code exported from BC. Format is "<main_data>@<minimap_data>".
// Only the part before "@" is the actual map JSON.
// This is the built-in default; it can be overridden at runtime via the admin panel.
const DEFAULT_MAP_CODE =
    "N4IgKgngDgpiBcICCAbA7gQwgZxAGnAEsUZdFBL4HMCwQSm62uhy2wJ+A2WrA6EG6t4AmBvACYjRYocNGSRVdi04A0pbyoC+vSkM3jpEqmKoAQ40MXL+g/eL0rbd3p2OHTShfY3ktn6gA8//gICuJxcleW4eKx1AmP9gkzMFQA4QV3NNdKpY2K4xRJTU+ySi4qpiksy/KkAf4Bra2qpUtzsAGNa2qjb2ip8jJz7DRPNbTtaOkd44/r6GgrsfcZHmib9HKeNqgDsNmvtFsc7lnwBrtfXsc/P3AAKbq5Vbu/tTwyoLy6otz6/vz8AhEC/emsjm9sLwvo0FBsId8uBE4Zx3B9PtCIf9Pt0YoiftivmithjAojOEcScTSYi8RsCQEySSlINGt17JF4REuCS6QoGQU4nMeh1OM1BcKhRyjvTbAjEXzeHc5VR5ZLuIAqCFVvDFGs1Wu1R1hnFVqo2J2eJueurshpOOut2sMRzhvDVJy4Sql0vdbMNRpeMyGrl9Af9VCteqoauDPtmgeU/qDRgcCPDEd4UdjMfTTSt5qOhvsAC+C3mVIWqCWywX1XaxV6bbWtYZGsqtsbTa2nKtG0a692xQ3UmzzdKOcGSSP7cOIxqFA3bIZCwXIxno5mq9rOHm5/O58ud7wfSojoAT8GPuo3UyLabcl8rg+Dh4Uh/tpYXJbd7vfR5P68Lm4rPY5dq2Bq34viWbZTLewHPhuJZjv+t74CAADyABGABWMAAMYAC5kCAgBjMPhgBr0IRJHEYR1iUVR1E0SIgAnQHRgBjQIAYCD0UxrGAAfQgC9MPhgB9MEIVRCEkYgAEWiBRFG0VJ0mUYAdfDWIA1fAiEpYgAKViL81ESfhQg6TJbF0dYHFCIAATBCMZ+k0QA6UINnWIJLCsZZznOfJ4hueIJmyYATTDmUIbnCUImnWE5SSAAggIihRF1GAHqAQhxS5+mMYxYgKPpgkiCwIgZUIWViB5BkiIASciAGgQJVFQViVCIA9+A0VYaXWIAODBlWVjUcc1LWNaIlXWD1NEMYZ+XiAAS0Io3DSwgAkICIgB34FJABBi3zaIS3LbVtGAC3wVVScxeViIF220ZpwUiL55kURtM1XZd11CIArfCAMnIgBt8IdOVVbJbkvV9QjfWIABlf2HUDQiALigogPXdgBYoE9D1UQ9JWAGnIiPI0jD2NQpXXA0DgCr4FjMm43jLmAGogKkiIA6iBCEpgCaIJTQiANogtOALogtMiIA9fBUQThPOTUO1UYAPTBCGdiU5SLog5YA2+AyIRe2iIAtfCQ0ILUlUIRGK2VavKy1GviMljENdjgDr4Fzc2UZzhMqVcAAlQiADvgIhm3jJvWAj4iAFXwD0PQjsOuyIWt++rWtUXNM28T7qvi6pCiqZLqtBaIJ0J5ZgACgAAVYAxkADWnKdJ1zuc0YAW+CiERgBMEIAbICl0I5fF6rgAaILTgBaILTgA6ILTgB6ICzQjszROfl5XFc53nIi973hMbEI2CiGXFdV3jIAAL5AA===";

// Slots that are definitely not clothing (body, expression, restraints, etc.)
// Everything else is checked for latex, including Echo/Luzi custom slots.
const NON_CLOTHING_SLOTS = new Set([
    "Height",
    "Emoticon",
    "Eyes",
    "Eyes2",
    "Mouth",
    "Head",
    "Ears",
    "TailStraps",
    "Wings",
    "FacialHair",
    "EyeShadow",
    "Blush",
    "Fluffy",
    "ArmsLeft",
    "ArmsRight",
    "BodyLower",
    "BodyUpper",
    "HairBack",
    "HairFront",
    "HairFront2",
    "ItemNeck",
    "ItemNeckAccessories",
    "ItemNeckRestraints",
    "ItemMouth",
    "ItemMouth2",
    "ItemMouth3",
    "ItemEars",
    "ItemEyes",
    "ItemEyes2",
    "ItemEyeLids",
    "ItemNose",
    "ItemHead",
    "ItemHood",
    "ItemArms",
    "ItemHands",
    "ItemHandheld",
    "ItemTorso",
    "ItemTorso2",
    "ItemPelvis",
    "ItemVulva",
    "ItemVulvaPiercings",
    "ItemButt",
    "ItemLegs",
    "ItemFeet",
    "ItemBoots",
    "ItemAddon",
    "ItemDevices",
]);

/** Convert the stored `restrain_mode` config value to a canonical enforcement mode string. */
function toEnforcementMode(
    value: boolean | "none" | undefined,
): "kick" | "restrain" | "none" {
    if (value === "none") return "none";
    if (value === true) return "restrain";
    return "kick";
}

function isWearingLatex(
    character: API_Character,
    extraKeywords: string[] = [],
): boolean {
    const keywords = ["latex", ...extraKeywords];
    return character.Appearance.allItems().some((item) => {
        if (NON_CLOTHING_SLOTS.has(item.Group)) return false;
        const nameLower = item.Name.toLowerCase();
        return keywords.some((kw) => nameLower.includes(kw));
    });
}

/**
 * Returns the clothing slot names that contain a non-latex item
 * (i.e. have something equipped but it isn't latex). Helps players know
 * which specific slot they need to change.
 */
function getMissingLatexSlots(
    character: API_Character,
    extraKeywords: string[] = [],
): string[] {
    const keywords = ["latex", ...extraKeywords];
    const missing: string[] = [];
    for (const item of character.Appearance.allItems()) {
        if (NON_CLOTHING_SLOTS.has(item.Group)) continue;
        const nameLower = item.Name.toLowerCase();
        const isLatex = keywords.some((kw) => nameLower.includes(kw));
        if (!isLatex) missing.push(item.Group);
    }
    return missing;
}

export interface ActiveEnforcement {
    memberNumber: number;
    name: string;
    kickAt: number;
}

// ── Bot command registry ──────────────────────────────────────
// This is the authoritative list used by GET /api/commands and the
// Commands tab in the admin panel.  Keep it in sync with the dispatch
// chain in handleMessageContent().

export interface BotCommand {
    /** Full command string, e.g. "/bot help" */
    command: string;
    /** Argument placeholder, e.g. "<memberNumber>" */
    args?: string;
    /** One-line description shown in the panel and API response */
    description: string;
    /** "player" = available to everyone; "admin" = wardens only */
    role: "player" | "admin";
    /** Grouping label for admin commands */
    category?: string;
}

export const VOIDPRISON_COMMANDS: BotCommand[] = [
    // ── Player commands ───────────────────────────────────────
    { command: "/bot help",       description: "Show available commands. Use /bot help <command> for details on a specific command.",  role: "player" },
    { command: "/bot rules",      description: "Show room rules",                                      role: "player" },
    { command: "/bot check",      description: "Check your dress-code compliance",                     role: "player" },
    { command: "/bot status",     description: "Show your current offense count, kick timer, and detention status",  role: "player" },
    { command: "/bot mytime",     description: "Show your countdown until kick",                       role: "player" },
    { command: "/bot myoffenses", description: "Show your current offense count",                     role: "player" },
    { command: "/bot myinfo",     description: "Show your full player status summary",                 role: "player" },
    { command: "/bot roominfo",   description: "Show an overview of the room",                         role: "player" },
    { command: "/bot release",    description: "Request release from detention",                       role: "player" },
    { command: "/bot appeal",     args: "<reason>",   description: "Appeal your detention with a reason",  role: "player" },
    { command: "/bot queue",      description: "Check your position in the release queue",             role: "player" },
    { command: "/bot wardens",    description: "List on-duty wardens",                                 role: "player" },
    { command: "/bot time",       description: "Show current UTC time and schedule status",            role: "player" },
    { command: "/bot schedule",   description: "Show the room open/closed schedule",                   role: "player" },
    { command: "/bot uniform",    description: "Apply the guard outfit",                               role: "player" },
    { command: "/bot inmate",     description: "Apply the inmate outfit",                              role: "player" },
    // ── Admin: Enforcement ───────────────────────────────────
    { command: "/bot status",            description: "Show current enforcement status and active timers",      role: "admin", category: "Enforcement" },
    { command: "/bot stats",             args: "[days]", description: "Show offense statistics for the last N days (default 1)",  role: "admin", category: "Enforcement" },
    { command: "/bot warn",              args: "<#>",    description: "Issue a formal warning to a player",                        role: "admin", category: "Enforcement" },
    { command: "/bot pardon",            args: "<#>",    description: "Release or unrestrain a player",                            role: "admin", category: "Enforcement" },
    { command: "/bot offenses",          args: "<#>",    description: "Show a player's offense count",                             role: "admin", category: "Enforcement" },
    { command: "/bot offenses clear",    args: "<#>",    description: "Clear a player's offense record",                           role: "admin", category: "Enforcement" },
    { command: "/bot set kick",          args: "<minutes>", description: "Set the kick timer in minutes",                          role: "admin", category: "Enforcement" },
    { command: "/bot set warn",          args: "<minutes>", description: "Set the warn timer in minutes",                          role: "admin", category: "Enforcement" },
    { command: "/bot detain",            args: "<#>",    description: "Detain (restrain) a player",                                role: "admin", category: "Enforcement" },
    { command: "/bot unrestrain",        args: "<#>",    description: "Release a player from restraint",                           role: "admin", category: "Enforcement" },
    { command: "/bot restrain-time",     args: "<#> <minutes>", description: "Set a timed auto-release for a restrained player",   role: "admin", category: "Enforcement" },
    { command: "/bot lockdown",          args: "[on|off|code-red]", description: "Toggle, activate, or trigger emergency lockdown", role: "admin", category: "Enforcement" },
    { command: "/bot kick",              args: "<#>",    description: "Kick a player without recording an offense",                role: "admin", category: "Enforcement" },
    { command: "/bot inmates",           description: "List all currently detained players",                                        role: "admin", category: "Enforcement" },
    { command: "/bot cooldown",          args: "<minutes>", description: "Set the bot command cooldown",                            role: "admin", category: "Enforcement" },
    { command: "/bot announce",          args: "<text>", description: "Broadcast a message to the room",                           role: "admin", category: "Enforcement" },
    // ── Admin: Allowlist ─────────────────────────────────────
    { command: "/bot allowlist list",    description: "Show the current allowlist",                                                 role: "admin", category: "Allowlist" },
    { command: "/bot allowlist add",     args: "<#>",    description: "Add a member to the allowlist",                             role: "admin", category: "Allowlist" },
    { command: "/bot allowlist remove",  args: "<#>",    description: "Remove a member from the allowlist",                        role: "admin", category: "Allowlist" },
    { command: "/bot tempallow",         args: "<#> [minutes]", description: "Grant a temporary allowlist exemption",              role: "admin", category: "Allowlist" },
    // ── Admin: Bans ───────────────────────────────────────────
    { command: "/bot ban",               args: "<#> [reason]", description: "Ban a member from the room",                          role: "admin", category: "Bans" },
    { command: "/bot unban",             args: "<#>",    description: "Remove a ban",                                              role: "admin", category: "Bans" },
    { command: "/bot ban list",          description: "List all banned members",                                                    role: "admin", category: "Bans" },
    // ── Admin: Trust ──────────────────────────────────────────
    { command: "/bot trust add",         args: "<#>",    description: "Grant a player the trusted-inmate status",                  role: "admin", category: "Trust" },
    { command: "/bot trust remove",      args: "<#>",    description: "Revoke trusted-inmate status",                              role: "admin", category: "Trust" },
    // ── Admin: Watch list ─────────────────────────────────────
    { command: "/bot watch add",         args: "<#>",    description: "Add a member to the watch list",                            role: "admin", category: "Watch List" },
    { command: "/bot watch remove",      args: "<#>",    description: "Remove a member from the watch list",                       role: "admin", category: "Watch List" },
    { command: "/bot watch list",        description: "Show the current watch list",                                                role: "admin", category: "Watch List" },
    // ── Admin: Notes ──────────────────────────────────────────
    { command: "/bot note",              args: "<#> <text>", description: "Add or update a note for a player",                     role: "admin", category: "Notes" },
    // ── Admin: Cell management ────────────────────────────────
    { command: "/bot cell assign",       args: "<#> [cellName]", description: "Assign a player to a cell (by position or name)",   role: "admin", category: "Cells" },
    { command: "/bot cell unassign",     args: "<#>",    description: "Remove a player's cell assignment",                         role: "admin", category: "Cells" },
    { command: "/bot cell list",         description: "List all cell assignments",                                                  role: "admin", category: "Cells" },
    { command: "/bot cell teleport",     args: "<#> <cellName>", description: "Teleport a player to a named cell",                 role: "admin", category: "Cells" },
    // ── Admin: Schedule ───────────────────────────────────────
    { command: "/bot schedule override open",   description: "Override the schedule — force room open",                            role: "admin", category: "Schedule" },
    { command: "/bot schedule override closed", description: "Override the schedule — force room closed",                          role: "admin", category: "Schedule" },
    { command: "/bot schedule override clear",  description: "Clear the schedule override",                                        role: "admin", category: "Schedule" },
    // ── Admin: VOP integration ────────────────────────────────
    { command: "/bot vop lookup",        args: "<#>",    description: "Look up an inmate in the VOP database",                     role: "admin", category: "VOP Integration" },
    { command: "/bot vop intake",        args: "<#>",    description: "Record an inmate intake in VOP",                            role: "admin", category: "VOP Integration" },
    { command: "/bot vop release",       args: "<#>",    description: "Record an inmate release in VOP",                           role: "admin", category: "VOP Integration" },
    { command: "/bot vop goodtime",      args: "<#> <minutes>", description: "Adjust a player's good-time minutes in VOP",        role: "admin", category: "VOP Integration" },
    // ── Admin: Alert ACK ─────────────────────────────────────
    { command: "/bot ack",               description: "Acknowledge and dismiss all pending high-severity alerts",                    role: "admin", category: "Alerts" },
    { command: "/bot dm",  args: "<#> <message>",  description: "Relay a private message to an inmate on behalf of the warden",  role: "admin", category: "Enforcement" },
    { command: "/bot poll", args: "[reason]",       description: "Request a democratic release poll (detained players only)",       role: "player" },
    { command: "/bot vote", args: "yes|no <#>",    description: "Vote on a release poll",                                          role: "admin", category: "Enforcement" },
    { command: "/bot feedback", args: "<text>",    description: "Submit anonymous feedback to the wardens (once per 15 min)",       role: "player" },
];

export class VoidPrison extends LogicBase {
    public static description = `Void Prison Latex Enforcer
===========================

This room enforces a latex dress code.

When you enter, you will receive a whisper warning if you are not wearing
latex clothing. You have a set time to put on latex or you will be kicked.

Room admins and allowlisted members are exempt from enforcement.
`;

    private kickTimers: Map<number, ReturnType<typeof setTimeout>> = new Map();
    private warnTimers: Map<number, ReturnType<typeof setTimeout>> = new Map();
    private kickAt: Map<number, number> = new Map();
    private enforcedNames: Map<number, string> = new Map();

    /** Members whose initial map position has already been recorded this session. */
    private charFirstPosSeen: Set<number> = new Set();
    /** Members who have already received a wall-phase warning this session. */
    private wallPhaseWarned: Set<number> = new Set();
    /** Keys held by each character this session (tracked via movement over key tiles). */
    private characterKeys: Map<number, Set<"bronze" | "silver" | "gold">> =
        new Map();
    /** Number of door-without-key warnings issued this session per member. */
    private doorWarnCounts: Map<number, number> = new Map();
    /**
     * Last sign text logged per target character (keyed by target MemberNumber).
     * Used to suppress duplicate log entries when BC re-syncs the same sign.
     */
    private lastSignText: Map<number, string> = new Map();

    private kickMs: number;
    private warnMs: number;
    private joinDelayMs: number;
    private allowlist: Set<number>;
    /** Maps banned member number to optional ban metadata (reason, expiry). */
    private banList: Map<number, { reason?: string; expires_at?: number }>;
    private escapedInmates: Set<number> = new Set();
    private knownWardens: Set<number> = new Set();
    private vopDbPath: string | null;
    private guardOutfit: string | null;
    private inmateOutfit: string | null;
    private restrainOutfit: string | null;
    private restrainMode: "kick" | "restrain" | "none";
    private approvedKeywords: string[];
    private joinAnnouncement: string | null;
    private joinAnnouncementEnabled: boolean;
    /** Active map code (LZ-base64). Can be updated at runtime via the admin panel. */
    private mapCode: string;
    /** Members who already saw the join announcement this session. */
    private announcedTo: Set<number> = new Set();
    /** Offense counts persisted in OFFENSES_FILE. */
    private offenseCounts: Map<number, number> = new Map();
    /**
     * Timestamp (ms) of the **previous** offense for each player.
     * Updated by `recordOffense` before overwriting `offenseTimestamps`.
     * Used to implement the `within_minutes` tier constraint.
     */
    private previousOffenseTs: Map<number, number> = new Map();
    /** Timestamp (ms) of the most recent offense per player. */
    private offenseTimestamps: Map<number, number> = new Map();
    /** Number of offenses before a member is auto-banned. Default: 2. */
    private autoBanOffenses: number;
    private readonly homePos: { X: number; Y: number };
    private readonly startedAt = Date.now();

    private statusInterval: ReturnType<typeof setInterval> | null = null;
    private cmdInterval: ReturnType<typeof setInterval> | null = null;
    private vopCheckInterval: ReturnType<typeof setInterval> | null = null;
    private discord: DiscordNotifier | null = null;
    private vopApi: VopApiClient | null = null;
    /** The admin-configured room description, without the live guard-count suffix. */
    private baseDescription: string = "";

    // ── Lockdown mode ─────────────────────────────────────────────────────────
    /** Whether lockdown mode is currently active. */
    private lockdownActive = false;
    /** Kick timer (ms) saved before lockdown was activated, for restore on deactivate. */
    private preKickMs = 0;
    /** Warn timer (ms) saved before lockdown was activated, for restore on deactivate. */
    private preWarnMs = 0;
    /** Message posted to public chat when lockdown is activated. */
    private lockdownMessage: string | null = null;

    // ── Config hot-reload ─────────────────────────────────────────────────────
    private cfgReloadDebounce: ReturnType<typeof setTimeout> | null = null;

    // ── Description debounce ──────────────────────────────────────────────────
    /** Pending timer for the next debounced description push to the server. */
    private descriptionDebounce: ReturnType<typeof setTimeout> | null = null;
    /** The last full description string successfully pushed to the BC server. */
    private lastDescriptionSent: string | null = null;

    // ── Temp allowlist ────────────────────────────────────────────────────────
    /** Members on a time-limited allowlist: memberNumber → expiry timestamp. */
    private allowlistTemp: Map<number, number> = new Map();

    // ── Restraint auto-release ────────────────────────────────────────────────
    /** Timestamp (ms) when each member was last detained. */
    private restrainedAt: Map<number, number> = new Map();
    /** Optional warden-supplied reason for detention, keyed by member number. */
    private restrainReasons: Map<number, string> = new Map();
    /** Auto-release timer (ms). 0 = disabled. */
    private restrainReleaseMs: number = 0;

    // ── Recurring announcements ───────────────────────────────────────────────
    private announcementTimers: Array<ReturnType<typeof setInterval>> = [];
    /** Raw announcement config (so getConfig() can return it). */
    private currentAnnouncements: RecurringAnnouncement[] = [];

    // ── Chat filters ──────────────────────────────────────────────────────────
    /** Compiled chat filter rules. */
    private chatFilters: Array<{
        re: RegExp;
        action: "warn" | "kick" | "ban";
        reason: string;
    }> = [];
    /** Number of chat-filter violations per member this session. */
    private chatViolationCounts: Map<number, number> = new Map();

    // ── New feature flags ─────────────────────────────────────────────────────
    private tileHeatmap: Map<string, number> = new Map();
    private chatLog: Array<{ ts: number; sender: string; mn: number; text: string }> = [];
    private readonly CHAT_LOG_MAX = 200;
    private activePolls: Map<number, {
        pollId: string; reason: string; votes: Map<number, boolean>; expiresAt: number; warnedWardens: Set<number>;
    }> = new Map();
    private quietHoursEnabled = false;
    private quietHoursStart = "22:00";
    private quietHoursEnd = "08:00";
    private wardenDmRelayEnabled = false;
    private inmateProfileEnabled = false;
    private releasePollEnabled = false;
    private releasePollMinWardens = 1;
    private releasePollDurationMs = 5 * 60_000;
    private heatmapEnabled = false;
    private identityLookupEnabled = false;
    private identityLookupUrl = "";
    private chatMonitorEnabled = false;
    private doorEnforcementEnabled = true;
    /** When true, assigning an inmate to a cell locks its door tiles to admin-only. */
    private cellDoorLockEnabled = false;
    /** When true, Discord is notified when a cell zone reaches max capacity. */
    private discordCellCapacityAlert = false;
    /**
     * Per-cell record of the original map object Style at each door tile, so we
     * can restore them when the cell becomes unoccupied.
     * Key: cellId → Map<"x,y" → original Style or null (= no object)>
     */
    private cellDoorOriginals: Map<string, Map<string, string | null>> = new Map();

    // ── Trust tiers ───────────────────────────────────────────────────────────
    /** Members with an extended grace period multiplier. */
    private trustedMembers: Set<number> = new Set();
    /** Multiplier applied to kick/warn timers for trusted members. */
    private trustMultiplier: number = 2;

    // ── Offense tiers ─────────────────────────────────────────────────────────
    /** Multi-step escalation ladder; null → fall back to autoBanOffenses. */
    private offenseTiers: OffenseTier[] | null = null;

    // ── Warden duty announcements ─────────────────────────────────────────────
    private wardenDutyAnnouncements: boolean = false;
    private wardenOnDutyMsg: string | null = null;
    private wardenOffDutyMsg: string | null = null;

    // ── Per-player command cooldown ───────────────────────────────────────────
    private lastCommandAt: Map<number, number> = new Map();
    private commandCooldownMs = 3_000;
    private commandCooldownFeedback = true;

    // ── Unknown-command message ───────────────────────────────────────────────
    private unknownCommandMessage =
        "Unknown command. Type /bot help for the list of commands.";

    // ── Graceful shutdown ─────────────────────────────────────────────────────
    private shutdownMessage: string | null = null;

    // ── Parole / good-time system ─────────────────────────────────────────────
    /**
     * Minutes of good time required for parole eligibility.
     * 0 = disabled (no parole tracking).
     */
    private paroleThresholdMinutes: number = 0;
    /** Unix timestamp (ms) when each player entered the room this session. */
    private sessionEnterAt: Map<number, number> = new Map();

    // ── Good-time auto-reward ─────────────────────────────────────────────────
    /**
     * Good-time minutes required to earn a temp-allowlist reward.
     * 0 = disabled.
     */
    private goodTimeRewardMinutes: number = 0;
    /**
     * Hours of temp-allowlist access granted when the good-time reward triggers.
     * Default: 2.
     */
    private goodTimeRewardHours: number = 2;
    /** Members who have already been rewarded this session so we don't repeat. */
    private goodTimeRewarded: Set<number> = new Set();

    // ── Appeal cooldown ───────────────────────────────────────────────────────
    /** Cooldown between consecutive appeals per player (ms). 0 = disabled. */
    private appealCooldownMs: number = 0;
    /** Unix timestamp (ms) of the last appeal submitted by each player. */
    private lastAppealAt: Map<number, number> = new Map();

    // ── Code Red ──────────────────────────────────────────────────────────────
    /** Custom message for /bot lockdown code-red. Null = use built-in message. */
    private lockdownMessageCodeRed: string | null = null;

    // ── Cell zone system ──────────────────────────────────────────────────────
    /** Cell zone definitions loaded from config. */
    private cellZones: Map<string, CellZone> = new Map();
    /** Per-inmate assigned cell ID. */
    private cellAssignments: Map<number, string> = new Map();
    /** How long (ms) a player has to return to their cell before being kicked. 0 = disabled. */
    private cellReturnMs: number = 0;
    /** Active out-of-cell timers: memberNumber → timer handle. */
    private outOfCellTimers: Map<number, ReturnType<typeof setTimeout>> = new Map();
    /** Tracks whether an out-of-cell warning has been sent (so we only warn once). */
    private outOfCellWarnSent: Set<number> = new Set();
    /** Fixed initial wait (ms) after join to let BC hydrate the player's map position. */
    private readonly cellJoinHydrationMs: number = 2_000;
    /**
     * Seconds between the warning whisper and the actual teleport when a
     * rejoining inmate is outside their assigned cell.  0 = feature disabled.
     */
    private cellJoinRelocateSeconds: number = 10;
    /** Distance in tiles considered "near" an assigned cell on rejoin checks. */
    private readonly cellJoinNearPaddingTiles: number = 1;

    // ── Auto-release 5-minute warning ─────────────────────────────────────────
    /** Members who have already received the "5-min left" auto-release warning. */
    private restrainWarnSent: Set<number> = new Set();

    // ── VOP inmate status cache ───────────────────────────────────────────────
    /** Cached VOP status per member number: 'escaped' | 'incarcerated'. Cleared on leave. */
    private inmateStatusCache: Map<number, string> = new Map();

    // ── Watch list ────────────────────────────────────────────────────────────
    /** Members flagged for soft-watch: wardens are whispered on join. Mapped mn → WatchEntry. */
    private watchList: Map<number, WatchEntry> = new Map();

    // ── Reconnect replay protection ────────────────────────────────────────────
    /**
     * Monotonically incrementing counter.  Incremented each time the bot
     * successfully rejoins a room (RoomCreate / RoomJoin).  Enforcement timers
     * capture the session ID at creation time and no-op if the current ID has
     * changed, preventing stale callbacks from firing after a reconnect.
     */
    private sessionId: number = 0;

    // ── Warden ACK system ─────────────────────────────────────────────────────
    /** Timeout (ms) before an un-ACKed alert is re-sent.  0 = disabled. */
    private ackTimeoutMs: number = 0;
    /** Alert event types that require warden ACK. */
    private ackRequiredEvents: Set<string> = new Set();
    /**
     * Active pending ACK records.
     * key = alert key string, value = { timer, raisedAt, description, eventType }
     */
    private pendingAcks: Map<string, {
        timer: ReturnType<typeof setTimeout>;
        raisedAt: number;
        description: string;
        eventType: string;
    }> = new Map();

    // ── Room schedule ─────────────────────────────────────────────────────────
    private scheduleEnabled: boolean = false;
    private scheduleTimezone: string = "UTC";
    private scheduleWindows: ScheduleWindow[] = [];
    /** Whether schedule override is active (keeps room open/closed regardless). */
    private scheduleOverride: "open" | "closed" | null = null;
    /** Whether the bot currently considers the room to be in scheduled open hours. */
    private scheduleIsOpen: boolean = true;
    private scheduleInterval: ReturnType<typeof setInterval> | null = null;

    // ── Maintenance window ────────────────────────────────────────────────────
    private maintenanceWindow: MaintenanceWindow | null = null;
    /** Whether the room is currently inside a maintenance window. */
    private maintenanceActive: boolean = false;
    private maintenanceInterval: ReturnType<typeof setInterval> | null = null;

    // ── Housekeeping ──────────────────────────────────────────────────────────
    private housekeepingInterval: ReturnType<typeof setInterval> | null = null;

    // ── Scheduled message dispatcher ─────────────────────────────────────────
    private scheduledMsgInterval: ReturnType<typeof setInterval> | null = null;
    /** Path to the config file so the dispatcher can mark messages as sent. */
    private _cfgFilePath: string | null = null;

    // ── Configurable cell messages ────────────────────────────────────────────
    /** Whisper when inmate returns to cell. Null = use built-in default. */
    private cellReturnMessage: string | null = null;
    /** Whisper when inmate leaves cell. Supports {cell} and {minutes}. Null = use default. */
    private cellViolationWarnMessage: string | null = null;
    /** Whisper when inmate rejoins outside cell. Supports {cell} and {seconds}. Null = use default. */
    private cellRejoinMessage: string | null = null;
    /** Whisper when inmate is assigned to a cell. Supports {cell}. Null = use default. */
    private cellAssignedMessage: string | null = null;

    // ── Player feedback ───────────────────────────────────────────────────────
    /** Timestamp of last feedback submission per member number, for rate-limiting. */
    private lastFeedbackAt: Map<number, number> = new Map();

    public constructor(
        private conn: API_Connector,
        cfg: VoidPrisonConfig,
        discord?: DiscordNotifier,
        roomDescription?: string,
    ) {
        super();

        // Initialise data directory before any persistence I/O.
        initDataDir(cfg.data_dir ?? "./data");

        this.discord = discord ?? null;

        if (cfg.vop_api_url && cfg.vop_api_key) {
            this.vopApi = new VopApiClient(cfg.vop_api_url, cfg.vop_api_key);
        }

        // Forward Discord replies to release requests back to the requesting player.
        if (this.discord) {
            this.discord.onReleaseReply = (memberNumber, text, wardenName) => {
                const char = this.findCharacter(memberNumber);
                if (char) {
                    this.sendWhisper(
                        char,
                        `[Discord — ${wardenName}]: ${text}`,
                    );
                }
            };

            // Handle slash commands from Discord wardens.
            this.discord.onSlashCommand = (action, memberNumber, reason, respondFn) => {
                switch (action) {
                    case "kick": {
                        const target = this.findCharacter(memberNumber);
                        if (target) {
                            target.Kick();
                            void respondFn(`✅ Kicked member #${memberNumber}.`);
                        } else {
                            void respondFn(`⚠️ Member #${memberNumber} is not in the room.`);
                        }
                        break;
                    }
                    case "warn": {
                        const target = this.findCharacter(memberNumber);
                        if (target) {
                            this.sendWhisper(
                                target,
                                reason
                                    ? `⚠️ Warning from a warden: ${reason}`
                                    : "⚠️ Warning: Please comply with the room dress code immediately.",
                            );
                            appendEvent({
                                timestamp: Date.now(),
                                playerName: target.Name,
                                memberNumber,
                                action: "manual_warn",
                                reason: reason ?? "Discord slash command",
                                warden: "Discord",
                            });
                            void respondFn(`✅ Warned member #${memberNumber} (${target.Name}).`);
                        } else {
                            void respondFn(`⚠️ Member #${memberNumber} is not in the room.`);
                        }
                        break;
                    }
                    case "lookup": {
                        const offenses = this.offenseCounts.get(memberNumber) ?? 0;
                        const banned = this.banList.has(memberNumber);
                        const allowlisted = this.allowlist.has(memberNumber);
                        const enforced = this.kickAt.has(memberNumber);
                        const detained = this.restrainedAt.has(memberNumber);
                        const parts = [
                            `Member #${memberNumber}:`,
                            `Offenses: ${offenses}`,
                            `Banned: ${banned ? "Yes" : "No"}`,
                            `Allowlisted: ${allowlisted ? "Yes" : "No"}`,
                            `Enforced: ${enforced ? "Yes" : "No"}`,
                            `Detained: ${detained ? "Yes" : "No"}`,
                        ];
                        void respondFn(parts.join("\n"));
                        break;
                    }
                }
            };
        }

        this.kickMs = (cfg.kick_minutes ?? 3) * 60 * 1000;
        this.warnMs = (cfg.warn_minutes ?? 2) * 60 * 1000;
        this.joinDelayMs = (cfg.join_delay_seconds ?? 4) * 1000;
        this.allowlist = new Set(cfg.allowlist ?? []);
        this.banList = new Map(
            (cfg.ban_list ?? []).map((e) =>
                typeof e === "number"
                    ? ([e, {}] as [number, { reason?: string; expires_at?: number }])
                    : ([e.memberNumber, { reason: e.reason, expires_at: e.expires_at }] as [
                          number,
                          { reason?: string; expires_at?: number },
                      ]),
            ),
        );
        this.vopDbPath = cfg.vop_db_path ?? null;
        this.guardOutfit = cfg.guard_outfit ?? null;
        this.inmateOutfit = cfg.inmate_outfit ?? null;
        this.restrainOutfit = cfg.restrain_outfit ?? null;
        this.restrainMode = toEnforcementMode(cfg.restrain_mode);
        this.approvedKeywords = (cfg.approved_keywords ?? []).map((k) =>
            k.toLowerCase(),
        );
        this.joinAnnouncement = cfg.join_announcement ?? null;
        this.joinAnnouncementEnabled = cfg.join_announcement_enabled ?? false;
        this.mapCode = cfg.map_code ?? DEFAULT_MAP_CODE;
        this.lockdownMessage = cfg.lockdown_message ?? null;
        this.autoBanOffenses = cfg.auto_ban_offenses ?? 2;
        this.homePos = { X: cfg.home_x ?? 0, Y: cfg.home_y ?? 0 };
        this.quietHoursEnabled = cfg.quiet_hours?.enabled ?? false;
        this.quietHoursStart = cfg.quiet_hours?.start ?? "22:00";
        this.quietHoursEnd = cfg.quiet_hours?.end ?? "08:00";
        this.wardenDmRelayEnabled = cfg.warden_dm_relay_enabled ?? false;
        this.inmateProfileEnabled = cfg.inmate_profile_enabled ?? true;
        this.releasePollEnabled = cfg.release_poll_enabled ?? false;
        this.releasePollMinWardens = cfg.release_poll_min_wardens ?? 1;
        this.releasePollDurationMs = (cfg.release_poll_duration_minutes ?? 5) * 60_000;
        this.heatmapEnabled = cfg.heatmap_enabled ?? false;
        this.identityLookupEnabled = cfg.identity_lookup_enabled ?? false;
        this.identityLookupUrl = cfg.identity_lookup_url ?? "";
        this.chatMonitorEnabled = cfg.chat_monitor_enabled ?? false;
        this.doorEnforcementEnabled = cfg.door_enforcement_enabled ?? true;
        this.cellDoorLockEnabled = cfg.cell_door_lock_enabled ?? false;
        this.discordCellCapacityAlert = cfg.discord_cell_capacity_alert ?? false;

        // New features
        this.offenseTiers = cfg.offense_tiers ?? null;
        this.restrainReleaseMs = (cfg.restrain_minutes ?? 0) * 60_000;
        this.trustedMembers = new Set(cfg.trusted_members ?? []);
        this.trustMultiplier = cfg.trust_multiplier ?? 2;
        this.wardenDutyAnnouncements = cfg.warden_duty_announcements ?? false;
        this.wardenOnDutyMsg = cfg.warden_on_duty_message ?? null;
        this.wardenOffDutyMsg = cfg.warden_off_duty_message ?? null;
        this.chatFilters = compileChatFilters(cfg.chat_filters ?? []);
        this.setupRecurringAnnouncements(cfg.announcements ?? []);

        // QoL config fields
        this.commandCooldownMs = (cfg.command_cooldown_seconds ?? 3) * 1000;
        this.commandCooldownFeedback = cfg.command_cooldown_feedback ?? true;
        if (cfg.unknown_command_message) {
            this.unknownCommandMessage = cfg.unknown_command_message;
        }
        this.shutdownMessage = cfg.shutdown_message ?? null;

        // Parole / good-time system — accept both parole_minutes and parole_threshold_minutes
        this.paroleThresholdMinutes = cfg.parole_minutes ?? cfg.parole_threshold_minutes ?? 0;
        this.goodTimeRewardMinutes = cfg.good_time_reward_minutes ?? 0;
        this.goodTimeRewardHours = cfg.good_time_reward_hours ?? 2;

        // Appeal cooldown
        this.appealCooldownMs = (cfg.appeal_cooldown_minutes ?? 0) * 60_000;

        // Code Red
        this.lockdownMessageCodeRed = cfg.lockdown_message_code_red ?? null;

        // Warden ACK system
        this.ackTimeoutMs = (cfg.ack_timeout_minutes ?? 0) * 60_000;
        if (this.ackTimeoutMs > 0) {
            const defaultEvents = ["escaped_alert"];
            this.ackRequiredEvents = new Set(cfg.ack_required_events ?? defaultEvents);
        }

        // Cell zone system
        for (const zone of (cfg.cell_zones ?? [])) {
            if (zone.id) this.cellZones.set(zone.id, zone);
        }
        // Load cell assignments from config.json first, then overlay with persisted file
        for (const [mn, cellId] of Object.entries(cfg.cell_assignments ?? {})) {
            const n = parseInt(mn, 10);
            if (!isNaN(n) && n > 0 && cellId) this.cellAssignments.set(n, cellId);
        }
        for (const [mn, cellId] of loadCellAssignments()) {
            if (cellId) this.cellAssignments.set(mn, cellId);
        }
        this.cellReturnMs = (cfg.cell_return_minutes ?? 2) * 60_000;
        this.cellJoinRelocateSeconds = cfg.cell_join_relocate_seconds ?? 10;

        // Configurable cell messages
        this.cellReturnMessage = cfg.cell_return_message ?? null;
        this.cellViolationWarnMessage = cfg.cell_violation_warn_message ?? null;
        this.cellRejoinMessage = cfg.cell_rejoin_message ?? null;
        this.cellAssignedMessage = cfg.cell_assigned_message ?? null;

        // Startup config validation
        this.validateConfig(cfg);

        // Watch list — seed from config (plain number array) then merge persisted entries
        const now = Date.now();
        for (const mn of (cfg.watch_list ?? [])) {
            if (typeof mn === "number" && mn > 0) this.watchList.set(mn, { mn });
        }

        // Room schedule
        this.scheduleEnabled = cfg.schedule?.enabled ?? false;
        this.scheduleTimezone = cfg.schedule?.timezone ?? "UTC";
        this.scheduleWindows = cfg.schedule?.windows ?? [];
        if (this.scheduleEnabled) {
            this.startScheduleChecker();
        }

        // Maintenance window
        this.maintenanceWindow = cfg.maintenance_window ?? null;
        if (this.maintenanceWindow?.enabled) {
            this.startMaintenanceChecker();
        }

        // Housekeeping
        if (cfg.housekeeping) {
            this.startHousekeeping(cfg.housekeeping);
        }

        // Scheduled message dispatcher (always on)
        this.startScheduledMessageDispatcher();

        // Use the caller-supplied room description as the base (clean, no guard
        // count suffix).  Fall back to whatever the chatRoom currently reports
        // so the feature degrades gracefully when called without the parameter.
        this.baseDescription =
            roomDescription ?? this.conn.chatRoom?.ToInfo().Description ?? "";

        this.loadOffenses();
        this.loadKeys();

        this.conn.Player.setScriptPermissions(true, false);

        this.loadMap();
        // Lock cell doors for any assignments that were persisted across bot
        // restarts.  onRoomReady handles the reconnect case; this handles the
        // initial startup where the room was already joined before the
        // constructor ran (onRoomReady will NOT fire in that path).
        if (this.cellDoorLockEnabled) {
            this.cellDoorOriginals.clear();
            for (const cellId of new Set(this.cellAssignments.values())) {
                this.lockCellDoors(cellId);
            }
        }
        this.goHome();
        this.conn.Player.SetInvisible(true);

        // Register the CharacterMove listener now — onRoomReady only fires for
        // future joins/creates (reconnects), not for the initial startup where
        // the room was already joined before this constructor ran.
        this.conn.chatRoom?.map.removeListener(
            "CharacterMove",
            this.onCharacterMapMove,
        );
        this.conn.chatRoom?.map.on("CharacterMove", this.onCharacterMapMove);
        this.conn.chatRoom?.map.removeListener(
            "MapUpdate",
            this.onMapObjectsUpdate,
        );
        this.conn.chatRoom?.map.on("MapUpdate", this.onMapObjectsUpdate);

        this.statusInterval = setInterval(() => this.writeStatusFile(), 5000);
        this.cmdInterval = setInterval(() => this.processCommands(), 2000);

        if (this.vopDbPath) {
            void this.checkVopDb();
            this.vopCheckInterval = setInterval(
                () => void this.checkVopDb(),
                60 * 1000,
            );
        }

        // Sync escaped inmates from VOP every 15 minutes
        if (this.vopApi) {
            void this.syncEscapedInmates();
            setInterval(() => void this.syncEscapedInmates(), 15 * 60 * 1000);
        }

        process.on("exit", () => {
            try {
                if (existsSync(STATUS_FILE)) unlinkSync(STATUS_FILE);
            } catch {}
        });

        // Graceful shutdown: post the shutdown message before the process exits.
        const gracefulShutdown = (): void => {
            if (this.shutdownMessage) {
                try {
                    this.conn.SendMessage("Chat", this.shutdownMessage);
                } catch { /* best-effort */ }
            }
            // Allow a brief moment for the message to be sent before exiting.
            setTimeout(() => process.exit(0), 800);
        };
        process.once("SIGTERM", gracefulShutdown);
        process.once("SIGINT", gracefulShutdown);

        this.conn.on("RoomCreate", this.onRoomReady);
        this.conn.on("RoomJoin", this.onRoomReady);
        this.conn.on("CharacterSync", this.onCharacterSync);

        // Set the initial description with current guard count.
        this.refreshDescription();
    }

    /** Log warnings for obviously mis-configured values. Non-fatal. */
    private validateConfig(cfg: VoidPrisonConfig): void {
        const kick = cfg.kick_minutes ?? 3;
        const warn = cfg.warn_minutes ?? 2;
        if (warn >= kick) {
            console.warn(
                `[VOP config] warn_minutes (${warn}) must be less than kick_minutes (${kick}). ` +
                "Enforcement timers may behave unexpectedly.",
            );
        }
        if (cfg.vop_api_url) {
            try { new URL(cfg.vop_api_url); } catch {
                console.warn(
                    `[VOP config] vop_api_url "${cfg.vop_api_url}" is not a valid URL. ` +
                    "VOP integration will not work.",
                );
            }
        }
        if (cfg.offense_tiers && cfg.offense_tiers.length > 0) {
            const tiers = [...cfg.offense_tiers].sort((a, b) => a.at - b.at);
            for (let i = 1; i < tiers.length; i++) {
                if (tiers[i].at === tiers[i - 1].at) {
                    console.warn(
                        `[VOP config] offense_tiers has duplicate threshold at=${tiers[i].at}. ` +
                        "Only the last entry will apply.",
                    );
                }
            }
        }
        if ((cfg.command_cooldown_seconds ?? 3) < 1) {
            console.warn(
                "[VOP config] command_cooldown_seconds should be at least 1 to prevent spam.",
            );
        }
    }

    public getConfig(): object {
        return {
            kick_minutes: this.kickMs / 60000,
            warn_minutes: this.warnMs / 60000,
            join_delay_seconds: this.joinDelayMs / 1000,
            allowlist: Array.from(this.allowlist),
            ban_list: Array.from(this.banList.entries()).map(
                ([mn, meta]) => ({ memberNumber: mn, reason: meta.reason, expires_at: meta.expires_at }),
            ),
            guard_outfit: this.guardOutfit ?? "",
            inmate_outfit: this.inmateOutfit ?? "",
            restrain_outfit: this.restrainOutfit ?? "",
            restrain_mode: this.restrainMode,
            home_x: this.homePos.X,
            home_y: this.homePos.Y,
            escaped_inmates: this.escapedInmates.size,
            approved_keywords: [...this.approvedKeywords],
            join_announcement: this.joinAnnouncement ?? "",
            join_announcement_enabled: this.joinAnnouncementEnabled,
            map_code: this.mapCode,
            lockdown_active: this.lockdownActive,
            auto_ban_offenses: this.autoBanOffenses,
            offense_tiers: this.offenseTiers ?? [],
            restrain_minutes: this.restrainReleaseMs / 60_000,
            trusted_members: Array.from(this.trustedMembers),
            trust_multiplier: this.trustMultiplier,
            warden_duty_announcements: this.wardenDutyAnnouncements,
            warden_on_duty_message: this.wardenOnDutyMsg ?? "",
            warden_off_duty_message: this.wardenOffDutyMsg ?? "",
            chat_filters: this.chatFilters.map((f) => ({
                pattern: f.re.source,
                action: f.action,
                reason: f.reason,
            })),
            announcements: this.currentAnnouncements,
            watch_list: Array.from(this.watchList.values()),
            schedule: {
                enabled: this.scheduleEnabled,
                timezone: this.scheduleTimezone,
                windows: this.scheduleWindows,
            },
            command_cooldown_seconds: this.commandCooldownMs / 1000,
            command_cooldown_feedback: this.commandCooldownFeedback,
            unknown_command_message: this.unknownCommandMessage,
            shutdown_message: this.shutdownMessage ?? "",
            cell_zones: Array.from(this.cellZones.values()),
            cell_assignments: Object.fromEntries(this.cellAssignments),
            cell_join_relocate_seconds: this.cellJoinRelocateSeconds,
            quiet_hours_enabled: this.quietHoursEnabled,
            quiet_hours_start: this.quietHoursStart,
            quiet_hours_end: this.quietHoursEnd,
            warden_dm_relay_enabled: this.wardenDmRelayEnabled,
            inmate_profile_enabled: this.inmateProfileEnabled,
            release_poll_enabled: this.releasePollEnabled,
            release_poll_min_wardens: this.releasePollMinWardens,
            release_poll_duration_minutes: this.releasePollDurationMs / 60_000,
            heatmap_enabled: this.heatmapEnabled,
            identity_lookup_enabled: this.identityLookupEnabled,
            identity_lookup_url: this.identityLookupUrl,
            chat_monitor_enabled: this.chatMonitorEnabled,
            door_enforcement_enabled: this.doorEnforcementEnabled,
            cell_door_lock_enabled: this.cellDoorLockEnabled,
            cell_return_minutes: this.cellReturnMs / 60_000,
            parole_threshold_minutes: this.paroleThresholdMinutes,
            good_time_reward_minutes: this.goodTimeRewardMinutes,
            good_time_reward_hours: this.goodTimeRewardHours,
            cell_return_message: this.cellReturnMessage ?? "",
            cell_violation_warn_message: this.cellViolationWarnMessage ?? "",
            cell_rejoin_message: this.cellRejoinMessage ?? "",
            cell_assigned_message: this.cellAssignedMessage ?? "",
        };
    }

    public updateConfig(cfg: {
        kick_minutes?: number;
        warn_minutes?: number;
        join_delay_seconds?: number;
        guard_outfit?: string;
        inmate_outfit?: string;
        restrain_outfit?: string;
        restrain_mode?: boolean | "none";
        approved_keywords?: string[];
        join_announcement?: string;
        join_announcement_enabled?: boolean;
        map_code?: string;
        lockdown_message?: string;
        auto_ban_offenses?: number;
        offense_tiers?: OffenseTier[];
        restrain_minutes?: number;
        trust_multiplier?: number;
        warden_duty_announcements?: boolean;
        warden_on_duty_message?: string;
        warden_off_duty_message?: string;
        command_cooldown_seconds?: number;
        command_cooldown_feedback?: boolean;
        unknown_command_message?: string;
        shutdown_message?: string;
    }): void {
        if (cfg.kick_minutes !== undefined)
            this.kickMs = cfg.kick_minutes * 60000;
        if (cfg.warn_minutes !== undefined)
            this.warnMs = cfg.warn_minutes * 60000;
        if (cfg.join_delay_seconds !== undefined)
            this.joinDelayMs = cfg.join_delay_seconds * 1000;
        if (cfg.guard_outfit !== undefined)
            this.guardOutfit = cfg.guard_outfit || null;
        if (cfg.inmate_outfit !== undefined)
            this.inmateOutfit = cfg.inmate_outfit || null;
        if (cfg.restrain_outfit !== undefined)
            this.restrainOutfit = cfg.restrain_outfit || null;
        if (cfg.restrain_mode !== undefined)
            this.restrainMode = toEnforcementMode(cfg.restrain_mode);
        if (cfg.approved_keywords !== undefined)
            this.approvedKeywords = cfg.approved_keywords.map((k) =>
                k.toLowerCase(),
            );
        if (cfg.join_announcement !== undefined)
            this.joinAnnouncement = cfg.join_announcement || null;
        if (cfg.join_announcement_enabled !== undefined)
            this.joinAnnouncementEnabled = cfg.join_announcement_enabled;
        if (cfg.map_code !== undefined && cfg.map_code.trim() !== "") {
            this.mapCode = cfg.map_code.trim();
            this.loadMap();
        }
        if (cfg.lockdown_message !== undefined)
            this.lockdownMessage = cfg.lockdown_message || null;
        if (cfg.auto_ban_offenses !== undefined && cfg.auto_ban_offenses >= 1)
            this.autoBanOffenses = cfg.auto_ban_offenses;
        if (cfg.offense_tiers !== undefined)
            this.offenseTiers = cfg.offense_tiers.length > 0 ? cfg.offense_tiers : null;
        if (cfg.restrain_minutes !== undefined)
            this.restrainReleaseMs = cfg.restrain_minutes * 60_000;
        if (cfg.trust_multiplier !== undefined && cfg.trust_multiplier >= 1)
            this.trustMultiplier = cfg.trust_multiplier;
        if (cfg.warden_duty_announcements !== undefined)
            this.wardenDutyAnnouncements = cfg.warden_duty_announcements;
        if (cfg.warden_on_duty_message !== undefined)
            this.wardenOnDutyMsg = cfg.warden_on_duty_message || null;
        if (cfg.warden_off_duty_message !== undefined)
            this.wardenOffDutyMsg = cfg.warden_off_duty_message || null;
        if (cfg.command_cooldown_seconds !== undefined && cfg.command_cooldown_seconds >= 0)
            this.commandCooldownMs = cfg.command_cooldown_seconds * 1000;
        if (cfg.command_cooldown_feedback !== undefined)
            this.commandCooldownFeedback = cfg.command_cooldown_feedback;
        if (cfg.unknown_command_message !== undefined && cfg.unknown_command_message.trim())
            this.unknownCommandMessage = cfg.unknown_command_message.trim();
        if (cfg.shutdown_message !== undefined)
            this.shutdownMessage = cfg.shutdown_message || null;
        if (typeof (cfg as any).quiet_hours_enabled === 'boolean') this.quietHoursEnabled = (cfg as any).quiet_hours_enabled;
        if (typeof (cfg as any).quiet_hours_start === 'string') this.quietHoursStart = (cfg as any).quiet_hours_start;
        if (typeof (cfg as any).quiet_hours_end === 'string') this.quietHoursEnd = (cfg as any).quiet_hours_end;
        if (typeof (cfg as any).warden_dm_relay_enabled === 'boolean') this.wardenDmRelayEnabled = (cfg as any).warden_dm_relay_enabled;
        if (typeof (cfg as any).inmate_profile_enabled === 'boolean') this.inmateProfileEnabled = (cfg as any).inmate_profile_enabled;
        if (typeof (cfg as any).release_poll_enabled === 'boolean') this.releasePollEnabled = (cfg as any).release_poll_enabled;
        if (typeof (cfg as any).release_poll_min_wardens === 'number') this.releasePollMinWardens = (cfg as any).release_poll_min_wardens;
        if (typeof (cfg as any).release_poll_duration_minutes === 'number') this.releasePollDurationMs = (cfg as any).release_poll_duration_minutes * 60_000;
        if (typeof (cfg as any).heatmap_enabled === 'boolean') this.heatmapEnabled = (cfg as any).heatmap_enabled;
        if (typeof (cfg as any).identity_lookup_enabled === 'boolean') this.identityLookupEnabled = (cfg as any).identity_lookup_enabled;
        if (typeof (cfg as any).identity_lookup_url === 'string') this.identityLookupUrl = (cfg as any).identity_lookup_url;
        if (typeof (cfg as any).chat_monitor_enabled === 'boolean') this.chatMonitorEnabled = (cfg as any).chat_monitor_enabled;
        if (typeof (cfg as any).door_enforcement_enabled === 'boolean') this.doorEnforcementEnabled = (cfg as any).door_enforcement_enabled;
        if (typeof (cfg as any).cell_door_lock_enabled === 'boolean') this.cellDoorLockEnabled = (cfg as any).cell_door_lock_enabled;
        if (typeof (cfg as any).cell_return_minutes === 'number') this.cellReturnMs = (cfg as any).cell_return_minutes * 60_000;
        if (typeof (cfg as any).parole_threshold_minutes === 'number') this.paroleThresholdMinutes = (cfg as any).parole_threshold_minutes;
        if (typeof (cfg as any).good_time_reward_minutes === 'number') this.goodTimeRewardMinutes = (cfg as any).good_time_reward_minutes;
        if (typeof (cfg as any).good_time_reward_hours === 'number' && (cfg as any).good_time_reward_hours > 0) this.goodTimeRewardHours = (cfg as any).good_time_reward_hours;
        if (typeof (cfg as any).cell_return_message === 'string') this.cellReturnMessage = (cfg as any).cell_return_message || null;
        if (typeof (cfg as any).cell_violation_warn_message === 'string') this.cellViolationWarnMessage = (cfg as any).cell_violation_warn_message || null;
        if (typeof (cfg as any).cell_rejoin_message === 'string') this.cellRejoinMessage = (cfg as any).cell_rejoin_message || null;
        if (typeof (cfg as any).cell_assigned_message === 'string') this.cellAssignedMessage = (cfg as any).cell_assigned_message || null;
    }

    /** Replace the in-memory cell zone registry with a new list from the admin panel. */
    public updateCellZones(zones: CellZone[]): void {
        this.cellZones.clear();
        for (const zone of zones) {
            if (zone.id) this.cellZones.set(zone.id, zone);
        }
    }

    /**
     * Swap the door tiles belonging to `cellId` to admin-only doors (object
     * 4012 "WoodLocked"), recording the original object at each tile so it can
     * be restored later.  No-op when `cell_door_lock_enabled` is false or the
     * zone has no `door_tiles` configured.
     */
    private lockCellDoors(cellId: string): void {
        if (!this.cellDoorLockEnabled) return;
        const zone = this.cellZones.get(cellId);
        if (!zone?.door_tiles?.length) return;
        // Only lock when at least one assigned inmate is in the room AND in the cell.
        if (!this.isAnyCellInmatePresent(cellId)) return;
        const map = this.conn.chatRoom?.map;
        if (!map) return;
        // If the map's Objects layer is missing (e.g. BC echoed back a partial
        // MapData without the Objects field), reload the map now so setObject
        // has a valid string to modify instead of producing corrupted output.
        if (!map.mapData?.Objects) {
            this.loadMap();
            if (!map.mapData?.Objects) return;
        }
        const origMap: Map<string, string | null> =
            this.cellDoorOriginals.get(cellId) ?? new Map();
        for (const tile of zone.door_tiles) {
            const key = `${tile.x},${tile.y}`;
            if (!origMap.has(key)) {
                // Record original only once so repeated assign calls don't
                // overwrite the saved value with "WoodLocked".
                origMap.set(key, map.getObject({ X: tile.x, Y: tile.y }));
            }
            map.setObject({ X: tile.x, Y: tile.y }, "WoodLocked");
        }
        this.cellDoorOriginals.set(cellId, origMap);
    }

    /**
     * Restore the door tiles for `cellId` to their original object types.
     * Called when the last inmate assigned to a cell is unassigned.
     */
    private unlockCellDoors(cellId: string): void {
        const zone = this.cellZones.get(cellId);
        if (!zone?.door_tiles?.length) return;
        const map = this.conn.chatRoom?.map;
        if (!map) return;
        const origMap = this.cellDoorOriginals.get(cellId);
        for (const tile of zone.door_tiles) {
            const key = `${tile.x},${tile.y}`;
            const orig = origMap?.get(key) ?? null;
            if (orig === null) {
                // No original was recorded (e.g. map loaded before Objects were
                // hydrated, or the door existed only on the Tiles layer).
                // Setting char-code 0 via clearObject visually removes the door
                // in BC, so restore to the standard unlocked wooden door instead.
                map.setObject({ X: tile.x, Y: tile.y }, "WoodClosed");
            } else {
                map.setObject({ X: tile.x, Y: tile.y }, orig);
            }
        }
        this.cellDoorOriginals.delete(cellId);
    }

    private isQuietHoursActive(): boolean {
        if (!this.quietHoursEnabled) return false;
        const now = new Date();
        const nowMins = now.getUTCHours() * 60 + now.getUTCMinutes();
        const [sh, sm] = this.quietHoursStart.split(':').map(Number);
        const [eh, em] = this.quietHoursEnd.split(':').map(Number);
        const startMins = sh * 60 + sm;
        const endMins = eh * 60 + em;
        if (startMins <= endMins) return nowMins >= startMins && nowMins < endMins;
        return nowMins >= startMins || nowMins < endMins;
    }

    public updateRoomSettings(cfg: {
        room_name?: string;
        room_description?: string;
        room_private?: boolean;
        room_locked?: boolean;
    }): void {
        const chatRoom = this.conn.chatRoom;
        if (!chatRoom) return;
        if (
            cfg.room_name === undefined &&
            cfg.room_description === undefined &&
            cfg.room_private === undefined &&
            cfg.room_locked === undefined
        )
            return;
        // Update Access/Visibility (the new-style fields the server now uses).
        // Sending only Private/Locked returns InvalidRoomData, and sending a
        // partial update with only Access/Visibility also fails without the full
        // room data (Name etc.). We update locally then call saveChanges() to
        // send the full payload; the server uses Access/Visibility and ignores
        // the legacy Private/Locked fields.
        // Mapping: Private:true → Visibility:[] (hidden), Private:false → Visibility:["All"]
        //          Locked:true  → Access:["Whitelist"],   Locked:false  → Access:["All"]
        const update: {
            Name?: string;
            Visibility?: ServerChatRoomRole[];
            Access?: ServerChatRoomRole[];
            Private?: boolean;
            Locked?: boolean;
        } = {};
        if (cfg.room_name !== undefined) update.Name = cfg.room_name;
        if (cfg.room_description !== undefined)
            this.baseDescription = cfg.room_description;
        if (cfg.room_private !== undefined) {
            update.Visibility = cfg.room_private ? [] : ["All"];
            update.Private = cfg.room_private;
        }
        if (cfg.room_locked !== undefined) {
            update.Access = cfg.room_locked ? ["Whitelist"] : ["All"];
            update.Locked = cfg.room_locked;
        }
        chatRoom.update(update);
        // Force a push on the next refreshDescription even if the description
        // text hasn't changed (the other room fields like Name/Locked did change).
        this.lastDescriptionSent = null;
        // refreshDescription rebuilds the description with the current guard
        // count and calls saveChanges(), which persists all pending changes.
        this.refreshDescription();
    }

    /** Returns a one-line summary of how many guards are currently in the room. */
    private guardStatusLine(): string {
        const chatRoom = this.conn.chatRoom;
        if (!chatRoom) return "";
        let count: number;
        if (this.knownWardens.size > 0) {
            // Only count VOP-registered wardens who are currently in the room
            count = chatRoom.characters.filter(
                (c) => !c.IsBot() && this.knownWardens.has(c.MemberNumber),
            ).length;
        } else {
            // Fallback when VOP DB is not configured: count room admins
            const adminSet = new Set(chatRoom.Admin);
            count = chatRoom.characters.filter(
                (c) => !c.IsBot() && adminSet.has(c.MemberNumber),
            ).length;
        }
        if (count === 0) return "No guards are currently on duty.";
        if (count === 1) return "1 guard is currently on duty.";
        return `${count} guards are currently on duty.`;
    }

    /** Rebuilds the room description with a live guard count and pushes it to the server. */
    private refreshDescription(): void {
        // Debounce: coalesce rapid calls (e.g. multiple players entering/leaving
        // in quick succession) into a single ChatRoomUpdate so the BC server does
        // not broadcast a "bot updated the room" notification for every event.
        if (this.descriptionDebounce !== null) {
            clearTimeout(this.descriptionDebounce);
        }
        this.descriptionDebounce = setTimeout(() => {
            this.descriptionDebounce = null;
            const chatRoom = this.conn.chatRoom;
            if (!chatRoom) return;
            const status = this.guardStatusLine();
            const desc = this.baseDescription
                ? `${this.baseDescription}\n${status}`
                : status;
            // Skip the ChatRoomUpdate entirely if nothing changed — this prevents
            // BC from broadcasting the "bot updated the room" system message on
            // every player enter/exit when the guard count hasn't moved.
            if (desc === this.lastDescriptionSent) return;
            this.lastDescriptionSent = desc;
            chatRoom.update({ Description: desc });
            chatRoom.saveChanges();
        }, 500);
    }

    public addToAllowlist(memberNumber: number): void {
        this.allowlist.add(memberNumber);
        this.clearTimers(memberNumber);
    }

    public removeFromAllowlist(memberNumber: number): void {
        this.allowlist.delete(memberNumber);
    }

    /** Exempt a member from enforcement for `durationMs` milliseconds. */
    public addToTempAllowlist(memberNumber: number, durationMs: number): void {
        this.allowlistTemp.set(memberNumber, Date.now() + durationMs);
        this.clearTimers(memberNumber);
    }

    public addToTrustedMembers(memberNumber: number): void {
        this.trustedMembers.add(memberNumber);
    }

    public removeFromTrustedMembers(memberNumber: number): void {
        this.trustedMembers.delete(memberNumber);
    }

    public addToWatchList(memberNumber: number, expiresAt?: number, addedBy?: string): void {
        this.watchList.set(memberNumber, { mn: memberNumber, expiresAt, addedBy });
        saveWatchList(Array.from(this.watchList.values()));
    }

    public removeFromWatchList(memberNumber: number): void {
        this.watchList.delete(memberNumber);
        saveWatchList(Array.from(this.watchList.values()));
    }

    /** Load persisted watch list from disk (merges into existing map). */
    private loadWatchList(): void {
        for (const entry of loadWatchListFile()) {
            this.watchList.set(entry.mn, entry);
        }
    }

    /** Start the room-schedule checker (runs every minute). */
    private startScheduleChecker(): void {
        if (this.scheduleInterval) clearInterval(this.scheduleInterval);
        this.checkSchedule();
        this.scheduleInterval = setInterval(() => this.checkSchedule(), 60_000);
    }

    /** Apply schedule: lock/unlock the room according to the current time. */
    private checkSchedule(): void {
        if (!this.scheduleEnabled) return;
        if (this.scheduleOverride !== null) return;
        const shouldBeOpen = isWithinSchedule(this.scheduleWindows, this.scheduleTimezone);
        if (shouldBeOpen === this.scheduleIsOpen) return;
        this.scheduleIsOpen = shouldBeOpen;
        const chatRoom = this.conn.chatRoom;
        if (!chatRoom) return;
        if (shouldBeOpen) {
            chatRoom.update({ Locked: false, Access: ["All"] });
            chatRoom.saveChanges();
            this.conn.SendMessage("Chat", "🔓 The room is now open during scheduled hours.");
        } else {
            chatRoom.update({ Locked: true, Access: ["Whitelist"] });
            chatRoom.saveChanges();
            this.conn.SendMessage("Chat", "🔒 The room is now closed until the next scheduled session.");
        }
    }

    /** Toggle a manual schedule override (keeps room open or closed regardless). */
    public setScheduleOverride(state: "open" | "closed" | null): void {
        this.scheduleOverride = state;
        if (state === null) {
            // Re-evaluate schedule immediately
            this.checkSchedule();
            return;
        }
        const chatRoom = this.conn.chatRoom;
        if (!chatRoom) return;
        if (state === "open") {
            chatRoom.update({ Locked: false, Access: ["All"] });
            chatRoom.saveChanges();
        } else {
            chatRoom.update({ Locked: true, Access: ["Whitelist"] });
            chatRoom.saveChanges();
        }
    }

    /** Start the maintenance-window checker (runs every minute). */
    private startMaintenanceChecker(): void {
        if (this.maintenanceInterval) clearInterval(this.maintenanceInterval);
        this.checkMaintenance();
        this.maintenanceInterval = setInterval(() => this.checkMaintenance(), 60_000);
    }

    /**
     * Check whether the current UTC time falls inside the maintenance window.
     * When the window starts: announce, kick all non-admin players, lock the room.
     * When the window ends: unlock the room.
     */
    private checkMaintenance(): void {
        const mw = this.maintenanceWindow;
        if (!mw?.enabled) return;

        const now = new Date();
        const dayOfWeek = now.getUTCDay();
        const currentMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();

        // Day-of-week filter (absent = every day).
        if (mw.days && mw.days.length > 0 && !mw.days.includes(dayOfWeek)) {
            if (this.maintenanceActive) {
                this.endMaintenance();
            }
            return;
        }

        // Parse HH:MM strings into minute offsets.
        const [startH, startM] = (mw.start ?? "00:00").split(":").map(Number);
        const [endH, endM] = (mw.end ?? "00:00").split(":").map(Number);
        const startMin = (startH ?? 0) * 60 + (startM ?? 0);
        let endMin = (endH ?? 0) * 60 + (endM ?? 0);
        if (endMin <= startMin) endMin += 24 * 60; // overnight window
        const adjustedCurrent = currentMinutes >= startMin ? currentMinutes : currentMinutes + 24 * 60;
        const inWindow = adjustedCurrent >= startMin && adjustedCurrent < endMin;

        if (inWindow && !this.maintenanceActive) {
            this.startMaintenance(mw);
        } else if (!inWindow && this.maintenanceActive) {
            this.endMaintenance();
        }
    }

    /** Enter maintenance mode: announce, kick non-admins, lock room. */
    private startMaintenance(mw: MaintenanceWindow): void {
        this.maintenanceActive = true;
        const chatRoom = this.conn.chatRoom;
        if (!chatRoom) return;

        const announcement = mw.start_announcement ??
            "⚠️ Maintenance window starting — all players will be removed.";
        this.conn.SendMessage("Chat", announcement);

        const kickMsg = mw.kick_message ??
            "The room is entering maintenance mode. You have been kicked. Please try again later.";
        const adminNums = new Set(chatRoom.Admin ?? []);
        for (const character of [...(chatRoom.characters ?? [])]) {
            if (character.IsBot()) continue;
            if (adminNums.has(character.MemberNumber)) continue;
            this.sendWhisper(character, kickMsg);
            character.Kick();
        }

        chatRoom.update({ Locked: true, Access: ["Whitelist"] });
        chatRoom.saveChanges();
        console.log("[VoidPrison] Maintenance window started — room locked.");
        appendEvent({
            timestamp: Date.now(),
            playerName: "",
            memberNumber: 0,
            action: "maintenance_start",
            warden: "bot",
            reason: "Scheduled maintenance window",
        });
    }

    /** Exit maintenance mode: unlock the room. */
    private endMaintenance(): void {
        this.maintenanceActive = false;
        const chatRoom = this.conn.chatRoom;
        if (!chatRoom) return;
        chatRoom.update({ Locked: false, Access: ["All"] });
        chatRoom.saveChanges();
        this.conn.SendMessage("Chat", "✅ Maintenance complete — the room is now open.");
        console.log("[VoidPrison] Maintenance window ended — room unlocked.");
        appendEvent({
            timestamp: Date.now(),
            playerName: "",
            memberNumber: 0,
            action: "maintenance_end",
            warden: "bot",
            reason: "Scheduled maintenance window ended",
        });
    }

    /** Start the housekeeping daily timer. */
    private startHousekeeping(cfg: NonNullable<VoidPrisonConfig["housekeeping"]>): void {
        if (this.housekeepingInterval) clearInterval(this.housekeepingInterval);
        const runHousekeeping = () => {
            try {
                const now = Date.now();

                // 1. Zero-out stale offense counts (players not seen in N days).
                if (cfg.clear_offenses_after_days && cfg.clear_offenses_after_days > 0) {
                    const cutoff = now - cfg.clear_offenses_after_days * 86_400_000;
                    const events = loadEvents();
                    const recentSeen = new Set<number>();
                    for (const e of events) {
                        if (e.timestamp >= cutoff) recentSeen.add(e.memberNumber);
                    }
                    for (const mn of [...this.offenseCounts.keys()]) {
                        if (!recentSeen.has(mn)) {
                            this.offenseCounts.delete(mn);
                        }
                    }
                    // Persist
                    const data: Record<string, number> = {};
                    for (const [mn, c] of this.offenseCounts) data[String(mn)] = c;
                    atomicWriteFile(OFFENSES_FILE, JSON.stringify(data));
                }

                // 2. Archive old events to a sidecar file.
                if (cfg.archive_events_after_days && cfg.archive_events_after_days > 0) {
                    const cutoff = now - cfg.archive_events_after_days * 86_400_000;
                    const allEvents = loadEvents();
                    const keep = allEvents.filter(e => e.timestamp >= cutoff);
                    const archive = allEvents.filter(e => e.timestamp < cutoff);
                    if (archive.length > 0) {
                        const archivePath = EVENTS_FILE.replace(".json", ".archive.json");
                        let existing: EnforcementEvent[] = [];
                        try {
                            if (existsSync(archivePath)) {
                                existing = JSON.parse(readFileSync(archivePath, "utf-8")) as EnforcementEvent[];
                            }
                        } catch { /* ignore */ }
                        atomicWriteFile(archivePath, JSON.stringify([...existing, ...archive]));
                        atomicWriteFile(EVENTS_FILE, JSON.stringify(keep));
                    }
                }

                // 3. Auto-expire time-limited bans (expires_at) and old bans (max_ban_age_days).
                for (const [mn, meta] of [...this.banList.entries()]) {
                    // Check explicit expires_at first
                    if (meta.expires_at !== undefined && now >= meta.expires_at) {
                        this.removeFromBanList(mn);
                        appendEvent({
                            timestamp: now,
                            playerName: String(mn),
                            memberNumber: mn,
                            action: "ban_remove",
                            reason: "Time-limited ban expired",
                        });
                        continue;
                    }
                    // Fallback: max_ban_age_days applies only to bot auto-bans
                    // (action "auto_ban"). Manual warden bans (action "ban_add") are
                    // permanent and must never be auto-expired by this setting.
                    if (cfg.max_ban_age_days && cfg.max_ban_age_days > 0 && meta.expires_at === undefined) {
                        const cutoff = now - cfg.max_ban_age_days * 86_400_000;
                        const events = loadEvents();
                        const banEvent = events.find(e => e.action === "auto_ban" && e.memberNumber === mn);
                        if (banEvent && banEvent.timestamp < cutoff) {
                            this.removeFromBanList(mn);
                            appendEvent({
                                timestamp: now,
                                playerName: String(mn),
                                memberNumber: mn,
                                action: "ban_remove",
                                reason: `Auto-expired after ${cfg.max_ban_age_days} days`,
                            });
                        }
                    }
                }

                // 4. Sweep expired watch-list entries.
                for (const [mn, entry] of [...this.watchList.entries()]) {
                    if (entry.expiresAt !== undefined && now >= entry.expiresAt) {
                        this.watchList.delete(mn);
                        appendEvent({ timestamp: now, playerName: String(mn), memberNumber: mn, action: "watch_remove", reason: "watch entry expired" });
                    }
                }
                saveWatchList(Array.from(this.watchList.values()));

                appendEvent({
                    timestamp: now,
                    playerName: "",
                    memberNumber: 0,
                    action: "housekeeping_run",
                    reason: "Daily housekeeping completed",
                });
            } catch (e) {
                console.warn("[VOP] Housekeeping error:", e);
            }
        };
        // Run once on startup, then daily
        runHousekeeping();
        this.housekeepingInterval = setInterval(runHousekeeping, 24 * 60 * 60_000);
    }

    /** Start the scheduled-message dispatcher (checks every 30 seconds for due messages). */
    public startScheduledMessageDispatcher(): void {
        if (this.scheduledMsgInterval) clearInterval(this.scheduledMsgInterval);
        const dispatch = async () => {
            try {
                const messages = loadScheduledMessages();
                const now = Date.now();
                let changed = false;
                for (const msg of messages) {
                    if (!msg.sent && msg.send_at <= now) {
                        if (this.isQuietHoursActive()) { msg.sent = true; changed = true; continue; }
                        // Post to room chat
                        await this.conn.chatRoom?.sendText(msg.text);
                        appendEvent({
                            timestamp: now,
                            playerName: "",
                            memberNumber: 0,
                            action: "scheduled_message",
                            reason: msg.text.slice(0, 200),
                        });
                        msg.sent = true;
                        changed = true;
                    }
                }
                if (changed) saveScheduledMessages(messages);
            } catch (e) {
                console.warn("[VOP] Scheduled message dispatcher error:", e);
            }
        };
        this.scheduledMsgInterval = setInterval(dispatch, 30_000);
    }

    public addToBanList(memberNumber: number, reason?: string, expiresAt?: number): void {
        this.banList.set(memberNumber, { reason, expires_at: expiresAt });
        this.conn.chatRoom?.banCharacter(memberNumber);
    }

    public removeFromBanList(memberNumber: number): void {
        this.banList.delete(memberNumber);
        this.conn.chatRoom?.unbanCharacter(memberNumber);
    }

    public getActiveEnforcements(): ActiveEnforcement[] {
        const result: ActiveEnforcement[] = [];
        for (const [mn, at] of this.kickAt) {
            result.push({
                memberNumber: mn,
                name: this.enforcedNames.get(mn) ?? String(mn),
                kickAt: at,
            });
        }
        return result;
    }

    /** Send a message to the room's public chat. */
    public broadcastToRoom(text: string): void {
        this.conn.SendMessage("Chat", text);
    }

    public getCharacterCount(): number {
        return (
            this.conn.chatRoom?.characters.filter((c) => !c.IsBot()).length ?? 0
        );
    }

    public getEscapedInmateCount(): number {
        return this.escapedInmates.size;
    }

    public getRecentEvents(): EnforcementEvent[] {
        return loadEvents();
    }

    public clearOffenses(memberNumber?: number): void {
        if (memberNumber !== undefined) {
            this.offenseCounts.delete(memberNumber);
        } else {
            this.offenseCounts.clear();
        }
        if (getStatsDb()) {
            try {
                if (memberNumber !== undefined) {
                    getStatsDb().run(
                        "DELETE FROM offenses WHERE member_number = ?",
                        [memberNumber],
                    );
                } else {
                    getStatsDb().run("DELETE FROM offenses");
                }
                saveStatsDb();
                return;
            } catch {
                /* fall through to JSON */
            }
        }
        try {
            const data: Record<string, number> = {};
            for (const [mn, c] of this.offenseCounts) data[String(mn)] = c;
            atomicWriteFile(OFFENSES_FILE, JSON.stringify(data));
        } catch {
            /* non-fatal */
        }
    }

    public stop(): void {
        for (const mn of [...this.kickTimers.keys()]) this.clearTimers(mn);
        process.exit(0);
    }

    /**
     * Set up (or reset) recurring room-chat announcements.
     * Clears all existing timers before creating new ones.
     */
    public setupRecurringAnnouncements(
        announcements: RecurringAnnouncement[],
    ): void {
        this.currentAnnouncements = announcements;
        for (const t of this.announcementTimers) clearInterval(t);
        this.announcementTimers = [];
        for (const ann of announcements) {
            if (!ann.enabled || !ann.text.trim() || ann.interval_minutes <= 0)
                continue;
            const t = setInterval(
                () => {
                    if (!this.isQuietHoursActive()) {
                        this.conn.SendMessage("Chat", ann.text);
                    }
                },
                ann.interval_minutes * 60_000,
            );
            this.announcementTimers.push(t);
        }
    }

    /** Process commands written by the standalone admin server. */
    private processCommands(): void {
        try {
            if (!existsSync(CMD_FILE)) return;
            const raw = readFileSync(CMD_FILE, "utf-8");
            try {
                unlinkSync(CMD_FILE);
            } catch {}
            const cmds = JSON.parse(raw) as Array<{
                type: string;
                memberNumber?: number;
                reason?: string;
                expires_at?: number;
                duration_ms?: number;
                kick_minutes?: number;
                warn_minutes?: number;
                join_delay_seconds?: number;
                guard_outfit?: string;
                inmate_outfit?: string;
                approved_keywords?: string[];
                join_announcement?: string;
                join_announcement_enabled?: boolean;
                map_code?: string;
                room_private?: boolean;
                room_locked?: boolean;
                active?: boolean;
                auto_ban_offenses?: number;
                offense_tiers?: OffenseTier[];
                restrain_minutes?: number;
                trust_multiplier?: number;
                warden_duty_announcements?: boolean;
                warden_on_duty_message?: string;
                warden_off_duty_message?: string;
                announcements?: RecurringAnnouncement[];
                chat_filters?: ChatFilter[];
                text?: string;
                schedule?: VoidPrisonConfig["schedule"];
                override?: "open" | "closed" | null;
                cell_zones?: CellZone[];
            }>;
            for (const cmd of cmds) {
                switch (cmd.type) {
                    case "allowlist_add":
                        if (cmd.memberNumber)
                            this.addToAllowlist(Number(cmd.memberNumber));
                        break;
                    case "allowlist_remove":
                        if (cmd.memberNumber)
                            this.removeFromAllowlist(Number(cmd.memberNumber));
                        break;
                    case "allowlist_temp":
                        if (cmd.memberNumber && cmd.duration_ms)
                            this.addToTempAllowlist(
                                Number(cmd.memberNumber),
                                Number(cmd.duration_ms),
                            );
                        break;
                    case "ban_list_add":
                        if (cmd.memberNumber)
                            this.addToBanList(
                                Number(cmd.memberNumber),
                                cmd.reason,
                                cmd.expires_at ? Number(cmd.expires_at) : undefined,
                            );
                        break;
                    case "ban_list_remove":
                        if (cmd.memberNumber)
                            this.removeFromBanList(Number(cmd.memberNumber));
                        break;
                    case "trust_add":
                        if (cmd.memberNumber)
                            this.addToTrustedMembers(Number(cmd.memberNumber));
                        break;
                    case "trust_remove":
                        if (cmd.memberNumber)
                            this.removeFromTrustedMembers(
                                Number(cmd.memberNumber),
                            );
                        break;
                    case "config_update":
                        this.updateConfig(cmd);
                        break;
                    case "room_settings_update":
                        this.updateRoomSettings(cmd);
                        break;
                    case "offenses_clear":
                        this.clearOffenses(
                            cmd.memberNumber !== undefined
                                ? Number(cmd.memberNumber)
                                : undefined,
                        );
                        break;
                    case "lockdown":
                        this.toggleLockdown(cmd.active ?? false, "Admin Panel");
                        break;
                    case "announcements_update":
                        if (Array.isArray(cmd.announcements))
                            this.setupRecurringAnnouncements(cmd.announcements);
                        break;
                    case "chat_filters_update":
                        if (Array.isArray(cmd.chat_filters))
                            this.chatFilters = compileChatFilters(
                                cmd.chat_filters,
                            );
                        break;
                    case "cell_zones_update":
                        if (Array.isArray(cmd.cell_zones))
                            this.updateCellZones(cmd.cell_zones as CellZone[]);
                        if (typeof (cmd as Record<string, unknown>).cell_join_relocate_seconds === "number")
                            this.cellJoinRelocateSeconds = (cmd as Record<string, unknown>).cell_join_relocate_seconds as number;
                        if (typeof (cmd as Record<string, unknown>).cell_door_lock_enabled === "boolean")
                            this.cellDoorLockEnabled = (cmd as Record<string, unknown>).cell_door_lock_enabled as boolean;
                        if (typeof (cmd as Record<string, unknown>).cell_return_minutes === "number")
                            this.cellReturnMs = ((cmd as Record<string, unknown>).cell_return_minutes as number) * 60_000;
                        // Re-apply door locks for all currently-assigned cells so that
                        // existing assignments pick up newly configured door_tiles and/or a
                        // newly enabled cell_door_lock_enabled flag without requiring a
                        // bot restart or re-assignment.
                        if (this.cellDoorLockEnabled) {
                            // First restore any already-locked doors so that the
                            // originals are captured from the clean (unlocked) map
                            // state, not from a WoodLocked tile.
                            for (const cellId of new Set(this.cellAssignments.values())) {
                                this.unlockCellDoors(cellId);
                            }
                            this.cellDoorOriginals.clear();
                            for (const cellId of new Set(this.cellAssignments.values())) {
                                this.lockCellDoors(cellId);
                            }
                        }
                        break;
                    case "cell_assignments_update": {
                        const newAssignments = (cmd as Record<string, unknown>).cell_assignments as Record<string, string> | undefined;
                        if (newAssignments && typeof newAssignments === "object") {
                            this.cellAssignments.clear();
                            for (const [k, v] of Object.entries(newAssignments)) {
                                const mn = parseInt(k, 10);
                                if (!isNaN(mn) && mn > 0 && typeof v === "string" && v)
                                    this.cellAssignments.set(mn, v);
                            }
                            saveCellAssignments(this.cellAssignments);
                            if (this.cellDoorLockEnabled) {
                                for (const cellId of new Set(this.cellAssignments.values())) {
                                    this.lockCellDoors(cellId);
                                }
                            }
                        }
                        break;
                    }
                    case "watch_add":
                        if (cmd.memberNumber)
                            this.addToWatchList(Number(cmd.memberNumber));
                        break;
                    case "watch_remove":
                        if (cmd.memberNumber)
                            this.removeFromWatchList(Number(cmd.memberNumber));
                        break;
                    case "schedule_override":
                        this.setScheduleOverride(
                            (cmd as { override?: "open" | "closed" | null }).override ?? null,
                        );
                        break;
                    case "schedule_update":
                        if (cmd.schedule) {
                            this.scheduleEnabled = cmd.schedule.enabled ?? false;
                            this.scheduleTimezone = cmd.schedule.timezone ?? "UTC";
                            this.scheduleWindows = Array.isArray(cmd.schedule.windows) ? cmd.schedule.windows : [];
                            if (this.scheduleEnabled) {
                                this.startScheduleChecker();
                            } else if (this.scheduleInterval) {
                                clearInterval(this.scheduleInterval);
                                this.scheduleInterval = null;
                            }
                        }
                        break;
                    case "unrestrain_member":
                        if (cmd.memberNumber) {
                            void this.unrestrainMemberByAdmin(Number(cmd.memberNumber));
                        }
                        break;
                    case "restrain_member":
                        if (cmd.memberNumber) {
                            void this.restrainMemberByAdmin(Number(cmd.memberNumber), cmd.reason);
                        }
                        break;
                    case "kick_member":
                        if (cmd.memberNumber) {
                            const kickTarget = this.findCharacter(Number(cmd.memberNumber));
                            if (kickTarget) kickTarget.Kick();
                        }
                        break;
                    case "broadcast":
                        if (cmd.text) {
                            this.conn.SendMessage("Chat", cmd.text);
                        }
                        break;
                    case "whisper_player":
                        if (cmd.memberNumber && cmd.text) {
                            const target = this.findCharacter(Number(cmd.memberNumber));
                            if (target) this.sendWhisper(target, cmd.text);
                        }
                        break;
                    default:
                        console.warn("[VOP IPC] Unknown command type:", (cmd as { type: string }).type);
                        break;
                }
            }
        } catch {
            /* non-fatal */
        }
    }

    /** Write live game state for the standalone admin server. */
    private writeStatusFile(): void {
        // Sweep expired temp-allowlist entries.
        const now = Date.now();
        for (const [mn, expiry] of this.allowlistTemp) {
            if (now > expiry) {
                this.allowlistTemp.delete(mn);
                appendEvent({
                    timestamp: now,
                    playerName: String(mn),
                    memberNumber: mn,
                    action: "temp_allowlist_expire",
                });
            }
        }

        // Auto-release detained members whose timer has expired.
        if (this.restrainReleaseMs > 0) {
            const warningMs = 5 * 60_000;
            for (const [mn, ts] of this.restrainedAt) {
                if (now - ts >= this.restrainReleaseMs) {
                    void this.autoReleaseRestrain(mn);
                } else {
                    // Send a 5-minute warning once if close to auto-release
                    const remaining = ts + this.restrainReleaseMs - now;
                    if (remaining <= warningMs && !this.restrainWarnSent.has(mn)) {
                        this.restrainWarnSent.add(mn);
                        const char = this.findCharacter(mn);
                        if (char) {
                            const minsLeft = Math.max(1, Math.ceil(remaining / 60_000));
                            this.sendWhisper(
                                char,
                                `\u26A0 You will be auto-released in approximately ${minsLeft} minute(s).`,
                            );
                        }
                    }
                }
            }
        }

        try {
            const rawChars = this.conn.chatRoom?.characters.filter((c) => !c.IsBot()) ?? [];
            // Auto-record every player currently in the room
            for (const c of rawChars) {
                recordPlayer(c.MemberNumber, c.Name, c.NickName ?? "");
            }
            const characters = rawChars.map((c) => ({
                        memberNumber: c.MemberNumber,
                        name: c.Name,
                        mapX: c.mapPosition?.X ?? null,
                        mapY: c.mapPosition?.Y ?? null,
                        hasLatex: isWearingLatex(c, this.approvedKeywords),
                        isEnforced: this.kickTimers.has(c.MemberNumber),
                        kickAt: this.kickAt.get(c.MemberNumber) ?? null,
                        keys: [
                            ...(this.characterKeys.get(c.MemberNumber) ?? []),
                        ],
                        isRestrained: this.restrainedAt.has(c.MemberNumber),
                        restrainedAt: this.restrainedAt.get(c.MemberNumber) ?? null,
                        isTrusted: this.trustedMembers.has(c.MemberNumber),
                        isTempAllowlisted: this.allowlistTemp.has(c.MemberNumber),
                        tempAllowlistExpiry: this.allowlistTemp.get(c.MemberNumber) ?? null,
                        vopStatus: this.inmateStatusCache.get(c.MemberNumber) ?? null,
                    }));

            const liveMapData = this.conn.chatRoom?.map.mapData;
            const minimap =
                buildMinimapFromMapData(liveMapData, "live") ??
                buildMinimapFromMapCode(this.mapCode, "config");

            writeFileSync(
                STATUS_FILE,
                JSON.stringify({
                    timestamp: now,
                    startedAt: this.startedAt,
                    players: characters.length,
                    playerCount: characters.length,
                    restrainedCount: this.restrainedAt.size,
                    offenseCount: this.offenseCounts.size,
                    characters,
                    minimap,
                    enforcements: this.getActiveEnforcements(),
                    escapedInmates: this.escapedInmates.size,
                    lockdownActive: this.lockdownActive,
                    scheduleOverride: this.scheduleOverride,
                    config: this.getConfig(),
                    events: loadEvents().slice(-50),
                    tempAllowlist: Array.from(this.allowlistTemp.entries()).map(
                        ([mn, exp]) => ({ memberNumber: mn, expiresAt: exp }),
                    ),
                    queueDepth: loadReleaseQueue().filter((r) => r.status === "pending").length,
                    heatmap: this.heatmapEnabled
                        ? { tiles: Object.fromEntries(this.tileHeatmap), enabled: true }
                        : { enabled: false },
                    chatLog: this.chatMonitorEnabled ? this.chatLog.slice(-50) : undefined,
                }),
            );
        } catch {
            /* non-fatal */
        }
    }

    /** Auto-release a detained member. */
    private async autoReleaseRestrain(memberNumber: number): Promise<void> {
        this.restrainedAt.delete(memberNumber);
        this.restrainWarnSent.delete(memberNumber);
        const char = this.findCharacter(memberNumber);
        if (!char) return;
        if (this.inmateOutfit) {
            try {
                await char.Appearance.slowlyStripBulk({
                    clothing: true,
                    bodyCosplay: false,
                    item: true,
                });
                await char.Appearance.slowlyApplyBundle(
                    importBundle(this.inmateOutfit),
                    { clothing: true, bodyCosplay: false, item: true },
                );
            } catch (e) {
                console.error("Failed to apply inmate outfit on auto-release:", e);
            }
        }
        this.sendWhisper(
            char,
            "Your detention period has ended. You have been automatically released.",
        );
        appendEvent({
            timestamp: Date.now(),
            playerName: char.Name,
            memberNumber,
            action: "unrestrain",
            reason: "Auto-released after detention timer expired",
        });
    }

    /** Release a detained member via admin-panel IPC command. */
    private async unrestrainMemberByAdmin(memberNumber: number): Promise<void> {
        this.restrainedAt.delete(memberNumber);
        this.restrainWarnSent.delete(memberNumber);
        this.restrainReasons.delete(memberNumber);
        const char = this.findCharacter(memberNumber);
        if (!char) return;
        if (this.inmateOutfit) {
            try {
                await char.Appearance.slowlyStripBulk({
                    clothing: true,
                    bodyCosplay: false,
                    item: true,
                });
                await char.Appearance.slowlyApplyBundle(
                    importBundle(this.inmateOutfit),
                    { clothing: true, bodyCosplay: false, item: true },
                );
            } catch (e) {
                console.error("Failed to apply inmate outfit on admin release:", e);
            }
        }
        this.sendWhisper(
            char,
            "You have been released by a warden.",
        );
        appendEvent({
            timestamp: Date.now(),
            playerName: char.Name,
            memberNumber,
            action: "unrestrain",
            reason: "Released via admin panel",
        });
    }

    /** Detain a member via admin-panel IPC command. */
    private async restrainMemberByAdmin(memberNumber: number, reason?: string): Promise<void> {
        if (!this.restrainOutfit) return;
        const char = this.findCharacter(memberNumber);
        if (!char) return;
        try {
            await char.Appearance.slowlyStripBulk({
                clothing: true,
                bodyCosplay: false,
                item: true,
            });
            await char.Appearance.slowlyApplyBundle(
                importBundle(this.restrainOutfit),
                { clothing: true, bodyCosplay: false, item: true },
            );
        } catch (e) {
            console.error("Failed to apply restrain outfit via admin panel:", e);
            return;
        }
        this.restrainedAt.set(memberNumber, Date.now());
        this.restrainWarnSent.delete(memberNumber);
        if (reason) this.restrainReasons.set(memberNumber, reason);
        const msg = reason
            ? `You have been detained by a warden. Reason: ${reason}`
            : "You have been detained by a warden.";
        this.sendWhisper(char, msg);
        appendEvent({
            timestamp: Date.now(),
            playerName: char.Name,
            memberNumber,
            action: "detain",
            reason: reason ?? "Detained via admin panel",
        });
    }

    private onRoomReady = (): void => {
        // Increment session ID so any stale timers from a previous connection
        // will self-cancel when they fire and find a different session ID.
        this.sessionId++;
        this.loadMap();
        // Re-apply cell door locks after the map is loaded so they survive
        // bot restarts / reconnects.  Clear originals first so we record the
        // fresh base map rather than stale values from the previous session.
        if (this.cellDoorLockEnabled) {
            this.cellDoorOriginals.clear();
            const lockedCells = new Set(this.cellAssignments.values());
            for (const cellId of lockedCells) {
                this.lockCellDoors(cellId);
            }
        }
        this.goHome();
        this.conn.Player.SetInvisible(true);
        for (const mn of this.banList.keys()) {
            this.conn.chatRoom?.banCharacter(mn);
        }
        if (this.joinAnnouncementEnabled && this.joinAnnouncement) {
            this.conn.SendMessage("Chat", this.joinAnnouncement);
        }
        // Register map move listener (remove first to avoid duplicates on reconnect)
        this.conn.chatRoom?.map.removeListener(
            "CharacterMove",
            this.onCharacterMapMove,
        );
        this.conn.chatRoom?.map.on("CharacterMove", this.onCharacterMapMove);
        this.conn.chatRoom?.map.removeListener(
            "MapUpdate",
            this.onMapObjectsUpdate,
        );
        this.conn.chatRoom?.map.on("MapUpdate", this.onMapObjectsUpdate);
        this.refreshDescription();
    };

    private goHome = (): void => {
        this.conn.moveOnMap(this.homePos.X, this.homePos.Y);
    };

    private loadMap = (): void => {
        try {
            // BC exports map codes as "<main_data>@<minimap_data>"; only the part
            // before the "@" is the actual LZ-compressed map JSON.
            const code = this.mapCode.includes("@")
                ? this.mapCode.split("@")[0]
                : this.mapCode;
            const mapData = JSON.parse(decompressFromBase64(code));
            this.conn.chatRoom?.map.setMapFromData(mapData);
            console.log("Void Prison map loaded");
        } catch (e) {
            console.error("Failed to load Void Prison map:", e);
        }
    };

    protected async onCharacterEntered(
        conn: API_Connector,
        character: API_Character,
    ): Promise<void> {
        if (character.IsBot()) return;

        // Track session start time for good-time accumulation
        this.sessionEnterAt.set(character.MemberNumber, Date.now());

        // Auto-record player identity whenever they enter the room
        recordPlayer(character.MemberNumber, character.Name, character.NickName ?? "");

        // Update the guard-count description whenever someone enters the room.
        this.refreshDescription();

        // Warden duty announcement — fire-and-forget with delay so the message
        // isn't dropped by the server (same pattern as the join announcement).
        if (this.wardenDutyAnnouncements) {
            const displayName = character.NickName || character.Name;
            const isRegisteredWarden =
                this.knownWardens.size > 0
                    ? this.knownWardens.has(character.MemberNumber)
                    : (this.conn.chatRoom?.Admin ?? []).includes(character.MemberNumber);
            console.log(
                `[VOP duty] ON-DUTY check: #${character.MemberNumber} (${displayName}) entering, isRegisteredWarden=${isRegisteredWarden}`,
            );
            if (isRegisteredWarden) {
                const mn = character.MemberNumber;
                const msg = (
                    this.wardenOnDutyMsg ??
                    "⚠️ WARDEN ON DUTY: {name} has entered the prison."
                )
                    .replace(/\{name\}/g, displayName)
                    .replace(/\{number\}/g, String(character.MemberNumber));
                void (async () => {
                    await wait(this.joinDelayMs);
                    if (this.findCharacter(mn)) {
                        console.log(`[VOP duty] Sending ON-DUTY message: ${msg}`);
                        this.conn.SendMessage("Chat", msg);
                    } else {
                        console.log(`[VOP duty] ON-DUTY message skipped: #${mn} no longer in room after delay`);
                    }
                })();
            }
        } else {
            console.log(
                `[VOP duty] wardenDutyAnnouncements is disabled (skipping on-duty check for #${character.MemberNumber})`,
            );
        }

        if (this.banList.has(character.MemberNumber)) {
            this.conn.chatRoom?.banCharacter(character.MemberNumber);
            return;
        }

        // Watch list alert: whisper all on-duty wardens
        if (this.watchList.has(character.MemberNumber)) {
            void this.alertAdminsWatchList(character);
        }
        void this.ensureAssignedCellPlacementOnJoin(character.MemberNumber);

        // If the inmate spawns inside their assigned cell, lock its doors.
        // We wait for BC to hydrate the map position first (same delay used by
        // ensureAssignedCellPlacementOnJoin).
        void (async () => {
            await wait(this.cellJoinHydrationMs);
            const cellId = this.cellAssignments.get(character.MemberNumber);
            if (cellId) this.lockCellDoors(cellId);
        })();

        // External identity lookup
        if (this.identityLookupEnabled && this.identityLookupUrl) {
            void (async () => {
                try {
                    const sep = this.identityLookupUrl.includes('?') ? '&' : '?';
                    const lookupRes = await fetch(`${this.identityLookupUrl}${sep}mn=${character.MemberNumber}`, {
                        headers: { 'Accept': 'application/json' },
                        signal: AbortSignal.timeout(5000),
                    });
                    if (lookupRes.ok) {
                        const data = await lookupRes.json() as Record<string, unknown>;
                        const note = data.note as string | undefined;
                        if (note) {
                            const adminNums = new Set(this.conn.chatRoom?.Admin ?? []);
                            const adminsInRoom = (this.conn.chatRoom?.characters ?? []).filter(
                                c => !c.IsBot() && adminNums.has(c.MemberNumber)
                            );
                            for (const admin of adminsInRoom) {
                                this.sendWhisper(admin, `\uD83D\uDD0D Identity lookup for ${character.Name} (#${character.MemberNumber}): ${note}`);
                            }
                        }
                    }
                } catch { /* non-fatal */ }
            })();
        }

        if (this.allowlist.has(character.MemberNumber)) return;

        // Check temp allowlist (time-limited exemption)
        const tempExpiry = this.allowlistTemp.get(character.MemberNumber);
        if (tempExpiry !== undefined) {
            if (Date.now() < tempExpiry) return;
            // Expired — remove silently (sweep in writeStatusFile will log it)
            this.allowlistTemp.delete(character.MemberNumber);
        }

        // Clear any key state left over from a previous session (e.g. loaded
        // from disk after a bot restart). Keys must be re-earned each session.
        if (this.characterKeys.has(character.MemberNumber)) {
            this.characterKeys.delete(character.MemberNumber);
            this.saveKeys();
        }

        if (this.escapedInmates.has(character.MemberNumber)) {
            this.inmateStatusCache.set(character.MemberNumber, "escaped");
            await this.alertAdminsEscapedInmate(character);
        } else if (this.vopApi) {
            // VOP status greeting: alert wardens if this player has a notable VOP record
            void (async () => {
                const inmate = await this.vopApi!.lookupInmate(character.MemberNumber);
                if (!inmate) return;
                const normalizedStatus = inmate.status?.toLowerCase();
                if (normalizedStatus === "escaped" || normalizedStatus === "incarcerated") {
                    this.inmateStatusCache.set(character.MemberNumber, normalizedStatus);
                }
                const adminNums = new Set(this.conn.chatRoom?.Admin ?? []);
                const adminsInRoom = (this.conn.chatRoom?.characters ?? []).filter(
                    (c) => !c.IsBot() && adminNums.has(c.MemberNumber),
                );
                let alertMsg: string | null = null;
                if (inmate.status === "escaped") {
                    alertMsg = `\u26A0 Escaped inmate ${character.Name} (#${character.MemberNumber}) has entered the room. [VOP ID: ${inmate.barcode}]`;
                } else if (inmate.status === "incarcerated") {
                    alertMsg = `\u{1F4CB} Active inmate ${character.Name} (#${character.MemberNumber}) is in the room. [VOP ID: ${inmate.barcode}]`;
                }
                if (alertMsg) {
                    for (const admin of adminsInRoom) {
                        this.sendWhisper(admin, alertMsg, "high");
                    }
                }
            })();
        }

        this.conn.Player.SetInvisible(true);

        // Join announcement (once per session per player)
        if (
            this.joinAnnouncementEnabled &&
            this.joinAnnouncement &&
            !this.announcedTo.has(character.MemberNumber)
        ) {
            this.announcedTo.add(character.MemberNumber);
            await wait(this.joinDelayMs);
            if (this.findCharacter(character.MemberNumber)) {
                this.conn.SendMessage("Chat", this.joinAnnouncement);
            }
            return; // startEnforcement will be picked up via CharacterSync if needed
        }

        if (!isWearingLatex(character, this.approvedKeywords)) {
            void this.startEnforcement(character);
        }
    }

    protected onCharacterLeft(
        conn: API_Connector,
        character: API_Character,
        intentional: boolean,
    ): void {
        this.clearTimers(character.MemberNumber);
        this.charFirstPosSeen.delete(character.MemberNumber);
        this.wallPhaseWarned.delete(character.MemberNumber);
        this.characterKeys.delete(character.MemberNumber);
        this.saveKeys();
        this.doorWarnCounts.delete(character.MemberNumber);
        this.lastSignText.delete(character.MemberNumber);
        this.chatViolationCounts.delete(character.MemberNumber);

        // Accumulate good time for this session before clearing restrained state.
        const enteredAt = this.sessionEnterAt.get(character.MemberNumber);
        if (enteredAt !== undefined) {
            const now = Date.now();
            const elapsedMinutes = (now - enteredAt) / 60_000;
            const wasEnforced = this.restrainedAt.has(character.MemberNumber);
            if (this.paroleThresholdMinutes > 0 && getStatsDb()) {
                addGoodTimeMinutes(character.MemberNumber, elapsedMinutes);
            }
            // Good-time auto-reward: add to temp allowlist when threshold is reached.
            if (this.goodTimeRewardMinutes > 0 && getStatsDb() && !this.goodTimeRewarded.has(character.MemberNumber)) {
                const banked = getGoodTimeMinutes(character.MemberNumber);
                const totalAfter = banked + elapsedMinutes;
                if (totalAfter >= this.goodTimeRewardMinutes) {
                    const rewardMs = this.goodTimeRewardHours * 60 * 60_000;
                    this.addToTempAllowlist(character.MemberNumber, rewardMs);
                    this.goodTimeRewarded.add(character.MemberNumber);
                    appendEvent({
                        timestamp: now,
                        playerName: character.Name,
                        memberNumber: character.MemberNumber,
                        action: "temp_allowlist_add",
                        reason: `Good-time reward: ${this.goodTimeRewardMinutes} min accumulated`,
                    });
                    console.log(`[VOP] Good-time reward granted to #${character.MemberNumber} for ${totalAfter.toFixed(1)} min accumulated.`);
                }
            }
            recordSession(character.MemberNumber, enteredAt, now, wasEnforced);
            this.sessionEnterAt.delete(character.MemberNumber);
        }

        this.restrainedAt.delete(character.MemberNumber);
        this.restrainWarnSent.delete(character.MemberNumber);
        this.restrainReasons.delete(character.MemberNumber);
        this.lastCommandAt.delete(character.MemberNumber);
        this.inmateStatusCache.delete(character.MemberNumber);
        this.lastAppealAt.delete(character.MemberNumber);
        // Clear out-of-cell timer if active
        const outOfCellTimer = this.outOfCellTimers.get(character.MemberNumber);
        if (outOfCellTimer !== undefined) {
            clearTimeout(outOfCellTimer);
            this.outOfCellTimers.delete(character.MemberNumber);
        }
        this.outOfCellWarnSent.delete(character.MemberNumber);

        // Unlock cell doors when an inmate leaves the room, if no other
        // assigned inmate for that cell is still inside the cell.
        const leftCellId = this.cellAssignments.get(character.MemberNumber);
        if (leftCellId && !this.isAnyCellInmatePresent(leftCellId)) {
            this.unlockCellDoors(leftCellId);
        }

        // Warden duty announcement — fire-and-forget with delay so the message
        // isn't dropped by the server (same pattern as the on-duty announcement).
        if (this.wardenDutyAnnouncements) {
            const displayName = character.NickName || character.Name;
            const isRegisteredWarden =
                this.knownWardens.size > 0
                    ? this.knownWardens.has(character.MemberNumber)
                    : (this.conn.chatRoom?.Admin ?? []).includes(character.MemberNumber);
            console.log(
                `[VOP duty] OFF-DUTY check: #${character.MemberNumber} (${displayName}) leaving, isRegisteredWarden=${isRegisteredWarden}`,
            );
            if (isRegisteredWarden) {
                const msg = (
                    this.wardenOffDutyMsg ??
                    "✅ WARDEN OFF DUTY: {name} has left the prison."
                )
                    .replace(/\{name\}/g, displayName)
                    .replace(/\{number\}/g, String(character.MemberNumber));
                void (async () => {
                    await wait(this.joinDelayMs);
                    console.log(`[VOP duty] Sending OFF-DUTY message: ${msg}`);
                    this.conn.SendMessage("Chat", msg);
                })();
            }
        } else {
            console.log(
                `[VOP duty] wardenDutyAnnouncements is disabled (skipping off-duty check for #${character.MemberNumber})`,
            );
        }

        // Update the guard-count description whenever someone leaves the room.
        this.refreshDescription();
    }

    private onCharacterSync = (character: API_Character): void => {
        if (!this.kickTimers.has(character.MemberNumber)) return;

        if (isWearingLatex(character, this.approvedKeywords)) {
            this.clearTimers(character.MemberNumber);
            this.sendWhisper(
                character,
                "Thank you for putting on latex! You are welcome in Void Prison.",
            );
        }
    };

    /**
     * Determine the enforcement action for the given offense count.
     * Uses `offense_tiers` when configured; falls back to the legacy
     * `auto_ban_offenses` threshold otherwise.
     *
     * @param memberNumber  Used to check `within_minutes` time-window constraints.
     *                      When a tier has `within_minutes` set, it only activates if
     *                      the player's **previous** offense occurred within that window.
     */
    private resolveOffenseTierAction(count: number, memberNumber?: number): "kick" | "detain" | "ban" | "none" {
        if (this.offenseTiers && this.offenseTiers.length > 0) {
            // Find the highest tier whose `at` value is ≤ the current offense count
            // and whose within_minutes constraint (if any) is satisfied.
            let matched: OffenseTier | null = null;
            for (const tier of this.offenseTiers) {
                if (count < tier.at) continue;
                if (matched && tier.at <= matched.at) continue;
                // Check within_minutes constraint.
                if (tier.within_minutes !== undefined && memberNumber !== undefined) {
                    const prevTs = this.previousOffenseTs.get(memberNumber);
                    if (prevTs === undefined) continue; // no prior offense recorded — skip tier
                    const windowMs = tier.within_minutes * 60_000;
                    if (Date.now() - prevTs > windowMs) continue; // previous offense too old
                }
                matched = tier;
            }
            return matched?.action ?? "kick";
        }
        // Legacy behavior
        if (count >= this.autoBanOffenses) return "ban";
        if (this.restrainMode === "restrain") return "detain";
        if (this.restrainMode === "none") return "none";
        return "kick";
    }

    /**
     * Return the custom tier message for the given offense count, or null if none.
     * Also respects `within_minutes` constraints.
     */
    private getTierMessage(count: number, memberNumber?: number): string | null {
        if (!this.offenseTiers || this.offenseTiers.length === 0) return null;
        let matched: OffenseTier | null = null;
        for (const tier of this.offenseTiers) {
            if (count < tier.at) continue;
            if (matched && tier.at <= matched.at) continue;
            if (tier.within_minutes !== undefined && memberNumber !== undefined) {
                const prevTs = this.previousOffenseTs.get(memberNumber);
                if (prevTs === undefined) continue;
                if (Date.now() - prevTs > tier.within_minutes * 60_000) continue;
            }
            matched = tier;
        }
        return matched?.message ?? null;
    }

    /** Whisper all on-duty wardens when a watched player enters. */
    private async alertAdminsWatchList(character: API_Character): Promise<void> {
        const adminNums = new Set(this.conn.chatRoom?.Admin ?? []);
        const adminsInRoom = (this.conn.chatRoom?.characters ?? []).filter(
            (c) => !c.IsBot() && adminNums.has(c.MemberNumber),
        );

        // Optionally enrich with VOP record data
        let vopSuffix = "";
        if (this.vopApi) {
            const inmate = await this.vopApi.lookupInmate(character.MemberNumber);
            if (inmate) {
                vopSuffix = ` [VOP: ${inmate.status}, threat: ${inmate.threat_level || "none"}]`;
            }
        }

        const watchEntry = this.watchList.get(character.MemberNumber);
        const addedBy = watchEntry?.addedBy ? ` (added by ${watchEntry.addedBy})` : "";
        const msg =
            `\u{1F441} WATCH ALERT: ${character.Name} (#${character.MemberNumber}) ` +
            `is on the watch list and has entered the room.${addedBy}${vopSuffix}`;
        for (const admin of adminsInRoom) {
            this.sendWhisper(admin, msg, "high");
        }
        appendEvent({
            timestamp: Date.now(),
            playerName: character.Name,
            memberNumber: character.MemberNumber,
            action: "watch_alert",
        });
    }

    private async startEnforcement(character: API_Character): Promise<void> {
        // Guard: if this member is already being enforced, don't start a second timer.
        if (this.kickTimers.has(character.MemberNumber)) return;

        await wait(this.joinDelayMs);

        if (!this.findCharacter(character.MemberNumber)) return;
        if (this.allowlist.has(character.MemberNumber)) return;
        // Re-check temp allowlist after the join delay
        const tempExpiry = this.allowlistTemp.get(character.MemberNumber);
        if (tempExpiry !== undefined && Date.now() < tempExpiry) return;
        // Skip enforcement for players currently incarcerated in VOP — they are already
        // serving their sentence and should not be subject to the latex dress-code.
        if (this.inmateStatusCache.get(character.MemberNumber) === "incarcerated") return;
        // If the player is already compliant after the join delay, skip enforcement entirely.
        if (isWearingLatex(character, this.approvedKeywords)) return;

        // Determine effective timers (trusted members get extended grace period)
        const isTrusted = this.trustedMembers.has(character.MemberNumber);
        const effectiveKickMs = isTrusted
            ? this.kickMs * this.trustMultiplier
            : this.kickMs;
        const effectiveWarnMs = isTrusted
            ? this.warnMs * this.trustMultiplier
            : this.warnMs;

        const penaltyLabel =
            this.restrainMode === "restrain" ? "detained" :
            this.restrainMode === "none" ? "asked to comply" :
            "kicked";
        const kickMinsDisplay = effectiveKickMs / 60000;

        // In "none" mode, send a polite notice but set no timers — no enforcement action follows.
        if (this.restrainMode === "none") {
            const missingSlots = getMissingLatexSlots(character, this.approvedKeywords);
            const slotHint = missingSlots.length > 0 ? ` Non-latex slots: ${missingSlots.join(", ")}.` : "";
            this.sendWhisper(
                character,
                `Welcome to Void Prison! This room requires latex clothing. ` +
                    `Please put on latex at your earliest convenience.${slotHint}` +
                    (isTrusted ? " (trusted inmate)" : ""),
            );
            return;
        }

        const missingSlots = getMissingLatexSlots(character, this.approvedKeywords);
        const slotHint = missingSlots.length > 0 ? ` Non-latex slots: ${missingSlots.join(", ")}.` : "";
        this.sendWhisper(
            character,
            `Welcome to Void Prison! This room requires latex clothing. ` +
                `Please put on latex within ${kickMinsDisplay} minute(s) or you will be ${penaltyLabel}.${slotHint}` +
                (isTrusted ? " (trusted inmate extended grace period)" : ""),
            "high",
        );

        const kickAt = Date.now() + effectiveKickMs;
        this.kickAt.set(character.MemberNumber, kickAt);
        this.enforcedNames.set(character.MemberNumber, character.Name);

        // Capture the session ID at timer creation.  If the socket reconnects
        // before the timer fires (incrementing sessionId), the callback no-ops.
        const capturedSession = this.sessionId;

        const warnTimer = setTimeout(() => {
            if (this.sessionId !== capturedSession) return;
            this.warnTimers.delete(character.MemberNumber);
            const current = this.findCharacter(character.MemberNumber);
            if (current && !isWearingLatex(current, this.approvedKeywords)) {
                this.sendWhisper(
                    current,
                    `WARNING: You have ${(effectiveKickMs - effectiveWarnMs) / 60000} minute(s) left to put on latex or you will be ${penaltyLabel} from Void Prison!`,
                    "high",
                );
            }
        }, effectiveWarnMs);

        const kickTimer = setTimeout(async () => {
            if (this.sessionId !== capturedSession) return;
            this.kickTimers.delete(character.MemberNumber);
            this.kickAt.delete(character.MemberNumber);
            this.enforcedNames.delete(character.MemberNumber);
            const current = this.findCharacter(character.MemberNumber);
            if (current && !isWearingLatex(current, this.approvedKeywords)) {
                const offense = this.recordOffense(character.MemberNumber);
                const action = this.resolveOffenseTierAction(offense, character.MemberNumber);
                const tierMsg = this.getTierMessage(offense, character.MemberNumber);
                if (action === "ban") {
                    // Auto-ban
                    this.sendWhisper(
                        current,
                        tierMsg ?? `You have been banned from Void Prison for repeated failure to wear latex clothing (offense #${offense}).`,
                        "high",
                    );
                    this.addToBanList(
                        character.MemberNumber,
                        `Auto-banned after offense #${offense}`,
                    );
                    appendEvent({
                        timestamp: Date.now(),
                        playerName: character.Name,
                        memberNumber: character.MemberNumber,
                        action: "auto_ban",
                        reason: `Offense #${offense}`,
                    });
                    void this.discord?.sendEmbed(
                        "🚫 Auto-Ban",
                        `**${character.Name}** (#${character.MemberNumber}) has been auto-banned.`,
                        "auto_ban",
                        [{ name: "Reason", value: `Offense #${offense}` }],
                        character.MemberNumber,
                    );
                    void this.discord?.fireDmAlerts(
                        "auto_ban",
                        `${character.Name} (#${character.MemberNumber}) has been auto-banned. Offense #${offense}.`,
                    );
                    void this.vopApi?.logEnforcementEvent({
                        bcId: character.MemberNumber,
                        playerName: character.Name,
                        action: "auto_ban",
                        offenseNumber: offense,
                    });
                } else if (action === "detain") {
                    // Detain (restrain)
                    if (this.restrainOutfit) {
                        try {
                            await current.Appearance.slowlyStripBulk({
                                clothing: true,
                                bodyCosplay: false,
                                item: true,
                            });
                            await current.Appearance.slowlyApplyBundle(
                                importBundle(this.restrainOutfit),
                                {
                                    clothing: true,
                                    bodyCosplay: false,
                                    item: true,
                                },
                            );
                        } catch (e) {
                            console.error(
                                "Failed to apply restrain outfit:",
                                e,
                            );
                        }
                    }
                    this.restrainedAt.set(character.MemberNumber, Date.now());
                    this.sendWhisper(
                        current,
                        tierMsg ?? "You have been detained for not wearing latex clothing in Void Prison.",
                        "high",
                    );
                    appendEvent({
                        timestamp: Date.now(),
                        playerName: character.Name,
                        memberNumber: character.MemberNumber,
                        action: "tie_up",
                        reason: `Offense #${offense}`,
                    });
                    void this.discord?.sendEmbed(
                        "🔗 Player Detained",
                        `**${character.Name}** (#${character.MemberNumber}) was detained for not wearing latex.`,
                        "tie_up",
                        [{ name: "Reason", value: `Offense #${offense}` }],
                        character.MemberNumber,
                    );
                    void this.vopApi?.logEnforcementEvent({
                        bcId: character.MemberNumber,
                        playerName: character.Name,
                        action: "detain",
                        offenseNumber: offense,
                    });
                } else if (action === "none") {
                    // No enforcement — just record the offense, send a notice whisper.
                    this.sendWhisper(
                        current,
                        tierMsg ?? "Reminder: this room requires latex clothing in Void Prison.",
                    );
                    appendEvent({
                        timestamp: Date.now(),
                        playerName: character.Name,
                        memberNumber: character.MemberNumber,
                        action: "manual_warn",
                        reason: `Offense #${offense} (no enforcement mode)`,
                    });
                } else {
                    // Kick
                    this.sendWhisper(
                        current,
                        tierMsg ?? "You have been kicked from Void Prison for not wearing latex clothing.",
                        "high",
                    );
                    current.Kick();
                    appendEvent({
                        timestamp: Date.now(),
                        playerName: character.Name,
                        memberNumber: character.MemberNumber,
                        action: "kick",
                        reason: `Offense #${offense}`,
                    });
                    void this.discord?.sendEmbed(
                        "👢 Player Kicked",
                        `**${character.Name}** (#${character.MemberNumber}) was kicked for not wearing latex.`,
                        "kick",
                        [{ name: "Reason", value: `Offense #${offense}` }],
                        character.MemberNumber,
                    );
                    void this.vopApi?.logEnforcementEvent({
                        bcId: character.MemberNumber,
                        playerName: character.Name,
                        action: "kick",
                        offenseNumber: offense,
                    });
                }
            }
        }, effectiveKickMs);

        this.warnTimers.set(character.MemberNumber, warnTimer);
        this.kickTimers.set(character.MemberNumber, kickTimer);
    }
    private async alertAdminsEscapedInmate(
        character: API_Character,
    ): Promise<void> {
        const adminNums = new Set(this.conn.chatRoom?.Admin ?? []);
        const adminsInRoom = (this.conn.chatRoom?.characters ?? []).filter(
            (c) => !c.IsBot() && adminNums.has(c.MemberNumber),
        );
        const msg =
            `\u26A0 ESCAPED INMATE ALERT: ${character.Name} (#${character.MemberNumber}) ` +
            `has entered the prison. Detain immediately!`;
        for (const admin of adminsInRoom) {
            this.sendWhisper(admin, msg, "high");
        }
        appendEvent({
            timestamp: Date.now(),
            playerName: character.Name,
            memberNumber: character.MemberNumber,
            action: "escaped_alert",
        });
        void this.discord?.sendEmbed(
            "⚠️ Escaped Inmate Alert",
            `**${character.Name}** (#${character.MemberNumber}) has entered the prison. Detain immediately!`,
            "escaped_alert",
        );
        void this.discord?.fireDmAlerts(
            "escaped_alert",
            `${character.Name} (#${character.MemberNumber}) has entered the prison. Detain immediately!`,
        );

        // B5: Warden ACK requirement.
        if (this.ackTimeoutMs > 0 && this.ackRequiredEvents.has("escaped_alert")) {
            const ackKey = `escaped_alert:${character.MemberNumber}:${Date.now()}`;
            this.scheduleAckCheck(ackKey, msg, character.MemberNumber);
        }
    }

    /**
     * Schedule a re-alert if no warden ACKs the given alert within `ackTimeoutMs`.
     * Stored under `ackKey` in `pendingAcks` so `/bot ack` can cancel it.
     */
    private scheduleAckCheck(ackKey: string, alertMsg: string, memberNumber: number): void {
        const raisedAt = Date.now();
        const timer = setTimeout(() => {
            this.pendingAcks.delete(ackKey);
            // Re-alert all on-duty wardens.
            const adminNums = new Set(this.conn.chatRoom?.Admin ?? []);
            const adminsInRoom = (this.conn.chatRoom?.characters ?? []).filter(
                (c) => !c.IsBot() && adminNums.has(c.MemberNumber),
            );
            const reMsg = `⚠️ [RE-ALERT — no warden ACK] ${alertMsg}`;
            for (const admin of adminsInRoom) {
                this.sendWhisper(admin, reMsg, "high");
            }
            void this.discord?.sendEmbed("⚠️ Re-Alert: No Warden ACK", reMsg, "escaped_alert");
            // Schedule another check so it keeps firing until ACKed.
            if (adminsInRoom.length > 0) {
                this.scheduleAckCheck(
                    `escaped_alert:${memberNumber}:${Date.now()}`,
                    alertMsg,
                    memberNumber,
                );
            }
        }, this.ackTimeoutMs);
        this.pendingAcks.set(ackKey, { timer, raisedAt, description: alertMsg, eventType: "escaped_alert" });
    }

    /**
     * ACK all pending alerts.  Called by `/bot ack`.
     * Returns the number of alerts that were cancelled.
     * Persists each ACK'd alert to `ALERTS_FILE` for the admin panel.
     */
    private ackAllAlerts(ackedBy: string = "unknown"): number {
        const count = this.pendingAcks.size;
        const now = Date.now();
        for (const [, record] of this.pendingAcks) {
            clearTimeout(record.timer);
            try {
                const { randomBytes } = require("crypto") as typeof import("crypto");
                appendAlert({
                    id: randomBytes(8).toString("hex"),
                    eventType: record.eventType,
                    description: record.description,
                    raisedAt: record.raisedAt,
                    ackedAt: now,
                    ackedBy,
                });
            } catch {
                /* non-fatal */
            }
        }
        this.pendingAcks.clear();
        return count;
    }

    // ── Wall-phasing detection ────────────────────────────────────────────────

    /** Called by the map whenever any character moves. */
    private onCharacterMapMove = (
        char: API_Character,
        prevPos: ChatRoomMapPos,
    ): void => {
        if (char.IsBot()) return;

        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (adminNums.includes(char.MemberNumber)) return;
        if (this.allowlist.has(char.MemberNumber)) return;

        // Skip the very first position update for this character (can be a large jump from 0,0)
        if (!this.charFirstPosSeen.has(char.MemberNumber)) {
            this.charFirstPosSeen.add(char.MemberNumber);
            return;
        }

        // Only flag movement that lands on a black/void tile (wall phasing).
        // Normal BC movement can cover 2 tiles in one step (diagonal), so we
        // intentionally do NOT flag large chebyshev distances on their own.
        // Exception: skip when the character is being transported on a leash by
        // an admin — they may be dragged into a wall tile as a physics artefact.
        const landedInWall =
            this.conn.chatRoom?.map.isWallTile(char.MapPos) ?? false;
        if (landedInWall && !this.isBeingTransportedByAdmin(char)) {
            const dx = Math.abs(char.MapPos.X - prevPos.X);
            const dy = Math.abs(char.MapPos.Y - prevPos.Y);
            const chebyshev = Math.max(dx, dy);
            void this.handleWallPhase(char, prevPos, chebyshev);
        }

        // Track key pickups: when a character steps onto a key tile, record
        // that they now hold that key type for the rest of their session.
        const map = this.conn.chatRoom?.map;
        const pickedUpKey = map?.getKeyPickupType(char.MapPos) ?? null;
        if (pickedUpKey !== null) {
            const keys = this.characterKeys.get(char.MemberNumber) ?? new Set();
            keys.add(pickedUpKey);
            this.characterKeys.set(char.MemberNumber, keys);
            this.saveKeys();
        }

        // Locked-door enforcement: if the character steps onto a key-locked
        // door tile without holding the required key, issue a warning.
        // After 3 warnings they are removed from the room.
        // Exception: skip enforcement when the character is being transported
        // (i.e. leashed by an admin).
        const doorKeyType = map?.getLockedDoorKeyType(char.MapPos) ?? null;
        if (doorKeyType !== null && this.doorEnforcementEnabled) {
            const charKeys = this.characterKeys.get(char.MemberNumber);
            if (!charKeys?.has(doorKeyType)) {
                if (!this.isBeingTransportedByAdmin(char)) {
                    void this.handleDoorWithoutKey(char, doorKeyType);
                }
            }
        }

        // Cell zone enforcement: if this inmate has an assigned cell and they
        // move outside it, start the return timer.
        // Exception: skip when the character is being transported on a leash by
        // a guard — guards are allowed to move inmates without triggering a
        // violation.
        if (this.cellZones.size > 0 && this.cellReturnMs > 0 && !this.isBeingTransportedByAdmin(char)) {
            this.checkCellViolation(char);
        }

        // Cell capacity enforcement
        if (this.cellZones.size > 0) {
            for (const zone of this.cellZones.values()) {
                const maxOcc = zone.max_occupancy;
                if (!maxOcc || maxOcc <= 0) continue;
                const zx = zone.x, zy = zone.y, zw = zone.width ?? 1, zh = zone.height ?? 1;
                const nx = char.MapPos.X, ny = char.MapPos.Y;
                if (nx >= zx && nx < zx + zw && ny >= zy && ny < zy + zh) {
                    const chars = this.conn.chatRoom?.characters ?? [];
                    const occupants = chars.filter(c => {
                        if (c.IsBot() || c.MemberNumber === char.MemberNumber) return false;
                        const pos = c.mapPosition;
                        if (!pos) return false;
                        return pos.X >= zx && pos.X < zx + zw && pos.Y >= zy && pos.Y < zy + zh;
                    });
                    if (occupants.length >= maxOcc) {
                        const zoneName = zone.name ?? zone.id;
                        const adminNums = new Set(this.conn.chatRoom?.Admin ?? []);
                        const adminsInRoom = chars.filter(c => !c.IsBot() && adminNums.has(c.MemberNumber));
                        const capacityMsg = `⚠️ Cell capacity: ${zoneName} is at capacity (${occupants.length}/${maxOcc}). ${char.Name} (#${char.MemberNumber}) just entered.`;
                        for (const admin of adminsInRoom) {
                            this.sendWhisper(admin, capacityMsg);
                        }
                        // Optional Discord notification.
                        if (this.discordCellCapacityAlert && this.discord) {
                            void this.discord.sendEmbed(
                                "⚠️ Cell Capacity Alert",
                                capacityMsg,
                                "cell_capacity",
                            );
                        }
                    }
                }
            }
        }

        // Heatmap tracking
        if (this.heatmapEnabled) {
            const key = `${char.MapPos.X},${char.MapPos.Y}`;
            this.tileHeatmap.set(key, (this.tileHeatmap.get(key) ?? 0) + 1);
        }
    };

    /**
     * Detects key pickups from changes in the map Objects layer.
     *
     * This is a second detection path that runs alongside the move-event based
     * check in `onCharacterMapMove`. It handles the race condition where the
     * room sync (which clears the key object from the map) arrives **before**
     * the `ChatRoomSyncMapData` (character move) event, causing the move-based
     * check to see an already-empty tile.
     *
     * When a key pickup tile (bronze/silver/gold) disappears from the Objects
     * layer, we check whether any non-bot, non-admin character is currently
     * standing on that tile and award them the key.
     */
    private onMapObjectsUpdate = (prevObjects: string | undefined): void => {
        if (!prevObjects) return;
        const newObjects = this.conn.chatRoom?.map.mapData?.Objects;
        if (!newObjects || newObjects === prevObjects) return;

        const MAP_WIDTH = 40;
        const adminNums = new Set(this.conn.chatRoom?.Admin ?? []);
        const chars = this.conn.chatRoom?.characters ?? [];

        for (let i = 0; i < prevObjects.length; i++) {
            const prevId = prevObjects.charCodeAt(i);
            if (prevId !== 160 && prevId !== 162 && prevId !== 164) continue;
            // This tile had a key before; check if it's gone now
            if (i >= newObjects.length || newObjects.charCodeAt(i) === prevId) continue;

            let keyType: "bronze" | "silver" | "gold";
            if (prevId === 160) keyType = "bronze";
            else if (prevId === 162) keyType = "silver";
            else keyType = "gold";

            const tx = i % MAP_WIDTH;
            const ty = Math.floor(i / MAP_WIDTH);

            for (const char of chars) {
                if (char.IsBot()) continue;
                if (adminNums.has(char.MemberNumber)) continue;
                if (this.allowlist.has(char.MemberNumber)) continue;
                const pos = char.mapPosition;
                if (!pos || pos.X !== tx || pos.Y !== ty) continue;

                const keys = this.characterKeys.get(char.MemberNumber) ?? new Set<"bronze" | "silver" | "gold">();
                if (!keys.has(keyType)) {
                    keys.add(keyType);
                    this.characterKeys.set(char.MemberNumber, keys);
                    this.saveKeys();
                    console.log(
                        `[KeyPickup/MapUpdate] ${char.Name} (#${char.MemberNumber}) ` +
                        `picked up ${keyType} key at (${tx},${ty})`,
                    );
                }
            }
        }
    };

    /** Returns true if the given map position is inside a cell zone rectangle. */
    /** @see isInCellZone in cells.ts */
    private isInCellZone(zone: CellZone, pos: { X: number; Y: number }): boolean {
        return isInCellZone(zone, pos);
    }

    /** Returns true if at least one inmate assigned to `cellId` is currently in the room and inside the cell zone. */
    private isAnyCellInmatePresent(cellId: string): boolean {
        const zone = this.cellZones.get(cellId);
        if (!zone) return false;
        for (const [mn, cId] of this.cellAssignments) {
            if (cId !== cellId) continue;
            const char = this.findCharacter(mn);
            if (!char?.MapPos) continue;
            if (this.isInCellZone(zone, char.MapPos)) return true;
        }
        return false;
    }

    /** @see isInOrNearCellZone in cells.ts */
    private isInOrNearCellZone(zone: CellZone, pos: { X: number; Y: number }, paddingTiles: number): boolean {
        return isInOrNearCellZone(zone, pos, paddingTiles);
    }

    /** On join, put assigned inmates back in their cell if they spawned far from it. */
    private async ensureAssignedCellPlacementOnJoin(memberNumber: number): Promise<void> {
        if (this.cellJoinRelocateSeconds === 0) return; // feature disabled

        const cellId = this.cellAssignments.get(memberNumber);
        if (!cellId) return;
        const zone = this.cellZones.get(cellId);
        if (!zone) return;

        // Wait for BC to hydrate the player's map position
        await wait(this.cellJoinHydrationMs);
        const char = this.findCharacter(memberNumber);
        if (!char || !char.MapPos) return;

        if (this.isInOrNearCellZone(zone, char.MapPos, this.cellJoinNearPaddingTiles)) return;

        const displayName = zone.name || cellId;
        const rejoinMsg = this.cellRejoinMessage
            ? this.cellRejoinMessage
                .replace("{cell}", displayName)
                .replace("{seconds}", String(this.cellJoinRelocateSeconds))
            : `⚠️ You have rejoined outside your assigned cell (${displayName}). You will be returned to your cell in ${this.cellJoinRelocateSeconds} second(s).`;
        this.sendWhisper(char, rejoinMsg);

        // Wait the configurable delay, then teleport
        await wait(this.cellJoinRelocateSeconds * 1_000);
        const char2 = this.findCharacter(memberNumber);
        if (!char2 || !char2.MapPos) return;
        // If they found their way back on their own, don't teleport
        if (this.isInOrNearCellZone(zone, char2.MapPos, this.cellJoinNearPaddingTiles)) return;

        const destX = zone.x + Math.floor((zone.width ?? 1) / 2);
        const destY = zone.y + Math.floor((zone.height ?? 1) / 2);
        char2.mapTeleport({ X: destX, Y: destY });
        this.sendWhisper(char2, `You have been returned to your cell (${displayName}).`);
    }

    /** Checks whether a player with a cell assignment has left their cell; manages return timer. */
    private checkCellViolation(char: API_Character): void {
        const cellId = this.cellAssignments.get(char.MemberNumber);
        if (!cellId) return; // no cell assigned — skip
        const zone = this.cellZones.get(cellId);
        if (!zone) return; // zone id references unknown zone — skip

        const displayName = zone.name || cellId;
        const inCell = this.isInCellZone(zone, char.MapPos);

        if (inCell) {
            // Player returned to cell — lock doors and cancel any pending timer
            this.lockCellDoors(cellId);
            const t = this.outOfCellTimers.get(char.MemberNumber);
            if (t !== undefined) {
                clearTimeout(t);
                this.outOfCellTimers.delete(char.MemberNumber);
            }
            if (this.outOfCellWarnSent.has(char.MemberNumber)) {
                this.outOfCellWarnSent.delete(char.MemberNumber);
                const returnMsg = this.cellReturnMessage ?? "You have returned to your cell. Good.";
                this.sendWhisper(char, returnMsg);
            }
        } else {
            // Player is outside their cell — start timer if not already running
            if (!this.outOfCellTimers.has(char.MemberNumber)) {
                const returnMins = Math.round(this.cellReturnMs / 60_000);
                if (!this.outOfCellWarnSent.has(char.MemberNumber)) {
                    this.outOfCellWarnSent.add(char.MemberNumber);
                    const warnMsg = this.cellViolationWarnMessage
                        ? this.cellViolationWarnMessage
                            .replace("{cell}", displayName)
                            .replace("{minutes}", String(returnMins))
                        : `⚠️ You have left your assigned cell (${displayName}). Return within ${returnMins} minute(s) or you will be kicked.`;
                    this.sendWhisper(char, warnMsg, "high");
                    appendEvent({
                        timestamp: Date.now(),
                        playerName: char.Name,
                        memberNumber: char.MemberNumber,
                        action: "cell_violation_warn",
                        reason: `Left cell ${displayName}`,
                    });
                }
                const timer = setTimeout(() => {
                    this.outOfCellTimers.delete(char.MemberNumber);
                    // Re-check: they may have returned by now
                    const z2 = this.cellZones.get(cellId);
                    if (z2 && !this.isInCellZone(z2, char.MapPos)) {
                        this.sendWhisper(char, "You have been kicked for leaving your assigned cell.", "high");
                        char.Kick();
                        appendEvent({
                            timestamp: Date.now(),
                            playerName: char.Name,
                            memberNumber: char.MemberNumber,
                            action: "cell_violation_kick",
                            reason: `Failed to return to cell ${displayName} in time`,
                        });
                    }
                }, this.cellReturnMs);
                this.outOfCellTimers.set(char.MemberNumber, timer);
            }
        }
    }

    private async handleWallPhase(
        char: API_Character,
        prevPos: ChatRoomMapPos,
        distance: number,
    ): Promise<void> {
        const reason =
            `Moved ${distance} tiles in one step ` +
            `(${prevPos.X},${prevPos.Y} \u2192 ${char.MapPos.X},${char.MapPos.Y})`;

        if (this.wallPhaseWarned.has(char.MemberNumber)) {
            // Second offense: kick
            this.sendWhisper(
                char,
                "You have been kicked from Void Prison for phasing through walls.",
                "high",
            );
            char.Kick();
            void this.vopApi?.logEnforcementEvent({
                bcId: char.MemberNumber,
                playerName: char.Name,
                action: "wall_phase_kick",
            });
            appendEvent({
                timestamp: Date.now(),
                playerName: char.Name,
                memberNumber: char.MemberNumber,
                action: "wall_phase_kick",
                reason,
            });
            void this.alertAdminsWallPhase(char, "kicked");
            void this.discord?.sendEmbed(
                "🧱 Wall Phase — Kicked",
                `**${char.Name}** (#${char.MemberNumber}) was kicked for phasing through walls.`,
                "wall_phase_kick",
                [{ name: "Detail", value: reason }],
            );
        } else {
            // First offense: warn
            this.wallPhaseWarned.add(char.MemberNumber);
            this.sendWhisper(
                char,
                "\u26A0 WARNING: Phasing through walls is not permitted in Void Prison. " +
                    "If you do this again, you will be kicked.",
                "high",
            );
            appendEvent({
                timestamp: Date.now(),
                playerName: char.Name,
                memberNumber: char.MemberNumber,
                action: "wall_phase_warn",
                reason,
            });
            void this.vopApi?.logEnforcementEvent({
                bcId: char.MemberNumber,
                playerName: char.Name,
                action: "wall_phase_warn",
            });
            void this.alertAdminsWallPhase(char, "warned");
            void this.discord?.sendEmbed(
                "🧱 Wall Phase — Warning",
                `**${char.Name}** (#${char.MemberNumber}) received a wall-phase warning.`,
                "wall_phase_warn",
                [{ name: "Detail", value: reason }],
            );
        }
    }

    private async alertAdminsWallPhase(
        char: API_Character,
        outcome: "warned" | "kicked",
    ): Promise<void> {
        const adminNums = new Set(this.conn.chatRoom?.Admin ?? []);
        const adminsInRoom = (this.conn.chatRoom?.characters ?? []).filter(
            (c) => !c.IsBot() && adminNums.has(c.MemberNumber),
        );
        const msg =
            `\u26A0 WALL PHASE DETECTED: ${char.Name} (#${char.MemberNumber}) ` +
            `has been ${outcome} for phasing through walls.`;
        for (const admin of adminsInRoom) {
            this.sendWhisper(admin, msg, "high");
        }
    }

    // ── Locked-door key enforcement ───────────────────────────────────────────

    /**
     * Returns true if the character is currently being transported by a guard
     * on a leash, and should therefore be exempt from enforcement.
     *
     * In BC, when a character is actively leashed the "IsLeashed" effect is
     * added to their item's Property.Effect.  The guard holding the other end
     * does NOT gain any appearance item — there is no separate leash-handle
     * item in BC.  We therefore check two conditions:
     *   1. The inmate has "IsLeashed" in their item effects.
     *   2. At least one VOP-registered warden is present in the room (or, when
     *      the VOP DB is not configured, at least one room admin), confirming
     *      this is a legitimate transport scenario rather than inmates leashing
     *      each other to bypass enforcement.
     */
    private isBeingTransportedByAdmin(char: API_Character): boolean {
        if (!char.hasEffect("IsLeashed")) return false;

        const characters = this.conn.chatRoom?.characters ?? [];
        if (this.knownWardens.size > 0) {
            // Only players registered as wardens in the VOP DB count as guards
            return characters.some(
                (c) => !c.IsBot() && this.knownWardens.has(c.MemberNumber),
            );
        }
        // Fallback when VOP DB is not configured: treat room admins as guards
        const adminNums = new Set(this.conn.chatRoom?.Admin ?? []);
        return characters.some(
            (c) => !c.IsBot() && adminNums.has(c.MemberNumber),
        );
    }

    private async handleDoorWithoutKey(
        char: API_Character,
        keyType: "bronze" | "silver" | "gold",
    ): Promise<void> {
        const count = (this.doorWarnCounts.get(char.MemberNumber) ?? 0) + 1;
        this.doorWarnCounts.set(char.MemberNumber, count);
        const keyLabel = keyType.charAt(0).toUpperCase() + keyType.slice(1);
        const reason = `Passed through ${keyLabel} key door without a key (warning ${count}/3)`;

        if (count >= 3) {
            this.doorWarnCounts.delete(char.MemberNumber);
            this.sendWhisper(
                char,
                "You have been removed from Void Prison for passing through a locked door without the required key.",
                "high",
            );
            char.Kick();
            appendEvent({
                timestamp: Date.now(),
                playerName: char.Name,
                memberNumber: char.MemberNumber,
                action: "door_kick",
                reason,
            });
            void this.alertAdminsDoorViolation(char, keyType, count, true);
            void this.discord?.sendEmbed(
                "🚪 Door Violation — Kicked",
                `**${char.Name}** (#${char.MemberNumber}) was removed for passing through a locked door without a key.`,
                "door_kick",
                [{ name: "Detail", value: reason }],
            );
        } else {
            this.sendWhisper(
                char,
                `\u26A0 WARNING (${count}/3): You passed through a locked door that requires a ` +
                    `${keyType} key. Please obtain the key before passing through locked doors. ` +
                    `After 3 warnings you will be removed from the room.`,
                "high",
            );
            appendEvent({
                timestamp: Date.now(),
                playerName: char.Name,
                memberNumber: char.MemberNumber,
                action: "door_warn",
                reason,
            });
            void this.alertAdminsDoorViolation(char, keyType, count, false);
            void this.discord?.sendEmbed(
                "🚪 Door Violation — Warning",
                `**${char.Name}** (#${char.MemberNumber}) received door warning ${count}/3.`,
                "door_warn",
                [{ name: "Detail", value: reason }],
            );
        }
    }

    private async alertAdminsDoorViolation(
        char: API_Character,
        keyType: "bronze" | "silver" | "gold",
        warnCount: number,
        kicked: boolean,
    ): Promise<void> {
        const adminNums = new Set(this.conn.chatRoom?.Admin ?? []);
        const adminsInRoom = (this.conn.chatRoom?.characters ?? []).filter(
            (c) => !c.IsBot() && adminNums.has(c.MemberNumber),
        );
        const outcome = kicked ? "kicked" : `warned (${warnCount}/3)`;
        const msg =
            `\u26A0 DOOR VIOLATION: ${char.Name} (#${char.MemberNumber}) ` +
            `passed through a ${keyType}-key door without a key \u2014 ${outcome}.`;
        for (const admin of adminsInRoom) {
            this.sendWhisper(admin, msg, "high");
        }
    }

    // ── Wooden sign detection ─────────────────────────────────────────────────

    protected onCharacterEvent(
        _conn: API_Connector,
        event: AnyCharacterEvent,
    ): void {
        if (event.name !== "ItemAdd" && event.name !== "ItemChange") return;
        if (!event.source || !event.item) return;

        // Only track WoodenSign in the ItemMisc group
        if (event.item.Group !== "ItemMisc" || event.item.Name !== "WoodenSign")
            return;

        // Skip admins and allowlisted members
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (adminNums.includes(event.source.MemberNumber)) return;
        if (this.allowlist.has(event.source.MemberNumber)) return;

        // Read the sign text (up to 2 lines in BC)
        const itemData = event.item.getData();
        const text1 = (itemData.Property?.Text as string | undefined) ?? "";
        const text2 = (itemData.Property?.Text2 as string | undefined) ?? "";
        const signText = [text1, text2].filter(Boolean).join(" / ");

        // BC re-syncs items frequently; skip if the text hasn't actually changed.
        const targetKey = event.character.MemberNumber;
        if (this.lastSignText.get(targetKey) === signText) return;
        this.lastSignText.set(targetKey, signText);

        const reason =
            `Sign text: "${signText}" — placed on ` +
            `${event.character.Name} (#${event.character.MemberNumber})`;

        console.log(
            `[VOP] Wooden sign placed by ${event.source.Name} (#${event.source.MemberNumber}): ${reason}`,
        );

        appendEvent({
            timestamp: Date.now(),
            playerName: event.source.Name,
            memberNumber: event.source.MemberNumber,
            action: "sign_placed",
            reason,
        });
    }

    private async checkVopDb(): Promise<void> {
        if (!this.vopDbPath) return;
        try {
            const SQL = await initSqlJs();
            const db = new SQL.Database(readFileSync(this.vopDbPath));

            // Build the current active warden set and promote any missing from room admins
            const wardenResult = db.exec(
                "SELECT bc_number FROM wardens " +
                    "WHERE bc_number != '' AND (is_retired = 0 OR is_retired IS NULL)",
            );
            const activeWardens = new Set<number>();
            const roomAdmins = new Set(this.conn.chatRoom?.Admin ?? []);
            if (wardenResult.length && wardenResult[0].values.length) {
                for (const row of wardenResult[0].values) {
                    const mn = parseInt(String(row[0]), 10);
                    if (!isNaN(mn) && mn > 0) {
                        activeWardens.add(mn);
                        if (!roomAdmins.has(mn)) {
                            this.conn.chatRoom?.promoteAdmin(mn);
                            console.log(
                                `VOP check: promoted warden #${mn} as room admin`,
                            );
                        }
                    }
                }
            }

            // Demote wardens who were active last cycle but are no longer active
            for (const mn of this.knownWardens) {
                if (!activeWardens.has(mn) && roomAdmins.has(mn)) {
                    this.conn.chatRoom?.demoteAdmin(mn);
                    console.log(
                        `VOP check: demoted warden #${mn} from room admin (no longer active)`,
                    );
                }
            }

            // Update known wardens to reflect current active set
            this.knownWardens = activeWardens;

            // Refresh escaped inmates list
            const inmateResult = db.exec(
                "SELECT bc_id FROM inmates WHERE status = 'escaped' AND bc_id != ''",
            );
            this.escapedInmates.clear();
            if (inmateResult.length && inmateResult[0].values.length) {
                for (const row of inmateResult[0].values) {
                    const mn = parseInt(String(row[0]), 10);
                    if (!isNaN(mn) && mn > 0) {
                        this.escapedInmates.add(mn);
                        this.inmateStatusCache.set(mn, "escaped");
                    }
                }
            }

            db.close();
        } catch (e) {
            console.warn("VOP db periodic check failed:", e);
        }
    }

    /** Sync escaped BC IDs from VOP API (no DB required — uses HTTP). */
    private async syncEscapedInmates(): Promise<void> {
        if (!this.vopApi) return;
        try {
            const escaped = await this.vopApi.fetchEscapedBcIds();
            this.escapedInmates.clear();
            for (const e of escaped) {
                const mn = parseInt(e.bc_id, 10);
                if (!isNaN(mn) && mn > 0) {
                    this.escapedInmates.add(mn);
                    this.inmateStatusCache.set(mn, "escaped");
                }
            }
        } catch (e) {
            console.warn("[VOP] syncEscapedInmates error:", e);
        }
        // Also refresh VOP status for players currently in the room who may
        // have been present before the bot started (onCharacterJoined not fired
        // for them) or whose cached status may now be stale.
        await this.syncRoomPlayersVopStatus();
    }

    /**
     * For each non-bot player currently in the room, look up their VOP status
     * and update inmateStatusCache.  Players in escapedInmates are already
     * handled by syncEscapedInmates; this covers "incarcerated" inmates and
     * cleans up stale "escaped" entries for pardoned players.
     */
    private async syncRoomPlayersVopStatus(): Promise<void> {
        if (!this.vopApi) return;
        const roomChars = this.conn.chatRoom?.characters.filter((c) => !c.IsBot()) ?? [];
        for (const c of roomChars) {
            try {
                if (this.escapedInmates.has(c.MemberNumber)) {
                    // Already marked as escaped by syncEscapedInmates.
                    continue;
                }
                const inmate = await this.vopApi.lookupInmate(c.MemberNumber);
                const normalizedStatus = inmate?.status?.toLowerCase();
                if (normalizedStatus === "escaped" || normalizedStatus === "incarcerated") {
                    this.inmateStatusCache.set(c.MemberNumber, normalizedStatus);
                } else {
                    // Player is not (or no longer) a notable inmate — clear any stale entry.
                    this.inmateStatusCache.delete(c.MemberNumber);
                }
            } catch (e) {
                console.warn(`[VOP] syncRoomPlayersVopStatus error for #${c.MemberNumber}:`, e);
            }
        }
    }

    private async handleUniformCommand(sender: API_Character): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        if (!this.guardOutfit) {
            this.sendWhisper(
                sender,
                "No guard uniform has been configured.",
            );
            return;
        }
        try {
            await sender.Appearance.slowlyStripBulk({
                clothing: true,
                bodyCosplay: false,
            });
            await sender.Appearance.slowlyApplyBundle(
                importBundle(this.guardOutfit),
                { clothing: true, bodyCosplay: false },
            );
            this.sendWhisper(sender, "Guard uniform applied.");
        } catch (e) {
            console.error("Failed to apply guard outfit:", e);
        }
    }

    private async handleInmateCommand(sender: API_Character): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (adminNums.includes(sender.MemberNumber)) return;
        if (!this.inmateOutfit) {
            this.sendWhisper(
                sender,
                "No inmate outfit has been configured.",
            );
            return;
        }
        try {
            await sender.Appearance.slowlyStripBulk({
                clothing: true,
                bodyCosplay: false,
            });
            await sender.Appearance.slowlyApplyBundle(
                importBundle(this.inmateOutfit),
                { clothing: true, bodyCosplay: false },
            );
            this.sendWhisper(sender, "Inmate outfit applied.");
        } catch (e) {
            console.error("Failed to apply inmate outfit:", e);
        }
    }

    protected onMessage(
        _conn: API_Connector,
        message: BC_Server_ChatRoomMessage,
        sender: API_Character,
    ): void {
        // Run regular chat messages through the chat-filter first.
        // The /bot command path uses stripped content only.
        if (message.Type === "Chat") {
            let stripped = message.Content;
            while (stripped.startsWith("(")) stripped = stripped.slice(1);
            while (stripped.endsWith(")")) stripped = stripped.slice(0, -1);
            stripped = stripped.trim();
            if (!stripped.startsWith("/bot")) {
                void this.checkChatFilters(sender, message.Content);
                if (this.chatMonitorEnabled) {
                    this.chatLog.push({ ts: Date.now(), sender: sender.Name, mn: sender.MemberNumber, text: message.Content.slice(0, 500) });
                    if (this.chatLog.length > this.CHAT_LOG_MAX) this.chatLog.shift();
                }
                return;
            }
        }

        // BC's native /bot slash command sends a targeted Hidden message with
        // Content "ChatRoomBot <args>" (e.g. /bot help → "ChatRoomBot help").
        // Handle that here; Chat/Whisper messages must also use the /bot prefix.
        let content: string;
        if (
            message.Type === "Hidden" &&
            message.Content.startsWith("ChatRoomBot ")
        ) {
            content =
                "/bot " + message.Content.slice("ChatRoomBot ".length).trim();
        } else if (message.Type === "Chat" || message.Type === "Whisper") {
            let s = message.Content;
            while (s.startsWith("(")) s = s.slice(1);
            while (s.endsWith(")")) s = s.slice(0, -1);
            const stripped = s.trim();
            if (!stripped.startsWith("/bot")) return;
            content = stripped;
        } else {
            return;
        }

        // Per-player command cooldown: ignore commands within configured window.
        const cmdNow = Date.now();
        const lastCmd = this.lastCommandAt.get(sender.MemberNumber);
        if (lastCmd !== undefined && cmdNow - lastCmd < this.commandCooldownMs) {
            if (this.commandCooldownFeedback) {
                const secsLeft = Math.ceil(
                    (this.commandCooldownMs - (cmdNow - lastCmd)) / 1000,
                );
                this.sendWhisper(
                    sender,
                    `Please wait ${secsLeft} second(s) before sending another command.`,
                );
            }
            return;
        }
        this.lastCommandAt.set(sender.MemberNumber, cmdNow);

        if (content === "/bot uniform") {
            this.dispatchAsync(() => this.handleUniformCommand(sender), sender);
        } else if (content === "/bot inmate") {
            this.dispatchAsync(() => this.handleInmateCommand(sender), sender);
        } else if (content === "/bot help") {
            this.dispatchAsync(() => this.handleVopHelpCommand(sender), sender);
        } else if (content.startsWith("/bot help ")) {
            this.dispatchAsync(() => this.handleVopHelpDetailCommand(sender, content), sender);
        } else if (content === "/bot rules") {
            this.dispatchAsync(() => this.handleVopRulesCommand(sender), sender);
        } else if (content === "/bot check") {
            this.dispatchAsync(() => this.handleVopCheckCommand(sender), sender);
        } else if (content === "/bot mytime") {
            this.dispatchAsync(() => this.handleVopMyTimeCommand(sender), sender);
        } else if (content === "/bot myoffenses") {
            this.dispatchAsync(() => this.handleVopMyOffensesCommand(sender), sender);
        } else if (content === "/bot myinfo") {
            this.dispatchAsync(() => this.handleVopMyInfoCommand(sender), sender);
        } else if (content === "/bot roominfo") {
            this.dispatchAsync(() => this.handleVopRoomInfoCommand(sender), sender);
        } else if (content === "/bot release") {
            this.dispatchAsync(() => this.handleBotReleaseCommand(sender), sender);
        } else if (content.startsWith("/bot appeal ")) {
            this.dispatchAsync(() => this.handleVopAppealCommand(sender, content), sender);
        } else if (content === "/bot status") {
            this.dispatchAsync(() => this.handleVopStatusCommand(sender), sender);
        } else if (content === "/bot allowlist list") {
            this.dispatchAsync(() => this.handleVopAllowlistListCommand(sender), sender);
        } else if (content.startsWith("/bot allowlist add ")) {
            this.dispatchAsync(() => this.handleVopAllowlistAddCommand(sender, content), sender);
        } else if (content.startsWith("/bot allowlist remove ")) {
            this.dispatchAsync(() => this.handleVopAllowlistRemoveCommand(sender, content), sender);
        } else if (content.startsWith("/bot tempallow ")) {
            this.dispatchAsync(() => this.handleVopTempAllowCommand(sender, content), sender);
        } else if (content.startsWith("/bot ban ")) {
            this.dispatchAsync(() => this.handleVopBanCommand(sender, content), sender);
        } else if (content.startsWith("/bot unban ")) {
            this.dispatchAsync(() => this.handleVopUnbanCommand(sender, content), sender);
        } else if (content.startsWith("/bot warn ")) {
            this.dispatchAsync(() => this.handleVopWarnCommand(sender, content), sender);
        } else if (content.startsWith("/bot pardon ")) {
            this.dispatchAsync(() => this.handleVopPardonCommand(sender, content), sender);
        } else if (content.startsWith("/bot offenses ")) {
            this.dispatchAsync(() => this.handleVopOffensesCommand(sender, content), sender);
        } else if (content.startsWith("/bot set kick ")) {
            this.dispatchAsync(() => this.handleVopSetKickCommand(sender, content), sender);
        } else if (content.startsWith("/bot set warn ")) {
            this.dispatchAsync(() => this.handleVopSetWarnCommand(sender, content), sender);
        } else if (content.startsWith("/bot detain ")) {
            this.dispatchAsync(() => this.handleVopDetainCommand(sender, content), sender);
        } else if (content.startsWith("/bot unrestrain ")) {
            this.dispatchAsync(() => this.handleVopUnrestrainCommand(sender, content), sender);
        } else if (content.startsWith("/bot restrain-time ")) {
            this.dispatchAsync(() => this.handleVopRestrainTimeCommand(sender, content), sender);
        } else if (content === "/bot lockdown on") {
            this.handleLockdownCommand(sender, true);
        } else if (content === "/bot lockdown off") {
            this.handleLockdownCommand(sender, false);
        } else if (content === "/bot lockdown code-red") {
            this.handleCodeRedCommand(sender);
        } else if (content === "/bot lockdown") {
            this.handleLockdownCommand(sender, !this.lockdownActive);
        } else if (content === "/bot stats" || /^\/bot stats \d+$/.test(content)) {
            this.dispatchAsync(() => this.handleVopStatsCommand(sender, content), sender);
        } else if (content.startsWith("/bot trust add ")) {
            this.dispatchAsync(() => this.handleVopTrustAddCommand(sender, content), sender);
        } else if (content.startsWith("/bot trust remove ")) {
            this.dispatchAsync(() => this.handleVopTrustRemoveCommand(sender, content), sender);
        } else if (content.startsWith("/bot note ")) {
            this.dispatchAsync(() => this.handleVopNoteCommand(sender, content), sender);
        } else if (content.startsWith("/bot watch add ")) {
            this.dispatchAsync(() => this.handleVopWatchAddCommand(sender, content), sender);
        } else if (content.startsWith("/bot watch remove ")) {
            this.dispatchAsync(() => this.handleVopWatchRemoveCommand(sender, content), sender);
        } else if (content === "/bot watch list") {
            this.dispatchAsync(() => this.handleVopWatchListCommand(sender), sender);
        } else if (content.startsWith("/bot cell assign ")) {
            this.dispatchAsync(() => this.handleCellAssignCommand(sender, content), sender);
        } else if (content.startsWith("/bot cell unassign ")) {
            this.dispatchAsync(() => this.handleCellUnassignCommand(sender, content), sender);
        } else if (content === "/bot cell list") {
            this.dispatchAsync(() => this.handleCellListCommand(sender), sender);
        } else if (content.startsWith("/bot cell teleport ")) {
            this.dispatchAsync(() => this.handleCellTeleportCommand(sender, content), sender);
        } else if (content === "/bot schedule override open") {
            this.dispatchAsync(() => this.handleScheduleOverrideCommand(sender, "open"), sender);
        } else if (content === "/bot schedule override closed") {
            this.dispatchAsync(() => this.handleScheduleOverrideCommand(sender, "closed"), sender);
        } else if (content === "/bot schedule override clear") {
            this.dispatchAsync(() => this.handleScheduleOverrideCommand(sender, null), sender);
        } else if (content === "/bot schedule") {
            this.dispatchAsync(() => this.handleVopScheduleCommand(sender), sender);
        } else if (content.startsWith("/bot vop lookup ")) {
            this.dispatchAsync(() => this.handleVopLookupCommand(sender, content), sender);
        } else if (content.startsWith("/bot vop intake ")) {
            this.dispatchAsync(() => this.handleVopIntakeCommand(sender, content), sender);
        } else if (content.startsWith("/bot vop release ")) {
            this.dispatchAsync(() => this.handleVopReleaseCommand(sender, content), sender);
        } else if (content.startsWith("/bot vop goodtime ")) {
            this.dispatchAsync(() => this.handleVopGoodTimeCommand(sender, content), sender);
        // ── New QoL player commands ───────────────────────────────────────────
        } else if (content === "/bot wardens") {
            this.dispatchAsync(() => this.handleVopWardensCommand(sender), sender);
        } else if (content === "/bot time") {
            this.dispatchAsync(() => this.handleVopTimeCommand(sender), sender);
        } else if (content === "/bot queue") {
            this.dispatchAsync(() => this.handleVopQueueCommand(sender), sender);
        // ── New QoL admin commands ────────────────────────────────────────────
        } else if (content.startsWith("/bot kick ")) {
            this.dispatchAsync(() => this.handleVopKickCommand(sender, content), sender);
        } else if (content.startsWith("/bot offenses clear ")) {
            this.dispatchAsync(() => this.handleVopOffensesClearCommand(sender, content), sender);
        } else if (content === "/bot inmates") {
            this.dispatchAsync(() => this.handleVopInmatesCommand(sender), sender);
        } else if (content === "/bot ban list") {
            this.dispatchAsync(() => this.handleVopBanListCommand(sender), sender);
        } else if (content.startsWith("/bot cooldown ")) {
            this.dispatchAsync(() => this.handleVopCooldownCommand(sender, content), sender);
        } else if (content.startsWith("/bot announce ")) {
            this.dispatchAsync(() => this.handleVopAnnounceCommand(sender, content), sender);
        } else if (content === "/bot ack") {
            this.dispatchAsync(() => this.handleVopAckCommand(sender), sender);
        } else if (content.startsWith("/bot dm ")) {
            this.dispatchAsync(() => this.handleWardenDmCommand(sender, content), sender);
        } else if (content.startsWith("/bot poll")) {
            this.dispatchAsync(() => this.handleReleasePollCommand(sender, content), sender);
        } else if (content.startsWith("/bot vote ")) {
            this.dispatchAsync(() => this.handlePollVoteCommand(sender, content), sender);
        } else if (content.startsWith("/bot feedback ")) {
            this.dispatchAsync(() => this.handleFeedbackCommand(sender, content), sender);
        } else {
            // Unknown command — give helpful feedback to avoid silent failure.
            this.sendWhisper(sender, this.unknownCommandMessage);
        }
    }

    private async handleWardenDmCommand(sender: API_Character, content: string): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        if (!this.wardenDmRelayEnabled) {
            this.sendWhisper(sender, "Warden DM relay is disabled.");
            return;
        }
        const parts = content.split(/\s+/);
        const targetMn = parseInt(parts[2] ?? "", 10);
        const text = parts.slice(3).join(" ").trim();
        if (!targetMn || !text) {
            this.sendWhisper(sender, "Usage: /bot dm <memberNumber> <message>");
            return;
        }
        const target = this.findCharacter(targetMn);
        if (!target) {
            this.sendWhisper(sender, `Player #${targetMn} is not in the room.`);
            return;
        }
        this.sendWhisper(target, `\uD83D\uDCE8 [Warden message] ${text}`);
        this.sendWhisper(sender, `\u2713 Message delivered to ${target.Name} (#${targetMn}).`);
        appendEvent({
            timestamp: Date.now(),
            playerName: target.Name,
            memberNumber: targetMn,
            action: "warden_dm",
            reason: text.slice(0, 200),
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
        });
    }

    private async handleReleasePollCommand(sender: API_Character, content: string): Promise<void> {
        if (!this.releasePollEnabled) {
            this.sendWhisper(sender, "Release polls are not available at this time.");
            return;
        }
        if (!this.restrainedAt.has(sender.MemberNumber)) {
            this.sendWhisper(sender, "You must be detained to request a release poll.");
            return;
        }
        if (this.activePolls.has(sender.MemberNumber)) {
            this.sendWhisper(sender, "You already have an active release poll.");
            return;
        }
        const reason = content.replace(/^\/bot poll\s*/i, "").trim() || "Requesting release";
        const adminNums = new Set(this.conn.chatRoom?.Admin ?? []);
        const adminsInRoom = (this.conn.chatRoom?.characters ?? []).filter(
            c => !c.IsBot() && adminNums.has(c.MemberNumber)
        );
        if (adminsInRoom.length < this.releasePollMinWardens) {
            this.sendWhisper(sender, `Not enough wardens online to hold a poll (need ${this.releasePollMinWardens}).`);
            return;
        }
        const pollId = `poll_${sender.MemberNumber}_${Date.now()}`;
        const expiresAt = Date.now() + this.releasePollDurationMs;
        const pollData = { pollId, reason, votes: new Map<number, boolean>(), expiresAt, warnedWardens: new Set<number>() };
        this.activePolls.set(sender.MemberNumber, pollData);
        const durationMins = this.releasePollDurationMs / 60_000;
        const pollMsg = `\uD83D\uDCCA RELEASE POLL: ${sender.Name} (#${sender.MemberNumber}) requests release. Reason: "${reason}". Type "/bot vote yes ${sender.MemberNumber}" or "/bot vote no ${sender.MemberNumber}" within ${durationMins} minute(s).`;
        for (const admin of adminsInRoom) {
            this.sendWhisper(admin, pollMsg);
        }
        this.sendWhisper(sender, `Your release poll has been sent to ${adminsInRoom.length} warden(s). Expires in ${durationMins} minute(s).`);
        appendEvent({ timestamp: Date.now(), playerName: sender.Name, memberNumber: sender.MemberNumber, action: "release_poll_created", reason });
        const senderMn = sender.MemberNumber;
        setTimeout(() => {
            const poll = this.activePolls.get(senderMn);
            if (!poll || poll.pollId !== pollId) return;
            this.activePolls.delete(senderMn);
            const yesVotes = [...poll.votes.values()].filter(v => v).length;
            const noVotes = [...poll.votes.values()].filter(v => !v).length;
            const char = this.findCharacter(senderMn);
            if (char) this.sendWhisper(char, `Your release poll expired: ${yesVotes} yes, ${noVotes} no. No release granted.`);
        }, this.releasePollDurationMs);
    }

    private async handlePollVoteCommand(sender: API_Character, content: string): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        const parts = content.split(/\s+/);
        const vote = parts[2]?.toLowerCase();
        const targetMn = parseInt(parts[3] ?? "", 10);
        if ((vote !== "yes" && vote !== "no") || !targetMn) {
            this.sendWhisper(sender, "Usage: /bot vote yes/no <memberNumber>");
            return;
        }
        const poll = this.activePolls.get(targetMn);
        if (!poll) {
            this.sendWhisper(sender, `No active release poll for #${targetMn}.`);
            return;
        }
        poll.votes.set(sender.MemberNumber, vote === "yes");
        const yesVotes = [...poll.votes.values()].filter(v => v).length;
        const noVotes = [...poll.votes.values()].filter(v => !v).length;
        this.sendWhisper(sender, `Vote recorded: ${vote}. Current tally: ${yesVotes} yes, ${noVotes} no.`);
        const adminsInRoom = (this.conn.chatRoom?.characters ?? []).filter(
            c => !c.IsBot() && adminNums.includes(c.MemberNumber)
        );
        if (yesVotes > adminsInRoom.length / 2) {
            this.activePolls.delete(targetMn);
            const target = this.findCharacter(targetMn);
            if (target) {
                void this.unrestrainMemberByAdmin(targetMn);
                this.sendWhisper(target, `\uD83D\uDDF3 Release poll passed (${yesVotes} yes, ${noVotes} no). You have been released!`);
            }
            appendEvent({ timestamp: Date.now(), playerName: String(targetMn), memberNumber: targetMn, action: "release_poll_passed", reason: `${yesVotes} yes ${noVotes} no` });
        }
    }

    private async handleFeedbackCommand(sender: API_Character, content: string): Promise<void> {
        const text = content.replace(/^\/bot feedback\s*/i, "").trim();
        if (text.length < 10) {
            this.sendWhisper(sender, "Feedback must be at least 10 characters. Usage: /bot feedback <your message>");
            return;
        }
        if (text.length > 500) {
            this.sendWhisper(sender, "Feedback must be 500 characters or fewer.");
            return;
        }
        const now = Date.now();
        const lastAt = this.lastFeedbackAt.get(sender.MemberNumber) ?? 0;
        if (now - lastAt < FEEDBACK_COOLDOWN_MS) {
            const waitMins = Math.ceil((FEEDBACK_COOLDOWN_MS - (now - lastAt)) / 60_000);
            this.sendWhisper(sender, `You can submit feedback again in ${waitMins} minute(s).`);
            return;
        }
        this.lastFeedbackAt.set(sender.MemberNumber, now);
        const entry: FeedbackEntry = {
            id: String(now) + "_" + String(sender.MemberNumber),
            timestamp: now,
            memberNumber: sender.MemberNumber,
            playerName: sender.Name,
            text,
        };
        appendFeedback(entry);
        this.sendWhisper(sender, "\u2705 Thank you! Your feedback has been submitted to the wardens.");
    }

    private async handleVopStatsCommand(sender: API_Character, content?: string): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content?.split(/\s+/) ?? [];
        const rawDays = parseInt(parts[2] ?? "", 10);
        const days = !isNaN(rawDays) && rawDays > 0 ? rawDays : 1;
        const windowMs = days * 24 * 60 * 60 * 1000;

        const now = Date.now();
        const cutoff = now - windowMs;
        const events = loadEvents();
        const recentEnforcements = events.filter(
            (e) =>
                e.timestamp >= cutoff &&
                (e.action === "kick" ||
                    e.action === "tie_up" ||
                    e.action === "auto_ban"),
        );

        let maxOffenses = 0;
        let topMember: number | null = null;
        for (const [mn, count] of this.offenseCounts) {
            if (count > maxOffenses) {
                maxOffenses = count;
                topMember = mn;
            }
        }

        const banCount = this.banList.size;
        const totalOffenders = this.offenseCounts.size;
        const windowLabel = days === 1 ? "24 h" : `${days} day(s)`;

        let msg =
            `[VOP Stats — last ${windowLabel}]\n` +
            `Enforcements: ${recentEnforcements.length}\n` +
            `Total offenders tracked: ${totalOffenders}\n` +
            `Banned members: ${banCount}\n` +
            `Auto-ban threshold: ${this.autoBanOffenses} offense(s)\n`;
        if (topMember !== null) {
            msg += `Most offenses: #${topMember} (${maxOffenses} offense(s))`;
        } else {
            msg += `No offenses on record.`;
        }

        this.sendWhisper(sender, msg);
    }

    private async handleVopStatusCommand(sender: API_Character): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        const isAdmin = adminNums.includes(sender.MemberNumber);

        if (!isAdmin) {
            // Non-admin: show that player's own status (read-only self-service).
            const parts: string[] = [];
            const offenseCount = this.offenseCounts.get(sender.MemberNumber) ?? 0;
            parts.push(`Offense count: ${offenseCount}.`);
            const kickAt = this.kickAt.get(sender.MemberNumber);
            if (kickAt !== undefined) {
                const secsLeft = Math.max(0, Math.round((kickAt - Date.now()) / 1000));
                const minsLeft = Math.floor(secsLeft / 60);
                const secsPart = secsLeft % 60;
                const timeStr = minsLeft > 0 ? `${minsLeft}m ${secsPart}s` : `${secsLeft}s`;
                parts.push(`Kick timer expires in ${timeStr}.`);
            }
            const detainedAt = this.restrainedAt.get(sender.MemberNumber);
            if (detainedAt !== undefined) {
                const elapsedMins = Math.floor((Date.now() - detainedAt) / 60000);
                parts.push(`Detained ${elapsedMins}m ago.`);
            }
            if (this.allowlist.has(sender.MemberNumber)) {
                parts.push("You are on the permanent allowlist.");
            } else {
                const tempExpiry = this.allowlistTemp.get(sender.MemberNumber);
                if (tempExpiry !== undefined && Date.now() < tempExpiry) {
                    const minsLeft = Math.ceil((tempExpiry - Date.now()) / 60_000);
                    parts.push(`You have a temporary exemption for ${minsLeft} more minute(s).`);
                }
            }
            this.sendWhisper(sender, parts.join("\n"));
            return;
        }

        const enforcements = this.getActiveEnforcements();
        const playerCount = this.getCharacterCount();

        let summary =
            `[VOP Status] Players: ${playerCount} | ` +
            `Allowlisted: ${this.allowlist.size} | ` +
            `Escaped inmates tracked: ${this.escapedInmates.size}`;

        if (enforcements.length > 0) {
            const lines = enforcements.map((e) => {
                const secsLeft = Math.max(
                    0,
                    Math.round((e.kickAt - Date.now()) / 1000),
                );
                return `  ${e.name} (#${e.memberNumber}): ${secsLeft}s left`;
            });
            summary +=
                `\nActive enforcements (${enforcements.length}):\n` +
                lines.join("\n");
        } else {
            summary += "\nNo active enforcements.";
        }

        this.sendWhisper(sender, summary);
    }

    private async handleVopAllowlistAddCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[3] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(
                sender,
                "Usage: /bot allowlist add <memberNumber>",
            );
            return;
        }

        this.addToAllowlist(memberNumber);
        appendEvent({
            timestamp: Date.now(),
            playerName: String(memberNumber),
            memberNumber,
            action: "allowlist_add",
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
        });
        void this.discord?.sendEmbed(
            "✅ Allowlist Add",
            `Member #${memberNumber} added to the allowlist by **${sender.Name}**.`,
            "allowlist_add",
        );
        this.sendWhisper(
            sender,
            `Member #${memberNumber} has been added to the allowlist.`,
        );
    }

    // ── User commands ─────────────────────────────────────────────────────────

    private async handleVopHelpCommand(sender: API_Character): Promise<void> {
        const isAdm = (this.conn.chatRoom?.Admin ?? []).includes(
            sender.MemberNumber,
        );

        let msg =
            "[Bot Commands]\n" +
            "  /bot help — this message\n" +
            "  /bot rules — room rules\n" +
            "  /bot check — check your latex status\n" +
            "  /bot myinfo — outfit, detention, offenses summary\n" +
            "  /bot mytime — time until kick\n" +
            "  /bot myoffenses — your offense count\n" +
            "  /bot release — request early release\n" +
            "  /bot appeal <reason> — appeal your detention to wardens\n" +
            "  /bot queue — your position in the release queue\n" +
            "  /bot wardens — list on-duty wardens\n" +
            "  /bot time — current UTC time and schedule status\n" +
            "  /bot roominfo — room status (time, schedule, wardens, inmates)\n" +
            "  /bot schedule — view open-hours schedule\n" +
            "  /bot inmate — apply inmate outfit";

        this.sendWhisper(sender, msg);

        if (isAdm) {
            this.sendWhisper(
                sender,
                "[Bot Admin Commands 1/4]\n" +
                "  /bot status — enforcement summary\n" +
                "  /bot stats [days] — offense/ban stats\n" +
                "  /bot allowlist list — view allowlist\n" +
                "  /bot allowlist add <#> — add to allowlist\n" +
                "  /bot allowlist remove <#> — remove from allowlist\n" +
                "  /bot tempallow <#> <mins> — temp exemption\n" +
                "  /bot trust add <#> — add trusted inmate\n" +
                "  /bot trust remove <#> — remove trusted inmate\n" +
                "  /bot ban <#> [reason] — ban a member\n" +
                "  /bot unban <#> — unban a member\n" +
                "  /bot ban list — view ban list\n" +
                "  /bot warn <#> — manually warn a player\n" +
                "  /bot pardon <#> — cancel enforcement timer\n" +
                "  /bot offenses <#> — view offense count\n" +
                "  /bot offenses clear <#> — reset offense count\n" +
                "  /bot note <#> <text> — add player note\n" +
                "  /bot set kick <mins> — set kick timer\n" +
                "  /bot set warn <mins> — set warn timer",
            );
            this.sendWhisper(
                sender,
                "[Bot Admin Commands 2/4]\n" +
                "  /bot detain <#> [reason] — restrain a player\n" +
                "  /bot unrestrain <#> — release a player\n" +
                "  /bot restrain-time <#> — detain duration\n" +
                "  /bot inmates — list all detained players\n" +
                "  /bot kick <#> [reason] — kick a player, no offense logged\n" +
                "  /bot cooldown <mins> — lock room for N mins, auto-unlock\n" +
                "  /bot announce <text> — post room-wide message\n" +
                "  /bot lockdown on/off — toggle lockdown mode\n" +
                "  /bot lockdown code-red — max lockdown, min timers + broadcast\n" +
                "  /bot queue list — view release queue\n" +
                "  /bot queue release <#> — release next in queue",
            );
            this.sendWhisper(
                sender,
                "[Bot Admin Commands 3/4]\n" +
                "  /bot uniform — apply guard outfit\n" +
                "  /bot watch add <#> [hours] — add to watchlist\n" +
                "  /bot watch remove <#> — remove from watchlist\n" +
                "  /bot watch list — view watchlist\n" +
                "  /bot cell assign <#> — assign to cell inmate is standing in\n" +
                "  /bot cell assign <#> <cell> — assign to named cell\n" +
                "  /bot cell unassign <#> — remove cell assignment\n" +
                "  /bot cell list — show all cell assignments\n" +
                "  /bot cell teleport <#> <cell> — teleport inmate to a cell",
            );
            this.sendWhisper(
                sender,
                "[Bot Admin Commands 4/4]\n" +
                "  /bot schedule override open — force open\n" +
                "  /bot schedule override closed — force closed\n" +
                "  /bot schedule override clear — clear override\n" +
                "  /bot vop lookup <#> — VOP record lookup\n" +
                "  /bot vop intake <#> — register in VOP\n" +
                "  /bot vop release <#> — release from VOP\n" +
                "  /bot vop goodtime <#> <+/-mins> — grant/revoke good time\n" +
                "  /bot ack — acknowledge and dismiss pending high-severity alerts",
            );
        }
    }

    private async handleVopRulesCommand(sender: API_Character): Promise<void> {
        const kickMins = this.kickMs / 60000;
        this.sendWhisper(
            sender,
            `[VOP Rules]\n` +
                `This room requires latex clothing at all times.\n` +
                `You will be warned on entry and have ${kickMins} minute(s) to comply.\n` +
                `Repeat offenders are permanently banned.\n` +
                `Room admins and allowlisted members are exempt.`,
        );
    }

    /** `/bot help <command>` — whisper a paragraph-length description of a specific command. */
    private async handleVopHelpDetailCommand(sender: API_Character, content: string): Promise<void> {
        const query = content.replace(/^\/bot help\s+/i, "").trim().toLowerCase();
        if (!query) {
            await this.handleVopHelpCommand(sender);
            return;
        }
        // Find matching command(s)
        const isAdmin = (this.conn.chatRoom?.Admin ?? []).includes(sender.MemberNumber);
        const matches = VOIDPRISON_COMMANDS.filter(
            (c) =>
                (isAdmin || c.role === "player") &&
                c.command.toLowerCase().includes(query),
        );
        if (!matches.length) {
            this.sendWhisper(sender, `No command found matching "${query}". Use /bot help for the full list.`);
            return;
        }
        const lines = matches.map((c) => {
            const usage = c.args ? `${c.command} ${c.args}` : c.command;
            return `${usage}\n  ${c.description}`;
        });
        this.sendWhisper(sender, `[Help: ${query}]\n` + lines.join("\n\n"));
    }

    private async handleVopCheckCommand(sender: API_Character): Promise<void> {
        if (isWearingLatex(sender, this.approvedKeywords)) {
            this.sendWhisper(
                sender,
                "\u2713 You are wearing latex and comply with the dress code.",
            );
        } else {
            const missingSlots = getMissingLatexSlots(sender, this.approvedKeywords);
            const slotsMsg = missingSlots.length > 0
                ? ` Non-compliant slots: ${missingSlots.join(", ")}.`
                : "";
            this.sendWhisper(
                sender,
                `\u2717 You are NOT wearing latex. Please dress appropriately to avoid being kicked.${slotsMsg}`,
            );
        }
    }

    private async handleVopMyTimeCommand(sender: API_Character): Promise<void> {
        const kickAt = this.kickAt.get(sender.MemberNumber);
        let msg: string;
        if (kickAt === undefined) {
            msg = "You are not currently under enforcement.";
        } else {
            const secsLeft = Math.max(
                0,
                Math.round((kickAt - Date.now()) / 1000),
            );
            msg = `You have ${secsLeft} second(s) left to put on latex before you are kicked.`;
        }

        // Append parole eligibility info when the system is active
        if (this.paroleThresholdMinutes > 0 && getStatsDb()) {
            const banked = getGoodTimeMinutes(sender.MemberNumber);
            // Add any time accumulated in the current session (not yet flushed to DB)
            const sessionEntered = this.sessionEnterAt.get(sender.MemberNumber);
            const sessionMins = sessionEntered !== undefined
                ? (Date.now() - sessionEntered) / 60_000
                : 0;
            const total = banked + sessionMins;
            const remaining = Math.max(0, this.paroleThresholdMinutes - total);
            const totalStr = total.toFixed(1);
            if (remaining <= 0) {
                msg += `\nGood time: ${totalStr} min (✓ parole eligible — contact a warden).`;
            } else {
                msg += `\nGood time: ${totalStr} min (${remaining.toFixed(1)} min until parole eligibility).`;
            }
        }

        this.sendWhisper(sender, msg);
    }

    private async handleVopMyOffensesCommand(
        sender: API_Character,
    ): Promise<void> {
        const count = this.offenseCounts.get(sender.MemberNumber) ?? 0;
        this.sendWhisper(
            sender,
            `You have ${count} offense(s) on record.`,
        );
    }

    private async handleBotReleaseCommand(
        sender: API_Character,
    ): Promise<void> {
        // Always add to the in-panel release queue
        addToReleaseQueue({
            memberNumber: sender.MemberNumber,
            name: sender.Name,
            requestedAt: Date.now(),
        });
        appendEvent({
            timestamp: Date.now(),
            playerName: sender.Name,
            memberNumber: sender.MemberNumber,
            action: "release_request",
        });

        // Compute queue position for immediate feedback
        const queue = loadReleaseQueue().filter((r) => r.status === "pending");
        const queuePos = queue.findIndex((r) => r.memberNumber === sender.MemberNumber);
        const posMsg = queuePos >= 0 ? ` You are #${queuePos + 1} in the queue.` : "";

        if (this.discord) {
            await this.discord.sendReleaseRequest(
                sender.Name,
                sender.MemberNumber,
            );
            this.sendWhisper(
                sender,
                `Your release request has been sent to the wardens.${posMsg}`,
            );
        } else {
            this.sendWhisper(
                sender,
                `Your release request has been logged. A warden will assist you shortly.${posMsg}`,
            );
        }
    }

    // ── Admin commands ────────────────────────────────────────────────────────

    private async handleVopAllowlistRemoveCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[3] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(
                sender,
                "Usage: /bot allowlist remove <memberNumber>",
            );
            return;
        }

        this.removeFromAllowlist(memberNumber);
        appendEvent({
            timestamp: Date.now(),
            playerName: String(memberNumber),
            memberNumber,
            action: "allowlist_remove",
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
        });
        void this.discord?.sendEmbed(
            "🔶 Allowlist Remove",
            `Member #${memberNumber} removed from the allowlist by **${sender.Name}**.`,
            "allowlist_remove",
        );
        this.sendWhisper(
            sender,
            `Member #${memberNumber} has been removed from the allowlist.`,
        );
    }

    private async handleVopAllowlistListCommand(
        sender: API_Character,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const list = Array.from(this.allowlist);
        if (list.length === 0) {
            this.sendWhisper(sender, "The allowlist is empty.");
        } else {
            this.sendWhisper(
                sender,
                `Allowlist (${list.length}): ${list.join(", ")}`,
            );
        }
    }

    private async handleVopBanCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[2] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(
                sender,
                "Usage: /bot ban <memberNumber> [reason]",
            );
            return;
        }

        const reason = parts.length > 3 ? parts.slice(3).join(" ") : undefined;
        this.addToBanList(memberNumber, reason);
        appendEvent({
            timestamp: Date.now(),
            playerName: String(memberNumber),
            memberNumber,
            action: "ban_add",
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
            reason,
        });
        void this.discord?.sendEmbed(
            "🚫 Member Banned",
            `Member #${memberNumber} banned by **${sender.Name}**.`,
            "ban_add",
            reason ? [{ name: "Reason", value: reason }] : undefined,
        );
        void this.vopApi?.logEnforcementEvent({
            bcId: memberNumber,
            playerName: String(memberNumber),
            action: "ban_add",
            wardenName: sender.Name,
        });
        this.sendWhisper(
            sender,
            `Member #${memberNumber} has been banned.` +
                (reason ? ` Reason: ${reason}` : ""),
        );
    }

    private async handleVopUnbanCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[2] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(sender, "Usage: /bot unban <memberNumber>");
            return;
        }

        this.removeFromBanList(memberNumber);
        appendEvent({
            timestamp: Date.now(),
            playerName: String(memberNumber),
            memberNumber,
            action: "ban_remove",
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
        });
        void this.discord?.sendEmbed(
            "✅ Member Unbanned",
            `Member #${memberNumber} unbanned by **${sender.Name}**.`,
            "ban_remove",
        );
        this.sendWhisper(
            sender,
            `Member #${memberNumber} has been unbanned.`,
        );
    }

    private async handleVopWarnCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[2] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(sender, "Usage: /bot warn <memberNumber>");
            return;
        }

        const target = this.findCharacter(memberNumber);
        if (!target) {
            this.sendWhisper(
                sender,
                `Player #${memberNumber} is not currently in the room.`,
            );
            return;
        }

        this.sendWhisper(
            target,
            "WARNING from a warden: You must wear latex clothing in this room or you will be kicked.",
        );
        appendEvent({
            timestamp: Date.now(),
            playerName: target.Name,
            memberNumber,
            action: "manual_warn",
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
        });
        void this.discord?.sendEmbed(
            "⚠️ Manual Warning",
            `**${target.Name}** (#${memberNumber}) was manually warned by **${sender.Name}**.`,
            "manual_warn",
        );
        void this.vopApi?.logEnforcementEvent({
            bcId: memberNumber,
            playerName: target.Name,
            action: "manual_warn",
            wardenName: sender.Name,
        });
        this.sendWhisper(
            sender,
            `Warning sent to ${target.Name} (#${memberNumber}).`,
        );
    }

    private async handleVopPardonCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[2] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(sender, "Usage: /bot pardon <memberNumber>");
            return;
        }

        const hadTimer = this.kickTimers.has(memberNumber);
        this.clearTimers(memberNumber);

        const target = this.findCharacter(memberNumber);
        if (target) {
            this.sendWhisper(
                target,
                "Your enforcement timer has been cleared by a warden. Welcome to Void Prison!",
            );
        }

        appendEvent({
            timestamp: Date.now(),
            playerName: target?.Name ?? String(memberNumber),
            memberNumber,
            action: "pardon",
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
        });
        void this.discord?.sendEmbed(
            "🟢 Pardon",
            `**${target?.Name ?? `#${memberNumber}`}** (#${memberNumber}) was pardoned by **${sender.Name}**.`,
            "pardon",
        );

        const name = target?.Name ?? String(memberNumber);
        this.sendWhisper(
            sender,
            hadTimer
                ? `Enforcement timer cleared for ${name} (#${memberNumber}).`
                : `${name} (#${memberNumber}) had no active enforcement timer.`,
        );
    }

    private async handleVopOffensesCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[2] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(
                sender,
                "Usage: /bot offenses <memberNumber>",
            );
            return;
        }

        const count = this.offenseCounts.get(memberNumber) ?? 0;
        const name =
            this.findCharacter(memberNumber)?.Name ?? String(memberNumber);
        this.sendWhisper(
            sender,
            `${name} (#${memberNumber}) has ${count} offense(s) on record.`,
        );
    }

    private async handleVopSetKickCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const minutes = parseFloat(parts[3] ?? "");
        if (isNaN(minutes) || minutes <= 0) {
            this.sendWhisper(sender, "Usage: /bot set kick <minutes>");
            return;
        }

        this.updateConfig({ kick_minutes: minutes });
        this.sendWhisper(
            sender,
            `Kick timer updated to ${minutes} minute(s).`,
        );
    }

    private async handleVopSetWarnCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const minutes = parseFloat(parts[3] ?? "");
        if (isNaN(minutes) || minutes <= 0) {
            this.sendWhisper(sender, "Usage: /bot set warn <minutes>");
            return;
        }

        this.updateConfig({ warn_minutes: minutes });
        this.sendWhisper(
            sender,
            `Warn timer updated to ${minutes} minute(s).`,
        );
    }

    private async handleVopDetainCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[2] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(sender, "Usage: /bot detain <memberNumber> [reason]");
            return;
        }
        // Collect optional reason (everything after member number)
        const reason = parts.slice(3).join(" ").trim() || undefined;

        const target = this.findCharacter(memberNumber);
        if (!target) {
            this.sendWhisper(
                sender,
                `Player #${memberNumber} is not currently in the room.`,
            );
            return;
        }

        if (!this.restrainOutfit) {
            this.sendWhisper(
                sender,
                "No restrain outfit has been configured. Set one in the admin panel first.",
            );
            return;
        }

        try {
            await target.Appearance.slowlyStripBulk({
                clothing: true,
                bodyCosplay: false,
                item: true,
            });
            await target.Appearance.slowlyApplyBundle(
                importBundle(this.restrainOutfit),
                { clothing: true, bodyCosplay: false, item: true },
            );
        } catch (e) {
            console.error("Failed to apply restrain outfit:", e);
            this.sendWhisper(sender, "Failed to apply restraints.");
            return;
        }

        this.sendWhisper(target, reason
            ? `You have been detained by a warden. Reason: ${reason}`
            : "You have been detained by a warden.");
        this.restrainedAt.set(memberNumber, Date.now());
        this.restrainWarnSent.delete(memberNumber); // reset warning state for fresh detention
        if (reason) this.restrainReasons.set(memberNumber, reason);
        else this.restrainReasons.delete(memberNumber);
        appendEvent({
            timestamp: Date.now(),
            playerName: target.Name,
            memberNumber,
            action: "detain",
            reason,
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
        });
        void this.discord?.sendEmbed(
            "🔗 Player Detained",
            `**${target.Name}** (#${memberNumber}) was detained by **${sender.Name}**.`,
            "detain",
        );
        void this.vopApi?.logEnforcementEvent({
            bcId: memberNumber,
            playerName: target.Name,
            action: "detain",
            wardenName: sender.Name,
        });
        this.sendWhisper(
            sender,
            reason
                ? `Restraints applied to ${target.Name} (#${memberNumber}). Reason: ${reason}`
                : `Restraints applied to ${target.Name} (#${memberNumber}).`,
        );
    }

    private async handleVopLookupCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        if (!this.vopApi) {
            this.sendWhisper(sender, "[VOP] VOP API is not configured.");
            return;
        }

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[3] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(sender, "Usage: /bot vop lookup <memberNumber>");
            return;
        }

        const inmate = await this.vopApi.lookupInmate(memberNumber);
        if (!inmate) {
            this.sendWhisper(
                sender,
                `[VOP] No record found for #${memberNumber}.`,
            );
            return;
        }

        const tags = Array.isArray(inmate.tags) ? inmate.tags.join(", ") : "";
        const info = inmate.info ? inmate.info.slice(0, 150) : "";
        let msg =
            `[VOP] ${inmate.name} (#${memberNumber})\n` +
            `Barcode: ${inmate.barcode} | Status: ${inmate.status} | Threat: ${inmate.threat_level || "none"}\n` +
            `Bot offenses: ${inmate.bot_offense_count ?? 0} | Prior incarcerations: ${inmate.prior_incarcerations}\n` +
            `Parole: ${inmate.parole_status}`;
        if (tags) msg += `\nTags: ${tags}`;
        if (info) msg += `\nInfo: ${info}`;

        this.sendWhisper(sender, msg);
    }

    private async handleVopIntakeCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        if (!this.vopApi) {
            this.sendWhisper(sender, "[VOP] VOP API is not configured.");
            return;
        }

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[3] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(sender, "Usage: /bot vop intake <memberNumber>");
            return;
        }

        const target = this.findCharacter(memberNumber);
        const playerName = target?.Name ?? String(memberNumber);

        const result = await this.vopApi.createOrUpdateInmate({
            bcId: memberNumber,
            playerName,
            wardenName: sender.Name,
        });

        if (!result) {
            this.sendWhisper(sender, `[VOP] Failed to register #${memberNumber}. Check VOP API connectivity.`);
            return;
        }

        const verb = result.created ? "registered" : "already on record";
        this.sendWhisper(
            sender,
            `[VOP] ${playerName} (#${memberNumber}) ${verb} in VOP (${result.barcode}).`,
        );
    }

    private async handleVopReleaseCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        if (!this.vopApi) {
            this.sendWhisper(sender, "[VOP] VOP API is not configured.");
            return;
        }

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[3] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(sender, "Usage: /bot vop release <memberNumber>");
            return;
        }

        const ok = await this.vopApi.releaseInmate(memberNumber, sender.Name);
        if (!ok) {
            this.sendWhisper(
                sender,
                `[VOP] Could not release #${memberNumber} — no VOP record found or API error.`,
            );
            return;
        }

        // Also clear local enforcement timers so the bot stops tracking them.
        this.clearTimers(memberNumber);

        const target = this.findCharacter(memberNumber);
        const name = target?.Name ?? String(memberNumber);
        this.sendWhisper(
            sender,
            `[VOP] ${name} (#${memberNumber}) has been released in VOP.`,
        );
    }

    /**
     * Grant or revoke good time for an inmate.
     * Usage: /bot vop goodtime <memberNumber> <+/-minutes>
     * Example: /bot vop goodtime 12345 +30   (grant 30 min)
     *          /bot vop goodtime 12345 -10   (deduct 10 min)
     */
    private async handleVopGoodTimeCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        if (!getStatsDb()) {
            this.sendWhisper(
                sender,
                "[VOP] Good-time tracking requires stats_db_path to be configured.",
            );
            return;
        }

        // Parse: /bot vop goodtime <memberNumber> <+/-minutes>
        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[3] ?? "", 10);
        const rawDelta = parts[4] ?? "";
        const delta = parseFloat(rawDelta);

        if (isNaN(memberNumber) || memberNumber <= 0 || isNaN(delta)) {
            this.sendWhisper(
                sender,
                "Usage: /bot vop goodtime <memberNumber> <+/-minutes>\n" +
                "Example: /bot vop goodtime 12345 +30",
            );
            return;
        }

        const newTotal = addGoodTimeMinutes(memberNumber, delta);
        const sign = delta >= 0 ? "+" : "";
        const target = this.findCharacter(memberNumber);
        const name = target?.Name ?? `#${memberNumber}`;

        this.sendWhisper(
            sender,
            `[VOP] Good time for ${name} (#${memberNumber}): ${sign}${delta.toFixed(1)} min applied. New total: ${newTotal.toFixed(1)} min.`,
        );

        appendEvent({
            timestamp: Date.now(),
            playerName: target?.Name ?? String(memberNumber),
            memberNumber,
            action: "good_time_adjust",
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
            reason: `${sign}${delta.toFixed(1)} min (total: ${newTotal.toFixed(1)} min)`,
        });
    }

    // ── New QoL player commands ────────────────────────────────────────────────

    /** Whispers the sender a list of admins currently in the room. */
    private async handleVopWardensCommand(sender: API_Character): Promise<void> {
        const adminNums = new Set(this.conn.chatRoom?.Admin ?? []);
        const wardensInRoom = (this.conn.chatRoom?.characters ?? []).filter(
            (c) => !c.IsBot() && adminNums.has(c.MemberNumber),
        );
        if (wardensInRoom.length === 0) {
            this.sendWhisper(sender, "No wardens are currently in the room.");
        } else {
            const list = wardensInRoom
                .map((c) => `${c.NickName || c.Name} (#${c.MemberNumber})`)
                .join(", ");
            this.sendWhisper(
                sender,
                `Wardens on duty (${wardensInRoom.length}): ${list}`,
            );
        }
    }

    /** Whispers the current UTC time and schedule status. */
    private async handleVopTimeCommand(sender: API_Character): Promise<void> {
        const now = new Date();
        const utcStr = now.toUTCString().replace(" GMT", " UTC");
        let msg = `Current time: ${utcStr}`;
        if (this.scheduleEnabled) {
            if (this.scheduleOverride !== null) {
                msg += `\nSchedule override: ${this.scheduleOverride} (manual).`;
            } else if (this.scheduleIsOpen) {
                msg += "\nRoom is currently OPEN (within scheduled hours).";
            } else {
                msg += "\nRoom is currently CLOSED (outside scheduled hours).";
            }
        }
        this.sendWhisper(sender, msg);
    }

    /** Whispers the sender their position in the release queue. */
    private async handleVopQueueCommand(sender: API_Character): Promise<void> {
        const queue = loadReleaseQueue().filter((r) => r.status === "pending");
        const idx = queue.findIndex(
            (r) => r.memberNumber === sender.MemberNumber,
        );
        if (idx === -1) {
            this.sendWhisper(
                sender,
                "You are not currently in the release queue. Use /bot release to request early release.",
            );
        } else {
            this.sendWhisper(
                sender,
                `You are #${idx + 1} in the release queue (${queue.length} total pending).`,
            );
        }
    }

    /** Shows the player their outfit compliance, time remaining, offenses, and detention status. */
    private async handleVopMyInfoCommand(sender: API_Character): Promise<void> {
        const parts: string[] = [];

        // Latex compliance
        if (isWearingLatex(sender, this.approvedKeywords)) {
            parts.push("\u2713 Outfit: compliant (latex detected).");
        } else {
            const missing = getMissingLatexSlots(sender, this.approvedKeywords);
            const slotsMsg = missing.length > 0 ? ` Non-compliant slots: ${missing.join(", ")}.` : "";
            parts.push(`\u2717 Outfit: NOT compliant.${slotsMsg}`);
        }

        // Enforcement timer
        const kickAt = this.kickAt.get(sender.MemberNumber);
        if (kickAt !== undefined) {
            const secsLeft = Math.max(0, Math.round((kickAt - Date.now()) / 1000));
            parts.push(`\u231B Enforcement: ${secsLeft}s until action.`);
        }

        // Detention status
        const detainedAt = this.restrainedAt.get(sender.MemberNumber);
        if (detainedAt !== undefined) {
            const elapsedMins = Math.floor((Date.now() - detainedAt) / 60000);
            const reason = this.restrainReasons.get(sender.MemberNumber);
            const reasonMsg = reason ? ` Reason: ${reason}.` : "";
            if (this.restrainReleaseMs > 0) {
                const remaining = Math.max(0, Math.round((detainedAt + this.restrainReleaseMs - Date.now()) / 1000));
                parts.push(`\uD83D\uDD17 Detained: ${elapsedMins}m ago, ${remaining}s remaining.${reasonMsg}`);
            } else {
                parts.push(`\uD83D\uDD17 Detained: ${elapsedMins}m ago (indefinite).${reasonMsg}`);
            }
        }

        // Offenses
        const count = this.offenseCounts.get(sender.MemberNumber) ?? 0;
        parts.push(`\uD83D\uDCCB Offenses: ${count}.`);

        // Trust tier
        if (this.trustedMembers.has(sender.MemberNumber)) {
            parts.push("\u2B50 Trust tier: trusted (extended grace period).");
        }

        if (this.inmateProfileEnabled) {
            const assignedCell = this.cellAssignments.get(sender.MemberNumber);
            if (assignedCell) {
                const zone = this.cellZones.get(assignedCell);
                const cellName = zone?.name ?? assignedCell;
                parts.push(`\uD83C\uDFE0 Cell: ${cellName}.`);
            }
            if (this.paroleThresholdMinutes > 0 && getStatsDb()) {
                const banked = getGoodTimeMinutes(sender.MemberNumber);
                const sessionEntered = this.sessionEnterAt.get(sender.MemberNumber);
                const sessionMins = sessionEntered !== undefined ? (Date.now() - sessionEntered) / 60_000 : 0;
                const total = banked + sessionMins;
                const remaining = Math.max(0, this.paroleThresholdMinutes - total);
                if (remaining <= 0) {
                    parts.push(`\u23F1 Good time: ${total.toFixed(1)} min (\u2713 parole eligible).`);
                } else {
                    parts.push(`\u23F1 Good time: ${total.toFixed(1)} min (${remaining.toFixed(1)} min until parole).`);
                }
            }
        }

        this.sendWhisper(sender, parts.join("\n"));
    }

    /** Shows any player basic room status (time, schedule, warden/inmate counts). */
    private async handleVopRoomInfoCommand(sender: API_Character): Promise<void> {
        const now = new Date();
        const utcStr = now.toUTCString().replace(" GMT", " UTC");
        const adminNums = new Set(this.conn.chatRoom?.Admin ?? []);
        const chars = this.conn.chatRoom?.characters ?? [];
        const wardenCount = chars.filter((c) => !c.IsBot() && adminNums.has(c.MemberNumber)).length;
        const inmateCount = chars.filter((c) => !c.IsBot() && !adminNums.has(c.MemberNumber)).length;

        let schedMsg = "";
        if (this.scheduleEnabled) {
            if (this.scheduleOverride !== null) {
                schedMsg = `\nSchedule: override active (${this.scheduleOverride}).`;
            } else if (this.scheduleIsOpen) {
                schedMsg = "\nSchedule: OPEN (within scheduled hours).";
            } else {
                schedMsg = "\nSchedule: CLOSED (outside scheduled hours).";
            }
        }

        this.sendWhisper(
            sender,
            `\uD83C\uDFDB Room Info\n` +
            `Time: ${utcStr}${schedMsg}\n` +
            `Wardens online: ${wardenCount}\n` +
            `Inmates in room: ${inmateCount}`,
        );
    }

    /** Allows a detained player to send an appeal message to all wardens in the room. */
    private async handleVopAppealCommand(sender: API_Character, content: string): Promise<void> {
        if (!this.restrainedAt.has(sender.MemberNumber)) {
            this.sendWhisper(sender, "You must be detained to submit an appeal. Use /bot release for a release request.");
            return;
        }
        // Enforce appeal cooldown
        if (this.appealCooldownMs > 0) {
            const lastAt = this.lastAppealAt.get(sender.MemberNumber) ?? 0;
            const elapsed = Date.now() - lastAt;
            if (elapsed < this.appealCooldownMs) {
                const secsLeft = Math.ceil((this.appealCooldownMs - elapsed) / 1000);
                const minsLeft = Math.ceil(secsLeft / 60);
                this.sendWhisper(
                    sender,
                    `You must wait ${minsLeft} more minute(s) before submitting another appeal.`,
                );
                return;
            }
        }
        const appealText = content.replace(/^\/bot appeal\s*/i, "").trim();
        if (!appealText) {
            this.sendWhisper(sender, "Usage: /bot appeal <reason>");
            return;
        }
        this.lastAppealAt.set(sender.MemberNumber, Date.now());
        const adminNums = new Set(this.conn.chatRoom?.Admin ?? []);
        const adminsInRoom = (this.conn.chatRoom?.characters ?? []).filter(
            (c) => !c.IsBot() && adminNums.has(c.MemberNumber),
        );
        const msg = `\uD83D\uDCE3 APPEAL: ${sender.Name} (#${sender.MemberNumber}) says: "${appealText}"`;
        for (const admin of adminsInRoom) {
            this.sendWhisper(admin, msg);
        }
        // Persist the appeal so wardens can review it in the admin panel
        persistAppeal({
            memberNumber: sender.MemberNumber,
            playerName: sender.Name,
            reason: appealText,
            timestamp: Date.now(),
        });
        appendEvent({
            timestamp: Date.now(),
            playerName: sender.Name,
            memberNumber: sender.MemberNumber,
            action: "release_request",
            reason: `[appeal] ${appealText}`,
        });
        this.sendWhisper(sender, "Your appeal has been sent to all wardens currently in the room and logged in the admin panel.");
    }

    /** Temporarily locks the room for N minutes, then auto-unlocks. */
    private async handleVopCooldownCommand(sender: API_Character, content: string): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        const parts = content.split(/\s+/);
        const minutes = parseFloat(parts[2] ?? "");
        if (isNaN(minutes) || minutes <= 0) {
            this.sendWhisper(sender, "Usage: /bot cooldown <minutes>");
            return;
        }
        const chatRoom = this.conn.chatRoom;
        if (!chatRoom) return;
        chatRoom.update({ Locked: true, Access: ["Whitelist"] });
        chatRoom.saveChanges();
        this.conn.SendMessage("Chat", `\uD83D\uDD12 Room is in cooldown for ${minutes} minute(s).`);
        appendEvent({
            timestamp: Date.now(),
            playerName: sender.Name,
            memberNumber: sender.MemberNumber,
            action: "lockdown_on",
            reason: `Cooldown for ${minutes}m`,
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
        });
        this.sendWhisper(sender, `Room locked for ${minutes} minute(s). It will auto-unlock after the cooldown.`);
        setTimeout(() => {
            const room = this.conn.chatRoom;
            if (!room) return;
            // Only unlock if it's still locked (warden may have manually unlocked)
            if (room.Locked) {
                room.update({ Locked: false, Access: ["All"] });
                room.saveChanges();
                this.conn.SendMessage("Chat", "\uD83D\uDD13 Cooldown ended. Room is now open.");
            }
        }, minutes * 60_000);
    }

    /** Shows any player the human-readable open-hours schedule. */
    private async handleVopScheduleCommand(sender: API_Character): Promise<void> {
        if (!this.scheduleEnabled || this.scheduleWindows.length === 0) {
            this.sendWhisper(sender, "No schedule is configured for this room.");
            return;
        }
        const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
        const lines = this.scheduleWindows.map((w) => {
            const days = w.days.map((d) => dayNames[d] ?? d).join(", ");
            return `  ${days}: ${w.open} – ${w.close} UTC`;
        });
        this.sendWhisper(
            sender,
            `\uD83D\uDCC5 Room Schedule (${this.scheduleTimezone}):\n${lines.join("\n")}`,
        );
    }

    // ── New QoL admin commands ────────────────────────────────────────────────

    /** Kicks a player without recording an offense. */
    private async handleVopKickCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[2] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(sender, "Usage: /bot kick <memberNumber> [reason]");
            return;
        }
        const reason = parts.slice(3).join(" ").trim() || undefined;

        const target = this.findCharacter(memberNumber);
        if (!target) {
            this.sendWhisper(
                sender,
                `Player #${memberNumber} is not currently in the room.`,
            );
            return;
        }
        if (reason) {
            this.sendWhisper(target, `You have been kicked. Reason: ${reason}`, "high");
        }
        target.Kick();
        appendEvent({
            timestamp: Date.now(),
            playerName: target.Name,
            memberNumber,
            action: "kick_member",
            reason,
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
        });
        this.sendWhisper(
            sender,
            reason
                ? `${target.Name} (#${memberNumber}) has been kicked. Reason: ${reason}`
                : `${target.Name} (#${memberNumber}) has been kicked.`,
        );
    }

    /** Clears a specific player's offense count. */
    private async handleVopOffensesClearCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[3] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(sender, "Usage: /bot offenses clear <memberNumber>");
            return;
        }

        this.clearOffenses(memberNumber);
        appendEvent({
            timestamp: Date.now(),
            playerName: String(memberNumber),
            memberNumber,
            action: "offenses_clear",
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
        });
        this.sendWhisper(
            sender,
            `Offenses cleared for #${memberNumber}.`,
        );
    }

    /** Whispers the admin a list of all currently restrained players. */
    private async handleVopInmatesCommand(sender: API_Character): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        if (this.restrainedAt.size === 0) {
            this.sendWhisper(sender, "No players are currently detained.");
            return;
        }

        const now = Date.now();
        const lines: string[] = [];
        for (const [mn, at] of this.restrainedAt) {
            const char = this.findCharacter(mn);
            const name = char?.Name ?? String(mn);
            const elapsed = Math.floor((now - at) / 60000);
            const reason = this.restrainReasons.get(mn);
            lines.push(reason
                ? `${name} (#${mn}) — detained ${elapsed}m ago — ${reason}`
                : `${name} (#${mn}) — detained ${elapsed}m ago`);
        }
        this.sendWhisper(
            sender,
            `Detained inmates (${lines.length}):\n${lines.join("\n")}`,
        );
    }

    /** Whispers the admin the current permanent ban list. */
    private async handleVopBanListCommand(sender: API_Character): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        if (this.banList.size === 0) {
            this.sendWhisper(sender, "The ban list is empty.");
            return;
        }

        const lines: string[] = [];
        for (const [mn, meta] of this.banList) {
            let entry = `#${mn}`;
            if (meta.reason) entry += ` — ${meta.reason}`;
            if (meta.expires_at) {
                const ms = meta.expires_at - Date.now();
                if (ms > 0) {
                    entry += ` (expires in ${Math.ceil(ms / 60000)}m)`;
                } else {
                    entry += " (expired)";
                }
            }
            lines.push(entry);
        }
        this.sendWhisper(
            sender,
            `Ban list (${lines.length}):\n${lines.join("\n")}`,
        );
    }

    /** Posts a one-off room-wide public chat message. */
    private async handleVopAnnounceCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const text = content.slice("/bot announce ".length).trim();
        if (!text) {
            this.sendWhisper(sender, "Usage: /bot announce <message>");
            return;
        }

        this.conn.SendMessage("Chat", text);
        appendEvent({
            timestamp: Date.now(),
            playerName: sender.Name,
            memberNumber: sender.MemberNumber,
            action: "broadcast",
            reason: text.slice(0, 200),
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
        });
    }

    /** `/bot ack` — warden acknowledges and dismisses all pending high-severity alerts. */
    private async handleVopAckCommand(sender: API_Character): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) {
            this.sendWhisper(sender, "Only wardens can ACK alerts.");
            return;
        }
        const ackedBy = `${sender.Name} (#${sender.MemberNumber})`;
        const count = this.ackAllAlerts(ackedBy);
        if (count === 0) {
            this.sendWhisper(sender, "No pending alerts to acknowledge.");
        } else {
            this.sendWhisper(sender, `✅ ${count} alert(s) acknowledged and dismissed.`);
        }
    }

    private sendWhisper(character: API_Character, message: string, priority: MessagePriority = "normal"): void {
        // Skip if the player has already left the room — no point consuming
        // rate-limit budget on messages BC would silently discard.
        if (!this.conn.chatRoom?.getCharacter(character.MemberNumber)) {
            console.log(`Skipping whisper to departed player #${character.MemberNumber}`);
            return;
        }
        // In BC map rooms every out-of-character message must start with "(" so
        // that the client renders it in the chat log rather than as an in-world
        // speech bubble. Without this, multi-line whispers may be displayed
        // incorrectly and only the last parenthetical segment (e.g. the
        // "(time, schedule, wardens, inmates)" description on the /bot roominfo
        // help line) is visible to the recipient.
        const prefix = this.conn.chatRoom?.usesMaps() ? "(" : "";
        for (const chunk of splitMessage(message)) {
            this.conn.SendMessage("Whisper", prefix + chunk, character.MemberNumber, undefined, priority);
        }
    }

    /**
     * Dispatch an async command handler with automatic error recovery.
     * If the handler throws, the sender receives a "An internal error occurred"
     * whisper and the error is logged to the console.
     */
    private dispatchAsync(fn: () => Promise<void>, sender: API_Character): void {
        fn().catch((e: unknown) => {
            console.error("[VOP] Command handler error:", e);
            try {
                this.sendWhisper(sender, "An internal error occurred. Please try again or contact a warden.");
            } catch { /* best-effort */ }
        });
    }

    // ── Lockdown mode ─────────────────────────────────────────────────────────

    /**
     * Activate or deactivate lockdown mode.
     * When activated, kick/warn timers are halved and an announcement is broadcast.
     * When deactivated, timers are restored and another announcement is broadcast.
     */
    public toggleLockdown(
        on: boolean,
        wardenName = "Admin",
        wardenMemberNumber?: number,
    ): void {
        if (on && !this.lockdownActive) {
            this.lockdownActive = true;
            this.preKickMs = this.kickMs;
            this.preWarnMs = this.warnMs;
            // Halve the timers (minimum 1 min kick / 30 s warn).
            this.kickMs = Math.max(60_000, Math.floor(this.kickMs * 0.5));
            this.warnMs = Math.max(30_000, Math.floor(this.warnMs * 0.5));
            const msg =
                this.lockdownMessage ??
                "\u26A0 LOCKDOWN INITIATED: Enforcement timers have been tightened. " +
                    "All must wear latex clothing immediately.";
            this.conn.SendMessage("Chat", msg);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "lockdown_on",
                warden: wardenName,
                wardenMemberNumber,
            });
            console.log(`[VOP] Lockdown activated by ${wardenName}`);
        } else if (!on && this.lockdownActive) {
            this.lockdownActive = false;
            this.kickMs = this.preKickMs;
            this.warnMs = this.preWarnMs;
            this.conn.SendMessage(
                "Chat",
                "\u2705 LOCKDOWN LIFTED: Enforcement timers have returned to normal.",
            );
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "lockdown_off",
                warden: wardenName,
                wardenMemberNumber,
            });
            console.log(`[VOP] Lockdown deactivated by ${wardenName}`);
        }
    }

    private handleLockdownCommand(
        sender: API_Character,
        on: boolean,
    ): void {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        this.toggleLockdown(on, sender.Name, sender.MemberNumber);
        this.sendWhisper(
            sender,
            on ? "Lockdown activated." : "Lockdown deactivated.",
        );
    }

    /** Code Red: maximum lockdown — sets timers to minimum and broadcasts the code-red message. */
    private handleCodeRedCommand(sender: API_Character): void {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        // Activate lockdown first (handles the halved-timer + standard event logging)
        this.toggleLockdown(true, sender.Name, sender.MemberNumber);
        // Override kick/warn timers to absolute minimum (60 s kick, 30 s warn)
        this.kickMs = 60_000;
        this.warnMs = 30_000;
        const msg =
            this.lockdownMessageCodeRed ??
            "\uD83D\uDEA8 CODE RED: MAXIMUM LOCKDOWN. All inmates must comply with latex dress code IMMEDIATELY. Enforcement is now at maximum.";
        this.conn.SendMessage("Chat", msg);
        this.sendWhisper(sender, "Code Red activated. Timers set to minimum.");
    }

    // ── New admin commands ────────────────────────────────────────────────────

    private async handleVopTempAllowCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[2] ?? "", 10);
        const minutes = parseFloat(parts[3] ?? "");
        if (isNaN(memberNumber) || memberNumber <= 0 || isNaN(minutes) || minutes <= 0) {
            this.sendWhisper(
                sender,
                "Usage: /bot tempallow <memberNumber> <minutes>",
            );
            return;
        }

        this.addToTempAllowlist(memberNumber, minutes * 60_000);
        appendEvent({
            timestamp: Date.now(),
            playerName: String(memberNumber),
            memberNumber,
            action: "temp_allowlist_add",
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
            reason: `Temp exemption for ${minutes} minute(s)`,
        });
        this.sendWhisper(
            sender,
            `Member #${memberNumber} has been granted a temporary exemption for ${minutes} minute(s).`,
        );
    }

    private async handleVopTrustAddCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[3] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(
                sender,
                "Usage: /bot trust add <memberNumber>",
            );
            return;
        }

        this.addToTrustedMembers(memberNumber);
        appendEvent({
            timestamp: Date.now(),
            playerName: String(memberNumber),
            memberNumber,
            action: "trust_add",
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
        });
        this.sendWhisper(
            sender,
            `Member #${memberNumber} has been added to the trusted inmate tier.`,
        );
    }

    private async handleVopTrustRemoveCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[3] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(
                sender,
                "Usage: /bot trust remove <memberNumber>",
            );
            return;
        }

        this.removeFromTrustedMembers(memberNumber);
        appendEvent({
            timestamp: Date.now(),
            playerName: String(memberNumber),
            memberNumber,
            action: "trust_remove",
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
        });
        this.sendWhisper(
            sender,
            `Member #${memberNumber} has been removed from the trusted inmate tier.`,
        );
    }

    private async handleVopUnrestrainCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[2] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(
                sender,
                "Usage: /bot unrestrain <memberNumber>",
            );
            return;
        }

        const target = this.findCharacter(memberNumber);
        if (!target) {
            this.sendWhisper(
                sender,
                `Player #${memberNumber} is not currently in the room.`,
            );
            return;
        }

        this.restrainedAt.delete(memberNumber);
        this.restrainWarnSent.delete(memberNumber);
        if (this.inmateOutfit) {
            try {
                await target.Appearance.slowlyStripBulk({
                    clothing: true,
                    bodyCosplay: false,
                    item: true,
                });
                await target.Appearance.slowlyApplyBundle(
                    importBundle(this.inmateOutfit),
                    { clothing: true, bodyCosplay: false, item: true },
                );
            } catch (e) {
                console.error("Failed to apply inmate outfit on release:", e);
            }
        }
        this.sendWhisper(
            target,
            `You have been released by warden ${sender.Name}.`,
        );
        appendEvent({
            timestamp: Date.now(),
            playerName: target.Name,
            memberNumber,
            action: "unrestrain",
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
        });
        this.sendWhisper(
            sender,
            `${target.Name} (#${memberNumber}) has been released.`,
        );
    }

    private async handleVopRestrainTimeCommand(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;

        const parts = content.split(/\s+/);
        const memberNumber = parseInt(parts[2] ?? "", 10);
        if (isNaN(memberNumber) || memberNumber <= 0) {
            this.sendWhisper(
                sender,
                "Usage: /bot restrain-time <memberNumber>",
            );
            return;
        }

        const ts = this.restrainedAt.get(memberNumber);
        if (ts === undefined) {
            this.sendWhisper(
                sender,
                `Player #${memberNumber} is not currently detained.`,
            );
            return;
        }

        const elapsed = Math.round((Date.now() - ts) / 1000);
        const elapsedStr =
            elapsed >= 60
                ? `${Math.floor(elapsed / 60)}m ${elapsed % 60}s`
                : `${elapsed}s`;

        if (this.restrainReleaseMs > 0) {
            const remaining = Math.max(
                0,
                Math.round((ts + this.restrainReleaseMs - Date.now()) / 1000),
            );
            const remainingStr =
                remaining >= 60
                    ? `${Math.floor(remaining / 60)}m ${remaining % 60}s`
                    : `${remaining}s`;
            this.sendWhisper(
                sender,
                `Player #${memberNumber} has been detained for ${elapsedStr}. Auto-release in ${remainingStr}.`,
            );
        } else {
            this.sendWhisper(
                sender,
                `Player #${memberNumber} has been detained for ${elapsedStr}. No auto-release configured.`,
            );
        }
    }

    // ── Offense notes command ─────────────────────────────────────────────────

    private async handleVopNoteCommand(sender: API_Character, content: string): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        // Usage: /bot note <memberNumber> <text>
        const match = content.match(/^\/bot note (\d+)\s+(.+)$/s);
        if (!match) {
            this.sendWhisper(sender, "Usage: /bot note <memberNumber> <text>");
            return;
        }
        const mn = parseInt(match[1], 10);
        const text = match[2].trim();
        if (isNaN(mn) || mn <= 0 || !text) {
            this.sendWhisper(sender, "Usage: /bot note <memberNumber> <text>");
            return;
        }
        // Append to history
        appendNoteHistory(mn, { text, ts: Date.now(), warden: sender.Name, wardenMemberNumber: sender.MemberNumber });
        // Also update the flat note (overwrite) so existing UX continues working
        saveNote(mn, text);
        this.sendWhisper(sender, `Note added for #${mn}: "${text.slice(0, 80)}"`);
    }

    // ── Watch-list commands ───────────────────────────────────────────────────

    private async handleVopWatchAddCommand(sender: API_Character, content: string): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        // Usage: /bot watch add <memberNumber> [hours]
        const parts = content.split(/\s+/);
        const mn = parseInt(parts[3] ?? "", 10);
        if (isNaN(mn) || mn <= 0) { this.sendWhisper(sender, "Usage: /bot watch add <memberNumber> [hours]"); return; }
        const hours = parts[4] ? parseFloat(parts[4]) : undefined;
        const expiresAt = hours && hours > 0 ? Date.now() + hours * 3600 * 1000 : undefined;
        this.addToWatchList(mn, expiresAt, sender.Name);
        appendEvent({ timestamp: Date.now(), playerName: String(mn), memberNumber: mn, action: "watch_add", warden: sender.Name, wardenMemberNumber: sender.MemberNumber });
        const msg = expiresAt
            ? `Member #${mn} added to the watch list for ${hours}h.`
            : `Member #${mn} added to the watch list (permanent).`;
        this.sendWhisper(sender, msg);
    }

    private async handleVopWatchRemoveCommand(sender: API_Character, content: string): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        const parts = content.split(/\s+/);
        const mn = parseInt(parts[3] ?? "", 10);
        if (isNaN(mn) || mn <= 0) { this.sendWhisper(sender, "Usage: /bot watch remove <memberNumber>"); return; }
        this.removeFromWatchList(mn);
        appendEvent({ timestamp: Date.now(), playerName: String(mn), memberNumber: mn, action: "watch_remove", warden: sender.Name, wardenMemberNumber: sender.MemberNumber });
        this.sendWhisper(sender, `Member #${mn} removed from the watch list.`);
    }

    private async handleVopWatchListCommand(sender: API_Character): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        if (this.watchList.size === 0) { this.sendWhisper(sender, "Watch list is empty."); return; }
        const now = Date.now();
        const entries = Array.from(this.watchList.values()).map((e) => {
            if (e.expiresAt) {
                const mins = Math.round((e.expiresAt - now) / 60000);
                return `#${e.mn} (${mins > 0 ? `${mins}m left` : "expired"})`;
            }
            return `#${e.mn}`;
        });
        this.sendWhisper(sender, `Watch list (${this.watchList.size}): ${entries.join(", ")}`);
    }

    // ── Cell zone commands ─────────────────────────────────────────────────────

    private async handleCellAssignCommand(sender: API_Character, content: string): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        // Usage: /bot cell assign <memberNumber> [cellName]
        // If cellName is omitted, the bot auto-detects which cell zone the player is currently in.
        const parts = content.split(/\s+/);
        const mn = parseInt(parts[3] ?? "", 10);
        if (isNaN(mn) || mn <= 0) {
            this.sendWhisper(sender, "Usage: /bot cell assign <memberNumber> [cellName]");
            return;
        }
        if (this.cellZones.size === 0) {
            this.sendWhisper(sender, "No cell zones are defined. Add cells in the admin panel first.");
            return;
        }
        let cellId = parts[4] ?? "";
        let zone = cellId ? this.cellZones.get(cellId) : undefined;
        if (cellId && !zone) {
            // Try case-insensitive match against names
            for (const [id, z] of this.cellZones) {
                if ((z.name || id).toLowerCase() === cellId.toLowerCase()) {
                    cellId = id;
                    zone = z;
                    break;
                }
            }
        }
        if (!zone) {
            if (cellId) {
                this.sendWhisper(sender, `Unknown cell "${cellId}". Available: ${Array.from(this.cellZones.values()).map((z) => z.name || z.id).join(", ")}`);
                return;
            }
            // Auto-detect: find which cell the target player is currently in
            const target = this.conn.chatRoom?.characters.find((c) => c.MemberNumber === mn);
            if (!target || !target.MapPos) {
                this.sendWhisper(sender, `Member #${mn} is not in the room or has no map position. Specify a cell name: /bot cell assign ${mn} <cellName>`);
                return;
            }
            for (const [id, z] of this.cellZones) {
                if (this.isInCellZone(z, target.MapPos)) {
                    cellId = id;
                    zone = z;
                    break;
                }
            }
            if (!zone) {
                const available = Array.from(this.cellZones.values()).map((z) => z.name || z.id).join(", ");
                this.sendWhisper(sender, `Member #${mn} is not standing in any defined cell zone. Available: ${available}`);
                return;
            }
        }
        const displayName = zone.name || cellId;
        this.cellAssignments.set(mn, cellId);
        saveCellAssignments(this.cellAssignments);
        void this.syncAssignToVopDb(mn, cellId);
        this.lockCellDoors(cellId);
        appendEvent({
            timestamp: Date.now(),
            playerName: String(mn),
            memberNumber: mn,
            action: "cell_assign",
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
            reason: `Assigned to cell ${displayName}`,
        });
        this.sendWhisper(sender, `Member #${mn} assigned to cell "${displayName}".`);
        const target = this.conn.chatRoom?.characters.find((c) => c.MemberNumber === mn);
        if (target) {
            const assignedMsg = this.cellAssignedMessage
                ? this.cellAssignedMessage.replace("{cell}", displayName)
                : `You have been assigned to cell "${displayName}". Please remain in your cell.`;
            this.sendWhisper(target, assignedMsg);
        }
    }

    /**
     * Write a bot cell assignment back to VOP.db so the two systems stay in sync.
     * Looks up the cell by cell_number (case-insensitive) and sets inmates.cell_id.
     */
    private async syncAssignToVopDb(mn: number, cellId: string): Promise<void> {
        if (!this.vopDbPath) return;
        try {
            const SQL = await initSqlJs();
            const db = new SQL.Database(readFileSync(this.vopDbPath));
            // Resolve cell_number to the cells.id primary key
            const cellRes = db.exec(
                "SELECT id FROM cells WHERE LOWER(cell_number) = LOWER(?) LIMIT 1",
                [cellId],
            );
            if (!cellRes.length || !cellRes[0].values.length) {
                db.close();
                console.warn(`VOP sync: cell "${cellId}" not found in VOP.db — skipping write-back`);
                return;
            }
            const dbCellId = cellRes[0].values[0]?.[0];
            db.run(
                "UPDATE inmates SET cell_id = ? WHERE CAST(bc_id AS TEXT) = CAST(? AS TEXT)",
                [dbCellId, mn],
            );
            const tmp = this.vopDbPath + ".tmp." + process.pid;
            writeFileSync(tmp, Buffer.from(db.export()));
            renameSync(tmp, this.vopDbPath);
            db.close();
            console.log(`VOP sync: assigned inmate #${mn} to cell "${cellId}" in VOP.db`);
        } catch (e) {
            console.warn("VOP sync: failed to write cell assignment to VOP.db:", e);
        }
    }

    /**
     * Clear a bot cell unassignment in VOP.db (set inmates.cell_id = NULL).
     */
    private async syncUnassignFromVopDb(mn: number): Promise<void> {
        if (!this.vopDbPath) return;
        try {
            const SQL = await initSqlJs();
            const db = new SQL.Database(readFileSync(this.vopDbPath));
            db.run(
                "UPDATE inmates SET cell_id = NULL WHERE CAST(bc_id AS TEXT) = CAST(? AS TEXT)",
                [mn],
            );
            const tmp = this.vopDbPath + ".tmp." + process.pid;
            writeFileSync(tmp, Buffer.from(db.export()));
            renameSync(tmp, this.vopDbPath);
            db.close();
            console.log(`VOP sync: cleared cell assignment for inmate #${mn} in VOP.db`);
        } catch (e) {
            console.warn("VOP sync: failed to clear cell assignment in VOP.db:", e);
        }
    }

    private async handleCellUnassignCommand(sender: API_Character, content: string): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        const parts = content.split(/\s+/);
        const mn = parseInt(parts[3] ?? "", 10);
        if (isNaN(mn) || mn <= 0) {
            this.sendWhisper(sender, "Usage: /bot cell unassign <memberNumber>");
            return;
        }
        if (!this.cellAssignments.has(mn)) {
            this.sendWhisper(sender, `Member #${mn} has no cell assignment.`);
            return;
        }
        const oldCell = this.cellAssignments.get(mn);
        this.cellAssignments.delete(mn);
        saveCellAssignments(this.cellAssignments);
        void this.syncUnassignFromVopDb(mn);
        // Unlock the cell doors only if no other inmate remains assigned to that cell.
        if (oldCell && !Array.from(this.cellAssignments.values()).includes(oldCell)) {
            this.unlockCellDoors(oldCell);
        }
        // Cancel any pending out-of-cell timer
        const t = this.outOfCellTimers.get(mn);
        if (t !== undefined) { clearTimeout(t); this.outOfCellTimers.delete(mn); }
        this.outOfCellWarnSent.delete(mn);
        appendEvent({
            timestamp: Date.now(),
            playerName: String(mn),
            memberNumber: mn,
            action: "cell_unassign",
            warden: sender.Name,
            wardenMemberNumber: sender.MemberNumber,
            reason: `Unassigned from cell ${oldCell}`,
        });
        this.sendWhisper(sender, `Member #${mn} cell assignment removed.`);
    }

    private async handleCellListCommand(sender: API_Character): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        if (this.cellAssignments.size === 0) {
            this.sendWhisper(sender, "No cell assignments.");
            return;
        }
        const lines = Array.from(this.cellAssignments.entries())
            .map(([mn, cellId]) => {
                const zone = this.cellZones.get(cellId);
                const label = zone ? (zone.name || cellId) : cellId;
                return `#${mn} → ${label}`;
            })
            .join(", ");
        this.sendWhisper(sender, `Cell assignments (${this.cellAssignments.size}): ${lines}`);
    }

    private async handleCellTeleportCommand(sender: API_Character, content: string): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        // Usage: /bot cell teleport <memberNumber> <cellName>
        const parts = content.split(/\s+/);
        const mn = parseInt(parts[3] ?? "", 10);
        const cellArg = parts.slice(4).join(" ").trim();
        if (isNaN(mn) || mn <= 0 || !cellArg) {
            this.sendWhisper(sender, "Usage: /bot cell teleport <memberNumber> <cellName>");
            return;
        }
        if (this.cellZones.size === 0) {
            this.sendWhisper(sender, "No cell zones are defined. Add cells in the admin panel first.");
            return;
        }
        // Look up zone by id or display name (case-insensitive)
        let zone = this.cellZones.get(cellArg);
        if (!zone) {
            for (const [, z] of this.cellZones) {
                if ((z.name || z.id).toLowerCase() === cellArg.toLowerCase()) {
                    zone = z;
                    break;
                }
            }
        }
        if (!zone) {
            const available = Array.from(this.cellZones.values()).map((z) => z.name || z.id).join(", ");
            this.sendWhisper(sender, `Unknown cell "${cellArg}". Available: ${available}`);
            return;
        }
        const target = this.conn.chatRoom?.characters.find((c) => c.MemberNumber === mn);
        if (!target) {
            this.sendWhisper(sender, `Member #${mn} is not in the room.`);
            return;
        }
        const destX = zone.x + Math.floor((zone.width ?? 1) / 2);
        const destY = zone.y + Math.floor((zone.height ?? 1) / 2);
        target.mapTeleport({ X: destX, Y: destY });
        const displayName = zone.name || zone.id;
        this.sendWhisper(sender, `Member #${mn} teleported to cell "${displayName}".`);
        this.sendWhisper(target, `You have been teleported to your cell "${displayName}".`);
    }

    private async handleScheduleOverrideCommand(sender: API_Character, state: "open" | "closed" | null): Promise<void> {
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (!adminNums.includes(sender.MemberNumber)) return;
        this.setScheduleOverride(state);
        appendEvent({ timestamp: Date.now(), playerName: sender.Name, memberNumber: sender.MemberNumber, action: "schedule_override", reason: state === null ? "cleared" : state, warden: sender.Name, wardenMemberNumber: sender.MemberNumber });
        const msg = state === null ? "Schedule override cleared — bot will follow the configured schedule." : `Schedule override set to ${state}.`;
        this.sendWhisper(sender, msg);
    }

    /** Check a chat message against the configured chat filters. */
    private async checkChatFilters(
        sender: API_Character,
        content: string,
    ): Promise<void> {
        if (!this.chatFilters.length) return;
        const adminNums = this.conn.chatRoom?.Admin ?? [];
        if (adminNums.includes(sender.MemberNumber)) return;
        if (this.allowlist.has(sender.MemberNumber)) return;

        for (const filter of this.chatFilters) {
            if (!filter.re.test(content)) continue;

            const count =
                (this.chatViolationCounts.get(sender.MemberNumber) ?? 0) + 1;
            this.chatViolationCounts.set(sender.MemberNumber, count);
            const reason =
                filter.reason ||
                `Chat rule violation (${count})`;

            appendEvent({
                timestamp: Date.now(),
                playerName: sender.Name,
                memberNumber: sender.MemberNumber,
                action: "chat_filter",
                reason,
            });

            if (count === 1 || filter.action === "warn") {
                this.sendWhisper(
                    sender,
                    `⚠️ WARNING: Your message was flagged.${filter.reason ? ` ${filter.reason}.` : ""} Further violations may result in removal.`,
                );
            } else if (filter.action === "kick") {
                this.sendWhisper(
                    sender,
                    "You have been removed from Void Prison for repeated chat rule violation.",
                );
                sender.Kick();
            } else if (filter.action === "ban") {
                this.sendWhisper(
                    sender,
                    "You have been banned from Void Prison for repeated chat rule violation.",
                );
                this.addToBanList(sender.MemberNumber, reason);
            }
            return; // First matching filter wins
        }
    }

    /**
     * Watch `cfgFilePath` for changes and hot-reload non-structural settings
     * (timers, outfits, keywords, announcement, map code, room settings,
     * allowlist, ban_list, and auto_ban_offenses).
     * Does NOT reload: user/password, game, or DB paths.
     */
    public startConfigWatcher(cfgFilePath: string): void {
        this._cfgFilePath = cfgFilePath;
        const watcher = watch(cfgFilePath, { persistent: false }, () => {
            if (this.cfgReloadDebounce) clearTimeout(this.cfgReloadDebounce);
            this.cfgReloadDebounce = setTimeout(() => {
                this.cfgReloadDebounce = null;
                this.reloadConfigFile(cfgFilePath);
            }, 1000);
        });
        process.on("exit", () => {
            try {
                watcher.close();
            } catch {}
        });
        console.log(`[VOP] Config hot-reload watching: ${cfgFilePath}`);
    }

    private reloadConfigFile(cfgFilePath: string): void {
        try {
            const raw = readFileSync(cfgFilePath, "utf-8");
            const newCfg = JSON.parse(raw) as ConfigFile;
            const vp = newCfg.voidprison ?? {};

            // Handle timer updates with lockdown awareness.
            if (vp.kick_minutes !== undefined) {
                if (this.lockdownActive) {
                    this.preKickMs = vp.kick_minutes * 60_000;
                    this.kickMs = Math.max(
                        60_000,
                        Math.floor(this.preKickMs * 0.5),
                    );
                } else {
                    this.kickMs = vp.kick_minutes * 60_000;
                }
            }
            if (vp.warn_minutes !== undefined) {
                if (this.lockdownActive) {
                    this.preWarnMs = vp.warn_minutes * 60_000;
                    this.warnMs = Math.max(
                        30_000,
                        Math.floor(this.preWarnMs * 0.5),
                    );
                } else {
                    this.warnMs = vp.warn_minutes * 60_000;
                }
            }

            // Apply remaining hot-reloadable settings.
            this.updateConfig({
                join_delay_seconds: vp.join_delay_seconds,
                guard_outfit: vp.guard_outfit,
                inmate_outfit: vp.inmate_outfit,
                restrain_outfit: vp.restrain_outfit,
                restrain_mode: vp.restrain_mode,
                approved_keywords: vp.approved_keywords,
                join_announcement: vp.join_announcement,
                join_announcement_enabled: vp.join_announcement_enabled,
                map_code: vp.map_code,
                lockdown_message: vp.lockdown_message,
                auto_ban_offenses: vp.auto_ban_offenses,
                offense_tiers: vp.offense_tiers,
                restrain_minutes: vp.restrain_minutes,
                trust_multiplier: vp.trust_multiplier,
                warden_duty_announcements: vp.warden_duty_announcements,
                warden_on_duty_message: vp.warden_on_duty_message,
                warden_off_duty_message: vp.warden_off_duty_message,
            });

            // Hot-reload allowlist: diff old vs new and apply changes.
            if (Array.isArray(vp.allowlist)) {
                const newSet = new Set<number>(vp.allowlist);
                for (const mn of [...this.allowlist]) {
                    if (!newSet.has(mn)) this.removeFromAllowlist(mn);
                }
                for (const mn of newSet) {
                    if (!this.allowlist.has(mn)) this.addToAllowlist(mn);
                }
            }

            // Hot-reload ban_list: diff old vs new and apply changes.
            if (Array.isArray(vp.ban_list)) {
                const newBans = new Map<number, { reason?: string; expires_at?: number }>(
                    (vp.ban_list as Array<BanEntry | number>).map((e) =>
                        typeof e === "number"
                            ? ([e, {}] as [number, { reason?: string; expires_at?: number }])
                            : ([e.memberNumber, { reason: e.reason, expires_at: e.expires_at }] as [
                                  number,
                                  { reason?: string; expires_at?: number },
                              ]),
                    ),
                );
                for (const mn of [...this.banList.keys()]) {
                    if (!newBans.has(mn)) this.removeFromBanList(mn);
                }
                for (const [mn, meta] of newBans) {
                    if (!this.banList.has(mn)) this.addToBanList(mn, meta.reason, meta.expires_at);
                }
            }

            // Hot-reload trusted members: diff old vs new and apply changes.
            if (Array.isArray(vp.trusted_members)) {
                const newTrusted = new Set<number>(vp.trusted_members);
                for (const mn of [...this.trustedMembers]) {
                    if (!newTrusted.has(mn)) this.removeFromTrustedMembers(mn);
                }
                for (const mn of newTrusted) {
                    if (!this.trustedMembers.has(mn))
                        this.addToTrustedMembers(mn);
                }
            }

            // Hot-reload recurring announcements.
            if (Array.isArray(vp.announcements)) {
                this.setupRecurringAnnouncements(
                    vp.announcements as RecurringAnnouncement[],
                );
            }

            // Hot-reload chat filters.
            if (vp.chat_filters !== undefined) {
                this.chatFilters = compileChatFilters(vp.chat_filters ?? []);
            }

            if (newCfg.room) {
                this.updateRoomSettings({
                    room_name: newCfg.room.Name,
                    room_description: newCfg.room.Description,
                    room_private: newCfg.room.Private,
                    room_locked: newCfg.room.Locked,
                });
            }

            console.log(`[VOP] Config hot-reloaded from ${cfgFilePath}`);
        } catch (e) {
            console.warn("[VOP] Config hot-reload failed:", e);
        }
    }

    private clearTimers(memberNumber: number): void {
        const kickTimer = this.kickTimers.get(memberNumber);
        if (kickTimer !== undefined) {
            clearTimeout(kickTimer);
            this.kickTimers.delete(memberNumber);
        }
        const warnTimer = this.warnTimers.get(memberNumber);
        if (warnTimer !== undefined) {
            clearTimeout(warnTimer);
            this.warnTimers.delete(memberNumber);
        }
        this.kickAt.delete(memberNumber);
        this.enforcedNames.delete(memberNumber);
        this.charFirstPosSeen.delete(memberNumber);
    }

    private findCharacter(memberNumber: number): API_Character | undefined {
        return this.conn.chatRoom?.characters.find(
            (c) => c.MemberNumber === memberNumber,
        );
    }

    /** Load offense counts from SQLite (if configured) or the flat JSON file. */
    private loadOffenses(): void {
        if (getStatsDb()) {
            try {
                const res = getStatsDb().exec(
                    "SELECT member_number, count FROM offenses",
                );
                if (res.length && res[0].values.length) {
                    for (const row of res[0].values) {
                        const mn = Number(row[0]);
                        const count = Number(row[1]);
                        if (!isNaN(mn) && mn > 0)
                            this.offenseCounts.set(mn, count);
                    }
                }
                return;
            } catch {
                /* fall through to JSON */
            }
        }
        try {
            if (existsSync(OFFENSES_FILE)) {
                const raw = readFileSync(OFFENSES_FILE, "utf-8");
                const data = JSON.parse(raw) as Record<string, number>;
                for (const [key, count] of Object.entries(data)) {
                    const mn = parseInt(key, 10);
                    if (!isNaN(mn) && mn > 0) this.offenseCounts.set(mn, count);
                }
            }
        } catch {
            /* non-fatal */
        }
    }

    /** Increment and persist offense count; returns the new total. */
    private recordOffense(memberNumber: number): number {
        // B3: Per-tier offense expiry — decay the count by 1 if the most recent
        // offense at the player's current tier was recorded long enough ago.
        let existing = this.offenseCounts.get(memberNumber) ?? 0;
        if (existing > 0 && this.offenseTiers && this.offenseTiers.length > 0) {
            const lastTs = this.offenseTimestamps.get(memberNumber);
            if (lastTs !== undefined) {
                // Find the tier that matched the previous offense count.
                const prevTier = [...this.offenseTiers]
                    .filter((t) => t.expires_after_hours !== undefined && t.at <= existing)
                    .sort((a, b) => b.at - a.at)[0];
                if (prevTier?.expires_after_hours !== undefined) {
                    const expiresMs = prevTier.expires_after_hours * 3_600_000;
                    if (Date.now() - lastTs >= expiresMs) {
                        existing = Math.max(0, existing - 1);
                        console.log(
                            `[VOP] Per-tier expiry: #${memberNumber} offense count decayed to ${existing} ` +
                            `(tier at=${prevTier.at} expired after ${prevTier.expires_after_hours}h).`,
                        );
                    }
                }
            }
        }

        const count = existing + 1;
        this.offenseCounts.set(memberNumber, count);
        // Preserve previous offense timestamp before updating to now.
        const prev = this.offenseTimestamps.get(memberNumber);
        if (prev !== undefined) this.previousOffenseTs.set(memberNumber, prev);
        this.offenseTimestamps.set(memberNumber, Date.now());
        if (getStatsDb()) {
            try {
                getStatsDb().run(
                    "INSERT OR REPLACE INTO offenses (member_number, count, updated_at) " +
                        "VALUES (?, ?, ?)",
                    [memberNumber, count, Date.now()],
                );
                saveStatsDb();
                return count;
            } catch {
                /* fall through to JSON */
            }
        }
        try {
            const data: Record<string, number> = {};
            for (const [mn, c] of this.offenseCounts) data[String(mn)] = c;
            atomicWriteFile(OFFENSES_FILE, JSON.stringify(data));
        } catch {
            /* non-fatal */
        }
        return count;
    }

    /** Load persisted key state from disk (survives bot restarts). */
    private loadKeys(): void {
        try {
            if (existsSync(KEYS_FILE)) {
                const raw = readFileSync(KEYS_FILE, "utf-8");
                const data = JSON.parse(raw) as Record<string, string[]>;
                for (const [key, keys] of Object.entries(data)) {
                    const mn = parseInt(key, 10);
                    if (!isNaN(mn) && mn > 0 && Array.isArray(keys)) {
                        const valid = keys.filter(
                            (k): k is "bronze" | "silver" | "gold" =>
                                k === "bronze" ||
                                k === "silver" ||
                                k === "gold",
                        );
                        if (valid.length > 0)
                            this.characterKeys.set(mn, new Set(valid));
                    }
                }
            }
        } catch {
            /* non-fatal */
        }
    }

    /** Persist the current key state to disk. */
    private saveKeys(): void {
        try {
            const data: Record<string, string[]> = {};
            for (const [mn, keys] of this.characterKeys)
                data[String(mn)] = [...keys];
            atomicWriteFile(KEYS_FILE, JSON.stringify(data));
        } catch {
            /* non-fatal */
        }
    }
}

