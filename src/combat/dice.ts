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

import type { RollResult } from "./types.ts";

/**
 * Roll a single die with the given number of sides (1 – N, uniform).
 */
export function rollDie(sides: number): number {
    if (sides < 1) throw new RangeError(`sides must be >= 1, got ${sides}`);
    return Math.floor(Math.random() * sides) + 1;
}

/**
 * Roll `count` dice of `sides` sides each and return all individual results.
 */
export function rollDice(count: number, sides: number): number[] {
    if (count < 1) throw new RangeError(`count must be >= 1, got ${count}`);
    return Array.from({ length: count }, () => rollDie(sides));
}

/**
 * Roll a single die of `sides` sides and apply an additive `modifier`.
 */
export function rollWithModifier(sides: number, mod: number): RollResult {
    const roll = rollDie(sides);
    return { roll, modifier: mod, total: roll + mod };
}

/**
 * Format a RollResult into a human-readable string.
 *
 * Examples:
 *   formatRoll({ roll: 14, modifier: 3, total: 17 }, 20)  → "🎲 d20: 14 + 3 = 17"
 *   formatRoll({ roll: 6,  modifier: 0, total: 6  }, 6)   → "🎲 d6: 6 = 6"
 */
export function formatRoll(result: RollResult, sides?: number): string {
    const sideStr = sides !== undefined ? `d${sides}` : "die";
    if (result.modifier === 0) {
        return `🎲 ${sideStr}: ${result.roll} = ${result.total}`;
    }
    const sign = result.modifier >= 0 ? "+" : "";
    return `🎲 ${sideStr}: ${result.roll} ${sign}${result.modifier} = ${result.total}`;
}
