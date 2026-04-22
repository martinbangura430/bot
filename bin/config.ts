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

import { type RoomDefinition } from "bc-bot";
import { type CasinoConfig } from "./games/casino";
import { type CombatConfig } from "./games/combat";
import { type DiscordConfig } from "./discord";
import type { VoidPrisonConfig } from "./config/voidprison";

// Re-export all VoidPrison-specific config types from their dedicated module.
export type {
    OffenseTier,
    ScheduledMessage,
    ScheduleWindow,
    HousekeepingConfig,
    RecurringAnnouncement,
    ChatFilter,
    CellZone,
    BanEntry,
    MaintenanceWindow,
    VoidPrisonConfig,
} from "./config/voidprison";

export type { DiscordConfig };

/**
 * Per-room configuration entry used in the `rooms` array for multi-room mode.
 *
 * Each entry is a self-contained room definition that mirrors the top-level
 * `ConfigFile` fields.  A required `id` field is used as a stable unique key
 * for that room instance throughout the process lifetime and in admin API calls.
 *
 * When `rooms` is present, `main.ts` starts a `RoomManager` that spins up one
 * independent `API_Connector` + game instance per entry.  The existing flat
 * top-level fields remain valid as a single-room shorthand.
 */
export interface RoomConfig {
    /** Stable unique identifier for this room (e.g. "voidprison", "casino"). */
    id: string;
    user: string;
    password: string;
    env: "live" | "test";
    /** Override the default server URL for this room. */
    url?: string;
    game: string;
    superusers?: number[];
    room: RoomDefinition;
    members?: number[];
    user2?: string;
    password2?: string;
    invisible?: boolean;
    discord?: DiscordConfig;
    casino?: CasinoConfig;
    combat?: CombatConfig;
    voidprison?: VoidPrisonConfig;
    /** MongoDB connection URI — required when game is "casino". */
    mongo_uri?: string;
    /** MongoDB database name — required when game is "casino". */
    mongo_db?: string;
    /**
     * LZ-base64 map code (exported from the BC map editor) to apply when the
     * room starts.  Used for non-VoidPrison rooms (combat, dnd, petspa, etc.).
     * VoidPrison rooms use `voidprison.map_code` instead.
     */
    map_code?: string;
}

export interface ConfigFile {
    user: string;
    password: string;
    env: "live" | "test";
    url?: string;
    game: string;
    superusers: number[];
    room: RoomDefinition;
    mongo_uri?: string;
    mongo_db?: string;
    members: number[];

    user2: string;
    password2: string;

    /**
     * When true, the bot hides itself from players in the room (sends ChatRoomHide
     * every 5 seconds so it cannot be seen or clicked).  Default: false.
     */
    invisible?: boolean;

    discord?: DiscordConfig;
    casino?: CasinoConfig;
    combat?: CombatConfig;
    voidprison?: VoidPrisonConfig;

    /**
     * Multi-room mode.  When this array is present, the bot starts one independent
     * room instance per entry instead of the single-room mode.  The top-level
     * `user`/`password`/`room`/`game` fields are ignored when `rooms` is set.
     */
    rooms?: RoomConfig[];

    // ── Top-level admin / health server config ──────────────────
    // These mirror the same fields that used to live under `voidprison:{}`.
    // Prefer these top-level values; the old `voidprison.*` paths are kept as
    // fallbacks so existing configs continue to work without changes.

    /**
     * Port for the VoidPrison admin web panel.  Falls back to
     * `voidprison.admin_port` when absent.  Default: 8080.
     */
    admin_port?: number;

    /**
     * Fallback plain-text login password for the admin panel when
     * `voidprison.vop_db_path` is not configured.  Falls back to
     * `voidprison.admin_password` when absent.
     */
    admin_password?: string;

    /**
     * Default data directory used by VoidPrison and the admin panel.
     * Falls back to `voidprison.data_dir` when absent.
     */
    data_dir?: string;

    /**
     * Port for the bot-process health-check / room-control HTTP server.
     * When set, the admin panel uses this port to proxy start/stop requests
     * to the running bot without requiring a VoidPrison room to be online.
     * Falls back to `voidprison.health_port` when absent.
     */
    health_port?: number;

    /**
     * Port for the standalone Addon Games admin panel.
     * When set, `adminServer.ts` starts a second HTTP server on this port
     * dedicated exclusively to non-VoidPrison rooms (combat, casino, etc.).
     * The Addon server is fully independent — it runs even when the
     * VoidPrison bot is offline.
     */
    addon_admin_port?: number;

    /**
     * Plain-text password for the standalone Addon Games admin panel.
     * Required when `addon_admin_port` is set.
     */
    addon_admin_password?: string;
}
