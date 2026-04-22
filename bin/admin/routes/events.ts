import * as http from "http";
import { Session, RouteHelpers, PendingAppeal, ShiftNote } from "./types";
import {
    appendEvent,
    loadEvents,
    loadFeedback,
    dismissFeedbackEntry,
    getAllOffenses,
    loadAlerts,
} from "../../games/voidprison";

export async function handle(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    url: string,
    method: string,
    session: Session,
    helpers: RouteHelpers,
): Promise<boolean> {
    const {
        json, body, safeErrorMsg, readConfig, sendCommand, sendDiscordWebhook, discordWebhookUrl,
        sseClients, loadAppeals, saveAppeals, loadShiftNotes, saveShiftNotes,
    } = helpers;

    /* ── API: SSE live event stream ── */
    if (method === "GET" && url === "/api/events/stream") {
        res.writeHead(200, {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
            "X-Accel-Buffering": "no",
        });
        res.write(": connected\n\n");
        sseClients.add(res);
        req.on("close", () => sseClients.delete(res));
        return true;
    }

    /* ── API: export events ── */
    if (method === "GET" && url.startsWith("/api/export/events")) {
        try {
            const fmt =
                new URL(req.url!, "http://localhost").searchParams.get("format") ?? "json";
            const events = loadEvents();
            if (fmt === "csv") {
                const header =
                    "timestamp,playerName,memberNumber,action,reason,warden,wardenMemberNumber\n";
                const rows = events.map((e) =>
                    [
                        e.timestamp,
                        `"${(e.playerName ?? "").replace(/"/g, '""')}"`,
                        e.memberNumber ?? "",
                        `"${e.action}"`,
                        `"${(e.reason ?? "").replace(/"/g, '""')}"`,
                        `"${(e.warden ?? "").replace(/"/g, '""')}"`,
                        e.wardenMemberNumber ?? "",
                    ].join(","),
                );
                res.writeHead(200, {
                    "Content-Type": "text/csv",
                    "Content-Disposition": 'attachment; filename="vop_events.csv"',
                });
                res.end(header + rows.join("\n"));
            } else {
                res.writeHead(200, {
                    "Content-Type": "application/json",
                    "Content-Disposition": 'attachment; filename="vop_events.json"',
                });
                res.end(JSON.stringify(events, null, 2));
            }
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: export offenses ── */
    if (method === "GET" && url.startsWith("/api/export/offenses")) {
        try {
            const fmt =
                new URL(req.url!, "http://localhost").searchParams.get("format") ?? "json";
            const offenses = getAllOffenses() ?? {};
            if (fmt === "csv") {
                const header = "memberNumber,offenseCount\n";
                const rows = Object.entries(offenses).map(
                    ([mn, count]) => `${mn},${count}`,
                );
                res.writeHead(200, {
                    "Content-Type": "text/csv",
                    "Content-Disposition": 'attachment; filename="vop_offenses.csv"',
                });
                res.end(header + rows.join("\n"));
            } else {
                res.writeHead(200, {
                    "Content-Type": "application/json",
                    "Content-Disposition": 'attachment; filename="vop_offenses.json"',
                });
                res.end(JSON.stringify(offenses, null, 2));
            }
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: paginated event log ── */
    if (method === "GET" && url.startsWith("/api/events")) {
        try {
            const params = new URL(req.url!, "http://localhost").searchParams;
            const limit = Math.min(
                500,
                Math.max(1, parseInt(params.get("limit") ?? "50", 10)),
            );
            const before = params.get("before")
                ? parseInt(params.get("before")!, 10)
                : undefined;
            const allEvents = loadEvents();
            const filtered =
                before !== undefined
                    ? allEvents.filter((e) => e.timestamp < before)
                    : allEvents;
            const page = filtered.slice(-limit);
            const oldest = page.length > 0 ? page[0].timestamp : null;
            json(res, 200, {
                events: page,
                hasMore: filtered.length > limit,
                nextBefore: oldest,
            });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: player feedback ── */
    if (method === "GET" && url === "/api/feedback") {
        json(res, 200, { feedback: loadFeedback() });
        return true;
    }

    if (method === "POST" && /^\/api\/feedback\/([^/]+)\/dismiss$/.test(url)) {
        if (session.isViewer) {
            json(res, 403, { ok: false, error: "Read-only access" });
            return true;
        }
        const id = /^\/api\/feedback\/([^/]+)\/dismiss$/.exec(url)![1];
        const ok2 = dismissFeedbackEntry(id);
        json(res, ok2 ? 200 : 404, { ok: ok2 });
        return true;
    }

    /* ── API: test Discord webhook ── */
    if (method === "POST" && url === "/api/discord/test-webhook") {
        try {
            const cfg = await readConfig();
            const webhookUrl = cfg.discord?.webhook_url;
            if (!webhookUrl) {
                json(res, 400, { ok: false, error: "No Discord webhook URL configured." });
                return true;
            }
            const payload = {
                username: "Void Prison Bot",
                embeds: [
                    {
                        title: "🔔 Test Webhook",
                        description: "This is a test message from the Void Prison admin panel.",
                        color: 0xff6600,
                        timestamp: new Date().toISOString(),
                    },
                ],
            };
            await sendDiscordWebhook(webhookUrl, payload);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "webhook_test",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: incoming VOP webhook ── */
    if (method === "POST" && url === "/api/webhooks/incoming") {
        try {
            const cfg = await readConfig();
            const apiKey = (
                cfg.voidprison as Record<string, unknown> | undefined
            )?.bot_api_key as string | undefined;
            const reqKey = req.headers["x-bot-api-key"];
            if (!apiKey || reqKey !== apiKey) {
                json(res, 401, {
                    ok: false,
                    error: "Invalid or missing X-Bot-Api-Key header.",
                });
                return true;
            }
            const b2 = JSON.parse(await body(req)) as {
                type?: unknown;
                memberNumber?: unknown;
                name?: unknown;
                reason?: unknown;
            };
            const eventType = typeof b2.type === "string" ? b2.type : "vop_webhook";
            const mn = b2.memberNumber !== undefined ? Number(b2.memberNumber) : 0;
            const playerName = typeof b2.name === "string" ? b2.name : "";
            const reason = typeof b2.reason === "string" ? b2.reason : undefined;
            appendEvent({
                timestamp: Date.now(),
                playerName,
                memberNumber: mn,
                action: eventType as any,
                reason,
                warden: "VOP webhook",
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: appeals list ── */
    if (method === "GET" && url === "/api/appeals") {
        const appeals = loadAppeals();
        json(res, 200, { ok: true, appeals });
        return true;
    }

    /* ── API: appeal approve ── */
    if (method === "POST" && /^\/api\/appeals\/[a-f0-9]+\/approve$/.test(url)) {
        if (session.isViewer) {
            json(res, 403, { ok: false, error: "Read-only access" });
            return true;
        }
        try {
            const appealId = url.split("/")[3] ?? "";
            const appeals = loadAppeals();
            const idx = appeals.findIndex((a) => a.id === appealId);
            if (idx < 0) {
                json(res, 404, { ok: false, error: "Appeal not found" });
                return true;
            }
            const appeal = appeals[idx]!;
            appeal.status = "approved";
            appeal.resolvedBy = session.username;
            appeal.resolvedAt = Date.now();
            saveAppeals(appeals);
            sendCommand([{ type: "unrestrain_member", memberNumber: appeal.memberNumber }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: appeal.playerName,
                memberNumber: appeal.memberNumber,
                action: "release_approve",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
                reason: `Appeal approved: ${appeal.reason}`,
            });
            json(res, 200, { ok: true, appeal });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: appeal deny ── */
    if (method === "POST" && /^\/api\/appeals\/[a-f0-9]+\/deny$/.test(url)) {
        if (session.isViewer) {
            json(res, 403, { ok: false, error: "Read-only access" });
            return true;
        }
        try {
            const appealId = url.split("/")[3] ?? "";
            const appeals = loadAppeals();
            const idx = appeals.findIndex((a) => a.id === appealId);
            if (idx < 0) {
                json(res, 404, { ok: false, error: "Appeal not found" });
                return true;
            }
            const appeal = appeals[idx]!;
            appeal.status = "denied";
            appeal.resolvedBy = session.username;
            appeal.resolvedAt = Date.now();
            saveAppeals(appeals);
            sendCommand([{
                type: "whisper_player",
                memberNumber: appeal.memberNumber,
                text: `Your appeal has been reviewed and denied by ${session.username}.`,
            }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: appeal.playerName,
                memberNumber: appeal.memberNumber,
                action: "release_deny",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
                reason: `Appeal denied: ${appeal.reason}`,
            });
            json(res, 200, { ok: true, appeal });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: chat log ── */
    if (method === "GET" && url === "/api/chat-log") {
        const { readGameStatus } = helpers;
        const gs = readGameStatus();
        const chatLog = (gs as any)?.chatLog ?? [];
        json(res, 200, { chatLog });
        return true;
    }

    /* ── API: shift notes GET ── */
    if (method === "GET" && url === "/api/shift-notes") {
        const notes = loadShiftNotes();
        json(res, 200, { ok: true, notes });
        return true;
    }

    /* ── API: shift notes POST ── */
    if (method === "POST" && url === "/api/shift-notes") {
        if (session.isViewer) {
            json(res, 403, { ok: false, error: "Read-only access" });
            return true;
        }
        try {
            const b2 = JSON.parse(await body(req)) as { text?: unknown };
            const text = typeof b2.text === "string" ? b2.text.trim() : "";
            if (!text) {
                json(res, 400, { ok: false, error: "text is required" });
                return true;
            }
            const notes = loadShiftNotes();
            const { randomBytes } = await import("crypto");
            const note: ShiftNote = {
                id: randomBytes(8).toString("hex"),
                text: text.slice(0, 2000),
                warden: session.username,
                timestamp: Date.now(),
            };
            notes.push(note);
            if (notes.length > 50) notes.splice(0, notes.length - 50);
            saveShiftNotes(notes);
            json(res, 200, { ok: true, note });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: shift notes DELETE ── */
    if (method === "DELETE" && /^\/api\/shift-notes\/[a-f0-9]+$/.test(url)) {
        if (session.isViewer) {
            json(res, 403, { ok: false, error: "Read-only access" });
            return true;
        }
        try {
            const noteId = url.split("/")[3] ?? "";
            const notes = loadShiftNotes().filter((n) => n.id !== noteId);
            saveShiftNotes(notes);
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: alert history GET ── */
    if (method === "GET" && url.startsWith("/api/alerts")) {
        try {
            const params = new URL(req.url!, "http://localhost").searchParams;
            const limit = Math.min(200, Math.max(1, parseInt(params.get("limit") ?? "50", 10)));
            const alerts = loadAlerts();
            json(res, 200, { alerts: alerts.slice(-limit) });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    return false;
}
