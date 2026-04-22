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
 * Pure geometry helpers for cell-zone calculations.
 * These functions are stateless and have no external dependencies, making
 * them easy to unit-test in isolation.
 */

import { CellZone } from "../../config/index.ts";

/**
 * Returns true if `pos` lies within the rectangular area of `zone`.
 * The rectangle is half-open: [x, x+w) × [y, y+h).
 */
export function isInCellZone(zone: CellZone, pos: { X: number; Y: number }): boolean {
    const w = zone.width ?? 1;
    const h = zone.height ?? 1;
    return (
        pos.X >= zone.x &&
        pos.X < zone.x + w &&
        pos.Y >= zone.y &&
        pos.Y < zone.y + h
    );
}

/**
 * Returns true if `pos` lies within the cell zone rectangle *or* within
 * `paddingTiles` tiles outside it on any side.
 */
export function isInOrNearCellZone(
    zone: CellZone,
    pos: { X: number; Y: number },
    paddingTiles: number,
): boolean {
    const w = zone.width ?? 1;
    const h = zone.height ?? 1;
    return (
        pos.X >= zone.x - paddingTiles &&
        pos.X < zone.x + w + paddingTiles &&
        pos.Y >= zone.y - paddingTiles &&
        pos.Y < zone.y + h + paddingTiles
    );
}
