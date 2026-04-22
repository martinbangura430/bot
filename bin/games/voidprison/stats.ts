/**
 * SQLite stats DB wrapper for VoidPrison.
 *
 * Shared by both the bot process and the admin server process.
 * Each process: load DB file → create in-memory SQL.js DB → perform operations → save file.
 */

import { writeFileSync, readFileSync, existsSync, mkdirSync } from "fs";
import { dirname } from "path";
import initSqlJs from "sql.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let _statsDb: any = null;
let _statsDbPath: string | null = null;

/** Initialise (or open) the SQLite stats database at the given path. */
export async function initStatsDb(path: string): Promise<void> {
    const SQL = await initSqlJs();
    let buf: Buffer | null = null;
    if (existsSync(path)) {
        try {
            buf = readFileSync(path);
        } catch {
            /* ignore – start fresh */
        }
    }
    _statsDb = buf ? new SQL.Database(buf) : new SQL.Database();
    _statsDbPath = path;
    _statsDb.run(`CREATE TABLE IF NOT EXISTS offenses (
        member_number INTEGER PRIMARY KEY,
        count         INTEGER NOT NULL DEFAULT 0,
        updated_at    INTEGER NOT NULL
    )`);
    _statsDb.run(`CREATE TABLE IF NOT EXISTS sessions (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        member_number INTEGER NOT NULL,
        entered_at    INTEGER NOT NULL,
        left_at       INTEGER,
        was_enforced  INTEGER NOT NULL DEFAULT 0
    )`);
    _statsDb.run(`CREATE TABLE IF NOT EXISTS good_time (
        member_number INTEGER PRIMARY KEY,
        minutes       REAL NOT NULL DEFAULT 0,
        updated_at    INTEGER NOT NULL
    )`);
    _statsDb.run(`CREATE TABLE IF NOT EXISTS appeals (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        member_number INTEGER NOT NULL,
        player_name   TEXT NOT NULL,
        text          TEXT NOT NULL,
        timestamp     INTEGER NOT NULL,
        status        TEXT NOT NULL DEFAULT 'pending',
        response      TEXT,
        responded_at  INTEGER,
        warden_name   TEXT
    )`);
    saveStatsDb();
}

export function saveStatsDb(): void {
    if (!_statsDb || !_statsDbPath) return;
    try {
        mkdirSync(dirname(_statsDbPath), { recursive: true });
        const data = _statsDb.export();
        writeFileSync(_statsDbPath, Buffer.from(data));
    } catch {
        /* non-fatal */
    }
}

/** Expose the raw DB handle for callers that need direct SQL access. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getStatsDb(): any {
    return _statsDb;
}

/**
 * Return the accumulated good-time minutes for a member from the DB.
 * Returns 0 when the DB is not configured or the player has no record.
 */
export function getGoodTimeMinutes(memberNumber: number): number {
    if (!_statsDb) return 0;
    try {
        const res = _statsDb.exec(
            "SELECT minutes FROM good_time WHERE member_number = ?",
            [memberNumber],
        );
        if (res.length && res[0].values.length) {
            return Number(res[0].values[0][0]) || 0;
        }
    } catch { /* non-fatal */ }
    return 0;
}

/**
 * Add (or subtract, if delta is negative) minutes to a member's good-time record.
 * The total is clamped to >= 0. Returns the new total.
 */
export function addGoodTimeMinutes(memberNumber: number, delta: number): number {
    if (!_statsDb) return 0;
    try {
        const current = getGoodTimeMinutes(memberNumber);
        const updated = Math.max(0, current + delta);
        _statsDb.run(
            "INSERT OR REPLACE INTO good_time (member_number, minutes, updated_at) VALUES (?, ?, ?)",
            [memberNumber, updated, Date.now()],
        );
        saveStatsDb();
        return updated;
    } catch { return 0; }
}

/**
 * Record the start and end of an inmate session in the sessions table.
 * `wasEnforced` should be true if the player triggered enforcement during this session.
 */
export function recordSession(memberNumber: number, enteredAt: number, leftAt: number, wasEnforced: boolean): void {
    if (!_statsDb) return;
    try {
        _statsDb.run(
            "INSERT INTO sessions (member_number, entered_at, left_at, was_enforced) VALUES (?, ?, ?, ?)",
            [memberNumber, enteredAt, leftAt, wasEnforced ? 1 : 0],
        );
        saveStatsDb();
    } catch { /* non-fatal */ }
}

/** Return all offense counts from SQLite, or null if SQLite is not configured. */
export function getAllOffenses(): Record<number, number> | null {
    if (!_statsDb) return null;
    try {
        const res = _statsDb.exec(
            "SELECT member_number, count FROM offenses ORDER BY count DESC",
        );
        const out: Record<number, number> = {};
        if (res.length && res[0].values.length) {
            for (const row of res[0].values) {
                out[Number(row[0])] = Number(row[1]);
            }
        }
        return out;
    } catch {
        return null;
    }
}
