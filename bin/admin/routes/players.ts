import * as http from "http";
import initSqlJs from "sql.js";
import { readFileSync } from "fs";

let sqlJsPromise: ReturnType<typeof initSqlJs> | null = null;
function getSqlJs() {
    sqlJsPromise ??= initSqlJs();
    return sqlJsPromise;
}
import { Session, RouteHelpers } from "./types";
import { BanEntry } from "../../config";
import {
    appendEvent,
    getAllOffenses,
    loadNotes,
    saveNote,
    loadNoteHistory,
    appendNoteHistory,
    loadEvents,
    loadKnownPlayers,
    setPlayerTags,
    loadWatchListFile,
    saveWatchList,
} from "../../games/voidprison";

export async function handle(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    url: string,
    method: string,
    session: Session,
    helpers: RouteHelpers,
): Promise<boolean> {
    const { json, body, safeErrorMsg, readGameStatus, readConfig, saveConfig, sendCommand, vopDbPath, sessions } = helpers;

    /* ── API: known players ── */
    if (method === "GET" && url === "/api/players") {
        json(res, 200, { players: loadKnownPlayers() });
        return true;
    }

    /* ── API: allowlist add ── */
    if (method === "POST" && url === "/api/allowlist/add") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                memberNumber?: unknown;
            };
            const mn = Number(b2.memberNumber);
            if (!mn || mn < 1) {
                json(res, 400, { ok: false, error: "Invalid memberNumber" });
                return true;
            }
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.allowlist ??= [];
            if (!cfg.voidprison.allowlist.includes(mn)) {
                cfg.voidprison.allowlist.push(mn);
                await saveConfig(cfg);
            }
            sendCommand([{ type: "allowlist_add", memberNumber: mn }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: mn,
                action: "allowlist_add",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: allowlist remove ── */
    if (method === "POST" && url === "/api/allowlist/remove") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                memberNumber?: unknown;
            };
            const mn = Number(b2.memberNumber);
            if (!mn || mn < 1) {
                json(res, 400, { ok: false, error: "Invalid memberNumber" });
                return true;
            }
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.allowlist = (cfg.voidprison.allowlist ?? []).filter((n) => n !== mn);
            await saveConfig(cfg);
            sendCommand([{ type: "allowlist_remove", memberNumber: mn }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: mn,
                action: "allowlist_remove",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: banlist add ── */
    if (method === "POST" && url === "/api/banlist/add") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                memberNumber?: unknown;
                reason?: unknown;
                duration_minutes?: unknown;
            };
            const mn = Number(b2.memberNumber);
            const reason = typeof b2.reason === "string" ? b2.reason : undefined;
            const durationMin =
                b2.duration_minutes !== undefined
                    ? Number(b2.duration_minutes)
                    : undefined;
            const expires_at =
                durationMin && durationMin > 0
                    ? Date.now() + durationMin * 60_000
                    : undefined;
            if (!mn || mn < 1) {
                json(res, 400, { ok: false, error: "Invalid memberNumber" });
                return true;
            }
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.ban_list ??= [];
            const existing = cfg.voidprison.ban_list as Array<number | BanEntry>;
            const alreadyBanned = existing.some((e) =>
                typeof e === "number" ? e === mn : e.memberNumber === mn,
            );
            if (!alreadyBanned) {
                cfg.voidprison.ban_list.push({
                    memberNumber: mn,
                    reason,
                    ...(expires_at !== undefined ? { expires_at } : {}),
                });
                await saveConfig(cfg);
            }
            sendCommand([
                { type: "ban_list_add", memberNumber: mn, reason, ...(expires_at !== undefined ? { expires_at } : {}) },
            ]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: mn,
                action: "ban_add",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
                reason: reason ?? (durationMin ? `Temp ban ${durationMin}m` : undefined),
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: banlist remove ── */
    if (method === "POST" && url === "/api/banlist/remove") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                memberNumber?: unknown;
            };
            const mn = Number(b2.memberNumber);
            if (!mn || mn < 1) {
                json(res, 400, { ok: false, error: "Invalid memberNumber" });
                return true;
            }
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.ban_list = (
                (cfg.voidprison.ban_list as Array<number | BanEntry>) ?? []
            ).filter(
                (e) => (typeof e === "number" ? e : e.memberNumber) !== mn,
            ) as BanEntry[];
            await saveConfig(cfg);
            sendCommand([{ type: "ban_list_remove", memberNumber: mn }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: mn,
                action: "ban_remove",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: temp allowlist add ── */
    if (method === "POST" && url === "/api/allowlist/temp") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                memberNumber?: unknown;
                minutes?: unknown;
            };
            const mn = Number(b2.memberNumber);
            const minutes = Number(b2.minutes);
            if (!mn || mn < 1) {
                json(res, 400, { ok: false, error: "Invalid memberNumber" });
                return true;
            }
            if (!minutes || minutes <= 0) {
                json(res, 400, { ok: false, error: "Invalid minutes (must be > 0)" });
                return true;
            }
            sendCommand([
                {
                    type: "allowlist_temp",
                    memberNumber: mn,
                    duration_ms: Math.round(minutes * 60_000),
                },
            ]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: mn,
                action: "temp_allowlist_add",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
                reason: `Temp exemption for ${minutes} minute(s) via admin panel`,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: trust tier add ── */
    if (method === "POST" && url === "/api/trust/add") {
        try {
            const b2 = JSON.parse(await body(req)) as { memberNumber?: unknown };
            const mn = Number(b2.memberNumber);
            if (!mn || mn < 1) {
                json(res, 400, { ok: false, error: "Invalid memberNumber" });
                return true;
            }
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.trusted_members ??= [];
            if (!cfg.voidprison.trusted_members.includes(mn)) {
                cfg.voidprison.trusted_members.push(mn);
                await saveConfig(cfg);
            }
            sendCommand([{ type: "trust_add", memberNumber: mn }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: mn,
                action: "trust_add",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: trust tier remove ── */
    if (method === "POST" && url === "/api/trust/remove") {
        try {
            const b2 = JSON.parse(await body(req)) as { memberNumber?: unknown };
            const mn = Number(b2.memberNumber);
            if (!mn || mn < 1) {
                json(res, 400, { ok: false, error: "Invalid memberNumber" });
                return true;
            }
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.trusted_members = (
                cfg.voidprison.trusted_members ?? []
            ).filter((n) => n !== mn);
            await saveConfig(cfg);
            sendCommand([{ type: "trust_remove", memberNumber: mn }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: mn,
                action: "trust_remove",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: watch list GET ── */
    if (method === "GET" && url === "/api/watchlist") {
        json(res, 200, { watchList: loadWatchListFile() });
        return true;
    }

    /* ── API: watch list add ── */
    if (method === "POST" && url === "/api/watchlist/add") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                memberNumber?: unknown;
                expiresAt?: unknown;
                reason?: unknown;
            };
            const mn = Number(b2.memberNumber);
            if (!mn || mn < 1) {
                json(res, 400, { ok: false, error: "Invalid memberNumber" });
                return true;
            }
            const expiresAt = b2.expiresAt ? Number(b2.expiresAt) : undefined;
            const reason =
                typeof b2.reason === "string" && b2.reason.trim()
                    ? b2.reason.trim()
                    : undefined;
            const entries = loadWatchListFile();
            const map = new Map(entries.map((e) => [e.mn, e]));
            map.set(mn, { mn, expiresAt, reason, addedBy: session.username });
            saveWatchList(Array.from(map.values()));
            sendCommand([{ type: "watch_add", memberNumber: mn }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: mn,
                action: "watch_add",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: watch list remove ── */
    if (method === "POST" && url === "/api/watchlist/remove") {
        try {
            const b2 = JSON.parse(await body(req)) as { memberNumber?: unknown };
            const mn = Number(b2.memberNumber);
            if (!mn || mn < 1) {
                json(res, 400, { ok: false, error: "Invalid memberNumber" });
                return true;
            }
            const entries = loadWatchListFile().filter((e) => e.mn !== mn);
            saveWatchList(entries);
            sendCommand([{ type: "watch_remove", memberNumber: mn }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: mn,
                action: "watch_remove",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: active wardens from VOP SQLite ── */
    if (method === "GET" && url === "/api/wardens") {
        try {
            if (!vopDbPath) {
                json(res, 200, { wardens: [] });
                return true;
            }
            const buf = readFileSync(vopDbPath);
            const SQL = await getSqlJs();
            const db = new SQL.Database(buf);
            const result = db.exec(
                "SELECT id, username, rank, sub_rank, bc_number FROM wardens " +
                    "WHERE (is_retired = 0 OR is_retired IS NULL) ORDER BY rank, username",
            );
            db.close();

            const sessionActivity = new Map<string, number>();
            for (const s of sessions.values()) {
                if (s.wardenId > 0 && s.lastActivity) {
                    const existing = sessionActivity.get(s.username) ?? 0;
                    if (s.lastActivity > existing) {
                        sessionActivity.set(s.username, s.lastActivity);
                    }
                }
            }

            const wardens: Array<{
                id: number;
                username: string;
                rank: string;
                sub_rank: string;
                bc_number: number | null;
                lastSeen: number | null;
            }> = [];
            if (result.length && result[0].values.length) {
                for (const row of result[0].values as [
                    number,
                    string,
                    string,
                    string,
                    number | null,
                ][]) {
                    wardens.push({
                        id: row[0],
                        username: row[1],
                        rank: row[2] ?? "",
                        sub_rank: row[3] ?? "",
                        bc_number: row[4],
                        lastSeen: sessionActivity.get(row[1]) ?? null,
                    });
                }
            }
            json(res, 200, { wardens });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: bulk import (allowlist / ban list) ── */
    if (method === "POST" && url === "/api/bulk/import") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                type?: unknown;
                entries?: unknown;
            };
            const type = b2.type === "ban" ? "ban" : "allowlist";
            const raw = Array.isArray(b2.entries) ? b2.entries : [];
            const entries: Array<{ memberNumber: number; reason?: string }> = [];
            for (const e of raw) {
                const mn =
                    typeof e === "number"
                        ? e
                        : typeof e === "object" && e !== null
                          ? Number((e as Record<string, unknown>).memberNumber)
                          : NaN;
                if (!isNaN(mn) && mn > 0) {
                    const reason =
                        typeof e === "object" && e !== null
                            ? String((e as Record<string, unknown>).reason ?? "") || undefined
                            : undefined;
                    entries.push({ memberNumber: mn, reason });
                }
            }
            if (!entries.length) {
                json(res, 400, { ok: false, error: "No valid entries provided." });
                return true;
            }

            const cfg = await readConfig();
            cfg.voidprison ??= {};
            let added = 0;

            if (type === "allowlist") {
                cfg.voidprison.allowlist ??= [];
                for (const { memberNumber: mn } of entries) {
                    if (!cfg.voidprison.allowlist.includes(mn)) {
                        cfg.voidprison.allowlist.push(mn);
                        sendCommand([{ type: "allowlist_add", memberNumber: mn }]);
                        appendEvent({
                            timestamp: Date.now(),
                            playerName: "",
                            memberNumber: mn,
                            action: "allowlist_add",
                            warden: session.username,
                            wardenMemberNumber: session.wardenId || undefined,
                        });
                        added++;
                    }
                }
            } else {
                cfg.voidprison.ban_list ??= [];
                const existing = cfg.voidprison.ban_list as Array<number | BanEntry>;
                for (const { memberNumber: mn, reason } of entries) {
                    const already = existing.some(
                        (e) => (typeof e === "number" ? e : e.memberNumber) === mn,
                    );
                    if (!already) {
                        cfg.voidprison.ban_list.push({ memberNumber: mn, reason });
                        sendCommand([{ type: "ban_list_add", memberNumber: mn, reason }]);
                        appendEvent({
                            timestamp: Date.now(),
                            playerName: "",
                            memberNumber: mn,
                            action: "ban_add",
                            warden: session.username,
                            wardenMemberNumber: session.wardenId || undefined,
                            reason,
                        });
                        added++;
                    }
                }
            }

            await saveConfig(cfg);
            json(res, 200, { ok: true, added, skipped: entries.length - added });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: bulk roster action (kick / warn / restrain selected players) ── */
    if (method === "POST" && url === "/api/bulk/action") {
        if (session.isViewer) {
            json(res, 403, { ok: false, error: "Read-only access" });
            return true;
        }
        try {
            const b2 = JSON.parse(await body(req)) as {
                action?: unknown;
                memberNumbers?: unknown;
            };
            const action = typeof b2.action === "string" ? b2.action : "";
            if (!["kick", "warn", "detain"].includes(action)) {
                json(res, 400, { ok: false, error: "action must be kick, warn, or detain" });
                return true;
            }
            const raw = Array.isArray(b2.memberNumbers) ? b2.memberNumbers : [];
            const memberNumbers: number[] = raw
                .map((v) => Number(v))
                .filter((n) => !isNaN(n) && n > 0);
            if (!memberNumbers.length) {
                json(res, 400, { ok: false, error: "No valid memberNumbers provided." });
                return true;
            }
            const cmdType =
                action === "kick" ? "kick" :
                action === "warn" ? "manual_warn" :
                "detain";
            const cmds = memberNumbers.map((mn) => ({ type: cmdType, memberNumber: mn }));
            sendCommand(cmds);
            for (const mn of memberNumbers) {
                appendEvent({
                    timestamp: Date.now(),
                    playerName: "",
                    memberNumber: mn,
                    action: cmdType as "kick" | "manual_warn" | "detain",
                    warden: session.username,
                    wardenMemberNumber: session.wardenId || undefined,
                    reason: `Bulk ${action}`,
                });
            }
            json(res, 200, { ok: true, acted: memberNumbers.length });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: player notes GET ── */
    if (method === "GET" && url === "/api/notes") {
        json(res, 200, { notes: loadNotes() });
        return true;
    }

    /* ── API: player notes POST (upsert / delete) ── */
    if (method === "POST" && url === "/api/notes") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                memberNumber?: unknown;
                note?: unknown;
            };
            const mn = Number(b2.memberNumber);
            if (!mn || mn < 1) {
                json(res, 400, { ok: false, error: "Invalid memberNumber" });
                return true;
            }
            const note = typeof b2.note === "string" ? b2.note : "";
            saveNote(mn, note);
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: note history for a player ── */
    const noteHistMatch = url.match(/^\/api\/player\/(\d+)\/note-history$/);
    if (method === "GET" && noteHistMatch) {
        const mn = parseInt(noteHistMatch[1], 10);
        const history = loadNoteHistory();
        json(res, 200, { memberNumber: mn, notes: history[mn] ?? [] });
        return true;
    }

    /* ── API: append a note for a player ── */
    const noteAppendMatch = url.match(/^\/api\/player\/(\d+)\/note-append$/);
    if (method === "POST" && noteAppendMatch) {
        try {
            const mn = parseInt(noteAppendMatch[1], 10);
            const b3 = JSON.parse(await body(req)) as {
                text?: unknown;
                warden?: unknown;
            };
            const text = typeof b3.text === "string" ? b3.text.trim() : "";
            if (!text) {
                json(res, 400, { ok: false, error: "text is required" });
                return true;
            }
            appendNoteHistory(mn, {
                text,
                ts: Date.now(),
                warden: typeof b3.warden === "string" ? b3.warden : undefined,
            });
            saveNote(mn, text);
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: player profile ── */
    {
        const playerMatch = /^\/api\/player\/(\d+)$/.exec(url);
        if (method === "GET" && playerMatch) {
            const mn = parseInt(playerMatch[1], 10);
            if (mn > 0) {
                try {
                    const { getVopClient } = helpers;
                    const offenses = getAllOffenses();
                    const notes = loadNotes();
                    const players = loadKnownPlayers();
                    const events = loadEvents();
                    const recentEvents = events
                        .filter((e) => e.memberNumber === mn)
                        .slice(-20);
                    const gameStatus = readGameStatus();
                    const cfg = await readConfig();
                    const vp = cfg.voidprison ?? {};

                    const banList = (vp.ban_list ?? []) as Array<number | BanEntry>;
                    const banEntry = banList.find((e) =>
                        typeof e === "number" ? e === mn : e.memberNumber === mn,
                    );
                    const isBanned = banEntry !== undefined;
                    const banReason =
                        isBanned && typeof banEntry !== "number"
                            ? (banEntry as BanEntry).reason
                            : undefined;

                    const isAllowlisted = (vp.allowlist ?? []).includes(mn);
                    const isTrusted = (vp.trusted_members ?? []).includes(mn);

                    let isRestrained = false;
                    let restrainedAt: number | null = null;
                    let isTempAllowlisted = false;
                    let tempAllowlistExpiry: number | null = null;

                    if (gameStatus) {
                        const chars =
                            (gameStatus.characters as Array<{
                                memberNumber: number;
                                isRestrained?: boolean;
                                restrainedAt?: number | null;
                                isTempAllowlisted?: boolean;
                                tempAllowlistExpiry?: number | null;
                            }>) ?? [];
                        const char = chars.find((c) => c.memberNumber === mn);
                        if (char) {
                            isRestrained = char.isRestrained ?? false;
                            restrainedAt = char.restrainedAt ?? null;
                            isTempAllowlisted = char.isTempAllowlisted ?? false;
                            tempAllowlistExpiry = char.tempAllowlistExpiry ?? null;
                        }
                        const tempList =
                            (gameStatus.tempAllowlist as Array<{
                                memberNumber: number;
                                expiresAt: number;
                            }>) ?? [];
                        const tempEntry = tempList.find((t) => t.memberNumber === mn);
                        if (tempEntry) {
                            isTempAllowlisted = true;
                            tempAllowlistExpiry = tempEntry.expiresAt;
                        }
                    }

                    const offenseCount = offenses[mn] ?? 0;
                    let reputationScore = offenseCount * 10;
                    const watchList = loadWatchListFile();
                    if (watchList.some((e) => e.mn === mn)) reputationScore += 20;
                    if (isTrusted) reputationScore -= 15;
                    for (const e of events.filter((ev) => ev.memberNumber === mn)) {
                        if (e.action === "ban_add" || e.action === "auto_ban") reputationScore += 15;
                        else if (e.action === "detain" || e.action === "tie_up") reputationScore += 8;
                        else if (e.action === "kick") reputationScore += 4;
                    }
                    reputationScore = Math.max(0, reputationScore);

                    const playerEntry = players[mn];
                    const lastSeen = playerEntry?.lastSeen ?? null;
                    const tags = playerEntry?.tags ?? [];

                    let offenseExpiresAt: number | null = null;
                    if (
                        offenseCount > 0 &&
                        lastSeen &&
                        vp.housekeeping?.clear_offenses_after_days
                    ) {
                        offenseExpiresAt =
                            lastSeen +
                            vp.housekeeping.clear_offenses_after_days * 86_400_000;
                    }

                    const vopClient = getVopClient(cfg);
                    const vopInmate = vopClient ? await vopClient.lookupInmate(mn) : null;

                    json(res, 200, {
                        memberNumber: mn,
                        offenseCount,
                        isBanned,
                        banReason,
                        isAllowlisted,
                        isTrusted,
                        isRestrained,
                        restrainedAt,
                        isTempAllowlisted,
                        tempAllowlistExpiry,
                        note: notes[mn] ?? "",
                        name: playerEntry?.name ?? "",
                        nickName: playerEntry?.nickName ?? "",
                        lastSeen,
                        tags,
                        offenseExpiresAt,
                        recentEvents,
                        reputationScore,
                        vopInmate,
                    });
                } catch (e: any) {
                    json(res, 500, { ok: false, error: safeErrorMsg(e) });
                }
                return true;
            }
        }
    }

    /* ── API: player history ── */
    {
        const histMatch = /^\/api\/player\/(\d+)\/history$/.exec(url);
        if (method === "GET" && histMatch) {
            const mn = parseInt(histMatch[1], 10);
            if (mn > 0) {
                try {
                    const params = new URL(req.url!, "http://localhost").searchParams;
                    const limit = Math.min(
                        200,
                        Math.max(1, parseInt(params.get("limit") ?? "50", 10)),
                    );
                    const before = params.get("before")
                        ? parseInt(params.get("before")!, 10)
                        : undefined;
                    const allEvents = loadEvents().filter((e) => e.memberNumber === mn);
                    const filtered =
                        before !== undefined
                            ? allEvents.filter((e) => e.timestamp < before)
                            : allEvents;
                    const page = filtered.slice(-limit);
                    json(res, 200, {
                        events: page,
                        hasMore: filtered.length > limit,
                        nextBefore: page.length ? page[0].timestamp : null,
                    });
                } catch (e: any) {
                    json(res, 500, { ok: false, error: safeErrorMsg(e) });
                }
                return true;
            }
        }
    }

    /* ── API: player note by URL ── */
    {
        const noteMatch = /^\/api\/player\/(\d+)\/note$/.exec(url);
        if (method === "POST" && noteMatch) {
            const mn = parseInt(noteMatch[1], 10);
            if (mn > 0) {
                try {
                    const b2 = JSON.parse(await body(req)) as { note?: unknown };
                    const note = typeof b2.note === "string" ? b2.note : "";
                    saveNote(mn, note);
                    json(res, 200, { ok: true });
                } catch (e: any) {
                    json(res, 500, { ok: false, error: safeErrorMsg(e) });
                }
                return true;
            }
        }
    }

    /* ── API: player tags GET/POST ── */
    {
        const tagsMatch = /^\/api\/player\/(\d+)\/tags$/.exec(url);
        if (tagsMatch) {
            const mn = parseInt(tagsMatch[1], 10);
            if (mn > 0) {
                if (method === "GET") {
                    const players = loadKnownPlayers();
                    json(res, 200, { memberNumber: mn, tags: players[mn]?.tags ?? [] });
                    return true;
                }
                if (method === "POST") {
                    try {
                        const b2 = JSON.parse(await body(req)) as { tags?: unknown };
                        const tags = Array.isArray(b2.tags)
                            ? b2.tags
                                  .filter((t): t is string => typeof t === "string")
                                  .map((t) => t.trim().slice(0, 64))
                                  .filter(Boolean)
                            : [];
                        setPlayerTags(mn, tags);
                        appendEvent({
                            timestamp: Date.now(),
                            playerName: "",
                            memberNumber: mn,
                            action: "tags_update",
                            reason: tags.join(", ") || "cleared",
                            warden: session.username,
                            wardenMemberNumber: session.wardenId || undefined,
                        });
                        json(res, 200, { ok: true, tags });
                    } catch (e: any) {
                        json(res, 500, { ok: false, error: safeErrorMsg(e) });
                    }
                    return true;
                }
            }
        }
    }

    /* ── API: player pardon (unrestrain) ── */
    {
        const pardonMatch = /^\/api\/player\/(\d+)\/pardon$/.exec(url);
        if (method === "POST" && pardonMatch) {
            const mn = parseInt(pardonMatch[1], 10);
            if (mn > 0) {
                try {
                    sendCommand([{ type: "unrestrain_member", memberNumber: mn }]);
                    appendEvent({
                        timestamp: Date.now(),
                        playerName: "",
                        memberNumber: mn,
                        action: "unrestrain",
                        reason: "Released via admin panel",
                        warden: session.username,
                        wardenMemberNumber: session.wardenId || undefined,
                    });
                    json(res, 200, { ok: true });
                } catch (e: any) {
                    json(res, 500, { ok: false, error: safeErrorMsg(e) });
                }
                return true;
            }
        }
    }

    /* ── API: player whisper ── */
    {
        const whisperMatch = /^\/api\/player\/(\d+)\/whisper$/.exec(url);
        if (method === "POST" && whisperMatch) {
            const mn = parseInt(whisperMatch[1], 10);
            if (mn > 0) {
                try {
                    const b2 = JSON.parse(await body(req)) as { text?: unknown };
                    const text =
                        typeof b2.text === "string" ? b2.text.trim() : "";
                    if (!text) {
                        json(res, 400, { ok: false, error: "text is required" });
                        return true;
                    }
                    if (text.length > 500) {
                        json(res, 400, { ok: false, error: "text too long (max 500 chars)" });
                        return true;
                    }
                    sendCommand([{ type: "whisper_player", memberNumber: mn, text }]);
                    appendEvent({
                        timestamp: Date.now(),
                        playerName: "",
                        memberNumber: mn,
                        action: "whisper_player",
                        reason: text.slice(0, 200),
                        warden: session.username,
                        wardenMemberNumber: session.wardenId || undefined,
                    });
                    json(res, 200, { ok: true });
                } catch (e: any) {
                    json(res, 500, { ok: false, error: safeErrorMsg(e) });
                }
                return true;
            }
        }
    }

    /* ── API: player kick (no offense) ── */
    {
        const kickMatch = /^\/api\/player\/(\d+)\/kick$/.exec(url);
        if (method === "POST" && kickMatch) {
            if (session.isViewer) {
                json(res, 403, { ok: false, error: "Read-only access." });
                return true;
            }
            const mn = parseInt(kickMatch[1], 10);
            if (mn > 0) {
                try {
                    sendCommand([{ type: "kick_member", memberNumber: mn }]);
                    appendEvent({
                        timestamp: Date.now(),
                        playerName: "",
                        memberNumber: mn,
                        action: "kick_member",
                        reason: "Kicked via admin panel",
                        warden: session.username,
                        wardenMemberNumber: session.wardenId || undefined,
                    });
                    json(res, 200, { ok: true });
                } catch (e: any) {
                    json(res, 500, { ok: false, error: safeErrorMsg(e) });
                }
                return true;
            }
        }
    }

    /* ── API: player detain (restrain via admin panel) ── */
    {
        const restrainMatch = /^\/api\/player\/(\d+)\/restrain$/.exec(url);
        if (method === "POST" && restrainMatch) {
            if (session.isViewer) {
                json(res, 403, { ok: false, error: "Read-only access." });
                return true;
            }
            const mn = parseInt(restrainMatch[1], 10);
            if (mn > 0) {
                try {
                    let reason: string | undefined;
                    try {
                        const b2 = JSON.parse(await body(req)) as { reason?: string };
                        reason = b2.reason?.trim() || undefined;
                    } catch { /* body is optional */ }
                    sendCommand([{ type: "restrain_member", memberNumber: mn, reason }]);
                    appendEvent({
                        timestamp: Date.now(),
                        playerName: "",
                        memberNumber: mn,
                        action: "detain",
                        reason: reason ?? "Detained via admin panel",
                        warden: session.username,
                        wardenMemberNumber: session.wardenId || undefined,
                    });
                    json(res, 200, { ok: true });
                } catch (e: any) {
                    json(res, 500, { ok: false, error: safeErrorMsg(e) });
                }
                return true;
            }
        }
    }

    /* ── API: player warn ── */
    if (method === "POST" && /^\/api\/player\/\d+\/warn$/.test(url)) {
        if (session.isViewer) {
            json(res, 403, { ok: false, error: "Read-only access" });
            return true;
        }
        try {
            const mn = parseInt(url.split("/")[3] ?? "", 10);
            if (!mn || mn < 1) {
                json(res, 400, { ok: false, error: "Invalid member number" });
                return true;
            }
            const b2 = JSON.parse(await body(req)) as { reason?: unknown };
            const reason =
                typeof b2.reason === "string" ? b2.reason.trim() : "Admin panel warning";
            sendCommand([{
                type: "whisper_player",
                memberNumber: mn,
                text: `⚠️ Warning from warden ${session.username}: ${reason}`,
            }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: mn,
                action: "manual_warn",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
                reason,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: warden DM relay ── */
    const dmMatch = /^\/api\/player\/(\d+)\/dm$/.exec(url);
    if (method === "POST" && dmMatch) {
        if (session.isViewer) {
            json(res, 403, { ok: false, error: "Read-only access" });
            return true;
        }
        try {
            const mn = parseInt(dmMatch[1], 10);
            const b2 = JSON.parse(await body(req)) as { text?: string };
            if (!mn || !b2.text?.trim()) {
                json(res, 400, { ok: false, error: "memberNumber and text required" });
                return true;
            }
            sendCommand([{
                type: "whisper_player",
                memberNumber: mn,
                text: `\uD83D\uDCE8 [Admin] ${b2.text.trim()}`,
            }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: mn,
                action: "warden_dm",
                reason: b2.text.trim().slice(0, 200),
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    return false;
}
