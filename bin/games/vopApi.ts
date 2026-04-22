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

/** Summary fields returned in the `inmates` list endpoint. */
export interface VopInmateSummary {
    id: number;
    barcode: string;
    name: string;
    status: string;
    threat_level: string;
    bc_id: string;
    cell_block: string;
    tags: string[];
    escaped_at: string | null;
    bounty_value: number;
}

/** A single note attached to an inmate record. */
export interface VopNote {
    id: number;
    note: string;
    created_at: string;
}

/** A full VOP inmate record returned by the `inmate` or `inmate_by_bc_id` endpoints. */
export interface VopInmate {
    id: number;
    barcode: string;
    name: string;
    status: string;
    threat_level: string;
    bc_id: string;
    cell_block: string;
    tags: string[];
    escaped_at: string | null;
    bounty_value: number;
    info: string;
    sentence: string;
    release_date: string | null;
    parole_status: string;
    parole_eligible_date: string | null;
    solitary_started_at: string | null;
    recaptured_at: string | null;
    recaptured_by: string | null;
    recapture_notes: string | null;
    prior_incarcerations: number;
    bot_offense_count: number;
    last_bot_action: string | null;
    bot_intake: number;
    created_at: string;
    updated_at: string;
    /** Only present on the `inmate` (by id) endpoint. */
    notes?: VopNote[];
}

/** Paginated result from the `inmates` list endpoint. */
export interface VopListResult {
    data: VopInmateSummary[];
    page: number;
    per_page: number;
    total: number;
}

/** Stats summary returned by the `stats` endpoint. */
export interface VopStats {
    total_inmates: number;
    by_status: Record<string, number>;
    recent_activity_24h: number;
}

/** Health snapshot returned by the `health` endpoint. */
export interface VopHealth {
    status: "ok" | "degraded";
    db: "ok" | "error";
    timestamp: string;
    write_api: "enabled" | "disabled";
    cron_protected: boolean;
}

/** Result returned when creating or updating an inmate via the bot API. */
export interface VopIntakeResult {
    inmate_id: number;
    barcode: string;
    created: boolean;
}

export type BotEnforcementAction =
    | "kick"
    | "detain"
    | "auto_ban"
    | "manual_warn"
    | "ban_add"
    | "wall_phase_kick"
    | "wall_phase_warn";

export type InmateStatus =
    | "incarcerated"
    | "escaped"
    | "released"
    | "processing"
    | "recaptured";

/**
 * HTTP client for the VOP PHP API.
 *
 * All methods are fire-and-forget safe: they catch all errors internally and
 * return null / false on failure so a VOP outage never blocks bot enforcement.
 */
export class VopApiClient {
    constructor(
        private readonly baseUrl: string,
        private readonly apiKey: string,
    ) {}

    /**
     * Fetch a paginated list of inmates, optionally filtered by status or a
     * search query. Mirrors the GET `inmates` action.
     */
    async listInmates(params?: {
        status?: InmateStatus;
        q?: string;
        page?: number;
    }): Promise<VopListResult | null> {
        try {
            const qs = new URLSearchParams({ action: "inmates" });
            if (params?.status) qs.set("status", params.status);
            if (params?.q) qs.set("q", params.q);
            if (params?.page !== undefined) qs.set("page", String(params.page));
            const res = await fetch(`${this.baseUrl}/api.php?${qs.toString()}`, {
                signal: AbortSignal.timeout(8000),
            });
            if (!res.ok) {
                console.warn(`[VopAPI] listInmates HTTP ${res.status}`);
                return null;
            }
            return (await res.json()) as VopListResult;
        } catch (e) {
            console.warn("[VopAPI] listInmates error:", e);
            return null;
        }
    }

    /**
     * Fetch the full detail record for a single inmate by numeric ID (including
     * attached notes). Mirrors the GET `inmate` action.
     */
    async getInmate(id: number): Promise<VopInmate | null> {
        try {
            const res = await fetch(
                `${this.baseUrl}/api.php?action=inmate&id=${encodeURIComponent(String(id))}`,
                { signal: AbortSignal.timeout(8000) },
            );
            if (res.status === 404) return null;
            if (!res.ok) {
                console.warn(`[VopAPI] getInmate HTTP ${res.status}`);
                return null;
            }
            return (await res.json()) as VopInmate;
        } catch (e) {
            console.warn("[VopAPI] getInmate error:", e);
            return null;
        }
    }

    /** Fetch inmate counts and recent-activity stats. Mirrors GET `stats`. */
    async getStats(): Promise<VopStats | null> {
        try {
            const res = await fetch(`${this.baseUrl}/api.php?action=stats`, {
                signal: AbortSignal.timeout(8000),
            });
            if (!res.ok) {
                console.warn(`[VopAPI] getStats HTTP ${res.status}`);
                return null;
            }
            return (await res.json()) as VopStats;
        } catch (e) {
            console.warn("[VopAPI] getStats error:", e);
            return null;
        }
    }

    /** Fetch the service health snapshot. Mirrors GET `health`. */
    async getHealth(): Promise<VopHealth | null> {
        try {
            const res = await fetch(`${this.baseUrl}/api.php?action=health`, {
                signal: AbortSignal.timeout(8000),
            });
            if (!res.ok) {
                console.warn(`[VopAPI] getHealth HTTP ${res.status}`);
                return null;
            }
            return (await res.json()) as VopHealth;
        } catch (e) {
            console.warn("[VopAPI] getHealth error:", e);
            return null;
        }
    }

    /**
     * Update an inmate's status in VOP. Requires the write API key.
     * Returns true on success, false if not found or on error.
     */
    async updateStatus(id: number, status: InmateStatus): Promise<boolean> {
        try {
            const result = await this._post<{ success: boolean }>({
                action: "update_status",
                key: this.apiKey,
                id: String(id),
                status,
            });
            return result?.success === true;
        } catch (e) {
            console.warn("[VopAPI] updateStatus error:", e);
            return false;
        }
    }

    /**
     * Append a note to an inmate record. Requires the write API key.
     * Returns the new note's ID on success, or null on failure.
     */
    async addNote(inmateId: number, note: string): Promise<number | null> {
        try {
            const result = await this._post<{ success: boolean; note_id: number }>({
                action: "add_note",
                key: this.apiKey,
                inmate_id: String(inmateId),
                note,
            });
            return result?.success ? result.note_id : null;
        } catch (e) {
            console.warn("[VopAPI] addNote error:", e);
            return null;
        }
    }

    /**
     * Log a bot enforcement event against a player. Creates an inmate record
     * in VOP if one does not yet exist for that BC member number.
     */
    async logEnforcementEvent(params: {
        bcId: number;
        playerName: string;
        action: BotEnforcementAction;
        offenseNumber?: number;
        wardenName?: string | null;
    }): Promise<VopIntakeResult | null> {
        try {
            const body: Record<string, string> = {
                action: "bot_log_event",
                key: this.apiKey,
                bc_id: String(params.bcId),
                player_name: params.playerName,
                bot_action: params.action,
            };
            if (params.offenseNumber !== undefined) {
                body.offense_number = String(params.offenseNumber);
            }
            if (params.wardenName) {
                body.warden_name = params.wardenName;
            }
            return await this._post<VopIntakeResult>(body);
        } catch (e) {
            console.warn("[VopAPI] logEnforcementEvent error:", e);
            return null;
        }
    }

    /** Look up an inmate record by BC member number. Returns null if not found. */
    async lookupInmate(bcId: number): Promise<VopInmate | null> {
        try {
            const url = `${this.baseUrl}/api.php?action=inmate_by_bc_id&bc_id=${encodeURIComponent(String(bcId))}`;
            const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
            if (res.status === 404) return null;
            if (!res.ok) {
                console.warn(`[VopAPI] lookupInmate HTTP ${res.status}`);
                return null;
            }
            return (await res.json()) as VopInmate;
        } catch (e) {
            console.warn("[VopAPI] lookupInmate error:", e);
            return null;
        }
    }

    /**
     * Manually register a player as an inmate in VOP (warden-initiated).
     * Idempotent: returns the existing record if bc_id already exists.
     */
    async createOrUpdateInmate(params: {
        bcId: number;
        playerName: string;
        wardenName: string;
    }): Promise<VopIntakeResult | null> {
        try {
            return await this._post<VopIntakeResult>({
                action: "bot_intake",
                key: this.apiKey,
                bc_id: String(params.bcId),
                player_name: params.playerName,
                warden_name: params.wardenName,
            });
        } catch (e) {
            console.warn("[VopAPI] createOrUpdateInmate error:", e);
            return null;
        }
    }

    /**
     * Mark an inmate as released in VOP. Returns true on success, false if the
     * inmate was not found or if any error occurs.
     */
    async releaseInmate(bcId: number, wardenName: string): Promise<boolean> {
        try {
            const result = await this._post<{ success: boolean }>({
                action: "bot_release",
                key: this.apiKey,
                bc_id: String(bcId),
                warden_name: wardenName,
            });
            return result?.success === true;
        } catch (e) {
            console.warn("[VopAPI] releaseInmate error:", e);
            return false;
        }
    }

    /**
     * Fetch all escaped inmate BC IDs from VOP (no auth required).
     * Returns an array of { bc_id, barcode, name, bounty_value, escaped_at }.
     */
    async fetchEscapedBcIds(): Promise<{ bc_id: string; barcode: string; name: string; bounty_value: number; escaped_at: string }[]> {
        try {
            const res = await fetch(`${this.baseUrl}/api.php?action=escaped_bc_ids`, {
                signal: AbortSignal.timeout(8000),
            });
            if (!res.ok) return [];
            const json = await res.json() as { escaped?: { bc_id: string; barcode: string; name: string; bounty_value: number; escaped_at: string }[] };
            return json.escaped ?? [];
        } catch (e) {
            console.warn("[VopAPI] fetchEscapedBcIds error:", e);
            return [];
        }
    }

    // ── Internal helpers ───────────────────────────────────────────────────

    /** Last upstream error captured by _post; cleared on every call. */
    private _lastError: { status: number; message: string } | null = null;

    /** Returns the most recent upstream HTTP error, or null on success. */
    getLastError(): { status: number; message: string } | null {
        return this._lastError;
    }

    private async _post<T>(body: Record<string, string>): Promise<T | null> {
        this._lastError = null;
        try {
            const res = await fetch(`${this.baseUrl}/api.php`, {
                method: "POST",
                headers: { "Content-Type": "application/x-www-form-urlencoded" },
                body: new URLSearchParams(body).toString(),
                signal: AbortSignal.timeout(8000),
            });
            if (!res.ok) {
                const text = await res.text().catch(() => "");
                let errMsg = `HTTP ${res.status}`;
                try {
                    const parsed = JSON.parse(text) as { error?: string };
                    if (parsed.error) errMsg = parsed.error;
                } catch {
                    if (text) errMsg = text.slice(0, 200);
                }
                this._lastError = { status: res.status, message: errMsg };
                console.warn(`[VopAPI] POST ${body.action} ${res.status}: ${text}`);
                return null;
            }
            return (await res.json()) as T;
        } catch (e: any) {
            const msg: string = e?.message ?? "Network error";
            this._lastError = { status: 0, message: msg };
            console.warn(`[VopAPI] POST ${body.action} error:`, e);
            return null;
        }
    }
}
