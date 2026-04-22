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
 * File logger — call initLogger(path) once at process start.
 *
 * After initialisation every console.log / console.warn / console.error call
 * is tee-d to the log file with a UTC timestamp prefix.
 *
 * Rotation: when the file grows past MAX_BYTES it is renamed to <path>.1
 * (replacing any previous .1) and a fresh file is started.
 */

import * as fs from "fs";
import * as path from "path";
import * as util from "util";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

let logStream: fs.WriteStream | null = null;
let logPath = "";

function rotatIfNeeded(): void {
    if (!logPath) return;
    try {
        const stat = fs.statSync(logPath);
        if (stat.size >= MAX_BYTES) {
            if (logStream) {
                logStream.end();
                logStream = null;
            }
            fs.renameSync(logPath, logPath + ".1");
            openStream();
        }
    } catch {
        // file may not exist yet — ignore
    }
}

function openStream(): void {
    logStream = fs.createWriteStream(logPath, { flags: "a" });
    logStream.on("error", (e) => {
        // fall back silently — don't crash the bot over a logging error
        process.stderr.write(`[logger] write error: ${e.message}\n`);
    });
}

/** When true, log lines are emitted as JSON objects instead of plain text. */
const JSON_LOGGING = process.env["LOG_JSON"] === "1";

function writeLine(level: string, args: unknown[]): void {
    if (!logStream) return;
    rotatIfNeeded();
    const ts = new Date().toISOString();
    const msg = args
        .map((a) => (typeof a === "string" ? a : util.inspect(a, { depth: 5 })))
        .join(" ");
    if (JSON_LOGGING) {
        // Emit a structured JSON log record.  Extra fields from the first argument
        // (if it is a plain object) are merged into the top-level record so callers
        // can pass `{ msg, ...fields }` for rich structured entries.
        const firstArg = args[0];
        const extra: Record<string, unknown> =
            firstArg !== null &&
            typeof firstArg === "object" &&
            !Array.isArray(firstArg)
                ? (firstArg as Record<string, unknown>)
                : {};
        logStream.write(
            JSON.stringify({ level, ts, msg, ...extra }) + "\n",
        );
    } else {
        logStream.write(`${ts} [${level}] ${msg}\n`);
    }
}

/**
 * Initialise file logging.
 *
 * @param filePath  Path to the log file.  Relative paths are resolved from
 *                  the current working directory (i.e. the bot root).
 */
export function initLogger(filePath: string): void {
    logPath = path.resolve(filePath);

    // Rotate on startup if already oversized
    rotatIfNeeded();
    openStream();

    const origLog = console.log.bind(console);
    const origWarn = console.warn.bind(console);
    const origError = console.error.bind(console);

    console.log = (...args: unknown[]) => {
        origLog(...args);
        writeLine("INFO", args);
    };
    console.warn = (...args: unknown[]) => {
        origWarn(...args);
        writeLine("WARN", args);
    };
    console.error = (...args: unknown[]) => {
        origError(...args);
        writeLine("ERROR", args);
    };

    // Write a session header so you can spot where each run starts
    const header = `\n${"=".repeat(72)}\nProcess started  pid=${process.pid}  log=${logPath}\n${"=".repeat(72)}\n`;
    logStream!.write(header);

    // Flush on exit
    for (const sig of ["exit", "SIGINT", "SIGTERM"] as const) {
        process.on(sig, () => {
            if (logStream) {
                logStream.end();
                logStream = null;
            }
        });
    }
}
