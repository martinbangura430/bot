/**
 * Unit tests for core VoidPrison enforcement logic.
 *
 * Run with:  npm test
 *   or directly: node_modules/.bin/tsx --test tests/voidprison.test.ts
 *
 * These tests cover pure / deterministic functions that do not require a live
 * BC socket.  Any function that actually talks to the game server is skipped.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

// ── 1. splitMessage ─────────────────────────────────────────────────────────
// We test this directly by inlining the same algorithm used in src/apiConnector.ts
// so the tests remain self-contained and don't require building the full src tree.

function splitMessage(msg: string, maxLen = 980): string[] {
    if (msg.length <= maxLen) return [msg];
    const chunks: string[] = [];
    const lines = msg.split("\n");
    let current = "";
    for (const line of lines) {
        if (line.length > maxLen) {
            if (current) { chunks.push(current); current = ""; }
            for (let i = 0; i < line.length; i += maxLen) {
                chunks.push(line.slice(i, i + maxLen));
            }
        } else if ((current ? current.length + 1 : 0) + line.length > maxLen) {
            chunks.push(current);
            current = line;
        } else {
            current = current ? current + "\n" + line : line;
        }
    }
    if (current) chunks.push(current);
    return chunks;
}

describe("splitMessage", () => {
    it("returns a single chunk for short messages", () => {
        const result = splitMessage("Hello world");
        assert.deepEqual(result, ["Hello world"]);
    });

    it("returns array containing empty string for empty input", () => {
        const result = splitMessage("");
        assert.deepEqual(result, [""]);
    });

    it("does not split a message that exactly fits maxLen", () => {
        const msg = "A".repeat(980);
        assert.deepEqual(splitMessage(msg), [msg]);
    });

    it("splits a message longer than maxLen", () => {
        const msg = "A".repeat(2000);
        const chunks = splitMessage(msg, 980);
        assert.equal(chunks.length, 3);
        assert.equal(chunks[0]!.length, 980);
        assert.equal(chunks[1]!.length, 980);
        assert.equal(chunks[2]!.length, 40);
        assert.equal(chunks.join(""), msg);
    });

    it("preserves line breaks when splitting multi-line messages", () => {
        const lines = new Array(20).fill("The quick brown fox jumps over the lazy dog");
        const msg = lines.join("\n");
        const chunks = splitMessage(msg, 100);
        // Each chunk must be ≤ 100 chars
        for (const chunk of chunks) {
            assert.ok(chunk.length <= 100, `Chunk too long: ${chunk.length}`);
        }
        // Re-joining must reproduce the original
        assert.equal(chunks.join("\n"), msg);
    });

    it("hard-splits a single line longer than maxLen", () => {
        const longLine = "X".repeat(2500);
        const chunks = splitMessage(longLine, 1000);
        assert.equal(chunks.length, 3);
        for (const chunk of chunks) {
            assert.ok(chunk.length <= 1000);
        }
        assert.equal(chunks.join(""), longLine);
    });
});

// ── 2. isWearingLatex (inline copy for test isolation) ─────────────────────

const NON_CLOTHING_SLOTS = new Set([
    "Height", "Emoticon", "Eyes", "Eyes2", "Mouth", "Head", "Ears",
    "TailStraps", "Wings", "FacialHair", "EyeShadow", "Blush", "Fluffy",
    "ArmsLeft", "ArmsRight", "BodyLower", "BodyUpper",
    "HairBack", "HairFront", "HairFront2",
    "ItemNeck", "ItemNeckAccessories", "ItemNeckRestraints",
    "ItemMouth", "ItemMouth2", "ItemMouth3",
    "ItemEars", "ItemEyes", "ItemEyes2", "ItemEyeLids",
    "ItemNose", "ItemHead", "ItemHood", "ItemArms", "ItemHands",
    "ItemHandheld", "ItemTorso", "ItemTorso2", "ItemPelvis",
    "ItemVulva", "ItemVulvaPiercings", "ItemButt",
    "ItemFeet", "ItemLegs", "ItemBoots",
]);

interface MockItem { Group: string; Name: string; }
interface MockCharacter { items: MockItem[] }

function isWearingLatexTest(character: MockCharacter, extraKeywords: string[] = []): boolean {
    const keywords = ["latex", ...extraKeywords];
    return character.items.some((item) => {
        if (NON_CLOTHING_SLOTS.has(item.Group)) return false;
        const nameLower = item.Name.toLowerCase();
        return keywords.some((kw) => nameLower.includes(kw));
    });
}

function getMissingLatexSlotsTest(character: MockCharacter, extraKeywords: string[] = []): string[] {
    const keywords = ["latex", ...extraKeywords];
    const missing: string[] = [];
    for (const item of character.items) {
        if (NON_CLOTHING_SLOTS.has(item.Group)) continue;
        const nameLower = item.Name.toLowerCase();
        const isLatex = keywords.some((kw) => nameLower.includes(kw));
        if (!isLatex) missing.push(item.Group);
    }
    return missing;
}

describe("isWearingLatex", () => {
    it("returns true when a clothing slot has 'latex' in the item name", () => {
        const char: MockCharacter = {
            items: [{ Group: "UpperClothes", Name: "Latex Catsuit" }],
        };
        assert.ok(isWearingLatexTest(char));
    });

    it("returns false when no clothing slots contain latex", () => {
        const char: MockCharacter = {
            items: [{ Group: "UpperClothes", Name: "Cotton Shirt" }],
        };
        assert.ok(!isWearingLatexTest(char));
    });

    it("ignores non-clothing slots like Hair and Eyes", () => {
        const char: MockCharacter = {
            items: [
                { Group: "HairFront", Name: "Latex Wig" },
                { Group: "Eyes",      Name: "Latex Eyes" },
            ],
        };
        // Neither slot is a clothing slot, so result is false
        assert.ok(!isWearingLatexTest(char));
    });

    it("returns false for an empty wardrobe", () => {
        const char: MockCharacter = { items: [] };
        assert.ok(!isWearingLatexTest(char));
    });

    it("respects extra approved keywords", () => {
        const char: MockCharacter = {
            items: [{ Group: "UpperClothes", Name: "Rubber Catsuit" }],
        };
        assert.ok(!isWearingLatexTest(char));
        assert.ok(isWearingLatexTest(char, ["rubber"]));
    });

    it("is case-insensitive", () => {
        const char: MockCharacter = {
            items: [{ Group: "LowerClothes", Name: "LATEX PANTS" }],
        };
        assert.ok(isWearingLatexTest(char));
    });
});

describe("getMissingLatexSlots", () => {
    it("returns empty array when all clothing slots are latex", () => {
        const char: MockCharacter = {
            items: [
                { Group: "UpperClothes", Name: "Latex Top" },
                { Group: "LowerClothes", Name: "Latex Skirt" },
            ],
        };
        assert.deepEqual(getMissingLatexSlotsTest(char), []);
    });

    it("returns non-latex clothing slots", () => {
        const char: MockCharacter = {
            items: [
                { Group: "UpperClothes", Name: "Cotton Shirt" },
                { Group: "LowerClothes", Name: "Latex Pants" },
            ],
        };
        assert.deepEqual(getMissingLatexSlotsTest(char), ["UpperClothes"]);
    });

    it("ignores non-clothing slots even if non-latex", () => {
        const char: MockCharacter = {
            items: [
                { Group: "HairFront", Name: "Normal Hair" },
                { Group: "UpperClothes", Name: "Normal Shirt" },
            ],
        };
        const missing = getMissingLatexSlotsTest(char);
        assert.ok(missing.includes("UpperClothes"));
        assert.ok(!missing.includes("HairFront"));
    });
});

// ── 3. Offense tier resolution (pure logic) ──────────────────────────────────

type OffenseAction = "warn" | "kick" | "tie_up" | "ban";

interface OffenseTier {
    offense_count: number;
    action: OffenseAction;
    message?: string;
}

function resolveOffenseTierAction(
    count: number,
    tiers: OffenseTier[],
): OffenseAction | null {
    const sorted = [...tiers].sort((a, b) => b.offense_count - a.offense_count);
    for (const tier of sorted) {
        if (count >= tier.offense_count) return tier.action;
    }
    return null;
}

describe("resolveOffenseTierAction", () => {
    const tiers: OffenseTier[] = [
        { offense_count: 1, action: "warn" },
        { offense_count: 2, action: "kick" },
        { offense_count: 3, action: "tie_up" },
        { offense_count: 5, action: "ban" },
    ];

    it("returns null for 0 offenses when no tier matches", () => {
        assert.equal(resolveOffenseTierAction(0, tiers), null);
    });

    it("resolves warn at count 1", () => {
        assert.equal(resolveOffenseTierAction(1, tiers), "warn");
    });

    it("resolves kick at count 2", () => {
        assert.equal(resolveOffenseTierAction(2, tiers), "kick");
    });

    it("resolves tie_up at count 3 and 4", () => {
        assert.equal(resolveOffenseTierAction(3, tiers), "tie_up");
        assert.equal(resolveOffenseTierAction(4, tiers), "tie_up");
    });

    it("resolves ban at count 5 and above", () => {
        assert.equal(resolveOffenseTierAction(5, tiers), "ban");
        assert.equal(resolveOffenseTierAction(99, tiers), "ban");
    });

    it("returns null with empty tiers list", () => {
        assert.equal(resolveOffenseTierAction(5, []), null);
    });
});

// ── 4. compileChatFilters ─────────────────────────────────────────────────

import { compileChatFilters } from "../bin/games/voidprison/persistence";

describe("compileChatFilters", () => {
    it("compiles valid patterns into RegExp instances", () => {
        const result = compileChatFilters([
            { pattern: "badword", action: "warn" },
            { pattern: "\\bspam\\b", action: "kick" },
        ]);
        assert.equal(result.length, 2);
        assert.ok(result[0]!.re instanceof RegExp);
        assert.ok(result[1]!.re instanceof RegExp);
    });

    it("ignores entries with empty pattern", () => {
        const result = compileChatFilters([
            { pattern: "", action: "warn" },
            { pattern: "valid", action: "kick" },
        ]);
        assert.equal(result.length, 1);
    });

    it("skips invalid regex patterns without throwing", () => {
        const result = compileChatFilters([
            { pattern: "(unclosed", action: "ban" },
            { pattern: "good", action: "warn" },
        ]);
        assert.equal(result.length, 1);
        assert.equal(result[0]!.action, "warn");
    });

    it("compiled regex is case-insensitive", () => {
        const [filter] = compileChatFilters([{ pattern: "hello", action: "warn" }]);
        assert.ok(filter!.re.test("HELLO"));
        assert.ok(filter!.re.test("Hello World"));
        assert.ok(!filter!.re.test("goodbye"));
    });

    it("preserves action and reason", () => {
        const [filter] = compileChatFilters([
            { pattern: "x", action: "ban", reason: "testing" },
        ]);
        assert.equal(filter!.action, "ban");
        assert.equal(filter!.reason, "testing");
    });

    it("defaults reason to empty string when absent", () => {
        const [filter] = compileChatFilters([{ pattern: "x", action: "warn" }]);
        assert.equal(filter!.reason, "");
    });

    it("returns empty array for empty input", () => {
        assert.deepEqual(compileChatFilters([]), []);
    });
});

// ── 5. isWithinSchedule ──────────────────────────────────────────────────

import { isWithinSchedule } from "../bin/games/voidprison/persistence";
import type { ScheduleWindow } from "../bin/config";

describe("isWithinSchedule", () => {
    /** Build a fixed UTC date: Sunday 14:30. */
    function makeSundayAt(hours: number, minutes: number): Date {
        const d = new Date(0);
        d.setUTCFullYear(2024, 0, 7); // 2024-01-07 is a Sunday
        d.setUTCHours(hours, minutes, 0, 0);
        return d;
    }

    /** Override Date.now / new Date() for a specific time, run fn, then restore. */
    function withFixedTime(date: Date, fn: () => void): void {
        const OrigDate = global.Date;
        class FakeDate extends Date {
            constructor(...args: ConstructorParameters<typeof Date>) {
                if (args.length === 0) {
                    super(date.getTime());
                } else {
                    // @ts-expect-error spread
                    super(...args);
                }
            }
            static now(): number { return date.getTime(); }
        }
        // @ts-expect-error patching global
        global.Date = FakeDate;
        try { fn(); } finally { global.Date = OrigDate; }
    }

    it("returns true when current time falls within an open window", () => {
        const windows: ScheduleWindow[] = [
            { days: [0], open: "12:00", close: "18:00" }, // Sunday 12-18 UTC
        ];
        withFixedTime(makeSundayAt(14, 30), () => {
            assert.ok(isWithinSchedule(windows, "UTC"));
        });
    });

    it("returns false when current time is outside all windows", () => {
        const windows: ScheduleWindow[] = [
            { days: [0], open: "12:00", close: "14:00" },
        ];
        withFixedTime(makeSundayAt(15, 0), () => {
            assert.ok(!isWithinSchedule(windows, "UTC"));
        });
    });

    it("returns false when day does not match any window", () => {
        const windows: ScheduleWindow[] = [
            { days: [1, 2, 3, 4, 5], open: "00:00", close: "23:59" }, // Mon-Fri all day
        ];
        withFixedTime(makeSundayAt(10, 0), () => {
            assert.ok(!isWithinSchedule(windows, "UTC"));
        });
    });

    it("handles windows that cross midnight (e.g. 22:00–02:00)", () => {
        const windows: ScheduleWindow[] = [
            { days: [0], open: "22:00", close: "02:00" },
        ];
        // 23:00 Sunday → inside
        withFixedTime(makeSundayAt(23, 0), () => {
            assert.ok(isWithinSchedule(windows, "UTC"));
        });
        // 10:00 Sunday → outside
        withFixedTime(makeSundayAt(10, 0), () => {
            assert.ok(!isWithinSchedule(windows, "UTC"));
        });
    });

    it("returns false for empty windows list", () => {
        withFixedTime(makeSundayAt(12, 0), () => {
            assert.ok(!isWithinSchedule([], "UTC"));
        });
    });
});

// ── 6. initDataDir + migration ────────────────────────────────────────────

import { initDataDir, EVENTS_FILE, NOTES_FILE } from "../bin/games/voidprison/persistence";
import { mkdtempSync, writeFileSync, existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

describe("initDataDir", () => {
    it("creates the data directory when it does not exist", () => {
        const base = mkdtempSync(join(tmpdir(), "vop-test-"));
        const newDir = join(base, "data");
        try {
            initDataDir(newDir, false);
            assert.ok(existsSync(newDir), "data directory should be created");
        } finally {
            rmSync(base, { recursive: true, force: true });
        }
    });

    it("updates EVENTS_FILE and NOTES_FILE to point inside the data dir", () => {
        const base = mkdtempSync(join(tmpdir(), "vop-test-"));
        try {
            initDataDir(base, false);
            assert.ok(EVENTS_FILE.startsWith(base), `EVENTS_FILE should be inside ${base}`);
            assert.ok(NOTES_FILE.startsWith(base), `NOTES_FILE should be inside ${base}`);
        } finally {
            rmSync(base, { recursive: true, force: true });
        }
    });

    it("migrates files from legacy dir when they exist and destination is absent", () => {
        const legacyDir = mkdtempSync(join(tmpdir(), "vop-legacy-"));
        const dest = mkdtempSync(join(tmpdir(), "vop-dest-"));
        // Write fake legacy events and notes files
        const legacyEvents = '[{"test":true}]';
        writeFileSync(join(legacyDir, "vop_events.json"), legacyEvents);
        writeFileSync(join(legacyDir, "vop_notes.json"), '{"12345":"test note"}');

        try {
            initDataDir(dest, true, legacyDir);
            // File paths should point inside dest
            assert.ok(EVENTS_FILE.startsWith(dest));
            // Migrated content should be identical to source
            const migratedEvents = readFileSync(join(dest, "vop_events.json"), "utf-8");
            assert.equal(migratedEvents, legacyEvents);
            const migratedNotes = readFileSync(join(dest, "vop_notes.json"), "utf-8");
            assert.equal(migratedNotes, '{"12345":"test note"}');
        } finally {
            rmSync(legacyDir, { recursive: true, force: true });
            rmSync(dest, { recursive: true, force: true });
        }
    });

    it("does not overwrite existing files during migration", () => {
        const legacyDir = mkdtempSync(join(tmpdir(), "vop-legacy-"));
        const dest = mkdtempSync(join(tmpdir(), "vop-dest-"));
        const existingContent = '[{"existing":true}]';
        const legacyContent = '[{"legacy":true}]';
        // Pre-create the destination file
        writeFileSync(join(dest, "vop_events.json"), existingContent);
        // Write a legacy file too
        writeFileSync(join(legacyDir, "vop_events.json"), legacyContent);

        try {
            initDataDir(dest, true, legacyDir);
            // Destination file must not be overwritten
            const content = readFileSync(join(dest, "vop_events.json"), "utf-8");
            assert.equal(content, existingContent);
        } finally {
            rmSync(legacyDir, { recursive: true, force: true });
            rmSync(dest, { recursive: true, force: true });
        }
    });
});

// ── 7. isInCellZone ───────────────────────────────────────────────────────

import { isInCellZone, isInOrNearCellZone } from "../bin/games/voidprison/cells";
import type { CellZone } from "../bin/config";

describe("isInCellZone", () => {
    const zone: CellZone = { id: "c1", x: 2, y: 3, width: 3, height: 2 };

    it("returns true for the top-left corner", () => {
        assert.ok(isInCellZone(zone, { X: 2, Y: 3 }));
    });

    it("returns true for the bottom-right interior tile", () => {
        // width=3 → columns 2,3,4; height=2 → rows 3,4
        assert.ok(isInCellZone(zone, { X: 4, Y: 4 }));
    });

    it("returns false for the tile just past the right edge", () => {
        assert.ok(!isInCellZone(zone, { X: 5, Y: 3 }));
    });

    it("returns false for the tile just past the bottom edge", () => {
        assert.ok(!isInCellZone(zone, { X: 2, Y: 5 }));
    });

    it("returns false when entirely outside", () => {
        assert.ok(!isInCellZone(zone, { X: 0, Y: 0 }));
    });

    it("defaults width and height to 1 when absent", () => {
        const tiny: CellZone = { id: "t", x: 5, y: 5 };
        assert.ok(isInCellZone(tiny, { X: 5, Y: 5 }));
        assert.ok(!isInCellZone(tiny, { X: 6, Y: 5 }));
        assert.ok(!isInCellZone(tiny, { X: 5, Y: 6 }));
    });
});

// ── 8. isInOrNearCellZone ─────────────────────────────────────────────────

describe("isInOrNearCellZone", () => {
    const zone: CellZone = { id: "c2", x: 4, y: 4, width: 2, height: 2 };

    it("returns true for a tile inside the zone", () => {
        assert.ok(isInOrNearCellZone(zone, { X: 4, Y: 4 }, 1));
    });

    it("returns true for a tile exactly padding tiles outside", () => {
        // zone x range [4,6); with padding 2 → [2,8)
        assert.ok(isInOrNearCellZone(zone, { X: 2, Y: 4 }, 2));
        assert.ok(isInOrNearCellZone(zone, { X: 4, Y: 2 }, 2));
    });

    it("returns false for a tile one beyond the padding", () => {
        assert.ok(!isInOrNearCellZone(zone, { X: 1, Y: 4 }, 2));
        assert.ok(!isInOrNearCellZone(zone, { X: 4, Y: 1 }, 2));
    });

    it("with padding=0 behaves identically to isInCellZone", () => {
        assert.ok(isInOrNearCellZone(zone, { X: 4, Y: 4 }, 0));
        assert.ok(!isInOrNearCellZone(zone, { X: 3, Y: 4 }, 0));
    });
});
