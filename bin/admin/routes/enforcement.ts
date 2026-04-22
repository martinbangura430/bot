import * as http from "http";
import { Session, RouteHelpers } from "./types";
import {
    appendEvent,
    loadReleaseQueue,
    respondToReleaseRequest,
} from "../../games/voidprison";

export async function handle(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    url: string,
    method: string,
    session: Session,
    helpers: RouteHelpers,
): Promise<boolean> {
    const { json, body, safeErrorMsg, sendCommand } = helpers;

    /* ── API: clear offences ── */
    if (method === "POST" && url === "/api/offenses/clear") {
        try {
            const b2 = JSON.parse(await body(req)) as { memberNumber?: unknown };
            const mn =
                b2.memberNumber !== undefined &&
                b2.memberNumber !== null &&
                b2.memberNumber !== ""
                    ? Number(b2.memberNumber)
                    : undefined;
            if (mn !== undefined && (isNaN(mn) || mn <= 0))
                throw new Error("Invalid memberNumber");
            sendCommand([
                {
                    type: "offenses_clear",
                    ...(mn !== undefined ? { memberNumber: mn } : {}),
                },
            ]);
            appendEvent({
                timestamp: Date.now(),
                playerName: mn ? String(mn) : "",
                memberNumber: mn ?? 0,
                action: "offenses_clear",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
                reason: mn ? `Cleared offences for #${mn}` : "Cleared all offences",
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: lockdown toggle ── */
    if (method === "POST" && url === "/api/lockdown") {
        try {
            const b2 = JSON.parse(await body(req)) as { active?: unknown };
            const activate = b2.active === true;
            sendCommand([{ type: "lockdown", active: activate }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: activate ? "lockdown_on" : "lockdown_off",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: release queue GET ── */
    if (method === "GET" && url === "/api/release-queue") {
        json(res, 200, { queue: loadReleaseQueue() });
        return true;
    }

    /* ── API: release queue respond ── */
    if (method === "POST" && url === "/api/release-queue/respond") {
        try {
            const b2 = JSON.parse(await body(req)) as {
                memberNumber?: unknown;
                action?: unknown;
            };
            const mn = Number(b2.memberNumber);
            const action = b2.action === "deny" ? "deny" : "approve";
            if (!mn || mn < 1) {
                json(res, 400, { ok: false, error: "Invalid memberNumber" });
                return true;
            }
            const ok2 = respondToReleaseRequest(
                mn,
                action === "approve" ? "approved" : "denied",
                session.username,
            );
            if (!ok2) {
                json(res, 404, {
                    ok: false,
                    error: "No pending request for this member.",
                });
                return true;
            }
            if (action === "approve") {
                sendCommand([{ type: "unrestrain_member", memberNumber: mn }]);
            }
            appendEvent({
                timestamp: Date.now(),
                playerName: String(mn),
                memberNumber: mn,
                action: action === "approve" ? "release_approve" : "release_deny",
                warden: session.username,
                wardenMemberNumber: session.wardenId || undefined,
            });
            json(res, 200, { ok: true });
        } catch (e: any) {
            json(res, 500, { ok: false, error: safeErrorMsg(e) });
        }
        return true;
    }

    /* ── API: broadcast message to room chat ── */
    if (method === "POST" && url === "/api/bot/broadcast") {
        try {
            const b2 = JSON.parse(await body(req)) as { text?: unknown };
            const text = typeof b2.text === "string" ? b2.text.trim() : "";
            if (!text) {
                json(res, 400, { ok: false, error: "text is required" });
                return true;
            }
            if (text.length > 1000) {
                json(res, 400, { ok: false, error: "text too long (max 1000 chars)" });
                return true;
            }
            sendCommand([{ type: "broadcast", text }]);
            appendEvent({
                timestamp: Date.now(),
                playerName: "",
                memberNumber: 0,
                action: "broadcast",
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

    return false;
}
