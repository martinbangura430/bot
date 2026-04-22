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

export interface DiscordConfig {
    /** Discord webhook URL to post notifications to. */
    webhook_url: string;
    /**
     * Discord bot token.  When set, the bot will listen for replies to release
     * request messages and forward them in-game to the requesting player.
     *
     * The bot must be a member of the server and have the **Message Content**
     * privileged intent enabled in the Discord Developer Portal
     * (https://discord.com/developers/applications → your app → Bot → Privileged
     * Gateway Intents → Message Content Intent).
     */
    bot_token?: string;
    /**
     * When true, a shift summary embed is posted to Discord whenever a warden
     * logs out of the admin panel.  Default: false.
     */
    shift_reports?: boolean;
    /**
     * List of Discord DM alert targets.  Each entry specifies a Discord user ID
     * and the event action types that should trigger a DM to that user.
     * Requires `bot_token` to be set (DMs are sent via the bot).
     * Example: [{ "discord_user_id": "123456789", "events": ["auto_ban", "escaped_alert"] }]
     */
    dm_alerts?: Array<{ discord_user_id: string; events: string[] }>;
    /**
     * Discord Guild (server) ID.  When set together with `bot_token`, the bot
     * will register guild-scoped slash commands (`/vop kick`, `/vop warn`,
     * `/vop lookup`) so wardens can moderate from Discord.
     * Example: "123456789012345678"
     */
    slash_commands_guild_id?: string;
    /**
     * When set, DM alerts are batched over this many minutes into a single embed
     * before being sent.  Prevents high-volume rooms from flooding Discord DMs
     * with one message per event.  0 or absent = send immediately (default).
     */
    dm_digest_minutes?: number;
    /**
     * When true, multi-step enforcement events for the same player (warn → kick → ban)
     * are posted into a single Discord thread rather than separate embed messages.
     * Requires `bot_token` and a channel that supports threads.
     * Default: false.
     */
    thread_per_incident?: boolean;
}

/** Embed colors for different enforcement action types. */
const ACTION_COLORS: Record<string, number> = {
    kick: 0xe67e22, // orange
    auto_ban: 0xe74c3c, // red
    ban_add: 0xe74c3c, // red
    ban_remove: 0x2ecc71, // green
    escaped_alert: 0xe74c3c, // red
    wall_phase_warn: 0xe67e22, // orange
    wall_phase_kick: 0xe74c3c, // red
    allowlist_add: 0x2ecc71, // green
    allowlist_remove: 0xe67e22, // orange
    manual_warn: 0xe67e22, // orange
    pardon: 0x2ecc71, // green
    release_request: 0xf1c40f, // yellow
    default: 0x5865f2, // Discord blurple
};

interface DiscordEmbed {
    title?: string;
    description?: string;
    color?: number;
    timestamp?: string;
    fields?: Array<{ name: string; value: string; inline?: boolean }>;
}

interface PendingRelease {
    memberNumber: number;
    playerName: string;
    timestamp: number;
}

/** How long to remember a pending release request (24 hours). */
const PENDING_RELEASE_TTL_MS = 24 * 60 * 60 * 1000;

/** A single DM alert event buffered for digest delivery. */
interface DigestEntry {
    action: string;
    description: string;
    userId: string;
    ts: number;
}

/**
 * Sends Discord webhook notifications for bot events and, when a bot token is
 * configured, listens for replies to release-request messages so they can be
 * forwarded back to the requesting player in-game.
 */
export class DiscordNotifier {
    private readonly webhookUrl: string;
    // Holds the discord.js Client instance when bot_token is configured.
    // Typed as `object` so discord.js is never statically imported (it is
    // optional — users without a bot_token do not need the package installed).
    private client: object | null = null;
    private readonly pendingReleases = new Map<string, PendingRelease>();
    /** DM alert targets loaded from config. */
    private readonly dmAlerts: Array<{ discord_user_id: string; events: string[] }>;
    /** Guild ID for slash command registration (optional). */
    private readonly slashCommandsGuildId: string | undefined;
    /** DM digest: buffer of pending entries per user, flushed on a timer. */
    private readonly dmDigestBuffer = new Map<string, DigestEntry[]>();
    private dmDigestTimer: ReturnType<typeof setTimeout> | null = null;
    private readonly dmDigestMs: number;
    /** Whether to post enforcement events for the same player into a Discord thread. */
    private readonly threadPerIncident: boolean;
    /** Active thread IDs keyed by member number string (requires bot_token + thread support). */
    private readonly incidentThreads = new Map<string, string>();

    /**
     * Callback invoked when a warden replies to a release request on Discord.
     * Set this from VoidPrison to whisper the reply to the requesting player.
     *
     * @param memberNumber - BC member number of the player who requested release
     * @param text         - The warden's reply text
     * @param wardenName   - Display name of the warden who replied (server nickname → global display name → username)
     */
    public onReleaseReply:
        | ((
              memberNumber: number,
              text: string,
              wardenName: string,
          ) => void)
        | null = null;

    /**
     * Callback invoked when a warden issues a slash command from Discord.
     * action is one of: "kick" | "warn" | "lookup"
     */
    public onSlashCommand:
        | ((
              action: "kick" | "warn" | "lookup",
              memberNumber: number,
              reason: string | undefined,
              respondFn: (msg: string) => Promise<void>,
          ) => void)
        | null = null;

    constructor(cfg: DiscordConfig) {
        this.webhookUrl = cfg.webhook_url;
        this.dmAlerts = cfg.dm_alerts ?? [];
        this.slashCommandsGuildId = cfg.slash_commands_guild_id;
        this.dmDigestMs = (cfg.dm_digest_minutes ?? 0) * 60_000;
        this.threadPerIncident = cfg.thread_per_incident ?? false;

        if (cfg.bot_token) {
            const token = cfg.bot_token;
            const guildId = this.slashCommandsGuildId;
            void (async () => {
                try {
                    const {
                        Client,
                        GatewayIntentBits,
                        Events,
                        REST,
                        Routes,
                        SlashCommandBuilder,
                        InteractionType,
                    } = await import("discord.js");

                    const client = new Client({
                        intents: [
                            GatewayIntentBits.Guilds,
                            GatewayIntentBits.GuildMessages,
                            GatewayIntentBits.MessageContent,
                        ],
                    });
                    this.client = client;

                    client.on(Events.ClientReady, async (c) => {
                        console.log(
                            `[Discord] Bot logged in as ${c.user.tag} — watching for release-request replies.`,
                        );

                        // Register guild slash commands if guild ID is configured.
                        if (guildId) {
                            try {
                                const vopKick = new SlashCommandBuilder()
                                    .setName("vop-kick")
                                    .setDescription("Kick a player from the Void Prison room")
                                    .addIntegerOption((opt) =>
                                        opt.setName("member").setDescription("BC member number").setRequired(true),
                                    )
                                    .addStringOption((opt) =>
                                        opt.setName("reason").setDescription("Reason (optional)").setRequired(false),
                                    );
                                const vopWarn = new SlashCommandBuilder()
                                    .setName("vop-warn")
                                    .setDescription("Warn a player in the Void Prison room")
                                    .addIntegerOption((opt) =>
                                        opt.setName("member").setDescription("BC member number").setRequired(true),
                                    )
                                    .addStringOption((opt) =>
                                        opt.setName("reason").setDescription("Reason (optional)").setRequired(false),
                                    );
                                const vopLookup = new SlashCommandBuilder()
                                    .setName("vop-lookup")
                                    .setDescription("Look up a player's VOP record")
                                    .addIntegerOption((opt) =>
                                        opt.setName("member").setDescription("BC member number").setRequired(true),
                                    );

                                const rest = new REST({ version: "10" }).setToken(token);
                                await rest.put(
                                    Routes.applicationGuildCommands(c.user.id, guildId),
                                    { body: [vopKick.toJSON(), vopWarn.toJSON(), vopLookup.toJSON()] },
                                );
                                console.log("[Discord] Slash commands registered for guild", guildId);
                            } catch (e) {
                                console.warn("[Discord] Failed to register slash commands:", e);
                            }
                        }
                    });

                    client.on(Events.MessageCreate, (message) => {
                        if (message.author.bot) return;
                        const refId = message.reference?.messageId;
                        if (!refId) return;

                        const pending = this.pendingReleases.get(refId);
                        if (!pending) return;

                        this.onReleaseReply?.(
                            pending.memberNumber,
                            message.content,
                            message.member?.nickname ??
                                message.author.displayName ??
                                message.author.username,
                        );
                    });

                    // Handle slash command interactions.
                    client.on(Events.InteractionCreate, async (interaction) => {
                        if (interaction.type !== InteractionType.ApplicationCommand) return;
                        if (!("commandName" in interaction)) return;

                        const cmdName = (interaction as { commandName: string }).commandName;
                        if (cmdName !== "vop-kick" && cmdName !== "vop-warn" && cmdName !== "vop-lookup") return;

                        const action = cmdName.replace("vop-", "") as "kick" | "warn" | "lookup";
                        const getInt = (name: string): number | null =>
                            (interaction as { options: { getInteger: (n: string) => number | null } })
                                .options.getInteger(name);
                        const getString = (name: string): string | null =>
                            (interaction as { options: { getString: (n: string) => string | null } })
                                .options.getString(name);

                        const mn = getInt("member");
                        if (!mn || mn <= 0) {
                            await (interaction as unknown as { reply: (o: object) => Promise<void> }).reply({
                                content: "❌ Invalid member number.",
                                ephemeral: true,
                            });
                            return;
                        }
                        const reason = getString("reason") ?? undefined;

                        // Defer immediately so we have time to act.
                        try {
                            await (interaction as unknown as { deferReply: (o: object) => Promise<void> }).deferReply({ ephemeral: true });
                        } catch { /* ignore */ }

                        const respondFn = async (msg: string): Promise<void> => {
                            try {
                                await (interaction as unknown as { editReply: (o: object) => Promise<void> }).editReply({ content: msg });
                            } catch { /* ignore */ }
                        };

                        if (this.onSlashCommand) {
                            this.onSlashCommand(action, mn, reason, respondFn);
                        } else {
                            await respondFn("⚠️ Slash command handler not attached yet.");
                        }
                    });

                    await client.login(token);
                } catch (e: unknown) {
                    console.warn(
                        "[Discord] Failed to initialize bot client:",
                        e,
                    );
                }
            })();
        }
    }

    /**
     * Post a release-request embed and, when a bot token is configured, store
     * the returned message ID so that any Discord reply can be forwarded
     * in-game to the requesting player.
     */
    async sendReleaseRequest(
        playerName: string,
        memberNumber: number,
    ): Promise<void> {
        const color = ACTION_COLORS.release_request;
        const embed: DiscordEmbed = {
            title: "🔓 Release Request",
            description: `**${playerName}** (#${memberNumber}) has requested to be released.`,
            color,
            timestamp: new Date().toISOString(),
        };

        const waitParam = this.client ? "?wait=true" : "";
        try {
            const res = await fetch(`${this.webhookUrl}${waitParam}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ embeds: [embed] }),
            });
            if (!res.ok) {
                console.warn(
                    `[Discord] Webhook POST failed: ${res.status} ${res.statusText}`,
                );
                return;
            }

            if (this.client) {
                const msg = (await res.json()) as { id?: string };
                if (msg.id) {
                    // Evict expired entries before inserting to keep the map lean.
                    const now = Date.now();
                    for (const [id, entry] of this.pendingReleases) {
                        if (now - entry.timestamp > PENDING_RELEASE_TTL_MS) {
                            this.pendingReleases.delete(id);
                        }
                    }
                    this.pendingReleases.set(msg.id, {
                        memberNumber,
                        playerName,
                        timestamp: now,
                    });
                }
            }
        } catch (e) {
            console.warn("[Discord] Webhook POST error:", e);
        }
    }

    /**
     * Post a simple text message to the configured webhook channel.
     * Errors are silently swallowed so a Discord outage never crashes the bot.
     */
    async sendMessage(content: string): Promise<void> {
        await this.post({ content });
    }

    /**
     * Post a rich embed, optionally routing into a per-player incident thread.
     * The `action` string is used to pick an appropriate highlight colour; pass
     * `undefined` to use the default blurple colour.
     *
     * @param memberNumber  When provided and `thread_per_incident` is enabled,
     *                      enforcement events for this player are collected into a
     *                      single Discord thread instead of separate top-level messages.
     */
    async sendEmbed(
        title: string,
        description: string,
        action?: string,
        fields?: Array<{ name: string; value: string; inline?: boolean }>,
        memberNumber?: number,
    ): Promise<void> {
        const color =
            action !== undefined
                ? (ACTION_COLORS[action] ?? ACTION_COLORS.default)
                : ACTION_COLORS.default;

        const embed: DiscordEmbed = {
            title,
            description,
            color,
            timestamp: new Date().toISOString(),
        };
        if (fields && fields.length > 0) embed.fields = fields;

        // Thread-per-incident: if enabled and a member number is provided,
        // route the embed into (or create) the player's incident thread.
        if (this.threadPerIncident && memberNumber !== undefined && this.client) {
            await this.sendToIncidentThread(memberNumber, embed);
            return;
        }

        await this.post({ embeds: [embed] });
    }

    /**
     * Post or append to a per-player incident thread on Discord.
     * On the first enforcement event the webhook message is posted normally
     * and then a thread is created on that message.  Subsequent events for
     * the same player are posted directly into that thread.
     */
    private async sendToIncidentThread(memberNumber: number, embed: DiscordEmbed): Promise<void> {
        const key = String(memberNumber);
        const existingThreadId = this.incidentThreads.get(key);
        if (existingThreadId && this.client) {
            // Post into the existing thread.
            try {
                const c = this.client as {
                    channels: { fetch: (id: string) => Promise<{ send: (o: object) => Promise<unknown> } | null> };
                };
                const thread = await c.channels.fetch(existingThreadId);
                if (thread) {
                    await thread.send({ embeds: [embed] });
                    return;
                }
            } catch (e) {
                console.warn("[Discord] Failed to post to incident thread:", e);
                this.incidentThreads.delete(key);
            }
        }

        // Create a new message + thread.
        try {
            const res = await fetch(`${this.webhookUrl}?wait=true`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ embeds: [embed] }),
            });
            if (!res.ok) {
                console.warn(`[Discord] Webhook POST failed: ${res.status} ${res.statusText}`);
                return;
            }
            const msg = await res.json() as { id?: string; channel_id?: string };
            if (msg.id && msg.channel_id && this.client) {
                try {
                    const c = this.client as {
                        channels: { fetch: (id: string) => Promise<{
                            threads?: { create: (o: object) => Promise<{ id: string }> };
                        } | null> };
                    };
                    const channel = await c.channels.fetch(msg.channel_id);
                    const thread = await channel?.threads?.create({
                        name: `Incident #${memberNumber}`,
                        startMessage: msg.id,
                    });
                    if (thread?.id) {
                        this.incidentThreads.set(key, thread.id);
                    }
                } catch (e) {
                    console.warn("[Discord] Failed to create incident thread:", e);
                }
            }
        } catch (e) {
            console.warn("[Discord] sendToIncidentThread error:", e);
        }
    }

    /**
     * Send a direct message to a Discord user via the bot client.
     * Requires `bot_token` to be configured; silently no-ops otherwise.
     */
    async sendDm(userId: string, content: string): Promise<void> {
        if (!this.client) return;
        try {
            // Dynamically type the discord.js client to avoid a hard import dependency.
            const c = this.client as {
                users: { fetch: (id: string) => Promise<{ send: (msg: string) => Promise<unknown> }> };
            };
            const user = await c.users.fetch(userId);
            await user.send(content);
        } catch (e) {
            console.warn(`[Discord] Failed to DM user ${userId}:`, e);
        }
    }

    /**
     * Fire a DM alert to all configured dm_alerts targets for the given
     * enforcement event action.
     *
     * When `dm_digest_minutes` is configured events are buffered and flushed
     * in a single batch embed; otherwise the DM is sent immediately.
     */
    async fireDmAlerts(
        action: string,
        description: string,
    ): Promise<void> {
        for (const target of this.dmAlerts) {
            if (!target.events.includes(action)) continue;

            if (this.dmDigestMs > 0) {
                // Buffer for digest delivery.
                const buf = this.dmDigestBuffer.get(target.discord_user_id) ?? [];
                buf.push({ action, description, userId: target.discord_user_id, ts: Date.now() });
                this.dmDigestBuffer.set(target.discord_user_id, buf);

                if (!this.dmDigestTimer) {
                    this.dmDigestTimer = setTimeout(() => {
                        this.flushDmDigest();
                    }, this.dmDigestMs);
                }
            } else {
                // Send immediately.
                await this.sendDm(target.discord_user_id, `🚨 **${action.toUpperCase()}**: ${description}`);
            }
        }
    }

    /** Flush buffered DM alerts as a single embed DM per user. */
    private flushDmDigest(): void {
        this.dmDigestTimer = null;
        for (const [userId, entries] of this.dmDigestBuffer) {
            if (!entries.length) continue;
            const lines = entries.map(
                (e) => `• **${e.action.toUpperCase()}** — ${e.description}`,
            );
            const content = `🚨 **Alert Digest (${entries.length} event${entries.length > 1 ? "s" : ""})**\n` + lines.join("\n");
            void this.sendDm(userId, content);
        }
        this.dmDigestBuffer.clear();
    }

    private async post(body: object): Promise<void> {
        try {
            const res = await fetch(this.webhookUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });
            if (!res.ok) {
                console.warn(
                    `[Discord] Webhook POST failed: ${res.status} ${res.statusText}`,
                );
            }
        } catch (e) {
            console.warn("[Discord] Webhook POST error:", e);
        }
    }
}
