import { decompressFromBase64 } from "lz-string";
import { ChatRoomMapViewTileList } from "../src/bcdata/ChatRoomMap";

const MAP_WIDTH = 40;

interface MapDataBundle {
    Tiles?: string;
    Objects?: string;
}

export interface MinimapPayload {
    source: "live" | "config";
    width: number;
    height: number;
    cells: string;
}

function classifyCell(tileId: number, objectId: number): string {
    const tile = ChatRoomMapViewTileList.find((entry) => entry.ID === tileId);
    const isWall = tile?.Type === "Wall";

    if (isWall) {
        if (objectId === 4013) return "b";
        if (objectId === 4014) return "s";
        if (objectId === 4015) return "g";
        if (objectId >= 4000 && objectId <= 4099) return "+";
        return "#";
    }

    if (objectId === 160) return "1";
    if (objectId === 162) return "2";
    if (objectId === 164) return "3";
    return ".";
}

export function buildMinimapFromMapData(
    mapData: MapDataBundle | null | undefined,
    source: "live" | "config",
): MinimapPayload | null {
    if (!mapData?.Tiles || mapData.Tiles.length === 0) return null;

    const totalTiles = mapData.Tiles.length;
    const height = Math.ceil(totalTiles / MAP_WIDTH);
    let cells = "";

    for (let index = 0; index < totalTiles; index++) {
        const tileId = mapData.Tiles.charCodeAt(index);
        const objectId =
            mapData.Objects && index < mapData.Objects.length
                ? mapData.Objects.charCodeAt(index)
                : 0;
        cells += classifyCell(tileId, objectId);
    }

    return {
        source,
        width: MAP_WIDTH,
        height,
        cells,
    };
}

export function buildMinimapFromMapCode(
    mapCode: string | null | undefined,
    source: "live" | "config" = "config",
): MinimapPayload | null {
    if (!mapCode || !mapCode.trim()) return null;

    try {
        // BC exports map codes as "<main_data>@<minimap_data>"; only the part
        // before the "@" is the actual LZ-compressed map JSON.
        const code = mapCode.trim().includes("@")
            ? mapCode.trim().split("@")[0]
            : mapCode.trim();
        const decoded = decompressFromBase64(code);
        if (!decoded) return null;
        return buildMinimapFromMapData(
            JSON.parse(decoded) as MapDataBundle,
            source,
        );
    } catch {
        return null;
    }
}
