import * as http from "http";
import initSqlJs from "sql.js";
import { readFileSync } from "fs";

let sqlJsPromise: ReturnType<typeof initSqlJs> | null = null;
function getSqlJs() {
    sqlJsPromise ??= initSqlJs();
    return sqlJsPromise;
}
import { Session, RouteHelpers } from "./types";
import {
    appendEvent,
    getAllOffenses,
    loadEvents,
    loadKnownPlayers,
    VOIDPRISON_COMMANDS,
} from "../../games/voidprison";

export async function handle(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    url: string,
    method: string,
    session: Session,
    helpers: RouteHelpers,
): Promise<boolean> {
    const { json, body, safeErrorMsg, readConfig, sendCommand, vopDbPath, getVopClient } = helpers;

    /* ── API: stats – offense counts ── */
    if (method === "GET" && url === "/api/stats/offenses") {
        const offenses = getAllOffenses();
        json(res, 200, { offenses: offenses ?? {} });
        return true;
    }

    /* ── API: advanced statistics ── */
    if (method === "GET" && url.startsWith("/api/stats/advanced")) {
        try {
            const allEvents = loadEvents();
            const now = Date.now();
            const dayMs = 86_400_000;

            const trend: Array<{
                date: string;
                kicks: number;
                ties: number;
                bans: number;
            }> = [];
            for (let i = 29; i >= 0; i--) {
                const dayStart = now - (i + 1) * dayMs;
                const dayEnd = now - i * dayMs;
                const dayEvents = allEvents.filter(
                    (e) => e.timestamp >= dayStart && e.timestamp < dayEnd,
                );
                const d = new Date(dayStart);
                trend.push({
                    date: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`,
                    kicks: dayEvents.filter((e) => e.action === "kick").length,
                    ties: dayEvents.filter(
                        (e) => e.action === "tie_up" || e.action === "detain",
                    ).length,
                    bans: dayEvents.filter(
                        (e) => e.action === "auto_ban" || e.action === "ban_add",
                    ).length,
                });
            }

            const offensesMap = getAllOffenses() ?? {};
            const topOffenders = Object.entries(offensesMap)
                .map(([mn, count]) => ({ memberNumber: Number(mn), count }))
                .sort((a, b) => b.count - a.count)
                .slice(0, 20);
            const players = loadKnownPlayers();
            const topOffendersWithNames = topOffenders.map((o) => ({
                ...o,
                name: players[o.memberNumber]?.name ?? "",
            }));

            const wardenActivity: Record<string, number> = {};
            for (const e of allEvents) {
                if (e.warden)
                    wardenActivity[e.warden] = (wardenActivity[e.warden] ?? 0) + 1;
            }

            const heatmap: number[][] = Array.from({ length: 7 }, () =>
                Array.from({ length: 24 }, () => 0),
            );
            const enforcementActions = new Set([
                "kick", "tie_up", "auto_ban", "detain", "ban_add",
            ]);
            for (const e of allEvents) {
                if (!enforcementActions.has(e.action)) continue;
                const d = new Date(e.timestamp);
                const day = d.getUTCDay();
                const hour = d.getUTCHours();
                heatmap[day][hour]++;
            }

            json(res, 200, { trend, topOffenders: topOffendersWithNames, wardenActivity, heatmap });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: warden shift stats ── */
    if (method === "GET" && url.startsWith("/api/stats/shifts")) {
        try {
            const allEvents = loadEvents();
            const now = Date.now();
            const cutoff = now - 30 * 86_400_000;
            const recentEvents = allEvents.filter((e) => e.timestamp >= cutoff);

            const shiftStats: Record<string, { actions: number; lastSeen: number }> = {};
            for (const e of recentEvents) {
                if (!e.warden) continue;
                const s = shiftStats[e.warden] ?? { actions: 0, lastSeen: 0 };
                s.actions++;
                if (e.timestamp > s.lastSeen) s.lastSeen = e.timestamp;
                shiftStats[e.warden] = s;
            }

            json(res, 200, { shifts: shiftStats });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: VOP stats proxy ── */
    if (method === "GET" && url === "/api/vop-stats") {
        try {
            const cfg = await readConfig();
            const vopUrl = cfg.voidprison?.vop_api_url;
            if (!vopUrl) {
                json(res, 200, { error: "vop_api_url not configured" });
                return true;
            }
            const r2 = await fetch(`${vopUrl}/api.php?action=stats`, {
                signal: AbortSignal.timeout(8000),
            });
            if (!r2.ok) {
                json(res, 502, { error: `VOP responded ${r2.status}` });
                return true;
            }
            json(res, 200, await r2.json());
        } catch (e: any) {
            json(res, 500, { error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: rooms from VOP SQLite ── */
    if (method === "GET" && url === "/api/vop/rooms") {
        try {
            if (!vopDbPath) {
                json(res, 200, { rooms: [] });
                return true;
            }
            const buf = readFileSync(vopDbPath);
            const SQL = await getSqlJs();
            const db = new SQL.Database(buf);
            const rowsRes = db.exec(
                "SELECT id, cell_number, block FROM cells ORDER BY block, cell_number",
            );
            db.close();
            const rooms: Array<{ id: string; name: string; block: string }> = [];
            if (rowsRes.length && rowsRes[0].values.length) {
                for (const row of rowsRes[0].values) {
                    const id = String(row[0] ?? "").trim();
                    const cellNumber = String(row[1] ?? "").trim();
                    const block = String(row[2] ?? "").trim();
                    if (cellNumber) {
                        rooms.push({ id, name: cellNumber, block });
                    }
                }
            }
            json(res, 200, { rooms });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: VOP inmate occupancy per cell ── */
    if (method === "GET" && url === "/api/vop/cell-inmates") {
        try {
            if (!vopDbPath) {
                json(res, 200, { cells: [], occupants: {} });
                return true;
            }
            const buf = readFileSync(vopDbPath);
            const SQL = await getSqlJs();
            const db = new SQL.Database(buf);
            const cellsRes = db.exec(
                "SELECT c.id, c.cell_number, c.block, c.capacity, " +
                "(SELECT COUNT(*) FROM inmates i WHERE i.cell_id = c.id AND i.status = 'incarcerated') AS occupied " +
                "FROM cells c ORDER BY c.block, c.cell_number",
            );
            const inmatesRes = db.exec(
                "SELECT c.cell_number, i.name, i.barcode, i.threat_level " +
                "FROM inmates i " +
                "JOIN cells c ON c.id = i.cell_id " +
                "WHERE i.cell_id IS NOT NULL AND i.status = 'incarcerated' " +
                "ORDER BY c.cell_number, i.name",
            );
            db.close();
            const cells: Array<{
                id: number;
                cell_number: string;
                block: string;
                capacity: number;
                occupied: number;
            }> = [];
            if (cellsRes.length && cellsRes[0].values.length) {
                for (const row of cellsRes[0].values) {
                    cells.push({
                        id: Number(row[0]),
                        cell_number: String(row[1] ?? "").trim(),
                        block: String(row[2] ?? "").trim(),
                        capacity: Number(row[3] ?? 1),
                        occupied: Number(row[4] ?? 0),
                    });
                }
            }
            const occupants: Record<
                string,
                Array<{ name: string; barcode: string; threat_level: string }>
            > = {};
            if (inmatesRes.length && inmatesRes[0].values.length) {
                for (const row of inmatesRes[0].values) {
                    const cellNumber = String(row[0] ?? "").trim();
                    const name = String(row[1] ?? "").trim();
                    const barcode = String(row[2] ?? "").trim();
                    const threatLevel = String(row[3] ?? "").trim();
                    if (!cellNumber) continue;
                    if (!occupants[cellNumber]) occupants[cellNumber] = [];
                    occupants[cellNumber].push({ name, barcode, threat_level: threatLevel });
                }
            }
            json(res, 200, { cells, occupants });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: VOP inmate lookup by BC member number ── */
    {
        const vopInmateMatch = /^\/api\/vop\/inmate\/(\d+)$/.exec(url);
        if (method === "GET" && vopInmateMatch) {
            const bcId = parseInt(vopInmateMatch[1], 10);
            if (bcId > 0) {
                try {
                    const cfg = await readConfig();
                    const vopClient = getVopClient(cfg);
                    if (!vopClient) {
                        json(res, 503, {
                            ok: false,
                            error: "VOP not configured (vop_api_url/vop_api_key missing).",
                        });
                        return true;
                    }
                    const inmate = await vopClient.lookupInmate(bcId);
                    json(res, 200, inmate ? { found: true, inmate } : { found: false });
                } catch (e: any) {
                    json(res, 500, { ok: false, error: safeErrorMsg(e) });
                }
                return true;
            }
        }
    }

    /* ── API: VOP inmate intake (create or update) ── */
    if (method === "POST" && url === "/api/vop/intake") {
        try {
            const cfg = await readConfig();
            const vopClient = getVopClient(cfg);
            if (!vopClient) {
                json(res, 503, {
                    ok: false,
                    error: "VOP not configured (vop_api_url/vop_api_key missing).",
                });
                return true;
            }
            const b2 = JSON.parse(await body(req)) as {
                bcId?: unknown;
                playerName?: unknown;
            };
            const bcId = Number(b2.bcId);
            if (!bcId || bcId < 1) {
                json(res, 400, { ok: false, error: "bcId is required" });
                return true;
            }
            const playerName =
                typeof b2.playerName === "string" ? b2.playerName.slice(0, 100) : "";
            const result = await vopClient.createOrUpdateInmate({
                bcId,
                playerName,
                wardenName: session.username,
            });
            if (!result) {
                const upstreamErr = vopClient.getLastError();
                const upstreamStatus = upstreamErr?.status ?? 0;
                const outStatus =
                    upstreamStatus >= 400 && upstreamStatus < 500 ? upstreamStatus : 502;
                json(res, outStatus, {
                    ok: false,
                    error: upstreamErr?.message ?? "VOP API did not respond.",
                });
                return true;
            }
            appendEvent({
                timestamp: Date.now(),
                playerName,
                memberNumber: bcId,
                action: "vop_intake",
                reason: result.created
                    ? "Added to VOP by warden"
                    : "VOP record updated by warden",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, {
                ok: true,
                inmateId: result.inmate_id,
                barcode: result.barcode,
                created: result.created,
            });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── Command list ── */
    if (method === "GET" && url.startsWith("/api/commands")) {
        const qs = new URL(req.url!, "http://localhost").search;
        const params = new URLSearchParams(qs ? qs.slice(1) : "");
        const roleFilter = params.get("role");
        const cmds = roleFilter
            ? VOIDPRISON_COMMANDS.filter((c) => c.role === roleFilter)
            : VOIDPRISON_COMMANDS;
        json(res, 200, {
            game: "voidprison",
            total: cmds.length,
            commands: cmds,
        });
        return true;
    }

    return false;
}
