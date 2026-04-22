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
 * Standalone entry point for a single room instance.
 *
 * Runs completely independently of the main bot process — if the main bot
 * (voidprison-bot) is stopped or crashes, this process keeps running.
 *
 * Usage:
 *   pnpm start:room config.combat.json
 *
 * The config file must contain a single RoomConfig object (same shape as one
 * entry inside the `rooms[]` array used by multi-room mode):
 *
 *   {
 *     "id": "combat",
 *     "user": "...",
 *     "password": "...",
 *     "env": "live",
 *     "game": "combat",
 *     "room": { ... },
 *     "combat": { ... }
 *   }
 *
 * With the provided systemd template unit you can manage each room as its own
 * independent service:
 *
 *   systemctl start voidprison-room@combat
 *   systemctl start voidprison-room@casino
 */

import { initLogger } from "./logger";

const cfgFile = process.argv[2];
if (!cfgFile) {
    console.error("Usage: pnpm start:room <config-file.json>");
    process.exit(1);
}

// Derive a log file name from the config file name, e.g. config.combat.json → room-combat.log
const logName = cfgFile
    .replace(/.*[/\\]/, "")  // basename
    .replace(/\.json$/i, "")  // strip .json
    .replace(/^config\.?/, "room-") || "room";
initLogger(`${logName}.log`);

import { readFileSync } from "fs";
import { RoomConfig } from "./config";
import { startRoomInstance } from "./roomManager";

process.on("SIGINT", () => {
    console.log("[room] SIGINT received, exiting");
    process.exit(0);
});

process.on("SIGTERM", () => {
    console.log("[room] SIGTERM received, exiting");
    process.exit(0);
});

async function main() {
    let config: RoomConfig;
    try {
        const raw = readFileSync(cfgFile, "utf-8");
        config = JSON.parse(raw) as RoomConfig;
    } catch (e: unknown) {
        const msg = e instanceof SyntaxError ? e.message : String(e);
        console.error(`ERROR: Failed to read/parse config file "${cfgFile}": ${msg}`);
        process.exit(1);
    }

    if (!config.id) {
        console.error(`ERROR: Config file "${cfgFile}" must have an "id" field.`);
        process.exit(1);
    }

    console.log(`[room] Starting room "${config.id}" (game: ${config.game ?? "(none)"}) from ${cfgFile}`);

    try {
        await startRoomInstance(config);
        console.log(`[room] Room "${config.id}" is running.`);
    } catch (e) {
        console.error(`[room] Failed to start room "${config.id}":`, e);
        process.exit(1);
    }

    // Keep the process alive — the API_Connector handles its own async event loop.
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
