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

import lzString from "lz-string";
import { API_Character } from "./apiCharacter.ts";
import { API_Chatroom_Data } from "./apiChatroom.ts";
import { API_Connector } from "./apiConnector.ts";
import { EventEmitter } from "node:events";
import {
    ChatRoomMapViewObjectList,
    ChatRoomMapViewTileList,
} from "./bcdata/ChatRoomMap.ts";

export interface MapRegion {
    TopLeft: ChatRoomMapPos;
    BottomRight: ChatRoomMapPos;
}

/** The width of a BC chat-room map in tiles. Used to convert (X, Y) to a flat index: X + Y * MAP_WIDTH. */
const MAP_WIDTH = 40;

function mapTileByName(name: string): ChatRoomMapTile | null {
    return ChatRoomMapViewTileList.find((tile) => tile.Style === name) ?? null;
}

function mapObjectByName(name: string): ChatRoomMapObject | null {
    return (
        ChatRoomMapViewObjectList.find((tile) => tile.Style === name) ?? null
    );
}

interface TileTrigger {
    prevPos?: ChatRoomMapPos;
    callback: TriggerCallback;
}

interface RegionTrigger {
    region: MapRegion;
    callback: TriggerCallback;
}

type TriggerCallback = (char: API_Character, prevPos: ChatRoomMapPos) => void;

export function positionEquals(a: ChatRoomMapPos, b: ChatRoomMapPos): boolean {
    return a.X === b.X && a.Y === b.Y;
}

export function positionIsInRegion(
    pos: ChatRoomMapPos,
    region: MapRegion,
): boolean {
    return (
        pos.X >= region.TopLeft.X &&
        pos.X <= region.BottomRight.X &&
        pos.Y >= region.TopLeft.Y &&
        pos.Y <= region.BottomRight.Y
    );
}

export function makeDoorRegion(
    pos: ChatRoomMapPos,
    above: boolean,
    below: boolean,
): MapRegion {
    const region = {
        TopLeft: Object.assign({}, pos),
        BottomRight: Object.assign({}, pos),
    };

    if (above) region.TopLeft.Y--;
    if (below) region.BottomRight.Y++;

    return region;
}

interface MapEvents {
    /**
     * Fired after the room's MapData has been updated (e.g. after a full room
     * sync that changes the Objects/Tiles layers).
     * @param prevObjects The Objects layer string **before** the update, or
     *   undefined if no previous snapshot was available.
     */
    MapUpdate: [prevObjects: string | undefined];
    /**
     * Fired whenever a character's map position changes.
     * @param character The character that moved (already at their new position).
     * @param prevPos The position the character occupied before this move.
     * Tile and region triggers are evaluated before this event fires, so
     * listeners receive the move only after any trigger-based side effects
     * (e.g. wall-phase detection) have already run.
     */
    CharacterMove: [character: API_Character, prevPos: ChatRoomMapPos];
}

export class API_Map extends EventEmitter<MapEvents> {
    private updateTask: NodeJS.Immediate | undefined;
    private tileTriggers = new Map<number, TileTrigger[]>();
    private enterRegionTriggers: RegionTrigger[] = [];
    private leaveRegionTriggers: RegionTrigger[] = [];

    constructor(
        private conn: API_Connector,
        private roomData: API_Chatroom_Data,
    ) {
        super();
    }

    public setMapFromString(mapDataBundle: string): void {
        const mapData = JSON.parse(
            lzString.decompressFromBase64(mapDataBundle),
        );
        this.setMapFromData(mapData);
    }

    public setMapFromData(mapData: ServerChatRoomMapData): void {
        Object.assign(this.roomData, { MapData: mapData });
        this.queueUpdate();
    }

    public get mapData(): ServerChatRoomMapData | undefined {
        return this.roomData.MapData;
    }

    public set mapData(data: ServerChatRoomMapData | undefined) {
        this.roomData.MapData = data;
    }

    public addTileTrigger(
        where: ChatRoomMapPos,
        callback: TriggerCallback,
        prevPos?: ChatRoomMapPos,
    ): void {
        const pos = where.X + where.Y * MAP_WIDTH;
        const list = this.tileTriggers.get(pos) ?? [];
        list.push({ prevPos, callback });
        this.tileTriggers.set(pos, list);
    }

    public addEnterRegionTrigger(
        region: MapRegion,
        callback: TriggerCallback,
    ): void {
        this.enterRegionTriggers.push({ region, callback });
    }

    public removeEnterRegionTrigger(callback: TriggerCallback): void {
        this.enterRegionTriggers = this.enterRegionTriggers.filter(
            (trigger) => trigger.callback !== callback,
        );
    }

    public addLeaveRegionTrigger(
        region: MapRegion,
        callback: TriggerCallback,
    ): void {
        this.leaveRegionTriggers.push({ region, callback });
    }

    public removeLeaveRegionTrigger(callback: TriggerCallback): void {
        this.leaveRegionTriggers = this.enterRegionTriggers.filter(
            (trigger) => trigger.callback !== callback,
        );
    }

    public removeTileTrigger(
        x: number,
        y: number,
        callback: TriggerCallback,
    ): void {
        const pos = x + y * MAP_WIDTH;
        const list = this.tileTriggers.get(pos);
        if (!list) return;

        const idx = list.findIndex((trigger) => trigger.callback === callback);
        if (idx < 0) return;

        list.splice(idx, 1);
        if (list.length === 0) {
            this.tileTriggers.delete(pos);
        } else {
            this.tileTriggers.set(pos, list);
        }
    }

    public setTile(pos: ChatRoomMapPos, tileName: string): void {
        if (!this.mapData) return;

        const tile = mapTileByName(tileName);
        if (!tile) return;

        const tileNum = pos.X + pos.Y * MAP_WIDTH;
        this.mapData.Tiles =
            this.mapData.Tiles?.substring(0, tileNum) +
            String.fromCharCode(tile.ID) +
            this.mapData.Tiles?.substring(tileNum + 1);

        this.queueUpdate();
    }

    /** Returns the tile at the given position, or null if the position is out of bounds or map data is unavailable. */
    public getTile(pos: ChatRoomMapPos): ChatRoomMapTile | null {
        if (!this.mapData?.Tiles) return null;
        const tileNum = pos.X + pos.Y * MAP_WIDTH;
        const tileId = this.mapData.Tiles.charCodeAt(tileNum);
        return ChatRoomMapViewTileList.find((t) => t.ID === tileId) ?? null;
    }

    /**
     * Returns true if the given position is a solid wall that cannot be walked
     * through. A position is only solid when the Tiles layer contains a
     * Type === "Wall" tile AND the Objects layer does not contain a
     * Type === "WallPath" tile (door) at the same position.
     *
     * In BC's map format, doors are stored as WallPath entries in the Objects
     * layer while the underlying Tiles layer still holds the original Wall
     * tile. Both layers must therefore be checked to correctly distinguish a
     * solid wall from an open (or openable) doorway.
     *
     * Returns false when no map data is loaded.
     */
    public isWallTile(pos: ChatRoomMapPos): boolean {
        if (!this.mapData?.Tiles) return false;
        const tileNum = pos.X + pos.Y * MAP_WIDTH;

        // Must be a registered Wall tile in the floor/wall layer.
        const tileId = this.mapData.Tiles.charCodeAt(tileNum);
        const tile = ChatRoomMapViewTileList.find((t) => t.ID === tileId) ?? null;
        if (tile === null || tile.Type !== "Wall") return false;

        // If a WallPath (door) object is overlaid on this wall position, the
        // player can legitimately walk through it — do not flag as a wall.
        // WallPath IDs occupy the 4000–4099 range in ChatRoomMapViewTileList.
        const objId = this.mapData.Objects?.charCodeAt(tileNum) ?? 0;
        if (objId >= 4000 && objId <= 4099) return false;

        return true;
    }

    /**
     * If the position has a key-locked door in the Objects layer, returns
     * "bronze", "silver", or "gold" identifying the required key type.
     * Returns null if the position is not a key-locked door.
     */
    public getLockedDoorKeyType(
        pos: ChatRoomMapPos,
    ): "bronze" | "silver" | "gold" | null {
        if (!this.mapData?.Tiles || !this.mapData?.Objects) return null;
        const tileNum = pos.X + pos.Y * MAP_WIDTH;

        // The position must be a wall tile.
        const tileId = this.mapData.Tiles.charCodeAt(tileNum);
        const tile =
            ChatRoomMapViewTileList.find((t) => t.ID === tileId) ?? null;
        if (tile === null || tile.Type !== "Wall") return null;

        const objId = this.mapData.Objects.charCodeAt(tileNum);
        if (objId === 4013) return "bronze";
        if (objId === 4014) return "silver";
        if (objId === 4015) return "gold";
        return null;
    }

    /**
     * If the position has a key-pickup floor item in the Objects layer, returns
     * "bronze", "silver", or "gold" identifying the key type.
     * Returns null if the position does not contain a key pickup item.
     *
     * Note: key pickup items (IDs 160/162/164) are floor decorations that can
     * appear on any tile type, so the Tiles layer does not need to be checked.
     */
    public getKeyPickupType(
        pos: ChatRoomMapPos,
    ): "bronze" | "silver" | "gold" | null {
        if (!this.mapData?.Objects) return null;
        const tileNum = pos.X + pos.Y * MAP_WIDTH;
        const objId = this.mapData.Objects.charCodeAt(tileNum);
        if (objId === 160) return "bronze";
        if (objId === 162) return "silver";
        if (objId === 164) return "gold";
        return null;
    }

    public getObject(pos: ChatRoomMapPos): string | null {
        if (!this.mapData) return "";

        const tileNum = pos.X + pos.Y * MAP_WIDTH;
        const objID = this.mapData.Objects?.charCodeAt(tileNum);
        const obj = ChatRoomMapViewObjectList.find((o) => o.ID === objID);
        return obj?.Style ?? null;
    }

    public setObject(pos: ChatRoomMapPos, objectName: string): void {
        if (!this.mapData?.Objects) return;

        const tile = mapObjectByName(objectName);
        if (!tile) return;

        const tileNum = pos.X + pos.Y * MAP_WIDTH;
        this.mapData.Objects =
            this.mapData.Objects.substring(0, tileNum) +
            String.fromCharCode(tile.ID) +
            this.mapData.Objects.substring(tileNum + 1);

        this.queueUpdate();
    }

    /** Remove the map object at the given position (sets object ID to 0). */
    public clearObject(pos: ChatRoomMapPos): void {
        if (!this.mapData?.Objects) return;
        const tileNum = pos.X + pos.Y * MAP_WIDTH;
        this.mapData.Objects =
            this.mapData.Objects.substring(0, tileNum) +
            String.fromCharCode(0) +
            this.mapData.Objects.substring(tileNum + 1);
        this.queueUpdate();
    }

    public onCharacterMove(
        character: API_Character,
        prevPos: ChatRoomMapPos,
    ): void {
        // maybe? if necessary?
        //this.emit("CharacterMapMove", this.getCharacter(memberNumber));
        if (
            character.MapPos.X === prevPos.X &&
            character.MapPos.Y === prevPos.Y
        ) {
            console.log(`Discarding duplicate move event for ${character}`);
            return;
        }

        const tileTriggers = this.tileTriggers.get(
            character.X + character.Y * MAP_WIDTH,
        );
        if (tileTriggers) {
            for (const trigger of tileTriggers) {
                if (
                    trigger.prevPos === undefined ||
                    positionEquals(prevPos, trigger.prevPos)
                ) {
                    trigger.callback(character, prevPos);
                }
            }
        }

        for (const trigger of this.enterRegionTriggers) {
            if (
                positionIsInRegion(character.MapPos, trigger.region) &&
                !positionIsInRegion(prevPos, trigger.region)
            ) {
                trigger.callback(character, prevPos);
            }
        }

        for (const trigger of this.leaveRegionTriggers) {
            if (
                !positionIsInRegion(character.MapPos, trigger.region) &&
                positionIsInRegion(prevPos, trigger.region)
            ) {
                trigger.callback(character, prevPos);
            }
        }

        this.emit("CharacterMove", character, prevPos);
    }

    public onMapUpdate(prevObjects?: string): void {
        this.emit("MapUpdate", prevObjects);
    }

    private queueUpdate(): void {
        if (this.updateTask) return;

        this.updateTask = setImmediate(this.doUpdate);
    }

    private doUpdate = (): void => {
        this.updateTask = undefined;
        this.conn.ChatRoomUpdate(this.roomData);
    };
}
