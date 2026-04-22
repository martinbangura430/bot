/**
 * Standalone Addon Games Admin Server
 *
 * A separate, independent HTTP server for managing non-VoidPrison game rooms
 * (combat, casino, dare, petspa, etc.).  Runs on `addon_admin_port` and has
 * its own login via `addon_admin_password` — it never needs the VoidPrison bot
 * to be online.
 *
 * Serves:
 *   GET  /           — full multi-room Addon Games panel
 *   GET  /login      — login page
 *   POST /login      — authenticate
 *   GET  /logout     — clear session
 *
 *   GET  /api/status?room=<id>     — room status (proxied from health server)
 *   GET  /api/logs?room=<id>       — room log tail
 *   GET  /api/rooms                — list non-voidprison rooms
 *   GET  /api/rooms/status         — map of roomId → runtime status
 *   POST /api/rooms/:id/start      — start a room
 *   POST /api/rooms/:id/stop       — stop a room
 *   POST /api/bot/broadcast?room=<id> — broadcast message
 *   GET  /api/config/rooms         — get rooms config
 *   DELETE /api/config/rooms/:id   — delete a room from config
 */

import * as http from "http";
import * as crypto from "crypto";
import { readFile, writeFile } from "fs/promises";
import { RoomConfig, ConfigFile } from "../config";
import { addonPanelHtml, ADDON_LOGIN_HTML } from "./gamePanel";
import { join } from "path";
import { existsSync } from "fs";
import { RoomManager } from "../roomManager";

// ── Constants ────────────────────────────────────────────────────────────────

const COOKIE_NAME = "ag_admin_session";
const SESSION_TTL = 24 * 60 * 60 * 1000;
const MAX_LOG_TAIL = 200;

// ── Session store ─────────────────────────────────────────────────────────────

interface AgSession {
    username: string;
    expires: number;
    loginAt: number;
}

const sessions = new Map<string, AgSession>();

function parseCookies(req: http.IncomingMessage): Record<string, string> {
    const out: Record<string, string> = {};
    for (const part of (req.headers.cookie ?? "").split(";")) {
        const i = part.indexOf("=");
        if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    }
    return out;
}

function getSession(req: http.IncomingMessage): AgSession | null {
    const token = parseCookies(req)[COOKIE_NAME];
    if (!token) return null;
    const s = sessions.get(token);
    if (!s) return null;
    if (Date.now() > s.expires) { sessions.delete(token); return null; }
    return s;
}

function createSession(username: string): string {
    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, { username, expires: Date.now() + SESSION_TTL, loginAt: Date.now() });
    return token;
}

setInterval(() => {
    const now = Date.now();
    for (const [t, s] of sessions) if (now > s.expires) sessions.delete(t);
}, 60 * 60 * 1000);

// ── Helpers ───────────────────────────────────────────────────────────────────

function json(res: http.ServerResponse, code: number, data: unknown): void {
    const body = JSON.stringify(data);
    res.writeHead(code, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) });
    res.end(body);
}

async function readBody(req: http.IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
        let d = "";
        req.on("data", (c: Buffer) => { d += c.toString(); });
        req.on("end", () => resolve(d));
        req.on("error", reject);
    });
}

/** Parse a comma-/newline-separated string of member numbers into a number[]. */
function parseRoomAdmins(value: unknown): number[] {
    if (!value) return [];
    return String(value).split(/[,\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map(Number)
        .filter((n) => !isNaN(n) && n > 0);
}

async function readConfig(cfgPath: string): Promise<ConfigFile> {
    const raw = await readFile(cfgPath, "utf-8");
    return JSON.parse(raw) as ConfigFile;
}

async function saveConfig(cfgPath: string, cfg: ConfigFile): Promise<void> {
    await writeFile(cfgPath, JSON.stringify(cfg, null, 2), "utf-8");
}

/** Tail log file for a room. */
async function readRoomLog(dataDir: string, lines = MAX_LOG_TAIL): Promise<string[]> {
    const paths = [
        join(dataDir, "bot.log"),
        join(dataDir, "game.log"),
        join(dataDir, "room.log"),
    ];
    for (const p of paths) {
        if (existsSync(p)) {
            try {
                const content = await readFile(p, "utf-8");
                const allLines = content.split("\n").filter(Boolean);
                return allLines.slice(-lines);
            } catch { /* fall through */ }
        }
    }
    return [];
}

// ── Start the server ──────────────────────────────────────────────────────────

export function startAddonServer(cfgPath: string): void {
    // Read config synchronously at startup to get the port/password.
    // We re-read on every request for config-reading endpoints.
    let config: ConfigFile;
    try {
        const raw = require("fs").readFileSync(cfgPath, "utf-8");
        config = JSON.parse(raw) as ConfigFile;
    } catch (e) {
        console.error("[addon-server] Failed to read config:", e);
        return;
    }

    const port = config.addon_admin_port;
    const password = config.addon_admin_password ?? null;

    if (!port) return; // Not configured
    if (!password) {
        console.error("[addon-server] addon_admin_password is required when addon_admin_port is set. Addon server not started.");
        return;
    }

    /** Returns all non-voidprison rooms from config. */
    function addonRooms(cfg: ConfigFile): RoomConfig[] {
        return (cfg.rooms ?? []).filter((rc) => rc.game && rc.game !== "voidprison");
    }

    /** Returns the data directory for a given room. */
    function getRoomDataDir(rc: RoomConfig): string {
        return rc.voidprison?.data_dir ?? `./data/${rc.id}`;
    }

    // ── Own RoomManager — completely independent of the VoidPrison bot ──────
    // Manages only the non-voidprison (addon) rooms.  Rooms are NOT auto-started;
    // the user starts/stops them via the panel.  The manager is created lazily
    // the first time there is at least one addon room in config.
    let manager: RoomManager | null = null;

    /** Ensure the manager knows about every addon room in the given config.
     *  Creates the manager on first call (if rooms exist). */
    function syncManager(cfg: ConfigFile): void {
        const rooms = addonRooms(cfg);
        if (!rooms.length) return;
        if (!manager) {
            manager = new RoomManager(rooms, cfgPath);
            console.log(`[addon-server] RoomManager initialised with ${rooms.length} addon room(s)`);
        } else {
            // Add any rooms that appeared in config since last sync
            for (const rc of rooms) manager.addRoomConfig(rc);
        }
    }

    const server = http.createServer(async (req, res) => {
        const url = req.url ?? "/";
        const method = req.method ?? "GET";
        const parsedUrl = new URL(url, `http://localhost:${port}`);
        const pathname = parsedUrl.pathname;

        try {
            // ── Login ──
            if (pathname === "/login") {
                if (method === "GET") {
                    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
                    res.end(ADDON_LOGIN_HTML.replace("{{ERROR}}", ""));
                    return;
                }
                if (method === "POST") {
                    const p = new URLSearchParams(await readBody(req));
                    const pw = p.get("password") ?? "";
                    if (pw && pw === password) {
                        const token = createSession("operator");
                        res.writeHead(302, {
                            "Set-Cookie": `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Max-Age=${Math.floor(SESSION_TTL / 1000)}`,
                            Location: "/",
                        });
                        res.end();
                    } else {
                        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
                        res.end(ADDON_LOGIN_HTML.replace("{{ERROR}}", '<div class="auth-err">&#x26A0; Invalid password.</div>'));
                    }
                    return;
                }
            }

            // ── Logout ──
            if (pathname === "/logout") {
                const token = parseCookies(req)[COOKIE_NAME];
                if (token) sessions.delete(token);
                res.writeHead(302, {
                    "Set-Cookie": `${COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0`,
                    Location: "/login",
                });
                res.end();
                return;
            }

            // ── Auth gate ──
            const session = getSession(req);
            if (!session) {
                if (pathname.startsWith("/api/")) {
                    json(res, 401, { ok: false, error: "Unauthorized" });
                } else {
                    res.writeHead(302, { Location: "/login" });
                    res.end();
                }
                return;
            }

            // ── Main panel ──
            if (method === "GET" && (pathname === "/" || pathname === "")) {
                res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
                res.end(addonPanelHtml(session.username));
                return;
            }

            // Re-read config for all API requests so we always serve fresh data.
            const cfg = await readConfig(cfgPath);
            syncManager(cfg);
            const roomId = parsedUrl.searchParams.get("room") ?? undefined;

            // ── GET /api/rooms — list addon rooms ──
            if (method === "GET" && pathname === "/api/rooms") {
                const rooms = addonRooms(cfg).map((rc) => ({
                    id: rc.id,
                    roomName: rc.room?.Name ?? rc.id,
                    game: rc.game ?? "",
                    user: rc.user ?? "",
                    env: rc.env ?? "live",
                    mapCode: rc.map_code ?? "",
                }));
                json(res, 200, { ok: true, rooms });
                return;
            }

            // ── GET /api/rooms/status — runtime status map ──
            if (method === "GET" && pathname === "/api/rooms/status") {
                const status: Record<string, string> = {};
                if (manager) {
                    for (const [id, inst] of manager.getRooms()) {
                        status[id] = inst.status;
                    }
                }
                json(res, 200, { ok: true, status });
                return;
            }

            // ── GET /api/status?room=<id> ──
            if (method === "GET" && pathname === "/api/status") {
                if (!roomId) { json(res, 400, { ok: false, error: "room param required" }); return; }
                const rc = addonRooms(cfg).find((r) => r.id === roomId);
                if (!rc) { json(res, 404, { ok: false, error: "Room not found" }); return; }
                const inst = manager?.getRooms().get(roomId);
                const active = inst?.status === "running";
                json(res, 200, {
                    active,
                    serviceStatus: inst?.status ?? "stopped",
                    lastError: inst?.lastError ?? null,
                    gameStats: active ? { startedAt: inst!.startedAt } : null,
                    gameType: rc.game,
                });
                return;
            }

            // ── GET /api/logs?room=<id> ──
            if (method === "GET" && pathname === "/api/logs") {
                if (!roomId) { json(res, 400, { ok: false, error: "room param required" }); return; }
                const rc = addonRooms(cfg).find((r) => r.id === roomId);
                if (!rc) { json(res, 404, { ok: false, error: "Room not found" }); return; }
                const logs = await readRoomLog(getRoomDataDir(rc));
                json(res, 200, { ok: true, logs });
                return;
            }

            // ── POST /api/rooms/:id/start|stop ──
            const roomControlMatch = method === "POST" &&
                pathname.match(/^\/api\/rooms\/([^/]+)\/(start|stop)$/);
            if (roomControlMatch) {
                const targetRoomId = decodeURIComponent(roomControlMatch[1]);
                const action = roomControlMatch[2] as "start" | "stop";
                if (!manager) {
                    json(res, 404, { ok: false, error: "No addon rooms configured." });
                    return;
                }
                try {
                    let ok: boolean;
                    if (action === "start") {
                        ok = await manager.startRoom(targetRoomId);
                    } else {
                        ok = await manager.stopRoom(targetRoomId);
                    }
                    json(res, ok ? 200 : 404, ok
                        ? { ok: true, roomId: targetRoomId }
                        : { ok: false, error: `Room "${targetRoomId}" not found in config` });
                } catch (e: unknown) {
                    const msg = e instanceof Error ? e.message : String(e);
                    json(res, 500, { ok: false, error: msg });
                }
                return;
            }

            // ── POST /api/bot/broadcast?room=<id> ──
            if (method === "POST" && pathname === "/api/bot/broadcast") {
                if (!roomId) { json(res, 400, { ok: false, error: "room param required" }); return; }
                let bodyData: Record<string, unknown> = {};
                try { bodyData = JSON.parse(await readBody(req)); } catch { /* ignore */ }
                const text = String(bodyData.text ?? "").trim();
                if (!text) { json(res, 400, { ok: false, error: "text is required" }); return; }
                const inst = manager?.getRooms().get(roomId);
                if (!inst || inst.status !== "running" || !inst.connector) {
                    json(res, 503, { ok: false, error: "Room is not running." });
                    return;
                }
                try {
                    inst.connector.SendMessage("Chat", text);
                    json(res, 200, { ok: true });
                } catch (e: unknown) {
                    const msg = e instanceof Error ? e.message : String(e);
                    json(res, 500, { ok: false, error: msg });
                }
                return;
            }

            // ── GET /api/config/rooms ──
            if (method === "GET" && pathname === "/api/config/rooms") {
                const rooms = addonRooms(cfg).map((rc) => ({
                    id: rc.id,
                    roomName: rc.room?.Name ?? rc.id,
                    game: rc.game ?? "",
                    user: rc.user ?? "",
                    env: rc.env ?? "live",
                    serverUrl: rc.url ?? "",
                    mapCode: rc.map_code ?? "",
                    mongoUri: rc.mongo_uri ?? "",
                    mongoDb: rc.mongo_db ?? "",
                    roomAdmins: (rc.combat?.room_admins ?? []).join(", "),
                }));
                json(res, 200, { ok: true, rooms });
                return;
            }

            // ── POST /api/config/rooms — add a new room ──
            if (method === "POST" && pathname === "/api/config/rooms") {
                let body: Record<string, unknown> = {};
                try { body = JSON.parse(await readBody(req)); } catch { /* ignore */ }
                const newId = String(body.id ?? "").trim();
                const newUser = String(body.user ?? "").trim();
                const newPassword = String(body.password ?? "").trim();
                const newEnv = body.env === "test" ? "test" : "live";
                const newGame = String(body.game ?? "").trim();
                const newRoomName = String(body.roomName ?? "").trim() || newId;
                const newServerUrl = String(body.server_url ?? "").trim() || undefined;
                const newMapCode = String(body.map_code ?? "").trim() || undefined;
                const newMongoUri = String(body.mongo_uri ?? "").trim() || undefined;
                const newMongoDb = String(body.mongo_db ?? "").trim() || undefined;
                const newRoomAdmins = parseRoomAdmins(body.room_admins);
                if (!newId) { json(res, 400, { ok: false, error: "id is required" }); return; }
                if (!newUser) { json(res, 400, { ok: false, error: "user is required" }); return; }
                if (!newPassword) { json(res, 400, { ok: false, error: "password is required" }); return; }
                if (!newGame) { json(res, 400, { ok: false, error: "game is required" }); return; }
                if ((cfg.rooms ?? []).find((r) => r.id === newId)) {
                    json(res, 409, { ok: false, error: `Room "${newId}" already exists` });
                    return;
                }
                const newRoom = {
                    id: newId, user: newUser, password: newPassword, env: newEnv, game: newGame,
                    room: { Name: newRoomName },
                    ...(newServerUrl ? { url: newServerUrl } : {}),
                    ...(newMapCode ? { map_code: newMapCode } : {}),
                    ...(newMongoUri ? { mongo_uri: newMongoUri } : {}),
                    ...(newMongoDb ? { mongo_db: newMongoDb } : {}),
                    ...(newRoomAdmins.length ? { combat: { room_admins: newRoomAdmins } } : {}),
                } as RoomConfig;
                cfg.rooms = [...(cfg.rooms ?? []), newRoom];
                await saveConfig(cfgPath, cfg);
                // Register the new room with the manager so it can be started immediately.
                if (manager) {
                    manager.addRoomConfig(newRoom);
                } else {
                    syncManager(cfg);
                }
                json(res, 200, { ok: true, room: { id: newId, roomName: newRoomName, game: newGame, user: newUser, env: newEnv } });
                return;
            }

            // ── PUT /api/config/rooms/:id — edit an existing room ──
            const editRoomMatch = method === "PUT" &&
                pathname.match(/^\/api\/config\/rooms\/([^/?]+)/);
            if (editRoomMatch) {
                const editRoomId = decodeURIComponent(editRoomMatch[1]);
                let body: Record<string, unknown> = {};
                try { body = JSON.parse(await readBody(req)); } catch { /* ignore */ }
                const existing = (cfg.rooms ?? []).find((r) => r.id === editRoomId);
                if (!existing) {
                    json(res, 404, { ok: false, error: `Room "${editRoomId}" not found` });
                    return;
                }
                if (typeof body.user === "string" && body.user.trim()) existing.user = body.user.trim();
                if (typeof body.password === "string" && body.password.trim()) existing.password = body.password.trim();
                if (body.env === "live" || body.env === "test") existing.env = body.env;
                if (typeof body.game === "string" && body.game.trim()) existing.game = body.game.trim();
                if (typeof body.roomName === "string" && body.roomName.trim()) {
                    existing.room = { ...existing.room, Name: body.roomName.trim() } as RoomConfig["room"];
                }
                if (typeof body.server_url === "string") {
                    existing.url = body.server_url.trim() || undefined;
                }
                if (typeof body.map_code === "string") {
                    existing.map_code = body.map_code.trim() || undefined;
                }
                if (typeof body.mongo_uri === "string") {
                    existing.mongo_uri = body.mongo_uri.trim() || undefined;
                }
                if (typeof body.mongo_db === "string") {
                    existing.mongo_db = body.mongo_db.trim() || undefined;
                }
                if ("room_admins" in body) {
                    const admins = parseRoomAdmins(body.room_admins);
                    existing.combat = { ...(existing.combat ?? {}), room_admins: admins.length ? admins : undefined } as RoomConfig["combat"];
                }
                await saveConfig(cfgPath, cfg);
                json(res, 200, { ok: true });
                return;
            }

            // ── DELETE /api/config/rooms/:id ──
            const deleteRoomMatch = method === "DELETE" &&
                pathname.match(/^\/api\/config\/rooms\/([^/?]+)/);
            if (deleteRoomMatch) {
                const delRoomId = decodeURIComponent(deleteRoomMatch[1]);
                const before = (cfg.rooms ?? []).length;
                cfg.rooms = (cfg.rooms ?? []).filter((r) => r.id !== delRoomId);
                if (cfg.rooms.length === before) {
                    json(res, 404, { ok: false, error: `Room "${delRoomId}" not found` });
                    return;
                }
                await saveConfig(cfgPath, cfg);
                // Stop and remove from manager if running.
                if (manager) await manager.removeRoomConfig(delRoomId);
                json(res, 200, { ok: true });
                return;
            }

            // ── 404 ──
            res.writeHead(404, { "Content-Type": "text/plain" });
            res.end("Not found");
        } catch (e) {
            console.error("[addon-server] Error:", e);
            res.writeHead(500, { "Content-Type": "text/plain" });
            res.end("Internal Server Error");
        }
    });

    server.listen(port, () => {
        console.log(`[addon-server] Addon Games admin panel on port ${port}`);
    });
}
