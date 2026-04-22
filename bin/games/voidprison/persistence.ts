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

/**
 * Persistence helpers for VoidPrison runtime state.
 *
 * All file paths are initialised to safe defaults inside `./data/` and can be
 * reconfigured at startup by calling `initDataDir(dir)`.  On first call the
 * function also migrates any legacy `/tmp/vop_*.json` files found in the old
 * `/tmp/` location to the new directory so that existing deployments do not
 * lose data on upgrade.
 */

import {
    writeFileSync,
    readFileSync,
    existsSync,
    mkdirSync,
    renameSync,
    copyFileSync,
} from "fs";
import { join } from "path";
import { ScheduleWindow, ScheduledMessage } from "../../config";

// ── File path variables (mutable so initDataDir can update them) ────────────

/** Inter-process status file written by the bot, read by the admin server. */
export let STATUS_FILE = "/tmp/voidprison-status.json";
/** Inter-process command queue written by the admin server, read by the bot. */
export let CMD_FILE = "/tmp/voidprison-cmds.json";
/** Flat-file store for offense counts (fallback when SQLite is not configured). */
export let OFFENSES_FILE = "/tmp/vop_offenses.json";
/** Per-player key inventory persisted across restarts. */
export let KEYS_FILE = "/tmp/vop_keys.json";
/** Rolling enforcement / audit event log. */
export let EVENTS_FILE = "/tmp/vop_events.json";
/** Free-text warden notes keyed by member number. */
export let NOTES_FILE = "/tmp/vop_notes.json";
/** Timestamped note history entries keyed by member number. */
export let NOTEHISTORY_FILE = "/tmp/vop_note_history.json";
/** Auto-recorded player identity map. */
export let PLAYERS_FILE = "/tmp/vop_players.json";
/** Watch-list entries. */
export let WATCH_FILE = "/tmp/vop_watchlist.json";
/** Pending and resolved release requests. */
export let RELEASE_QUEUE_FILE = "/tmp/vop_release_queue.json";
/** Scheduled one-shot room messages. */
export let SCHEDULED_MESSAGES_FILE = "/tmp/vop_scheduled_messages.json";
/** Cell assignment map (memberNumber → cellId). */
export let CELL_ASSIGNMENTS_FILE = "/tmp/vop_cell_assignments.json";
/** Player feedback submissions. */
export let FEEDBACK_FILE = "/tmp/vop_feedback.json";
/** Appeal records written by the bot process. */
export let APPEALS_FILE = "/tmp/vop_appeals.json";
/** Admin panel UI preferences (per-warden). */
export let PREFS_FILE = "/tmp/vop_admin_prefs.json";
/** Warden shift notes. */
export let SHIFT_NOTES_FILE = "/tmp/vop_shift_notes.json";
/** ACK'd high-severity alert history. */
export let ALERTS_FILE = "/tmp/vop_alerts.json";

export const MAX_EVENTS = 10_000;
export const MAX_FEEDBACK = 1_000;
/** Minimum milliseconds between feedback submissions from the same player. */
export const FEEDBACK_COOLDOWN_MS = 15 * 60 * 1_000;

// ── Data directory initialisation ──────────────────────────────────────────

const DEFAULT_DATA_DIR = "./data";

/**
 * Set the data directory for all VoidPrison persistence files and optionally
 * migrate legacy `/tmp/vop_*.json` files to the new location.
 *
 * This should be called once at startup, before any persistence functions are
 * invoked.  Subsequent calls are safe and re-point all paths to the new dir.
 *
 * @param dataDir    Absolute or relative path to the persistent data directory.
 *                   Created automatically if it does not exist.
 * @param migrate    When `true` (default), any matching file that exists in
 *                   the legacy directory but not yet in `dataDir` will be copied.
 * @param legacyDir  Source directory to migrate files from.  Defaults to `/tmp`.
 *                   Override in tests to avoid touching the real `/tmp` directory.
 */
export function initDataDir(
    dataDir: string = DEFAULT_DATA_DIR,
    migrate = true,
    legacyDir = "/tmp",
): void {
    try {
        mkdirSync(dataDir, { recursive: true });
    } catch {
        console.warn(`[VOP Persistence] Could not create data dir: ${dataDir}`);
    }

    STATUS_FILE = join(dataDir, "voidprison-status.json");
    CMD_FILE = join(dataDir, "voidprison-cmds.json");
    OFFENSES_FILE = join(dataDir, "vop_offenses.json");
    KEYS_FILE = join(dataDir, "vop_keys.json");
    EVENTS_FILE = join(dataDir, "vop_events.json");
    NOTES_FILE = join(dataDir, "vop_notes.json");
    NOTEHISTORY_FILE = join(dataDir, "vop_note_history.json");
    PLAYERS_FILE = join(dataDir, "vop_players.json");
    WATCH_FILE = join(dataDir, "vop_watchlist.json");
    RELEASE_QUEUE_FILE = join(dataDir, "vop_release_queue.json");
    SCHEDULED_MESSAGES_FILE = join(dataDir, "vop_scheduled_messages.json");
    CELL_ASSIGNMENTS_FILE = join(dataDir, "vop_cell_assignments.json");
    FEEDBACK_FILE = join(dataDir, "vop_feedback.json");
    APPEALS_FILE = join(dataDir, "vop_appeals.json");
    PREFS_FILE = join(dataDir, "vop_admin_prefs.json");
    SHIFT_NOTES_FILE = join(dataDir, "vop_shift_notes.json");
    ALERTS_FILE = join(dataDir, "vop_alerts.json");

    if (migrate) {
        _migrateFromLegacy(dataDir, legacyDir);
    }
}

/** Filenames that were stored in the legacy directory and should be migrated. */
const LEGACY_FILENAMES = [
    "voidprison-status.json",
    "voidprison-cmds.json",
    "vop_offenses.json",
    "vop_keys.json",
    "vop_events.json",
    "vop_notes.json",
    "vop_note_history.json",
    "vop_players.json",
    "vop_watchlist.json",
    "vop_release_queue.json",
    "vop_scheduled_messages.json",
    "vop_cell_assignments.json",
    "vop_feedback.json",
    "vop_appeals.json",
    "vop_admin_prefs.json",
    "vop_shift_notes.json",
    "vop_alerts.json",
];

function _migrateFromLegacy(dataDir: string, legacyDir: string): void {
    let migrated = 0;
    for (const name of LEGACY_FILENAMES) {
        const src = join(legacyDir, name);
        const dest = join(dataDir, name);
        if (existsSync(src) && !existsSync(dest)) {
            try {
                copyFileSync(src, dest);
                migrated++;
            } catch (e) {
                console.warn(`[VOP Persistence] Failed to migrate ${src} → ${dest}:`, e);
            }
        }
    }
    if (migrated > 0) {
        console.log(
            `[VOP Persistence] Migrated ${migrated} file(s) from ${legacyDir} to ${dataDir}`,
        );
    }
}

// ── Atomic write helper ────────────────────────────────────────────────────

/** Atomically write `data` to `path` via a temp file + rename. */
export function atomicWriteFile(path: string, data: string): void {
    const tmp = path + ".tmp." + process.pid;
    writeFileSync(tmp, data);
    renameSync(tmp, path);
}

// ── Enforcement event log ──────────────────────────────────────────────────

/** An event logged to the enforcement / audit history. */
export interface EnforcementEvent {
    timestamp: number;
    playerName: string;
    memberNumber: number;
    action:
        | "kick"
        | "tie_up"
        | "auto_ban"
        | "escaped_alert"
        | "allowlist_add"
        | "allowlist_remove"
        | "ban_add"
        | "ban_remove"
        | "outfit_save"
        | "settings_save"
        | "keywords_save"
        | "announcement_save"
        | "pardon"
        | "manual_warn"
        | "wall_phase_warn"
        | "wall_phase_kick"
        | "door_warn"
        | "door_kick"
        | "sign_placed"
        | "map_code_save"
        | "offenses_clear"
        | "detain"
        | "lockdown_on"
        | "lockdown_off"
        | "temp_allowlist_add"
        | "temp_allowlist_expire"
        | "trust_add"
        | "trust_remove"
        | "unrestrain"
        | "chat_filter"
        | "webhook_test"
        | "watch_add"
        | "watch_remove"
        | "watch_alert"
        | "release_request"
        | "release_approve"
        | "release_deny"
        | "schedule_override"
        | "housekeeping_run"
        | "broadcast"
        | "whisper_player"
        | "scheduled_message"
        | "scheduled_message_create"
        | "tags_update"
        | "api_key_rotated"
        | "bot_api_key_rotated"
        | "vop_webhook"
        | "kick_member"
        | "vop_intake"
        | "good_time_adjust"
        | "cell_assign"
        | "cell_unassign"
        | "cell_violation_warn"
        | "cell_violation_kick"
        | "warden_dm"
        | "features_save"
        | "release_poll_created"
        | "release_poll_passed"
        | "maintenance_start"
        | "maintenance_end"
        | "room_added"
        | "room_updated"
        | "room_deleted";
    warden?: string;
    wardenMemberNumber?: number;
    reason?: string;
}

/** Load all events from the rolling log file. */
export function loadEvents(): EnforcementEvent[] {
    try {
        if (existsSync(EVENTS_FILE)) {
            return JSON.parse(readFileSync(EVENTS_FILE, "utf-8")) as EnforcementEvent[];
        }
    } catch {
        /* non-fatal */
    }
    return [];
}

/** Append an event to the rolling log file (exported so admin servers can use it). */
export function appendEvent(event: EnforcementEvent): void {
    try {
        const events = loadEvents();
        events.push(event);
        const trimmed = events.length > MAX_EVENTS ? events.slice(-MAX_EVENTS) : events;
        atomicWriteFile(EVENTS_FILE, JSON.stringify(trimmed));
    } catch {
        /* non-fatal */
    }
}

// ── Player notes ──────────────────────────────────────────────────────────

/** Load the player-notes map from disk. Keys are stringified member numbers. */
export function loadNotes(): Record<number, string> {
    try {
        if (existsSync(NOTES_FILE)) {
            const raw = JSON.parse(readFileSync(NOTES_FILE, "utf-8")) as Record<string, string>;
            const out: Record<number, string> = {};
            for (const [k, v] of Object.entries(raw)) {
                const mn = parseInt(k, 10);
                if (!isNaN(mn) && mn > 0 && typeof v === "string") out[mn] = v;
            }
            return out;
        }
    } catch {
        /* non-fatal */
    }
    return {};
}

/** Persist (or overwrite) the note for a single member number. An empty note deletes the entry. */
export function saveNote(memberNumber: number, note: string): void {
    try {
        const notes = loadNotes();
        const trimmed = note.trim();
        if (trimmed) {
            notes[memberNumber] = trimmed;
        } else {
            delete notes[memberNumber];
        }
        const out: Record<string, string> = {};
        for (const [mn, n] of Object.entries(notes)) out[String(mn)] = n;
        atomicWriteFile(NOTES_FILE, JSON.stringify(out));
    } catch {
        /* non-fatal */
    }
}

/** A single warden note entry with timestamp and author. */
export interface NoteEntry {
    text: string;
    ts: number;
    warden?: string;
    wardenMemberNumber?: number;
}

/** Load the note history map from disk. Returns Record<memberNumber, NoteEntry[]>. */
export function loadNoteHistory(): Record<number, NoteEntry[]> {
    try {
        if (existsSync(NOTEHISTORY_FILE)) {
            const raw = JSON.parse(readFileSync(NOTEHISTORY_FILE, "utf-8")) as Record<string, NoteEntry[]>;
            const out: Record<number, NoteEntry[]> = {};
            for (const [k, v] of Object.entries(raw)) {
                const mn = parseInt(k, 10);
                if (!isNaN(mn) && mn > 0 && Array.isArray(v)) out[mn] = v;
            }
            return out;
        }
    } catch {
        /* non-fatal */
    }
    return {};
}

/** Append a note entry for a member. Keeps at most 100 entries per player. */
export function appendNoteHistory(memberNumber: number, entry: NoteEntry): void {
    try {
        const history = loadNoteHistory();
        if (!history[memberNumber]) history[memberNumber] = [];
        history[memberNumber].push(entry);
        if (history[memberNumber].length > 100) {
            history[memberNumber] = history[memberNumber].slice(-100);
        }
        const out: Record<string, NoteEntry[]> = {};
        for (const [mn, entries] of Object.entries(history)) out[String(mn)] = entries;
        atomicWriteFile(NOTEHISTORY_FILE, JSON.stringify(out));
    } catch {
        /* non-fatal */
    }
}

// ── Known players ─────────────────────────────────────────────────────────

/** A seen player's BC identity: account name and in-game display name. */
export interface PlayerEntry {
    /** BC account name (username shown in BC login). */
    name: string;
    /** BC in-game display name / nickname (may differ from name). */
    nickName: string;
    /** Unix timestamp (ms) when the bot last saw this player in the room. */
    lastSeen?: number;
    /** Free-form warden-assigned tags (e.g. "regular", "repeat-offender", "on-parole"). */
    tags?: string[];
}

/** Load all auto-recorded player entries from disk. */
export function loadKnownPlayers(): Record<number, PlayerEntry> {
    try {
        if (existsSync(PLAYERS_FILE)) {
            const raw = JSON.parse(readFileSync(PLAYERS_FILE, "utf-8")) as Record<string, PlayerEntry>;
            const out: Record<number, PlayerEntry> = {};
            for (const [k, v] of Object.entries(raw)) {
                const mn = parseInt(k, 10);
                if (!isNaN(mn) && mn > 0 && v && typeof v.name === "string") {
                    out[mn] = {
                        name: v.name,
                        nickName: typeof v.nickName === "string" ? v.nickName : "",
                        lastSeen: typeof v.lastSeen === "number" ? v.lastSeen : undefined,
                        tags: Array.isArray(v.tags)
                            ? v.tags.filter((t) => typeof t === "string")
                            : undefined,
                    };
                }
            }
            return out;
        }
    } catch {
        /* non-fatal */
    }
    return {};
}

/** Persist the full players map to disk atomically. */
export function saveKnownPlayers(map: Record<number, PlayerEntry>): void {
    const out: Record<string, PlayerEntry> = {};
    for (const [mn, e] of Object.entries(map)) out[String(mn)] = e;
    atomicWriteFile(PLAYERS_FILE, JSON.stringify(out));
}

/** Record (or update) a player's identity. Called automatically when the bot sees a player. */
export function recordPlayer(memberNumber: number, name: string, nickName: string): void {
    try {
        const map = loadKnownPlayers();
        const existing = map[memberNumber] ?? {};
        map[memberNumber] = {
            ...existing,
            name: name.trim(),
            nickName: nickName.trim(),
            lastSeen: Date.now(),
        };
        saveKnownPlayers(map);
    } catch {
        /* non-fatal */
    }
}

/**
 * Set free-form tags on a player entry (replaces existing tags entirely).
 * Tags are deduplicated and trimmed.
 */
export function setPlayerTags(memberNumber: number, tags: string[]): void {
    try {
        const map = loadKnownPlayers();
        const existing = map[memberNumber] ?? { name: "", nickName: "" };
        const cleaned = [...new Set(tags.map((t) => t.trim()).filter(Boolean))];
        map[memberNumber] = { ...existing, tags: cleaned.length > 0 ? cleaned : undefined };
        saveKnownPlayers(map);
    } catch {
        /* non-fatal */
    }
}

// ── Chat filter compilation ────────────────────────────────────────────────

/**
 * Compile a list of raw ChatFilter config objects into pre-built RegExp instances.
 * Invalid regex patterns are skipped with a console warning.
 */
export function compileChatFilters(
    filters: Array<{ pattern: string; action: "warn" | "kick" | "ban"; reason?: string }>,
): Array<{ re: RegExp; action: "warn" | "kick" | "ban"; reason: string }> {
    const result: Array<{ re: RegExp; action: "warn" | "kick" | "ban"; reason: string }> = [];
    for (const f of filters) {
        if (!f.pattern) continue;
        try {
            result.push({
                re: new RegExp(f.pattern, "i"),
                action: f.action,
                reason: f.reason ?? "",
            });
        } catch {
            console.warn(`[VOP] Skipping invalid chat filter pattern: ${f.pattern}`);
        }
    }
    return result;
}

// ── Watch list ─────────────────────────────────────────────────────────────

/** A watch-list entry. `expiresAt` is a Unix ms timestamp; absent = never. */
export interface WatchEntry {
    mn: number;
    expiresAt?: number;
    /** Name of the warden who added this entry, if known. */
    addedBy?: string;
    /** Optional reason / annotation for this watch entry. */
    reason?: string;
}

/** Load the watch list from disk. Supports both old number[] and new WatchEntry[] formats. */
export function loadWatchListFile(): WatchEntry[] {
    try {
        if (existsSync(WATCH_FILE)) {
            const raw = JSON.parse(readFileSync(WATCH_FILE, "utf-8")) as unknown;
            if (Array.isArray(raw)) {
                const now = Date.now();
                return raw
                    .map((item): WatchEntry | null => {
                        if (typeof item === "number" && item > 0) return { mn: item };
                        if (
                            typeof item === "object" &&
                            item !== null &&
                            typeof (item as WatchEntry).mn === "number"
                        ) {
                            const e = item as WatchEntry;
                            if (e.expiresAt && e.expiresAt < now) return null;
                            return e;
                        }
                        return null;
                    })
                    .filter((e): e is WatchEntry => e !== null);
            }
        }
    } catch {
        /* non-fatal */
    }
    return [];
}

/** Persist the watch list to disk. */
export function saveWatchList(entries: WatchEntry[]): void {
    try {
        atomicWriteFile(WATCH_FILE, JSON.stringify(entries));
    } catch {
        /* non-fatal */
    }
}

// ── Release queue ──────────────────────────────────────────────────────────

/** A pending in-room release request from a detained player. */
export interface ReleaseRequest {
    memberNumber: number;
    name: string;
    requestedAt: number;
    status: "pending" | "approved" | "denied";
    respondedBy?: string;
    respondedAt?: number;
}

/** Load all release requests from disk. */
export function loadReleaseQueue(): ReleaseRequest[] {
    try {
        if (existsSync(RELEASE_QUEUE_FILE)) {
            return JSON.parse(readFileSync(RELEASE_QUEUE_FILE, "utf-8")) as ReleaseRequest[];
        }
    } catch {
        /* non-fatal */
    }
    return [];
}

/** Add a new pending release request (idempotent: replaces any existing pending request). */
export function addToReleaseQueue(entry: Omit<ReleaseRequest, "status">): void {
    try {
        const queue = loadReleaseQueue().filter(
            (r) => !(r.memberNumber === entry.memberNumber && r.status === "pending"),
        );
        queue.push({ ...entry, status: "pending" });
        atomicWriteFile(RELEASE_QUEUE_FILE, JSON.stringify(queue));
    } catch {
        /* non-fatal */
    }
}

/** Update the status of a release request. */
export function respondToReleaseRequest(
    memberNumber: number,
    status: "approved" | "denied",
    respondedBy: string,
): boolean {
    try {
        const queue = loadReleaseQueue();
        const idx = queue.findIndex(
            (r) => r.memberNumber === memberNumber && r.status === "pending",
        );
        if (idx === -1) return false;
        queue[idx] = { ...queue[idx], status, respondedBy, respondedAt: Date.now() };
        atomicWriteFile(RELEASE_QUEUE_FILE, JSON.stringify(queue));
        return true;
    } catch {
        return false;
    }
}

// ── Appeals ────────────────────────────────────────────────────────────────

export interface PersistedAppeal {
    id: string;
    memberNumber: number;
    playerName: string;
    reason: string;
    timestamp: number;
    status: "pending" | "approved" | "denied";
    resolvedBy?: string;
    resolvedAt?: number;
}

/** Persist a new appeal from an in-game `/bot appeal` command. */
export function persistAppeal(
    appeal: Omit<PersistedAppeal, "id" | "status">,
): PersistedAppeal {
    try {
        let all: PersistedAppeal[] = [];
        try {
            if (existsSync(APPEALS_FILE)) {
                all = JSON.parse(readFileSync(APPEALS_FILE, "utf-8")) as PersistedAppeal[];
            }
        } catch {
            /* non-fatal */
        }
        const entry: PersistedAppeal = {
            ...appeal,
            id: Math.random().toString(36).slice(2) + Date.now().toString(36),
            status: "pending",
        };
        all.push(entry);
        if (all.length > 500) all.splice(0, all.length - 500);
        atomicWriteFile(APPEALS_FILE, JSON.stringify(all));
        return entry;
    } catch {
        /* non-fatal */
    }
    return { ...appeal, id: "?", status: "pending" };
}

// ── Schedule utility ────────────────────────────────────────────────────────

/**
 * Returns true when the current UTC time falls within any of the given schedule windows.
 * `timezone` is currently ignored (all times treated as UTC).
 */
export function isWithinSchedule(windows: ScheduleWindow[], _timezone: string): boolean {
    const now = new Date();
    const dayOfWeek = now.getUTCDay();
    const hh = now.getUTCHours();
    const mm = now.getUTCMinutes();
    const currentMinutes = hh * 60 + mm;

    for (const w of windows) {
        if (!w.days.includes(dayOfWeek)) continue;
        const [openH, openM] = w.open.split(":").map(Number);
        const [closeH, closeM] = w.close.split(":").map(Number);
        const openMin = (openH ?? 0) * 60 + (openM ?? 0);
        let closeMin = (closeH ?? 0) * 60 + (closeM ?? 0);
        if (closeMin <= openMin) closeMin += 24 * 60;
        const adjusted = currentMinutes >= openMin ? currentMinutes : currentMinutes + 24 * 60;
        if (adjusted >= openMin && adjusted < closeMin) return true;
    }
    return false;
}

// ── Scheduled messages ─────────────────────────────────────────────────────

/** Load scheduled messages from disk. */
export function loadScheduledMessages(): ScheduledMessage[] {
    try {
        if (existsSync(SCHEDULED_MESSAGES_FILE)) {
            const raw = JSON.parse(
                readFileSync(SCHEDULED_MESSAGES_FILE, "utf-8"),
            ) as ScheduledMessage[];
            if (Array.isArray(raw)) return raw;
        }
    } catch {
        /* non-fatal */
    }
    return [];
}

/** Persist scheduled messages to disk. */
export function saveScheduledMessages(messages: ScheduledMessage[]): void {
    try {
        atomicWriteFile(SCHEDULED_MESSAGES_FILE, JSON.stringify(messages));
    } catch {
        /* non-fatal */
    }
}

// ── Cell assignments ───────────────────────────────────────────────────────

/** Load cell assignments from disk. Returns a map of memberNumber → cellId. */
export function loadCellAssignments(): Map<number, string> {
    try {
        if (existsSync(CELL_ASSIGNMENTS_FILE)) {
            const raw = JSON.parse(
                readFileSync(CELL_ASSIGNMENTS_FILE, "utf-8"),
            ) as unknown;
            if (raw && typeof raw === "object" && !Array.isArray(raw)) {
                const result = new Map<number, string>();
                for (const [k, v] of Object.entries(raw as Record<string, string>)) {
                    const mn = parseInt(k, 10);
                    if (!isNaN(mn) && mn > 0 && typeof v === "string" && v) {
                        result.set(mn, v);
                    }
                }
                return result;
            }
        }
    } catch {
        /* non-fatal */
    }
    return new Map();
}

/** Persist cell assignments to disk. */
export function saveCellAssignments(assignments: Map<number, string>): void {
    try {
        atomicWriteFile(
            CELL_ASSIGNMENTS_FILE,
            JSON.stringify(Object.fromEntries(assignments)),
        );
    } catch {
        /* non-fatal */
    }
}

// ── Player feedback ────────────────────────────────────────────────────────

/** A feedback submission from a player. */
export interface FeedbackEntry {
    /** Unique ID (timestamp-based, stringified for JSON key stability). */
    id: string;
    /** Unix timestamp (ms) when the feedback was submitted. */
    timestamp: number;
    memberNumber: number;
    playerName: string;
    /** The feedback text (10–500 chars). */
    text: string;
    /** True once a warden has dismissed the entry. */
    dismissed?: boolean;
}

/** Load the feedback log from disk. */
export function loadFeedback(): FeedbackEntry[] {
    try {
        if (existsSync(FEEDBACK_FILE)) {
            return JSON.parse(readFileSync(FEEDBACK_FILE, "utf-8")) as FeedbackEntry[];
        }
    } catch {
        /* non-fatal */
    }
    return [];
}

/** Append a feedback entry to the log. */
export function appendFeedback(entry: FeedbackEntry): void {
    try {
        const entries = loadFeedback();
        entries.push(entry);
        const trimmed = entries.length > MAX_FEEDBACK ? entries.slice(-MAX_FEEDBACK) : entries;
        atomicWriteFile(FEEDBACK_FILE, JSON.stringify(trimmed));
    } catch {
        /* non-fatal */
    }
}

/** Dismiss a feedback entry by id (marks it dismissed in-place). */
export function dismissFeedbackEntry(id: string): boolean {
    try {
        const entries = loadFeedback();
        const idx = entries.findIndex((e) => e.id === id);
        if (idx === -1) return false;
        entries[idx].dismissed = true;
        atomicWriteFile(FEEDBACK_FILE, JSON.stringify(entries));
        return true;
    } catch {
        /* non-fatal */
    }
    return false;
}

// ── Alert history ──────────────────────────────────────────────────────────

/** A persisted record of a high-severity alert that was acknowledged. */
export interface AlertRecord {
    /** Unique id (random hex). */
    id: string;
    /** The alert event type (e.g. "escaped_alert"). */
    eventType: string;
    /** Human-readable description of the alert. */
    description: string;
    /** Unix timestamp (ms) when the alert was first raised. */
    raisedAt: number;
    /** Unix timestamp (ms) when the alert was acknowledged. */
    ackedAt: number;
    /** Warden name or member number who acknowledged. */
    ackedBy: string;
    /** Original alert payload (for audit purposes). */
    payload?: Record<string, unknown>;
}

export const MAX_ALERTS = 500;

/** Load alert history from disk. */
export function loadAlerts(): AlertRecord[] {
    try {
        if (existsSync(ALERTS_FILE)) {
            const raw = JSON.parse(readFileSync(ALERTS_FILE, "utf-8")) as unknown;
            if (Array.isArray(raw)) return raw as AlertRecord[];
        }
    } catch {
        /* non-fatal */
    }
    return [];
}

/** Append an alert acknowledgement record to the alert history. */
export function appendAlert(record: AlertRecord): void {
    try {
        const alerts = loadAlerts();
        alerts.push(record);
        const trimmed = alerts.length > MAX_ALERTS ? alerts.slice(-MAX_ALERTS) : alerts;
        atomicWriteFile(ALERTS_FILE, JSON.stringify(trimmed));
    } catch {
        /* non-fatal */
    }
}
