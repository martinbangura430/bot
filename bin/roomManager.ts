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

/**
 * RoomManager — run multiple bot room instances inside a single Node.js process.
 *
 * Each room gets its own `API_Connector`, game class instance, and persistent
 * data directory so failures are fully isolated between rooms.
 *
 * Usage:
 *
 *   const manager = new RoomManager(globalConfig);
 *   await manager.startAll();
 *
 * The JSON config must contain a top-level `rooms` array:
 *
 *   {
 *     "env": "live",
 *     "rooms": [
 *       { "id": "voidprison", "user": "...", "password": "...", "game": "voidprison", "room": { ... }, "voidprison": { ... } },
 *       { "id": "casino",     "user": "...", "password": "...", "game": "casino",     "room": { ... } }
 *     ]
 *   }
 */

import * as http from "http";
import { API_Connector } from "bc-bot";
import { readFileSync, existsSync } from "fs";
import { RoomConfig, ConfigFile } from "./config";
import { KidnappersGameRoom } from "./hub/logic/kidnappersGameRoom";
import { RoleplaychallengeGameRoom } from "./hub/logic/roleplaychallengeGameRoom";
import { Dare } from "./games/dare";
import { PetSpa } from "./games/petspa";
import { Casino } from "./games/casino";
import { startCombat, CombatLogic } from "./games/combat";
import { VoidPrison, initStatsDb } from "./games/voidprison";
import { MaidsPartyNightSinglePlayerAdventure } from "./hub/logic/maidsPartyNightSinglePlayerAdventure";
import { DiscordNotifier } from "./discord";
import { initDataDir } from "./games/voidprison";
import initSqlJs from "sql.js";
import { MongoClient } from "mongodb";

const SERVER_URL = {
    live: "https://bondage-club-server.herokuapp.com/",
    test: "https://bondage-club-server-test.herokuapp.com/",
};

export type RoomStatus = "starting" | "running" | "stopped" | "error";

/** A single managed room instance. */
export interface RoomInstance {
    /** Stable unique id from the config entry. */
    id: string;
    /** The room's config entry. */
    config: RoomConfig;
    /** The BC API connector for this room. */
    connector: API_Connector;
    /** When this instance was started. */
    startedAt: number;
    /** Current runtime status. */
    status: RoomStatus;
    /** Last error message, if any. */
    lastError?: string;
    /** The game reference (for later inspection). */
    game?: VoidPrison | Dare | PetSpa | Casino | unknown;
}

/**
 * Guards `vop.db` to produce room-admin member numbers from active wardens,
 * mirroring the logic in `main.ts`.
 */
async function loadGuardsFromVopDb(config: RoomConfig): Promise<void> {
    const dbPath = config.voidprison?.vop_db_path;
    if (!dbPath) return;
    try {
        const fileBuffer = readFileSync(dbPath);
        const SQL = await initSqlJs();
        const db = new SQL.Database(fileBuffer);
        const result = db.exec(
            "SELECT bc_number FROM wardens " +
                "WHERE bc_number != '' AND (is_retired = 0 OR is_retired IS NULL)",
        );
        db.close();
        if (!result.length || !result[0].values.length) return;
        const guardNumbers = result[0].values
            .map((row) => parseInt(String(row[0]), 10))
            .filter((n) => !isNaN(n) && n > 0);
        if (!guardNumbers.length) return;
        const existing = new Set(config.room.Admin ?? []);
        for (const n of guardNumbers) existing.add(n);
        config.room.Admin = Array.from(existing);
    } catch (e) {
        console.warn(`[RoomManager][${config.id}] Failed to load guards from VOP db:`, e);
    }
}

/** Start a single room instance and return a populated `RoomInstance`. */
export async function startRoomInstance(roomCfg: RoomConfig): Promise<RoomInstance> {
    const label = `[RoomManager][${roomCfg.id}]`;
    const serverUrl = roomCfg.url ?? SERVER_URL[roomCfg.env];
    if (!serverUrl) throw new Error(`${label} env must be 'live' or 'test'`);

    await loadGuardsFromVopDb(roomCfg);

    const discord = roomCfg.discord ? new DiscordNotifier(roomCfg.discord) : undefined;

    // Strip Access/Visibility if present alongside Private — the BC server
    // rejects (or creates an invisible room) when both old-style Private and
    // new-style Access/Visibility are set.  Let Private drive visibility.
    const roomDef = { ...roomCfg.room };
    if (roomDef.Private !== undefined) {
        delete (roomDef as Record<string, unknown>).Access;
        delete (roomDef as Record<string, unknown>).Visibility;
    }

    const connector = new API_Connector(
        serverUrl,
        roomCfg.user,
        roomCfg.password,
        roomCfg.env,
    );
    await connector.joinOrCreateRoom(roomDef);

    if (roomCfg.invisible) connector.Player.SetInvisible(true);

    // Apply map code for non-VoidPrison rooms (VoidPrison manages its own map
    // internally via voidprison.map_code and the config_update command).
    if (roomCfg.map_code && roomCfg.game !== "voidprison") {
        const code = roomCfg.map_code.split("@")[0].trim();
        if (code) {
            try {
                connector.chatRoom?.map.setMapFromString(code);
                console.log(`${label} Map code applied`);
            } catch (e) {
                console.warn(`${label} Failed to apply map code:`, e);
            }
        }
    }

    const instance: RoomInstance = {
        id: roomCfg.id,
        config: roomCfg,
        connector,
        startedAt: Date.now(),
        status: "running",
    };

    // Each room gets its own data directory: <data_dir>/ or ./data/<roomId>/
    const dataDir = roomCfg.voidprison?.data_dir ?? `./data/${roomCfg.id}`;

    switch (roomCfg.game) {
        case undefined:
        case "":
            break;

        case "kidnappers": {
            console.log(`${label} Starting game: Kidnappers`);
            const game = new KidnappersGameRoom(connector, roomCfg as unknown as ConfigFile);
            connector.accountUpdate({ Nickname: "Kidnappers Bot" });
            connector.setBotDescription(KidnappersGameRoom.description);
            connector.startBot(game);
            instance.game = game;
            break;
        }

        case "roleplay": {
            console.log(`${label} Starting game: Roleplay challenge`);
            const game = new RoleplaychallengeGameRoom(connector, roomCfg as unknown as ConfigFile);
            connector.setBotDescription(RoleplaychallengeGameRoom.description);
            connector.startBot(game);
            instance.game = game;
            break;
        }

        case "maidspartynight": {
            console.log(`${label} Starting game: Maid's Party Night`);
            if (!roomCfg.user2 || !roomCfg.password2)
                throw new Error(`${label} Need user2 and password2 for Maid's Party Night`);
            const connector2 = new API_Connector(serverUrl, roomCfg.user2, roomCfg.password2, roomCfg.env);
            const game = new MaidsPartyNightSinglePlayerAdventure(connector, connector2);
            connector.startBot(game);
            instance.game = game;
            break;
        }

        case "dare": {
            console.log(`${label} Starting game: Dare`);
            connector.accountUpdate({ Nickname: "Dare Bot" });
            const game = new Dare(connector);
            connector.setBotDescription(Dare.description);
            instance.game = game;
            break;
        }

        case "petspa": {
            console.log(`${label} Starting game: Pet Spa`);
            const game = new PetSpa(connector);
            await game.init();
            connector.setBotDescription(PetSpa.description);
            instance.game = game;
            break;
        }

        case "casino": {
            console.log(`${label} Starting game: Casino`);
            if (!roomCfg.mongo_uri || !roomCfg.mongo_db) {
                throw new Error(
                    `${label} Casino game requires 'mongo_uri' and 'mongo_db' in the room config`,
                );
            }
            const mongoClient = new MongoClient(roomCfg.mongo_uri);
            console.log(`${label} Connecting to MongoDB…`);
            await mongoClient.connect();
            const db = mongoClient.db(roomCfg.mongo_db);
            await db.command({ ping: 1 });
            console.log(`${label} MongoDB ping successful`);
            instance.game = new Casino(connector, db, roomCfg.casino);
            break;
        }

        case "combat":
        case "dnd": {
            console.log(`${label} Starting game: Combat`);
            // Merge any configured DND room admins into the room Admin list.
            const dndAdmins = roomCfg.combat?.room_admins ?? [];
            if (dndAdmins.length > 0) {
                const existing = new Set(roomDef.Admin ?? []);
                for (const n of dndAdmins) existing.add(n);
                roomDef.Admin = Array.from(existing);
            }
            connector.accountUpdate({ Nickname: "Game Master" });
            connector.setBotDescription(CombatLogic.description);
            connector.Player.SetInvisible(true);
            const game = startCombat(connector, roomCfg.combat ?? {});
            instance.game = game;
            break;
        }

        case "voidprison": {
            console.log(`${label} Starting game: Void Prison`);
            initDataDir(dataDir);

            if (roomCfg.voidprison?.stats_db_path) {
                try {
                    await initStatsDb(roomCfg.voidprison.stats_db_path);
                    console.log(`${label} SQLite stats DB opened: ${roomCfg.voidprison.stats_db_path}`);
                } catch (e) {
                    console.warn(`${label} Failed to open stats DB:`, e);
                }
            }

            const game = new VoidPrison(
                connector,
                roomCfg.voidprison ?? {},
                discord,
                roomCfg.room?.Description,
            );
            connector.accountUpdate({ Nickname: "Void Prison Bot" });
            connector.setBotDescription(VoidPrison.description);
            connector.startBot(game);
            instance.game = game;
            break;
        }

        default:
            throw new Error(`${label} Unknown game: ${roomCfg.game}`);
    }

    return instance;
}

/**
 * Manages multiple room instances in a single process.
 *
 * Rooms are started independently; a failure in one does not affect others.
 * The manager exposes a `getRooms()` method for the health endpoint.
 */
export class RoomManager {
    private readonly instances = new Map<string, RoomInstance>();
    private roomConfigs: RoomConfig[];
    /** Path to the JSON config file — when set, startRoom() re-reads it to
     *  pick up credential changes made via the admin UI while the bot is live. */
    private readonly configFilePath: string | null;
    /** Top-level health_port override from ConfigFile (takes precedence over per-room voidprison.health_port). */
    private readonly topLevelHealthPort: number | undefined;
    private healthServer?: http.Server;

    constructor(roomConfigs: RoomConfig[], configFilePath?: string, topLevelHealthPort?: number) {
        if (!roomConfigs.length) throw new Error("RoomManager requires at least one room config");
        const ids = new Set<string>();
        for (const rc of roomConfigs) {
            if (!rc.id) throw new Error("Every room config entry must have a unique `id` field");
            if (ids.has(rc.id)) throw new Error(`Duplicate room id: "${rc.id}"`);
            ids.add(rc.id);
        }
        this.roomConfigs = roomConfigs;
        this.configFilePath = configFilePath ?? null;
        this.topLevelHealthPort = topLevelHealthPort;
    }

    /** Start all configured rooms, continuing if individual rooms fail. */
    async startAll(): Promise<void> {
        const results = await Promise.allSettled(
            this.roomConfigs.map((rc) => this.startOne(rc)),
        );
        let started = 0;
        for (const r of results) {
            if (r.status === "fulfilled") started++;
            else console.error("[RoomManager] Failed to start room:", r.reason);
        }
        console.log(`[RoomManager] Started ${started}/${this.roomConfigs.length} rooms`);
        if (started === 0) throw new Error("[RoomManager] No rooms could be started");
    }

    /** Start a single room, recording its status. */
    private async startOne(rc: RoomConfig): Promise<void> {
        try {
            const inst = await startRoomInstance(rc);
            this.instances.set(rc.id, inst);
        } catch (e) {
            const errMsg = e instanceof Error ? e.message : String(e);
            console.error(`[RoomManager][${rc.id}] Error:`, e);
            this.instances.set(rc.id, {
                id: rc.id,
                config: rc,
                connector: undefined as unknown as API_Connector,
                startedAt: Date.now(),
                status: "error",
                lastError: errMsg,
            });
            throw e;
        }
    }

    /** Disconnect and stop a running room instance. Returns false if the room is not found. */
    async stopRoom(roomId: string): Promise<boolean> {
        const inst = this.instances.get(roomId);
        if (!inst) return false;
        console.log(`[RoomManager][${roomId}] Stopping room…`);
        try {
            if (inst.connector) inst.connector.disconnect();
        } catch (e) {
            console.warn(`[RoomManager][${roomId}] Error during disconnect:`, e);
        }
        inst.status = "stopped";
        return true;
    }

    /** (Re)start a room instance, re-reading config from disk first so that
     *  credential or room-setting changes made via the admin UI take effect
     *  immediately without needing to restart the whole bot process. */
    async startRoom(roomId: string): Promise<boolean> {
        // Look up the base config — used as fallback and to confirm the room is known.
        const base = this.roomConfigs.find((c) => c.id === roomId);
        if (!base) return false;

        // Attempt to reload fresh config from disk so updated credentials are used.
        let rc = base;
        if (this.configFilePath && existsSync(this.configFilePath)) {
            try {
                const fresh = JSON.parse(readFileSync(this.configFilePath, "utf-8")) as ConfigFile;
                const freshRooms = fresh.rooms ?? [];
                // If the top-level config also has user+game, add a synthetic "main"
                // entry that mirrors what main.ts does so "main" is found correctly.
                if (fresh.user && fresh.game && !freshRooms.some((r) => r.id === "main")) {
                    freshRooms.unshift({
                        id: "main",
                        user: fresh.user,
                        password: fresh.password,
                        env: fresh.env,
                        url: fresh.url,
                        game: fresh.game,
                        superusers: fresh.superusers,
                        members: fresh.members,
                        room: fresh.room,
                        invisible: fresh.invisible,
                        discord: fresh.discord,
                        casino: fresh.casino,
                        voidprison: fresh.voidprison,
                        mongo_uri: fresh.mongo_uri,
                        mongo_db: fresh.mongo_db,
                    });
                }
                const found = freshRooms.find((r) => r.id === roomId);
                if (found) {
                    rc = found;
                    console.log(`[RoomManager][${roomId}] Loaded fresh config from disk for restart.`);
                }
            } catch (e) {
                console.warn(`[RoomManager][${roomId}] Failed to re-read config; using in-memory copy:`, e);
            }
        }

        const existing = this.instances.get(roomId);
        if (existing?.status === "running" || existing?.status === "starting") {
            console.log(`[RoomManager][${roomId}] Already ${existing.status}, ignoring start request.`);
            return true;
        }

        // Register the instance as "starting" immediately so the HTTP response
        // returns in milliseconds instead of blocking for the full BC login/room
        // join (which can take 10–60 s and would cause nginx to return a 502).
        this.instances.set(roomId, {
            id: roomId,
            config: rc,
            connector: undefined as unknown as API_Connector,
            startedAt: Date.now(),
            status: "starting",
        });
        console.log(`[RoomManager][${roomId}] Starting room…`);

        // Boot in the background; status polling will reflect the outcome.
        startRoomInstance(rc).then((inst) => {
            this.instances.set(roomId, inst);
        }).catch((e) => {
            const errMsg = e instanceof Error ? e.message : String(e);
            console.error(`[RoomManager][${roomId}] Failed to start:`, e);
            this.instances.set(roomId, {
                id: roomId,
                config: rc,
                connector: undefined as unknown as API_Connector,
                startedAt: Date.now(),
                status: "error",
                lastError: errMsg,
            });
        });

        return true;
    }

    /** Return all room instances (read-only view). */
    getRooms(): ReadonlyMap<string, RoomInstance> {
        return this.instances;
    }

    /** Return all configured room configs (including rooms not yet started). */
    getRoomConfigs(): readonly RoomConfig[] {
        return this.roomConfigs;
    }

    /** Add a new room config at runtime without starting it. No-op if id already exists. */
    addRoomConfig(rc: RoomConfig): void {
        if (this.roomConfigs.some((c) => c.id === rc.id)) return;
        this.roomConfigs.push(rc);
    }

    /** Stop a running room and remove it from the known configs and instances. */
    async removeRoomConfig(roomId: string): Promise<void> {
        const idx = this.roomConfigs.findIndex((c) => c.id === roomId);
        if (idx >= 0) this.roomConfigs.splice(idx, 1);
        await this.stopRoom(roomId);
        this.instances.delete(roomId);
    }

    /** Return a summary suitable for the `/healthz` response. */
    getHealthSummary(): object {
        return {
            ok: true,
            rooms: Array.from(this.instances.values()).map((inst) => ({
                id: inst.id,
                game: inst.config.game,
                roomName: inst.config.room?.Name ?? "",
                status: inst.status,
                uptimeSeconds: Math.round((Date.now() - inst.startedAt) / 1000),
                queueDepth: inst.connector?.queueDepth ?? 0,
                lastError: inst.lastError ?? null,
            })),
        };
    }

    /**
     * Start an optional health-check / room-control HTTP server (one for all rooms).
     * The single port is read from the *first* room config that has `health_port` set.
     *
     * Handles:
     *   GET  /healthz              — health summary
     *   GET  /rooms/status         — map of roomId → status string
     *   POST /rooms/:id/stop       — stop a specific room
     *   POST /rooms/:id/start      — start (or restart) a specific room
     */
    startHealthServer(): void {
        const firstPort = this.topLevelHealthPort ??
            this.roomConfigs.find((rc) => rc.voidprison?.health_port)
                ?.voidprison?.health_port;
        if (!firstPort) return;

        this.healthServer = http.createServer(async (req, res) => {
            const respond = (status: number, data: object) => {
                const body = JSON.stringify(data);
                res.writeHead(status, {
                    "Content-Type": "application/json",
                    "Content-Length": Buffer.byteLength(body),
                });
                res.end(body);
            };

            if (req.method === "GET" && req.url === "/healthz") {
                respond(200, this.getHealthSummary());
                return;
            }

            if (req.method === "GET" && req.url === "/rooms/status") {
                const status: Record<string, string> = {};
                for (const [id, inst] of this.instances) {
                    status[id] = inst.status;
                }
                respond(200, { ok: true, status });
                return;
            }

            const stopMatch = req.method === "POST" && req.url?.match(/^\/rooms\/([^/]+)\/stop$/);
            if (stopMatch) {
                const roomId = decodeURIComponent(stopMatch[1]);
                const ok = await this.stopRoom(roomId);
                respond(ok ? 200 : 404, ok ? { ok, roomId } : { ok: false, roomId, error: `Room "${roomId}" not found` });
                return;
            }

            const startMatch = req.method === "POST" && req.url?.match(/^\/rooms\/([^/]+)\/start$/);
            if (startMatch) {
                const roomId = decodeURIComponent(startMatch[1]);
                const ok = await this.startRoom(roomId);
                respond(ok ? 200 : 404, ok ? { ok, roomId } : { ok: false, roomId, error: `Room "${roomId}" not found in config` });
                return;
            }

            res.writeHead(404);
            res.end("Not Found");
        });
        this.healthServer.listen(firstPort, "127.0.0.1", () => {
            console.log(`[RoomManager] Health/control server listening on port ${firstPort}`);
            console.log(`[RoomManager] Make sure "health_port": ${firstPort} is set in config.json so the admin panels can reach it.`);
        });
        this.healthServer.on("error", (e) => {
            console.warn("[RoomManager] Health server error:", e);
        });
    }
}
