import * as http from "http";
import { ConfigFile } from "../../config";
import { Registry } from "prom-client";
import { VopApiClient } from "../../games/vopApi";

export interface Session {
    wardenId: number;
    username: string;
    expires: number;
    loginAt: number;
    lastActivity: number;
    isViewer: boolean;
}

export type AdminTabKey = "dashboard" | "players" | "config" | "reports" | "system";
export type AdminDensity = "comfortable" | "compact";
export type AdminLayoutPreset = "classic" | "focus" | "operations";

export interface AdminPrefs {
    theme?: string;
    defaultTab?: AdminTabKey;
    metricsOpen?: boolean;
    density?: AdminDensity;
    layoutPreset?: AdminLayoutPreset;
}

export interface AdminPrefsStore {
    version: 2;
    wardens: Record<string, AdminPrefs>;
    legacy?: AdminPrefs;
}

export interface PendingAppeal {
    id: string;
    memberNumber: number;
    playerName: string;
    reason: string;
    timestamp: number;
    status: "pending" | "approved" | "denied";
    resolvedBy?: string;
    resolvedAt?: number;
}

export interface ShiftNote {
    id: string;
    text: string;
    warden: string;
    timestamp: number;
}

export interface RouteHelpers {
    gameType: string;
    json: (res: http.ServerResponse, code: number, data: unknown) => void;
    body: (req: http.IncomingMessage) => Promise<string>;
    safeErrorMsg: (e: unknown) => string;
    isSafeRegex: (pattern: string) => boolean;
    readGameStatus: () => Record<string, unknown> | null;
    broadcastSse: (payload: string) => void;
    sseClients: Set<http.ServerResponse>;
    sendDiscordWebhook: (webhookUrl: string, payload: object) => Promise<void>;
    readConfig: () => Promise<ConfigFile>;
    saveConfig: (cfg: ConfigFile) => Promise<void>;
    sendCommand: (cmds: Array<Record<string, unknown>>) => void;
    vopDbPath: string | null;
    discordWebhookUrl: string | null;
    adminPrefsDbPath: string | null;
    metricsRegistry: Registry;
    metricsToken: string | undefined;
    sessions: Map<string, Session>;
    botIsActive: () => Promise<{ active: boolean; status: string }>;
    botLogs: (lines?: number) => Promise<string[]>;
    botControl: (action: "start" | "stop" | "restart") => Promise<void>;
    loadAdminPrefsForSession: (dbPath: string | null, session: Session) => Promise<AdminPrefs>;
    writeAdminPrefsToDb: (dbPath: string, session: Session, prefs: AdminPrefs) => Promise<AdminPrefs>;
    sanitizeAdminPrefs: (input: unknown) => AdminPrefs;
    readAdminPrefsStore: () => AdminPrefsStore;
    writeAdminPrefsStore: (store: AdminPrefsStore) => void;
    loadAppeals: () => PendingAppeal[];
    saveAppeals: (appeals: PendingAppeal[]) => void;
    loadShiftNotes: () => ShiftNote[];
    saveShiftNotes: (notes: ShiftNote[]) => void;
    appendAppeal: (appeal: Omit<PendingAppeal, "id" | "status">) => PendingAppeal;
    getVopClient: (cfg: ConfigFile) => VopApiClient | null;
}
