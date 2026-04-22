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

import { DefaultEventsMap, EventsMap } from "@socket.io/component-emitter";
import { Socket } from "socket.io-client";

// Don't send more than NUM_MESSAGES messages in TIME_INTERVAL milliseconds
const NUM_MESSAGES = 5;
const TIME_INTERVAL = 1000;
// Minimum gap between any two consecutive outgoing messages.
// The BC server drops messages sent faster than ~1 per 300 ms; 400 ms is a safe margin.
const MIN_MESSAGE_INTERVAL = 400;
// Log a warning when the combined queue depth exceeds this threshold.
const QUEUE_DEPTH_WARN_THRESHOLD = 10;

/**
 * Priority tier for outbound messages.
 *
 * - `"high"`   — enforcement & system (kick/warn/ban/lockdown messages).
 *                These are sent before any other queued messages.
 * - `"normal"` — routine command responses (default).
 * - `"low"`    — background FYI messages (watch-list pings, scheduled
 *                announcements).  These are only sent after all higher-priority
 *                messages have drained.
 */
export type MessagePriority = "high" | "normal" | "low";

/**
 * Wraps a socket.io socket to buffer messages, avoiding sending too many too quickly
 * so we don't get ratelimited.
 *
 * Two complementary limits are enforced:
 *  1. Burst limit  – at most NUM_MESSAGES in any TIME_INTERVAL window.
 *  2. Spacing limit – at least MIN_MESSAGE_INTERVAL between consecutive messages.
 *
 * Messages emitted while the socket is disconnected are queued and held until the
 * socket reconnects.  The queue is cleared on disconnect so that stale messages
 * from the old session do not interfere with the re-authentication handshake.
 *
 * Three priority tiers are maintained as separate queues so that high-priority
 * enforcement messages always drain before routine command responses, and
 * background FYI messages only go out when nothing more urgent is waiting.
 */
/**
 * Extracts the Target member number from a ChatRoomChat payload, if present.
 * Returns "" for broadcast/non-targeted messages.
 */
function extractTarget(eventName: string, args: any[]): string {
    if (eventName === "ChatRoomChat" && args[0] && typeof args[0] === "object" && args[0].Target) {
        return String(args[0].Target);
    }
    return "";
}

/**
 * Per-recipient round-robin queue for a single priority tier.
 *
 * Messages addressed to a specific Target are bucketed by that target number.
 * On each `shift()` call the bucket with the longest-waiting head message is
 * served (round-robin so no single recipient monopolises the wire).
 * Broadcast / non-targeted messages use the empty-string bucket and are always
 * considered as a distinct recipient slot in the rotation.
 */
class RRQueue {
    /** Ordered list of active target keys (insertion order = join order). */
    private keys: string[] = [];
    /** Per-target FIFO buffers. */
    private buckets = new Map<string, [string, any[]][]>();
    /** Index into `keys` of the next target to serve. */
    private rrIndex = 0;
    /** Total messages across all buckets. */
    private _size = 0;

    get size(): number { return this._size; }

    push(eventName: string, args: any[]): void {
        const key = extractTarget(eventName, args);
        if (!this.buckets.has(key)) {
            this.buckets.set(key, []);
            this.keys.push(key);
        }
        this.buckets.get(key)!.push([eventName, args]);
        this._size++;
    }

    /** Remove and return the next message in round-robin order. */
    shift(): [string, any[]] | undefined {
        if (this._size === 0) return undefined;
        const len = this.keys.length;
        // Scan up to len keys starting from the current RR position.
        for (let i = 0; i < len; i++) {
            const idx = (this.rrIndex + i) % len;
            const key = this.keys[idx];
            const bucket = this.buckets.get(key);
            if (!bucket || bucket.length === 0) continue;
            const msg = bucket.shift()!;
            this._size--;
            if (bucket.length === 0) {
                this.buckets.delete(key);
                this.keys.splice(idx, 1);
                // Adjust rrIndex so we don't skip an entry after the splice.
                if (this.rrIndex > idx) this.rrIndex--;
                // Don't advance rrIndex here — we'll advance it next call so the
                // slot after the removed key gets served first.
            } else {
                // Advance past this key for the next call.
                this.rrIndex = (idx + 1) % this.keys.length;
            }
            return msg;
        }
        return undefined;
    }

    clear(): void {
        this.keys = [];
        this.buckets.clear();
        this.rrIndex = 0;
        this._size = 0;
    }
}

export class SocketWrapper<
    ListenEvents extends EventsMap = DefaultEventsMap,
    EmitEvents extends EventsMap = ListenEvents,
> {
    private highQueue = new RRQueue();
    private normalQueue = new RRQueue();
    private lowQueue = new RRQueue();
    private lastSendTimes: number[] = [];
    private sendTimer?: NodeJS.Timeout;

    constructor(private socket: Socket<ListenEvents, EmitEvents>) {
        this.resetRateLimitWindow();

        // On disconnect: discard queued messages that belong to the old session and
        // cancel any pending send timer so it doesn't fire while offline.
        this.socket.on("disconnect" as any, () => {
            this.highQueue.clear();
            this.normalQueue.clear();
            this.lowQueue.clear();
            if (this.sendTimer !== undefined) {
                clearTimeout(this.sendTimer);
                this.sendTimer = undefined;
            }
            // Reset the rate-limit window so reconnect starts fresh.
            this.resetRateLimitWindow();
        });

        // On (re)connect: drain anything queued since the disconnect event fired.
        this.socket.on("connect" as any, () => {
            this.processQueue();
        });
    }

    /** Zero out the send-time window so the next burst starts from a clean slate. */
    private resetRateLimitWindow(): void {
        this.lastSendTimes = new Array(NUM_MESSAGES).fill(0);
    }

    /** Current number of messages waiting to be sent across all priority tiers. */
    public get queueDepth(): number {
        return this.highQueue.size + this.normalQueue.size + this.lowQueue.size;
    }

    /** Enqueue a message at normal priority (backward-compatible shorthand). */
    public emit(msg: string, ...args: any[]): void {
        this.emitWithPriority("normal", msg, ...args);
    }

    /** Enqueue a message at the specified priority tier. */
    public emitWithPriority(priority: MessagePriority, msg: string, ...args: any[]): void {
        const queue =
            priority === "high" ? this.highQueue :
            priority === "low" ? this.lowQueue :
            this.normalQueue;
        queue.push(msg, args);

        const depth = this.queueDepth;
        if (depth > QUEUE_DEPTH_WARN_THRESHOLD) {
            console.warn(`Message queue depth: ${depth}`);
        }

        if (this.socket.connected) {
            this.processQueue();
        }
        // If not connected, the message waits in the queue until the next connect event.
    }

    private processQueue = () => {
        if (this.sendTimer) return;
        if (!this.socket.connected) return;

        while (this.queueDepth > 0) {
            const now = Date.now();
            const timeSinceOldestInBurst = now - this.lastSendTimes[0];
            const timeSinceLastSent = now - this.lastSendTimes[NUM_MESSAGES - 1];

            if (timeSinceOldestInBurst < TIME_INTERVAL) {
                // Burst limit: too many messages sent within the last second.
                const waitFor = TIME_INTERVAL - timeSinceOldestInBurst;
                console.log(`Throttling messages for ${waitFor}ms`);
                this.sendTimer = setTimeout(this.onSendTimer, waitFor);
                return;
            } else if (timeSinceLastSent < MIN_MESSAGE_INTERVAL) {
                // Spacing limit: not enough time since the previous message.
                const waitFor = MIN_MESSAGE_INTERVAL - timeSinceLastSent;
                this.sendTimer = setTimeout(this.onSendTimer, waitFor);
                return;
            } else {
                this.sendTail();
            }
        }
    };

    private onSendTimer = () => {
        this.sendTimer = undefined;
        this.processQueue();
    };

    private sendTail(): void {
        // Always drain the highest-priority non-empty tier first, using its
        // round-robin order so no single recipient monopolises the wire.
        const queue =
            this.highQueue.size > 0 ? this.highQueue :
            this.normalQueue.size > 0 ? this.normalQueue :
            this.lowQueue;
        const entry = queue.shift();
        if (!entry) return;

        this.lastSendTimes.shift();
        this.lastSendTimes.push(Date.now());

        this.socket.emit(
            entry[0],
            ...(entry[1] as Parameters<EmitEvents[string]>),
        );
    }
}
