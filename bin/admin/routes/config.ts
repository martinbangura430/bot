import * as http from "http";
import * as crypto from "crypto";
import {
    ChatFilter,
    CellZone,
    OffenseTier,
    RecurringAnnouncement,
    ScheduleWindow,
    HousekeepingConfig,
    RoomConfig,
} from "../../config";
import { RoomDefinition } from "bc-bot";
import {
    appendEvent,
    loadScheduledMessages,
    saveScheduledMessages,
} from "../../games/voidprison";
import { Session, RouteHelpers, AdminPrefsStore } from "./types";

export async function handle(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    url: string,
    method: string,
    session: Session,
    helpers: RouteHelpers,
): Promise<boolean> {
    const {
        json, body, safeErrorMsg, isSafeRegex, readConfig, saveConfig, sendCommand,
        adminPrefsDbPath, loadAdminPrefsForSession, writeAdminPrefsToDb,
        sanitizeAdminPrefs, readAdminPrefsStore, writeAdminPrefsStore,
    } = helpers;

    /* ── API: outfit config ── */
    if (method === "POST" && url === "/api/config/outfits") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                guard_outfit?: string;
                inmate_outfit?: string;
                restrain_outfit?: string;
                restrain_mode?: boolean | "none";
            };
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            if (b2.guard_outfit !== undefined)
                cfg.voidprison.guard_outfit = b2.guard_outfit || undefined;
            if (b2.inmate_outfit !== undefined)
                cfg.voidprison.inmate_outfit = b2.inmate_outfit || undefined;
            if (b2.restrain_outfit !== undefined)
                cfg.voidprison.restrain_outfit = b2.restrain_outfit || undefined;
            if (b2.restrain_mode !== undefined)
                cfg.voidprison.restrain_mode = b2.restrain_mode;
            await saveConfig(cfg);
            sendCommand([{
                type: "config_update",
                guard_outfit: b2.guard_outfit ?? "",
                inmate_outfit: b2.inmate_outfit ?? "",
                restrain_outfit: b2.restrain_outfit ?? "",
                restrain_mode: b2.restrain_mode ?? false,
            }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "outfit_save",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: keywords config ── */
    if (method === "POST" && url === "/api/config/keywords") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                approved_keywords?: string[];
            };
            const keywords = (b2.approved_keywords ?? []).map((k: string) => k.toLowerCase());
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.approved_keywords = keywords.length > 0 ? keywords : undefined;
            await saveConfig(cfg);
            sendCommand([{ type: "config_update", approved_keywords: keywords }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "keywords_save",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: announcement config ── */
    if (method === "POST" && url === "/api/config/announcement") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                join_announcement?: string;
                join_announcement_enabled?: boolean;
            };
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            if (b2.join_announcement !== undefined)
                cfg.voidprison.join_announcement = b2.join_announcement || undefined;
            if (b2.join_announcement_enabled !== undefined)
                cfg.voidprison.join_announcement_enabled = b2.join_announcement_enabled;
            await saveConfig(cfg);
            sendCommand([{
                type: "config_update",
                join_announcement: b2.join_announcement ?? "",
                join_announcement_enabled: b2.join_announcement_enabled,
            }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "announcement_save",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: config update ── */
    if (method === "POST" && url === "/api/config") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                kick_minutes?: number;
                warn_minutes?: number;
                join_delay_seconds?: number;
                auto_ban_offenses?: number;
                restrain_minutes?: number;
                trust_multiplier?: number;
                warden_duty_announcements?: boolean;
                warden_on_duty_message?: string;
                warden_off_duty_message?: string;
            };
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            if (b2.kick_minutes !== undefined)
                cfg.voidprison.kick_minutes = Number(b2.kick_minutes);
            if (b2.warn_minutes !== undefined)
                cfg.voidprison.warn_minutes = Number(b2.warn_minutes);
            if (b2.join_delay_seconds !== undefined)
                cfg.voidprison.join_delay_seconds = Number(b2.join_delay_seconds);
            if (b2.auto_ban_offenses !== undefined && Number(b2.auto_ban_offenses) >= 1)
                cfg.voidprison.auto_ban_offenses = Number(b2.auto_ban_offenses);
            if (b2.restrain_minutes !== undefined)
                cfg.voidprison.restrain_minutes = Number(b2.restrain_minutes);
            if (b2.trust_multiplier !== undefined) {
                const tm = Number(b2.trust_multiplier);
                if (tm > 0 && tm <= 10) cfg.voidprison.trust_multiplier = tm;
            }
            if (b2.warden_duty_announcements !== undefined)
                cfg.voidprison.warden_duty_announcements = b2.warden_duty_announcements;
            if (b2.warden_on_duty_message !== undefined)
                cfg.voidprison.warden_on_duty_message = b2.warden_on_duty_message || undefined;
            if (b2.warden_off_duty_message !== undefined)
                cfg.voidprison.warden_off_duty_message = b2.warden_off_duty_message || undefined;
            await saveConfig(cfg);
            sendCommand([{
                type: "config_update",
                kick_minutes: b2.kick_minutes,
                warn_minutes: b2.warn_minutes,
                join_delay_seconds: b2.join_delay_seconds,
                auto_ban_offenses: b2.auto_ban_offenses,
                restrain_minutes: b2.restrain_minutes,
                trust_multiplier: b2.trust_multiplier,
                warden_duty_announcements: b2.warden_duty_announcements,
                warden_on_duty_message: b2.warden_on_duty_message,
                warden_off_duty_message: b2.warden_off_duty_message,
            }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "settings_save",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
                reason:
                    [
                        b2.kick_minutes !== undefined ? `kick=${b2.kick_minutes}m` : null,
                        b2.warn_minutes !== undefined ? `warn=${b2.warn_minutes}m` : null,
                        b2.join_delay_seconds !== undefined ? `join_delay=${b2.join_delay_seconds}s` : null,
                        b2.auto_ban_offenses !== undefined ? `auto_ban=${b2.auto_ban_offenses}` : null,
                        b2.restrain_minutes !== undefined ? `restrain=${b2.restrain_minutes}m` : null,
                        b2.trust_multiplier !== undefined ? `trust_mul=${b2.trust_multiplier}` : null,
                    ]
                        .filter(Boolean)
                        .join(", ") || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: map code config ── */
    if (method === "POST" && url === "/api/config/mapcode") {
        try {
            const b2 = JSON.parse(await body(req)) as { map_code?: unknown };
            const code =
                typeof b2.map_code === "string"
                    ? b2.map_code.trim().split("@")[0].trim()
                    : "";
            if (!code) {
                json(res, 400, { ok: false, error: "map_code is required" });
                return true;
            }
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.map_code = code;
            await saveConfig(cfg);
            sendCommand([{ type: "config_update", map_code: code }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "map_code_save",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: feature toggles ── */
    if (method === "POST" && url === "/api/config/features") {
        if (session.isViewer) {
            json(res, 403, { ok: false, error: "Read-only access" });
            return true;
        }
        try {
            const b2 = JSON.parse(await body(req)) as Record<string, unknown>;
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            const vp = cfg.voidprison;
            const boolFields = [
                "cell_capacity_enabled", "warden_dm_relay_enabled", "inmate_profile_enabled",
                "release_poll_enabled", "heatmap_enabled", "identity_lookup_enabled", "chat_monitor_enabled",
            ] as const;
            for (const k of boolFields) {
                if (typeof b2[k] === "boolean") (vp as any)[k] = b2[k];
            }
            if (typeof b2.quiet_hours === "object" && b2.quiet_hours !== null) {
                (vp as any).quiet_hours = b2.quiet_hours;
            }
            if (typeof b2.identity_lookup_url === "string")
                vp.identity_lookup_url = b2.identity_lookup_url || undefined;
            if (typeof b2.release_poll_min_wardens === "number")
                vp.release_poll_min_wardens = b2.release_poll_min_wardens as number;
            if (typeof b2.release_poll_duration_minutes === "number")
                vp.release_poll_duration_minutes = b2.release_poll_duration_minutes as number;
            if (typeof b2.parole_threshold_minutes === "number") {
                const v = b2.parole_threshold_minutes as number;
                vp.parole_threshold_minutes = v >= 0 ? v : undefined;
            }
            if (typeof b2.good_time_reward_minutes === "number") {
                const v = b2.good_time_reward_minutes as number;
                vp.good_time_reward_minutes = v >= 0 ? v : undefined;
            }
            if (typeof b2.good_time_reward_hours === "number" && (b2.good_time_reward_hours as number) > 0) {
                vp.good_time_reward_hours = b2.good_time_reward_hours as number;
            }
            await saveConfig(cfg);
            sendCommand([{ type: "config_update", ...b2 }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "features_save",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: room config ── */
    if (method === "POST" && url === "/api/config/room") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                room_name?: string;
                room_description?: string;
                room_private?: boolean;
                room_locked?: boolean;
            };
            const cfg = await readConfig();
            cfg.room ??= {} as typeof cfg.room;
            if (b2.room_name !== undefined) cfg.room.Name = b2.room_name;
            if (b2.room_description !== undefined) cfg.room.Description = b2.room_description;
            if (b2.room_private !== undefined) cfg.room.Private = b2.room_private;
            if (b2.room_locked !== undefined) cfg.room.Locked = b2.room_locked;
            await saveConfig(cfg);
            sendCommand([{
                type: "room_settings_update",
                room_name: b2.room_name,
                room_description: b2.room_description,
                room_private: b2.room_private,
                room_locked: b2.room_locked,
            }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "settings_save",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: recurring announcements config ── */
    if (method === "POST" && url === "/api/config/announcements") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                announcements?: RecurringAnnouncement[];
            };
            const announcements = Array.isArray(b2.announcements) ? b2.announcements : [];
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.announcements = announcements;
            await saveConfig(cfg);
            sendCommand([{ type: "announcements_update", announcements }]);
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: chat filters config ── */
    if (method === "POST" && url === "/api/config/chat_filters") {
        try {
            const b2 = JSON.parse(await body(req)) as { chat_filters?: ChatFilter[] };
            const filters = Array.isArray(b2.chat_filters) ? b2.chat_filters : [];
            // lgtm[js/regex-injection] - admin-provided patterns, validated before persistence
            for (const f of filters) {
                try {
                    new RegExp(f.pattern, "i");
                } catch {
                    json(res, 400, {
                        ok: false,
                        error: "Invalid regex pattern (index " + filters.indexOf(f) + ").",
                    });
                    return true;
                }
                if (!isSafeRegex(f.pattern)) {
                    json(res, 400, {
                        ok: false,
                        error: "Potentially dangerous regex pattern (too slow) at index " + filters.indexOf(f) + ".",
                    });
                    return true;
                }
            }
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.chat_filters = filters;
            await saveConfig(cfg);
            sendCommand([{ type: "chat_filters_update", chat_filters: filters }]);
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: offense tiers config ── */
    if (method === "POST" && url === "/api/config/offense_tiers") {
        try {
            const b2 = JSON.parse(await body(req)) as { offense_tiers?: OffenseTier[] };
            const tiers = Array.isArray(b2.offense_tiers) ? b2.offense_tiers : [];
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.offense_tiers = tiers.length > 0 ? tiers : undefined;
            await saveConfig(cfg);
            sendCommand([{ type: "config_update", offense_tiers: tiers }]);
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: cell zones config ── */
    if (method === "POST" && url === "/api/config/cell_zones") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                cell_zones?: CellZone[];
                cell_join_relocate_seconds?: number;
                cell_door_lock_enabled?: boolean;
                cell_return_minutes?: number;
            };
            const zones: CellZone[] = Array.isArray(b2.cell_zones)
                ? b2.cell_zones.filter(
                      (z) =>
                          z &&
                          typeof z.id === "string" &&
                          z.id.trim() !== "" &&
                          typeof z.x === "number" &&
                          typeof z.y === "number",
                  )
                : [];
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.cell_zones = zones.length > 0 ? zones : undefined;
            if (b2.cell_join_relocate_seconds !== undefined) {
                const secs = Number(b2.cell_join_relocate_seconds);
                cfg.voidprison.cell_join_relocate_seconds = isNaN(secs) || secs < 0 ? 0 : secs;
            }
            if (typeof b2.cell_door_lock_enabled === "boolean") {
                cfg.voidprison.cell_door_lock_enabled = b2.cell_door_lock_enabled;
            }
            if (b2.cell_return_minutes !== undefined) {
                const mins = Number(b2.cell_return_minutes);
                cfg.voidprison.cell_return_minutes = isNaN(mins) || mins < 0 ? 0 : mins;
            }
            await saveConfig(cfg);
            sendCommand([{
                type: "cell_zones_update",
                cell_zones: zones,
                cell_join_relocate_seconds: cfg.voidprison.cell_join_relocate_seconds ?? 10,
                cell_door_lock_enabled: cfg.voidprison.cell_door_lock_enabled ?? false,
                cell_return_minutes: cfg.voidprison.cell_return_minutes ?? 2,
            }]);
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: cell assignment ── */
    if (method === "POST" && url === "/api/config/cell_assign") {
        if (session.isViewer) {
            json(res, 403, { ok: false, error: "Read-only access" });
            return true;
        }
        try {
            const { loadCellAssignments, saveCellAssignments } = await import("../../games/voidprison.js");
            const b2 = JSON.parse(await body(req)) as {
                cellId: string;
                memberNumber: number | null;
            };
            if (!b2.cellId || typeof b2.cellId !== "string") {
                json(res, 400, { ok: false, error: "cellId required" });
                return true;
            }
            const assignments = loadCellAssignments();
            if (b2.memberNumber && Number(b2.memberNumber) > 0) {
                assignments.set(Number(b2.memberNumber), b2.cellId);
            } else {
                for (const [mn, cId] of assignments) {
                    if (cId === b2.cellId) assignments.delete(mn);
                }
            }
            saveCellAssignments(assignments);
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.cell_assignments = Object.fromEntries(assignments) as Record<string, string>;
            await saveConfig(cfg);
            sendCommand([{
                type: "cell_assignments_update",
                cell_assignments: Object.fromEntries(assignments),
            }]);
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: configurable messages ── */
    if (method === "POST" && url === "/api/config/messages") {
        if (session.isViewer) {
            json(res, 403, { ok: false, error: "Read-only access" });
            return true;
        }
        try {
            const b2 = JSON.parse(await body(req)) as {
                cell_return_message?: string;
                cell_violation_warn_message?: string;
                cell_rejoin_message?: string;
                cell_assigned_message?: string;
            };
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            if (typeof b2.cell_return_message === "string")
                cfg.voidprison.cell_return_message = b2.cell_return_message || undefined;
            if (typeof b2.cell_violation_warn_message === "string")
                cfg.voidprison.cell_violation_warn_message = b2.cell_violation_warn_message || undefined;
            if (typeof b2.cell_rejoin_message === "string")
                cfg.voidprison.cell_rejoin_message = b2.cell_rejoin_message || undefined;
            if (typeof b2.cell_assigned_message === "string")
                cfg.voidprison.cell_assigned_message = b2.cell_assigned_message || undefined;
            await saveConfig(cfg);
            sendCommand([{ type: "config_update", ...b2 }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "settings_save",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
                reason: "messages_save",
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: schedule config ── */
    if (method === "POST" && url === "/api/config/schedule") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                enabled?: boolean;
                timezone?: string;
                windows?: ScheduleWindow[];
            };
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.schedule = {
                enabled: b2.enabled ?? false,
                timezone: b2.timezone ?? "UTC",
                windows: Array.isArray(b2.windows) ? b2.windows : [],
            };
            await saveConfig(cfg);
            sendCommand([{ type: "schedule_update", schedule: cfg.voidprison.schedule }]);
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: housekeeping config ── */
    if (method === "POST" && url === "/api/config/housekeeping") {
        try {
            const b2 = JSON.parse(await body(req)) as HousekeepingConfig;
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.housekeeping = {
                clear_offenses_after_days: Number(b2.clear_offenses_after_days) || undefined,
                archive_events_after_days: Number(b2.archive_events_after_days) || undefined,
                max_ban_age_days: Number(b2.max_ban_age_days) || undefined,
            };
            await saveConfig(cfg);
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: config export ── */
    if (method === "GET" && url === "/api/config/export") {
        try {
            const cfg = await readConfig();
            const vp = cfg.voidprison ?? {};
            res.writeHead(200, {
                "Content-Type": "application/json",
                "Content-Disposition": 'attachment; filename="vop_config_export.json"',
            });
            res.end(JSON.stringify(vp, null, 2));
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: config import ── */
    if (method === "POST" && url === "/api/config/import") {
        try {
            const b2 = JSON.parse(await body(req));
            if (typeof b2 !== "object" || b2 === null || Array.isArray(b2)) {
                json(res, 400, {
                    ok: false,
                    error: "Expected a JSON object with VoidPrisonConfig fields.",
                });
                return true;
            }
            const cfg = await readConfig();
            const safePreserve = {
                admin_port: cfg.voidprison?.admin_port,
                admin_password: cfg.voidprison?.admin_password,
                vop_db_path: cfg.voidprison?.vop_db_path,
                stats_db_path: cfg.voidprison?.stats_db_path,
            };
            cfg.voidprison = { ...b2, ...safePreserve };
            await saveConfig(cfg);
            sendCommand([{ type: "config_update", ...b2 }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "settings_save",
                reason: "Config imported via admin panel",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: config diff preview ── */
    if (method === "POST" && url === "/api/config/diff") {
        try {
            const b2 = JSON.parse(await body(req));
            if (typeof b2 !== "object" || b2 === null || Array.isArray(b2)) {
                json(res, 400, { ok: false, error: "Expected a JSON object." });
                return true;
            }
            const cfg = await readConfig();
            const current = cfg.voidprison ?? {};
            const incoming = b2 as Record<string, unknown>;
            const allKeys = new Set([...Object.keys(current), ...Object.keys(incoming)]);
            const diff: Array<{
                key: string;
                status: "added" | "removed" | "changed" | "unchanged";
                from?: unknown;
                to?: unknown;
            }> = [];
            for (const key of [...allKeys].sort()) {
                const hasOld = Object.prototype.hasOwnProperty.call(current, key);
                const hasNew = Object.prototype.hasOwnProperty.call(incoming, key);
                if (!hasOld && hasNew) {
                    diff.push({ key, status: "added", to: incoming[key] });
                } else if (hasOld && !hasNew) {
                    diff.push({ key, status: "removed", from: (current as Record<string, unknown>)[key] });
                } else {
                    const oldStr = JSON.stringify((current as Record<string, unknown>)[key]);
                    const newStr = JSON.stringify(incoming[key]);
                    if (oldStr !== newStr) {
                        diff.push({
                            key,
                            status: "changed",
                            from: (current as Record<string, unknown>)[key],
                            to: incoming[key],
                        });
                    }
                }
            }
            json(res, 200, { diff });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: scheduled messages GET ── */
    if (method === "GET" && url === "/api/config/scheduled-messages") {
        json(res, 200, { scheduledMessages: loadScheduledMessages() });
        return true;
    }

    /* ── API: scheduled messages POST (create) ── */
    if (method === "POST" && url === "/api/config/scheduled-messages") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                text?: unknown;
                send_at?: unknown;
            };
            const text = typeof b2.text === "string" ? b2.text.trim() : "";
            const send_at = typeof b2.send_at === "number" ? b2.send_at : NaN;
            if (!text) {
                json(res, 400, { ok: false, error: "text is required" });
                return true;
            }
            if (isNaN(send_at) || send_at <= Date.now()) {
                json(res, 400, {
                    ok: false,
                    error: "send_at must be a future Unix timestamp (ms)",
                });
                return true;
            }
            const msgs = loadScheduledMessages();
            const id = crypto.randomBytes(8).toString("hex");
            msgs.push({ id, text, send_at, sent: false });
            saveScheduledMessages(msgs);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "scheduled_message_create",
                reason: text.slice(0, 200),
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true, id });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: scheduled messages DELETE ── */
    {
        const smDeleteMatch =
            /^\/api\/config\/scheduled-messages\/([a-f0-9]+)$/.exec(url);
        if (method === "DELETE" && smDeleteMatch) {
            const id = smDeleteMatch[1];
            const msgs = loadScheduledMessages().filter((m) => m.id !== id);
            saveScheduledMessages(msgs);
            json(res, 200, { ok: true });
            return true;
        }
    }

    /* ── API: rotate API key ── */
    if (method === "POST" && url === "/api/config/rotate-api-key") {
        try {
            const newKey = crypto.randomBytes(32).toString("hex");
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            cfg.voidprison.vop_api_key = newKey;
            await saveConfig(cfg);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "api_key_rotated",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true, api_key: newKey });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: bot_api_key rotation ── */
    if (method === "POST" && url === "/api/config/rotate-bot-api-key") {
        try {
            const newKey = crypto.randomBytes(32).toString("hex");
            const cfg = await readConfig();
            cfg.voidprison ??= {};
            (cfg.voidprison as Record<string, unknown>).bot_api_key = newKey;
            await saveConfig(cfg);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "bot_api_key_rotated",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true, bot_api_key: newKey });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: admin preferences GET ── */
    if (method === "GET" && url === "/api/prefs") {
        try {
            json(res, 200, {
                prefs: await loadAdminPrefsForSession(adminPrefsDbPath, session),
            });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: rooms list (GET /api/config/rooms) ── */
    if (method === "GET" && url === "/api/config/rooms") {
        try {
            const cfg = await readConfig();
            const rooms = (cfg.rooms ?? []).map((rc) => ({
                id: rc.id,
                env: rc.env,
                game: rc.game,
                roomName: rc.room?.Name ?? "",
                roomDescription: rc.room?.Description ?? "",
                user: rc.user,
                // Never send password to the client
                hasPassword: !!(rc.password),
                invisible: rc.invisible ?? false,
                roomPrivate: rc.room?.Private ?? false,
                roomLocked: rc.room?.Locked ?? false,
                dataDir: rc.voidprison?.data_dir ?? `./data/${rc.id}`,
                mongoUri: rc.mongo_uri ?? "",
                mongoDb: rc.mongo_db ?? "",
                mapCode: rc.map_code ?? "",
            }));
            json(res, 200, { ok: true, rooms });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: add room (POST /api/config/rooms) ── */
    if (method === "POST" && url === "/api/config/rooms") {
        if (session.isViewer) {
            json(res, 403, { ok: false, error: "Read-only access" });
            return true;
        }
        try {
            const b = JSON.parse(await body(req)) as {
                id?: string;
                env?: string;
                game?: string;
                user?: string;
                password?: string;
                roomName?: string;
                roomDescription?: string;
                invisible?: boolean;
                roomPrivate?: boolean;
                roomLocked?: boolean;
                dataDir?: string;
                mongoUri?: string;
                mongoDb?: string;
                mapCode?: string;
            };
            if (!b.id || !/^[a-z0-9_-]{1,64}$/.test(b.id)) {
                json(res, 400, { ok: false, error: "user is required" });
                return true;
            }
            if (!b.password) {
                json(res, 400, { ok: false, error: "password is required" });
                return true;
            }
            if (!["live", "test"].includes(b.env ?? "")) {
                json(res, 400, { ok: false, error: "env must be 'live' or 'test'" });
                return true;
            }
            const cfg = await readConfig();
            cfg.rooms ??= [];
            if (cfg.rooms.some((r) => r.id === b.id)) {
                json(res, 409, { ok: false, error: `Room id '${b.id}' already exists` });
                return true;
            }
            const newRoom: RoomConfig = {
                id: b.id,
                env: (b.env as "live" | "test"),
                game: b.game ?? "voidprison",
                user: b.user,
                password: b.password,
                room: {
                    Name: b.roomName ?? b.id,
                    Description: b.roomDescription ?? "",
                    Background: "Prison",
                    Limit: 10,
                    Admin: [],
                    Ban: [],
                    Game: "",
                    Language: "EN",
                    Space: "X",
                    BlockCategory: [],
                    Private: b.roomPrivate ?? false,
                    Locked: b.roomLocked ?? false,
                } as unknown as RoomDefinition,
                invisible: b.invisible ?? false,
                voidprison: b.dataDir ? { data_dir: b.dataDir } : undefined,
                mongo_uri: b.mongoUri || undefined,
                mongo_db: b.mongoDb || undefined,
                map_code: b.mapCode ? b.mapCode.trim().split("@")[0].trim() || undefined : undefined,
            };
            cfg.rooms.push(newRoom);
            await saveConfig(cfg);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "room_added",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
                reason: `id=${b.id}`,
            });
            json(res, 200, { ok: true, id: b.id });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: update room (PUT /api/config/rooms/:id) ── */
    if (method === "PUT" && /^\/api\/config\/rooms\/[^/?]+/.test(url)) {
        if (session.isViewer) {
            json(res, 403, { ok: false, error: "Read-only access" });
            return true;
        }
        try {
            const roomId = url.replace(/\?.*$/, "").split("/").pop()!;
            const b = JSON.parse(await body(req)) as {
                env?: string;
                game?: string;
                user?: string;
                password?: string;
                roomName?: string;
                roomDescription?: string;
                invisible?: boolean;
                roomPrivate?: boolean;
                roomLocked?: boolean;
                dataDir?: string;
                mongoUri?: string;
                mongoDb?: string;
                mapCode?: string;
            };
            const cfg = await readConfig();
            const idx = (cfg.rooms ?? []).findIndex((r) => r.id === roomId);
            if (idx < 0) {
                json(res, 404, { ok: false, error: `Room '${roomId}' not found` });
                return true;
            }
            const existing = cfg.rooms![idx];
            if (b.env !== undefined) {
                if (!["live", "test"].includes(b.env)) {
                    json(res, 400, { ok: false, error: "env must be 'live' or 'test'" });
                    return true;
                }
                existing.env = b.env as "live" | "test";
            }
            if (b.game !== undefined) existing.game = b.game;
            if (b.user !== undefined) existing.user = b.user;
            if (b.password !== undefined && b.password !== "") existing.password = b.password;
            if (b.roomName !== undefined) {
                existing.room ??= { Name: b.roomName, Description: "", Background: "Prison", Limit: 10, Admin: [], Ban: [], Game: "", Language: "EN", Space: "X", BlockCategory: [], Private: false } as unknown as RoomDefinition;
                existing.room.Name = b.roomName;
            }
            if (b.roomDescription !== undefined) {
                existing.room ??= { Name: existing.id, Description: "", Background: "Prison", Limit: 10, Admin: [], Ban: [], Game: "", Language: "EN", Space: "X", BlockCategory: [], Private: false } as unknown as RoomDefinition;
                existing.room.Description = b.roomDescription;
            }
            if (b.invisible !== undefined) existing.invisible = b.invisible;
            if (b.roomPrivate !== undefined) {
                existing.room ??= { Name: existing.id, Description: "", Background: "Prison", Limit: 10, Admin: [], Ban: [], Game: "", Language: "EN", Space: "X", BlockCategory: [], Private: false } as unknown as RoomDefinition;
                existing.room.Private = b.roomPrivate;
            }
            if (b.roomLocked !== undefined) {
                existing.room ??= { Name: existing.id, Description: "", Background: "Prison", Limit: 10, Admin: [], Ban: [], Game: "", Language: "EN", Space: "X", BlockCategory: [], Private: false } as unknown as RoomDefinition;
                (existing.room as unknown as Record<string, unknown>).Locked = b.roomLocked;
            }
            if (b.dataDir !== undefined) {
                existing.voidprison ??= {};
                existing.voidprison.data_dir = b.dataDir || undefined;
            }
            if (b.mongoUri !== undefined) existing.mongo_uri = b.mongoUri || undefined;
            if (b.mongoDb !== undefined) existing.mongo_db = b.mongoDb || undefined;
            if (b.mapCode !== undefined) {
                const code = b.mapCode.trim().split("@")[0].trim();
                existing.map_code = code || undefined;
            }
            await saveConfig(cfg);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "room_updated",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
                reason: `id=${roomId}`,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: delete room (DELETE /api/config/rooms/:id) ── */
    if (method === "DELETE" && /^\/api\/config\/rooms\/[^/?]+/.test(url)) {
        if (session.isViewer) {
            json(res, 403, { ok: false, error: "Read-only access" });
            return true;
        }
        try {
            const roomId = url.replace(/\?.*$/, "").split("/").pop()!;
            const cfg = await readConfig();
            const before = (cfg.rooms ?? []).length;
            cfg.rooms = (cfg.rooms ?? []).filter((r) => r.id !== roomId);
            if (cfg.rooms.length === before) {
                json(res, 404, { ok: false, error: `Room '${roomId}' not found` });
                return true;
            }
            await saveConfig(cfg);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "room_deleted",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
                reason: `id=${roomId}`,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: admin preferences POST ── */
    if (method === "POST" && url === "/api/prefs") {
        try {
            const b2 = JSON.parse(await body(req)) as Record<string, unknown>;
            const allowed = sanitizeAdminPrefs(b2);
            const merged = sanitizeAdminPrefs({
                ...(await loadAdminPrefsForSession(adminPrefsDbPath, session)),
                ...allowed,
            });
            if (adminPrefsDbPath) {
                await writeAdminPrefsToDb(adminPrefsDbPath, session, merged);
            } else {
                const currentStore = readAdminPrefsStore();
                const nextStore: AdminPrefsStore = {
                    ...currentStore,
                    wardens: {
                        ...currentStore.wardens,
                        [String(session.wardenId)]: merged,
                    },
                };
                writeAdminPrefsStore(nextStore);
            }
            json(res, 200, { ok: true, prefs: merged });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    return false;
}
