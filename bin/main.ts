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

import { initLogger } from "./logger";
initLogger("bot.log");

import * as http from "http";
import { API_Connector } from "bc-bot";
import { KidnappersGameRoom } from "./hub/logic/kidnappersGameRoom";
import { RoleplaychallengeGameRoom } from "./hub/logic/roleplaychallengeGameRoom";
import { Dare } from "./games/dare";
import { readFile } from "fs/promises";
import { readFileSync } from "fs";
import { ConfigFile, RoomConfig } from "./config";
import { Db, MongoClient } from "mongodb";
import { PetSpa } from "./games/petspa";
import { MaidsPartyNightSinglePlayerAdventure } from "./hub/logic/maidsPartyNightSinglePlayerAdventure";
import { Casino } from "./games/casino";
import { startCombat, CombatLogic } from "./games/combat";
import { VoidPrison, initStatsDb } from "./games/voidprison";
import { DiscordNotifier } from "./discord";
import initSqlJs from "sql.js";
import { RoomManager } from "./roomManager";

const SERVER_URL = {
    live: "https://bondage-club-server.herokuapp.com/",
    test: "https://bondage-club-server-test.herokuapp.com/",
};

export interface RopeyBot {
    connector: API_Connector;
    config: ConfigFile;
    db?: Db;
    game: string;
}

/**
 * Query vop.db for active wardens that have a bc_number set and merge
 * them into config.room.Admin so they get room-admin rights on creation.
 */
async function loadGuardsFromVopDb(config: ConfigFile): Promise<void> {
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

        if (!result.length || !result[0].values.length) {
            console.log("No guards with BC numbers found in VOP db");
            return;
        }

        const guardNumbers = result[0].values
            .map((row) => parseInt(String(row[0]), 10))
            .filter((n) => !isNaN(n) && n > 0);

        if (guardNumbers.length === 0) return;

        const existing = new Set(config.room.Admin ?? []);
        for (const n of guardNumbers) existing.add(n);
        config.room.Admin = Array.from(existing);

        console.log(
            `Loaded ${guardNumbers.length} guard(s) from VOP db as room admins: ${guardNumbers.join(", ")}`,
        );
    } catch (e) {
        console.warn("Failed to load guards from VOP db:", e);
    }
}

export async function startBot(): Promise<RopeyBot> {
    process.on("SIGINT", () => {
        console.log("SIGINT received, exiting");
        process.exit(0);
    });

    process.on("SIGTERM", () => {
        console.log("SIGTERM received, exiting");
        process.exit(0);
    });

    const cfgFile = process.argv[2] ?? "./config.json";

    const configString = await readFile(cfgFile, "utf-8");
    let config: ConfigFile;
    try {
        config = JSON.parse(configString) as ConfigFile;
    } catch (e: unknown) {
        const msg = e instanceof SyntaxError ? e.message : String(e);
        // Extract the character position from messages like "… at position 789"
        const posMatch = /at position (\d+)/.exec(msg);
        let hint = "";
        if (posMatch) {
            const pos = parseInt(posMatch[1], 10);
            const start = Math.max(0, pos - 40);
            const end = Math.min(configString.length, pos + 40);
            const snippet = configString
                .slice(start, end)
                .replace(/\n/g, "↵")
                .replace(/\r/g, "");
            const arrow = " ".repeat(pos - start) + "^";
            hint = `\n\nContext (position ${pos}):\n  ${snippet}\n  ${arrow}`;
        }
        console.error(
            `ERROR: Failed to parse config file "${cfgFile}": ${msg}${hint}`,
        );
        console.error(
            'Check for missing commas between properties (e.g. after "webhook_url").',
        );
        process.exit(1);
    }

    const serverUrl = config.url ?? SERVER_URL[config.env];

    if (!serverUrl) {
        console.log("env must be live or test");
        process.exit(1);
    }

    let db;
    if (config.mongo_uri && config.mongo_db) {
        const mongoClient = new MongoClient(config.mongo_uri);
        console.log("Connecting to mongo...");
        await mongoClient.connect();
        console.log("...connected!");
        db = mongoClient.db(config.mongo_db);
        await db.command({ ping: 1 });
        console.log("...ping successful!");
    }

    // Merge active VOP guards into the room admin list before joining/creating.
    await loadGuardsFromVopDb(config);

    const discord = config.discord
        ? new DiscordNotifier(config.discord)
        : undefined;

    const connector = new API_Connector(
        serverUrl,
        config.user,
        config.password,
        config.env,
    );
    await connector.joinOrCreateRoom(config.room);

    if (config.invisible) {
        connector.Player.SetInvisible(true);
    }

    switch (config.game) {
        case undefined:
            break;
        case "kidnappers":
            console.log("Starting game: Kidnappers");
            const kidnappersGame = new KidnappersGameRoom(connector, config);
            connector.accountUpdate({ Nickname: "Kidnappers Bot" });
            connector.setBotDescription(KidnappersGameRoom.description);
            connector.startBot(kidnappersGame);
            break;
        case "roleplay":
            console.log("Starting game: Roleplay challenge");
            const roleplayGame = new RoleplaychallengeGameRoom(
                connector,
                config,
            );
            connector.setBotDescription(RoleplaychallengeGameRoom.description);
            connector.startBot(roleplayGame);
            break;
        case "maidspartynight":
            console.log("Starting game: Maid's Party Night");
            if (!config.user2 || !config.password2) {
                console.log("Need user2 and password2 for Maid's Party Night");
                process.exit(1);
            }
            const connector2 = new API_Connector(
                serverUrl,
                config.user2,
                config.password2,
                config.env,
            );
            const maidsPartyNightGame =
                new MaidsPartyNightSinglePlayerAdventure(connector, connector2);
            connector.startBot(maidsPartyNightGame);
            break;
        case "dare":
            console.log("Starting game: dare");
            connector.accountUpdate({ Nickname: "Dare Bot" });
            new Dare(connector);
            connector.setBotDescription(Dare.description);
            break;
        case "petspa":
            console.log("Starting game: Pet Spa");
            const petSpaGame = new PetSpa(connector);
            await petSpaGame.init();
            connector.setBotDescription(PetSpa.description);
            break;
        case "casino":
            console.log("Starting game: Casino");
            new Casino(connector, db, config.casino);
            break;
        case "combat":
        case "dnd":
            console.log("Starting game: Combat");
            connector.accountUpdate({ Nickname: "Combat Bot" });
            connector.setBotDescription(CombatLogic.description);
            startCombat(connector, config.combat ?? {});
            break;
        case "voidprison":
            console.log("Starting game: Void Prison");
            if (config.voidprison?.stats_db_path) {
                try {
                    await initStatsDb(config.voidprison.stats_db_path);
                    console.log(
                        `SQLite stats DB opened: ${config.voidprison.stats_db_path}`,
                    );
                } catch (e) {
                    console.warn("Failed to open stats DB:", e);
                }
            }
            const voidPrisonGame = new VoidPrison(
                connector,
                config.voidprison ?? {},
                discord,
                config.room?.Description,
            );
            connector.accountUpdate({ Nickname: "Void Prison Bot" });
            connector.setBotDescription(VoidPrison.description);
            connector.startBot(voidPrisonGame);
            voidPrisonGame.startConfigWatcher(cfgFile);
            // Admin panel is now handled by the standalone adminServer.ts process.
            // Do NOT start VoidPrisonAdmin here — it would conflict on the same port.

            // F2: Optional health-check HTTP endpoint.
            if (config.voidprison?.health_port) {
                const healthPort = config.voidprison.health_port;
                const startedAt = Date.now();
                const healthServer = http.createServer((req, res) => {
                    if (req.method !== "GET" || req.url !== "/healthz") {
                        res.writeHead(404);
                        res.end("Not Found");
                        return;
                    }
                    const body = JSON.stringify({
                        ok: true,
                        queueDepth: connector.queueDepth,
                        uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
                        roomName: config.room?.Name ?? "",
                    });
                    res.writeHead(200, {
                        "Content-Type": "application/json",
                        "Content-Length": Buffer.byteLength(body),
                    });
                    res.end(body);
                });
                healthServer.listen(healthPort, "127.0.0.1", () => {
                    console.log(`[Health] HTTP health-check listening on port ${healthPort} (/healthz)`);
                });
                healthServer.on("error", (e) => {
                    console.warn("[Health] Health-check server error:", e);
                });
            }
            break;
        default:
            console.log("No such game " + config.game);
            process.exit(1);
    }

    return {
        connector,
        config,
        db,
        game: config.game,
    };
}

async function main() {
    process.on("SIGINT", () => {
        console.log("SIGINT received, exiting");
        process.exit(0);
    });
    process.on("SIGTERM", () => {
        console.log("SIGTERM received, exiting");
        process.exit(0);
    });

    const cfgFile = process.argv[2] ?? "./config.json";
    const configString = await readFile(cfgFile, "utf-8");
    let config: ConfigFile;
    try {
        config = JSON.parse(configString) as ConfigFile;
    } catch (e: unknown) {
        const msg = e instanceof SyntaxError ? e.message : String(e);
        const posMatch = /at position (\d+)/.exec(msg);
        let hint = "";
        if (posMatch) {
            const pos = parseInt(posMatch[1], 10);
            const start = Math.max(0, pos - 40);
            const end = Math.min(configString.length, pos + 40);
            const snippet = configString.slice(start, end).replace(/\n/g, "↵").replace(/\r/g, "");
            const arrow = " ".repeat(pos - start) + "^";
            hint = `\n\nContext (position ${pos}):\n  ${snippet}\n  ${arrow}`;
        }
        console.error(`ERROR: Failed to parse config file "${cfgFile}": ${msg}${hint}`);
        console.error('Check for missing commas between properties (e.g. after "webhook_url").');
        process.exit(1);
    }

    // ── Multi-room mode ──────────────────────────────────────────────────────
    if (config.rooms && config.rooms.length > 0) {
        // If the top-level config also defines a bot (user + game), synthesize a
        // primary RoomConfig from it so it runs alongside the rooms[] entries.
        // This preserves the single-room bot that the admin interface was set up
        // for, while still starting any additional instances in the rooms array.
        let allRooms = config.rooms;
        if (config.user && config.game) {
            const primaryRoom: RoomConfig = {
                id: "main",
                user: config.user,
                password: config.password,
                env: config.env,
                url: config.url,
                game: config.game,
                superusers: config.superusers,
                members: config.members,
                room: config.room,
                invisible: config.invisible,
                discord: config.discord,
                casino: config.casino,
                voidprison: config.voidprison,
                mongo_uri: config.mongo_uri,
                mongo_db: config.mongo_db,
            };
            // Only prepend if there isn't already a room with id "main"
            if (!config.rooms.some((r) => r.id === "main")) {
                allRooms = [primaryRoom, ...config.rooms];
                console.log(`[main] Primary bot (top-level config) will run as room id "main"`);
            }
        }
        console.log(`[main] Multi-room mode: ${allRooms.length} room(s)`);
        const manager = new RoomManager(allRooms, cfgFile, config.health_port);
        await manager.startAll();
        manager.startHealthServer();
        // Keep the process alive — each connector handles its own event loop.
        return;
    }

    // ── Single-room mode (legacy / unchanged) ────────────────────────────────
    const { game } = await startBot();
    if (!game) {
        console.error("No game specified!");
        process.exit(1);
    }
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
