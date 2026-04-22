import * as http from "http";
import { Session, RouteHelpers } from "./types";
import { buildMinimapFromMapCode } from "../../minimap";

export async function handle(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    url: string,
    method: string,
    session: Session,
    helpers: RouteHelpers,
): Promise<boolean> {
    const { json, body, safeErrorMsg, readGameStatus, readConfig, botIsActive, botLogs, botControl, metricsRegistry, metricsToken } = helpers;

    /* ── API: status ── */
    if (method === "GET" && url === "/api/status") {
        const { active, status } = await botIsActive();
        const gameStats = readGameStatus();
        let staticConfig: Record<string, unknown> | null = null;
        let roomConfig: Record<string, unknown> | null = null;
        try {
            const c = await readConfig();
            roomConfig = {
                room_name: c.room?.Name ?? "",
                room_description: c.room?.Description ?? "",
                room_private: c.room?.Private ?? false,
                room_locked: c.room?.Locked ?? false,
            };
            staticConfig = {
                allowlist: c.voidprison?.allowlist ?? [],
                ban_list: c.voidprison?.ban_list ?? [],
                kick_minutes: c.voidprison?.kick_minutes ?? 3,
                warn_minutes: c.voidprison?.warn_minutes ?? 2,
                join_delay_seconds: c.voidprison?.join_delay_seconds ?? 4,
                guard_outfit: c.voidprison?.guard_outfit ?? "",
                inmate_outfit: c.voidprison?.inmate_outfit ?? "",
                restrain_outfit: c.voidprison?.restrain_outfit ?? "",
                restrain_mode: c.voidprison?.restrain_mode ?? false,
                approved_keywords: c.voidprison?.approved_keywords ?? [],
                join_announcement: c.voidprison?.join_announcement ?? "",
                join_announcement_enabled: c.voidprison?.join_announcement_enabled ?? false,
                map_code: c.voidprison?.map_code ?? "",
                escaped_inmates: 0,
                auto_ban_offenses: c.voidprison?.auto_ban_offenses ?? 2,
                offense_tiers: c.voidprison?.offense_tiers ?? [],
                restrain_minutes: c.voidprison?.restrain_minutes ?? 0,
                trusted_members: c.voidprison?.trusted_members ?? [],
                trust_multiplier: c.voidprison?.trust_multiplier ?? 2,
                warden_duty_announcements: c.voidprison?.warden_duty_announcements ?? false,
                warden_on_duty_message: c.voidprison?.warden_on_duty_message ?? "",
                warden_off_duty_message: c.voidprison?.warden_off_duty_message ?? "",
                chat_filters: c.voidprison?.chat_filters ?? [],
                announcements: c.voidprison?.announcements ?? [],
                housekeeping: c.voidprison?.housekeeping ?? {},
                schedule: c.voidprison?.schedule ?? { enabled: false, timezone: "UTC", windows: [] },
                cell_zones: c.voidprison?.cell_zones ?? [],
                cell_assignments: c.voidprison?.cell_assignments ?? {},
                cell_join_relocate_seconds: c.voidprison?.cell_join_relocate_seconds ?? 10,
                quiet_hours: c.voidprison?.quiet_hours ?? { enabled: false, start: "22:00", end: "08:00" },
                warden_dm_relay_enabled: c.voidprison?.warden_dm_relay_enabled ?? false,
                inmate_profile_enabled: c.voidprison?.inmate_profile_enabled ?? true,
                release_poll_enabled: c.voidprison?.release_poll_enabled ?? false,
                release_poll_min_wardens: c.voidprison?.release_poll_min_wardens ?? 1,
                release_poll_duration_minutes: c.voidprison?.release_poll_duration_minutes ?? 5,
                heatmap_enabled: c.voidprison?.heatmap_enabled ?? false,
                identity_lookup_url: c.voidprison?.identity_lookup_url ?? "",
                identity_lookup_enabled: c.voidprison?.identity_lookup_enabled ?? false,
                chat_monitor_enabled: c.voidprison?.chat_monitor_enabled ?? false,
                cell_capacity_enabled: c.voidprison?.cell_capacity_enabled ?? false,
                door_enforcement_enabled: c.voidprison?.door_enforcement_enabled ?? true,
                cell_door_lock_enabled: c.voidprison?.cell_door_lock_enabled ?? false,
                cell_return_minutes: c.voidprison?.cell_return_minutes ?? 2,
                parole_threshold_minutes: c.voidprison?.parole_threshold_minutes ?? c.voidprison?.parole_minutes ?? 0,
                good_time_reward_minutes: c.voidprison?.good_time_reward_minutes ?? 0,
                good_time_reward_hours: c.voidprison?.good_time_reward_hours ?? 2,
                cell_return_message: c.voidprison?.cell_return_message ?? "",
                cell_violation_warn_message: c.voidprison?.cell_violation_warn_message ?? "",
                cell_rejoin_message: c.voidprison?.cell_rejoin_message ?? "",
                cell_assigned_message: c.voidprison?.cell_assigned_message ?? "",
            };
        } catch {}
        const minimap =
            (gameStats?.minimap as Record<string, unknown> | null) ??
            buildMinimapFromMapCode(
                (staticConfig?.map_code as string | undefined) ?? "",
                "config",
            );
        json(res, 200, {
            active,
            serviceStatus: status,
            gameStats,
            minimap,
            config: staticConfig,
            roomConfig,
            gameType: helpers.gameType,
        });
        return true;
    }

    /* ── API: logs ── */
    if (method === "GET" && url === "/api/logs") {
        json(res, 200, { logs: await botLogs(80) });
        return true;
    }

    /* ── API: bot control ── */
    for (const action of ["start", "stop", "restart"] as const) {
        if (method === "POST" && url === `/api/bot/${action}`) {
            try {
                await botControl(action);
                json(res, 200, { ok: true });
            } catch (e: any) {
                json(res, 500, {
                    ok: false,
                    error: safeErrorMsg(e?.stderr ?? e),
                });
            }
            return true;
        }
    }

    /* ── Prometheus metrics ── */
    if (method === "GET" && url === "/metrics") {
        if (metricsToken) {
            const authHeader = req.headers["authorization"] ?? "";
            const provided = authHeader.startsWith("Bearer ")
                ? authHeader.slice(7)
                : "";
            if (provided !== metricsToken) {
                res.writeHead(401, { "Content-Type": "text/plain" });
                res.end("Unauthorized");
                return true;
            }
        }
        const output = await metricsRegistry.metrics();
        res.writeHead(200, {
            "Content-Type": metricsRegistry.contentType,
        });
        res.end(output);
        return true;
    }

    /* ── API: inmate return rate ── */
    if (method === "GET" && url === "/api/analytics/return-rate") {
        try {
            const { loadEvents } = await import("../../games/voidprison.js");
            const events = loadEvents();
            const cutoff = Date.now() - 30 * 86_400_000;
            const recentEvents = events.filter(e => e.timestamp >= cutoff);
            const kickedMns = new Set<number>(recentEvents.filter(e => e.action === "kick" || e.action === "auto_ban").map(e => e.memberNumber as number));
            const returnedMns = new Set<number>();
            for (const mn of kickedMns) {
                const kicked = recentEvents.find(e => e.memberNumber === mn && (e.action === "kick" || e.action === "auto_ban"));
                if (!kicked) continue;
                const returned = recentEvents.some(e => e.memberNumber === mn && e.timestamp > kicked.timestamp &&
                    (e.action === "kick" || e.action === "auto_ban" || e.action === "tie_up" || e.action === "detain"));
                if (returned) returnedMns.add(mn);
            }
            const returnRate = kickedMns.size > 0 ? Math.round((returnedMns.size / kickedMns.size) * 100) : 0;
            json(res, 200, { returnRate, returnedCount: returnedMns.size, kickedCount: kickedMns.size, windowDays: 30 });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    return false;
}
