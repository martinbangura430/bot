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

import { API_Character } from "./apiCharacter.ts";
import { API_Connector } from "./apiConnector.ts";
import { BC_Server_ChatRoomMessage } from "./logicEvent.ts";
import { LogicBase } from "./logicBase.ts";
import { CommandParser } from "./commandParser.ts";
import { CombatManager, CombatConfig } from "./combat/combatManager.ts";
import { ActionType, WeaponType } from "./combat/types.ts";
import { decompressFromBase64 } from "lz-string";

export type { CombatConfig };

const HELP_TEXT = `⚔️ Combat Commands — type the ones in bold to play

── Starting a fight ──────────────────────────────────────
  !combat challenge <memberNumber>           1v1 (you vs them)
  !combat challenge <#> [#] vs <#> [#]      Team vs team
  !combat accept                            Accept a challenge
  !combat decline                           Decline a challenge

── Your turn ─────────────────────────────────────────────
Each turn you get ONE Primary Action and ONE Secondary Action.
Finish your turn with  !combat end  (or skip everything with  !combat pass).

  PRIMARY — pick one:
    !combat attack [memberNumber]     Attack (target needed if >2 fighters)
    !combat buff <memberNumber>       Buff an ally        (needs Casting Item)
    !combat debuff <memberNumber>     Debuff an enemy     (needs Casting Item)
    !combat heal [memberNumber]       Heal self or ally   (needs Medical Injector)
    !combat sprint                    Move +2 extra tiles this turn

  SECONDARY — pick one (optional):
    !combat selfdefence       Halve the next melee hit you take
    !combat duck              Take cover — ranged shots miss on 1-3 (judge confirms cover first)
    !combat overwatch         Auto-attack the first enemy who enters your range (ranged only)
    !combat retaliation       Hit back the next time someone melees you (melee only)
    !combat takeaim           Next ranged shot: 1=2HP, 2-4=hit, 5-6=crit
    !combat focusedswing      Next melee swing: 1=2HP, 2-4=hit, 5-6=crit
    !combat wideswing <#> [#] [#]   Melee swing at up to 3 targets at once (uses both action slots)
    !combat safedistancing    Move this turn without triggering Reaction Attacks
    !combat switchweapon <type>     Swap your held item
                              types: unarmed | weapon | dangerous | ranged | casting | medical

── Movement ──────────────────────────────────────────────
  !combat move               Move on the map (may trigger Reaction Attacks)

── Info ──────────────────────────────────────────────────
  !combat status             See your HP, weapon, stance & effects — plus enemy HP
  !combat help  /  !bot help Show this help

── Judge commands (room admins only) ─────────────────────
  !combat judge list                    List all active matches
  !combat judge start <id>              Force-start a pending match
  !combat judge end <id>                End a match immediately
  !combat judge sethp <#> <hp>          Set a fighter's HP
  !combat judge setwep <#> <type> [max] Set weapon (dangerous max = 2-6)
  !combat judge setduck <#>             Grant Duck stance (after confirming cover)
  !combat judge revive <#>              Revive a fainted fighter
  !combat judge stalemate <id>          Resolve a stalemate
  !combat judge log <id>                Print the match action log`;

/**
 * Turn-based PvP combat system implementing the d6 ruleset.
 *
 * Supports 1v1 and team fights.  All combat narration is sent as Emote
 * messages.  Error / status replies are whispered back to the player.
 */
export class CombatLogic extends LogicBase {
    private readonly manager: CombatManager;
    private readonly parser: CommandParser;
    /** Active turn-timeout handles keyed by match id. */
    private readonly turnTimeouts = new Map<
        number,
        ReturnType<typeof setTimeout>
    >();

    public static readonly description = `⚔️ Combat Arena — d6 Turn-Based PvP Bot
Type  !bot help  in chat for the full command list.

━━━ How to start a fight ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
1. Challenge someone:   !combat challenge <their member#>
   Team fight:  !combat challenge <your teammates> vs <enemies>
2. They accept with:    !combat accept
3. Initiative is rolled — lower number goes first.
4. Take your turn (Primary + Secondary action), then type  !combat end

━━━ Dice outcomes (roll 1d6 per attack) ━━━━━━━━━━━━━━━━━
  1     → Miss
  2–5   → Hit (normal damage)
  6     → Critical hit (double damage)
  Buff active?   Crit on 5–6 instead.
  Debuff active? Miss on 1–2 instead.
  Taking Aim / Focused Swing: 1=deal 2HP, 2–4=hit, 5–6=crit.

━━━ Weapons & base damage ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Unarmed   → 2 HP per hit
  Weapon    → 3 HP per hit
  Dangerous → 2–6 HP (judge sets the max)
  Ranged    → 2 HP base (judge may increase)
  Casting   → used for Buff / Debuff only (no direct damage)
  Medical   → used for Heal only

  Base HP = 10.  Judges can raise this (max 45) to reflect armour.
  Switch weapon mid-fight with:  !combat switchweapon <type>

━━━ Status effects ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Buff    — your next attack crits on 5–6 (clears after use)
  Debuff  — your next attack misses on 1–2 (clears after use)
  Poison  — lose 1 HP at the start of each of your turns

━━━ Secondary action stances ━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Self Defence    Block — halves the next melee hit you receive
  Duck            Take cover — ranged attacks miss you on 1–3
                  (a judge must confirm cover is available first)
  Overwatch       Ready stance — auto-attack the first enemy
                  who moves into your range (ranged weapon only)
  Retaliation     Hit back — automatically counter the next
                  melee attack against you (melee weapon only)
  Take Aim        Steady your aim for a better ranged shot
  Focused Swing   Wind up for a more powerful melee strike
  Wide Swing      Sweep up to 3 adjacent targets at once
                  (uses both your Primary and Secondary slot)
  Safe Distancing Move without triggering Reaction Attacks

━━━ Reaction Attacks ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Moving next to an armed enemy can trigger a free attack on
  you. Use  !combat safedistancing  beforehand to avoid this.

━━━ Judge (room admin) powers ━━━━━━━━━━━━━━━━━━━━━━━━━━━
  Judges set HP, approve cover for Duck, resolve disputes, and
  can force-end or revive fighters. Type  !bot help  for the
  full judge command list.

━━━ Commands ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  !combat challenge <#> / <a> vs <b>   1v1 or team fight
  !combat accept / decline             respond to challenge
  !combat attack [#]                   attack
  !combat buff / debuff <#>            buff or debuff
  !combat heal [#]                     heal
  !combat sprint                       +2 tiles (Primary)
  !combat selfdefence                  halve next melee hit
  !combat duck                         ranged cover
  !combat overwatch                    auto-attack on entry
  !combat retaliation                  counter next melee
  !combat takeaim                      better ranged shot
  !combat focusedswing                 better melee swing
  !combat wideswing <#> [#]           hit up to 3 targets
  !combat safedistancing               move safely
  !combat switchweapon <type>          swap weapon
  !combat move / end / pass / status   move, end, skip, info`;


    constructor(conn: API_Connector, config: CombatConfig = {}) {
        super();
        this.manager = new CombatManager(config);
        this.parser = new CommandParser(conn);
        this.registerCommands(conn);

        const makeInvisible = () => {
            conn.Player.SetInvisible(true);
        };
        conn.on("RoomCreate", makeInvisible);
        conn.on("RoomJoin", makeInvisible);

        if (config.map_code) {
            const loadMap = () => {
                try {
                    // BC exports map codes as "<main_data>@<minimap_data>"; only the
                    // part before "@" is the actual LZ-compressed map JSON.
                    const code = config.map_code!.includes("@")
                        ? config.map_code!.split("@")[0]!
                        : config.map_code!;
                    const mapData = JSON.parse(decompressFromBase64(code));
                    conn.chatRoom?.map.setMapFromData(mapData);
                    console.log("[Combat] Map loaded from map_code");
                } catch (e) {
                    console.error("[Combat] Failed to load map:", e);
                }
            };
            conn.on("RoomCreate", loadMap);
            conn.on("RoomJoin", loadMap);
            // Call immediately in case the room was already joined before this
            // constructor ran (matches the VoidPrison pattern).
            loadMap();
        }
    }

    // ── Command registration ─────────────────────────────────────────────────

    private registerCommands(conn: API_Connector): void {
        this.parser.register("combat", (sender, msg, args) => {
            const sub = (args[0] ?? "").toLowerCase();
            const rest = args.slice(1);

            switch (sub) {
                case "help":
                    conn.reply(msg, HELP_TEXT);
                    break;
                case "challenge":
                    this.handleChallenge(conn, sender, msg, rest);
                    break;

                case "accept":
                    this.handleAccept(conn, sender, msg);
                    break;

                case "decline":
                    this.handleDecline(conn, sender, msg);
                    break;

                case "attack":
                    this.handleAttack(conn, sender, msg, rest);
                    break;

                case "buff":
                    this.handleTargetedAction(conn, sender, msg, ActionType.Buff, rest);
                    break;

                case "debuff":
                    this.handleTargetedAction(conn, sender, msg, ActionType.Debuff, rest);
                    break;

                case "heal":
                    this.handleTargetedAction(conn, sender, msg, ActionType.Heal, rest);
                    break;

                case "sprint":
                    this.handleSimpleAction(conn, sender, msg, ActionType.Sprint);
                    break;

                case "selfdefence":
                    this.handleSimpleAction(conn, sender, msg, ActionType.SelfDefence);
                    break;

                case "duck":
                    this.handleSimpleAction(conn, sender, msg, ActionType.Duck);
                    break;

                case "overwatch":
                    this.handleSimpleAction(conn, sender, msg, ActionType.Overwatch);
                    break;

                case "retaliation":
                    this.handleSimpleAction(conn, sender, msg, ActionType.Retaliation);
                    break;

                case "takeaim":
                    this.handleSimpleAction(conn, sender, msg, ActionType.TakeAim);
                    break;

                case "focusedswing":
                    this.handleSimpleAction(conn, sender, msg, ActionType.FocusedSwing);
                    break;

                case "wideswing":
                    this.handleWideSwing(conn, sender, msg, rest);
                    break;

                case "safedistancing":
                    this.handleSimpleAction(conn, sender, msg, ActionType.SafeDistancing);
                    break;

                case "switchweapon":
                    this.handleSwitchWeapon(conn, sender, msg, rest);
                    break;

                case "move":
                    this.handleMove(conn, sender, msg);
                    break;

                case "end":
                    this.handleSimpleAction(conn, sender, msg, ActionType.EndTurn);
                    break;

                case "pass":
                    this.handleSimpleAction(conn, sender, msg, ActionType.Pass);
                    break;

                case "status":
                    conn.reply(
                        msg,
                        this.manager.getStatusMessage(sender.MemberNumber),
                    );
                    break;

                case "judge":
                    this.handleJudge(conn, sender, msg, rest);
                    break;

                default:
                    conn.reply(msg, HELP_TEXT);
                    break;
            }
        });

        // !bot help — alias for !combat help
        this.parser.register("bot", (_sender, msg, args) => {
            if ((args[0] ?? "").toLowerCase() === "help") {
                conn.reply(msg, HELP_TEXT);
            }
        });
    }

    // ── Player command handlers ──────────────────────────────────────────────

    private handleChallenge(
        conn: API_Connector,
        sender: API_Character,
        msg: BC_Server_ChatRoomMessage,
        args: string[],
    ): void {
        if (args.length === 0) {
            conn.reply(
                msg,
                "Usage: !combat challenge <m1> [m2 …]  " +
                "OR  !combat challenge <a1> [a2 …] vs <b1> [b2 …]",
            );
            return;
        }

        // Detect the optional "vs" separator for team-vs-team challenges.
        const vsIndex = args.findIndex((a) => a.toLowerCase() === "vs");

        let teamANums: number[];
        let teamANames: string[];
        let teamBNums: number[];
        let teamBNames: string[];

        if (vsIndex !== -1) {
            // Explicit team-vs-team: <a1> [a2…] vs <b1> [b2…]
            const rawA = args.slice(0, vsIndex);
            const rawB = args.slice(vsIndex + 1);

            if (rawA.length === 0 || rawB.length === 0) {
                conn.reply(
                    msg,
                    "Usage: !combat challenge <a1> [a2 …] vs <b1> [b2 …]",
                );
                return;
            }

            teamANums = [];
            teamANames = [];
            for (const arg of rawA) {
                const num = parseInt(arg, 10);
                if (isNaN(num)) {
                    conn.reply(msg, `Invalid member number: ${arg}`);
                    return;
                }
                const member = conn.chatRoom?.findMember(num);
                if (!member) {
                    conn.reply(msg, `Player ${num} is not in the room.`);
                    return;
                }
                teamANums.push(num);
                teamANames.push(String(member));
            }

            teamBNums = [];
            teamBNames = [];
            for (const arg of rawB) {
                const num = parseInt(arg, 10);
                if (isNaN(num)) {
                    conn.reply(msg, `Invalid member number: ${arg}`);
                    return;
                }
                const member = conn.chatRoom?.findMember(num);
                if (!member) {
                    conn.reply(msg, `Player ${num} is not in the room.`);
                    return;
                }
                teamBNums.push(num);
                teamBNames.push(String(member));
            }
        } else {
            // Simple form: sender = Team A, named players = Team B.
            teamANums = [sender.MemberNumber];
            teamANames = [String(sender)];
            teamBNums = [];
            teamBNames = [];

            for (const arg of args) {
                const num = parseInt(arg, 10);
                if (isNaN(num)) {
                    conn.reply(msg, `Invalid member number: ${arg}`);
                    return;
                }
                if (num === sender.MemberNumber) {
                    conn.reply(msg, "You cannot challenge yourself.");
                    return;
                }
                const member = conn.chatRoom?.findMember(num);
                if (!member) {
                    conn.reply(msg, `Player ${num} is not in the room.`);
                    return;
                }
                teamBNums.push(num);
                teamBNames.push(String(member));
            }
        }

        const result = this.manager.createChallenge(
            teamANums,
            teamANames,
            teamBNums,
            teamBNames,
        );
        if (!result) {
            conn.reply(
                msg,
                "One or more of you is already in a match. Use !combat status for details.",
            );
            return;
        }

        conn.SendMessage("Emote", result.announcement);
    }

    private handleAccept(
        conn: API_Connector,
        sender: API_Character,
        msg: BC_Server_ChatRoomMessage,
    ): void {
        const result = this.manager.acceptChallenge(sender.MemberNumber);
        if (!result) {
            conn.reply(msg, "You have no pending challenge to accept.");
            return;
        }

        conn.SendMessage("Emote", result.announcement);
        conn.SendMessage("Emote", result.turnAnnouncement);
        this.startTurnTimeout(conn, result.match.id);
    }

    private handleDecline(
        conn: API_Connector,
        sender: API_Character,
        msg: BC_Server_ChatRoomMessage,
    ): void {
        const result = this.manager.declineChallenge(sender.MemberNumber);
        if (!result) {
            conn.reply(msg, "You have no pending challenge to decline.");
            return;
        }

        conn.SendMessage("Emote", result.announcement);
    }

    /** Handle a simple action that takes no target arguments. */
    private handleSimpleAction(
        conn: API_Connector,
        sender: API_Character,
        msg: BC_Server_ChatRoomMessage,
        action: ActionType,
    ): void {
        const match = this.manager.getMatchByPlayer(sender.MemberNumber);
        if (!match || match.state !== "active") {
            conn.reply(msg, "You are not in an active match.");
            return;
        }

        const currentTurn = match.participants[match.currentTurnIndex];
        if (!currentTurn || currentTurn.memberNumber !== sender.MemberNumber) {
            conn.reply(msg, "It is not your turn.");
            return;
        }

        const result = this.manager.processAction(sender.MemberNumber, action);
        if (!result) {
            conn.reply(msg, "Action failed — you may have already used that action slot this turn.");
            return;
        }

        this.dispatchActionResult(conn, match.id, result);
    }

    private handleAttack(
        conn: API_Connector,
        sender: API_Character,
        msg: BC_Server_ChatRoomMessage,
        args: string[],
    ): void {
        const match = this.manager.getMatchByPlayer(sender.MemberNumber);
        if (!match || match.state !== "active") {
            conn.reply(msg, "You are not in an active match.");
            return;
        }

        const currentTurn = match.participants[match.currentTurnIndex];
        if (!currentTurn || currentTurn.memberNumber !== sender.MemberNumber) {
            conn.reply(msg, "It is not your turn.");
            return;
        }

        const targetNum = args[0] ? parseInt(args[0], 10) : undefined;
        if (args[0] && isNaN(targetNum!)) {
            conn.reply(msg, "Usage: !combat attack [memberNumber]");
            return;
        }

        const result = this.manager.processAction(
            sender.MemberNumber,
            ActionType.Attack,
            targetNum,
        );
        if (!result) {
            conn.reply(msg, "Attack failed — check target or action slot.");
            return;
        }

        this.dispatchActionResult(conn, match.id, result);
    }

    private handleTargetedAction(
        conn: API_Connector,
        sender: API_Character,
        msg: BC_Server_ChatRoomMessage,
        action: ActionType,
        args: string[],
    ): void {
        const match = this.manager.getMatchByPlayer(sender.MemberNumber);
        if (!match || match.state !== "active") {
            conn.reply(msg, "You are not in an active match.");
            return;
        }

        const currentTurn = match.participants[match.currentTurnIndex];
        if (!currentTurn || currentTurn.memberNumber !== sender.MemberNumber) {
            conn.reply(msg, "It is not your turn.");
            return;
        }

        const targetNum = args[0] ? parseInt(args[0], 10) : undefined;
        if (args[0] && isNaN(targetNum!)) {
            conn.reply(msg, `Usage: !combat ${action} [memberNumber]`);
            return;
        }

        const result = this.manager.processAction(
            sender.MemberNumber,
            action,
            targetNum,
        );
        if (!result) {
            conn.reply(msg, "Action failed — check weapon, target, or action slot.");
            return;
        }

        this.dispatchActionResult(conn, match.id, result);
    }

    private handleWideSwing(
        conn: API_Connector,
        sender: API_Character,
        msg: BC_Server_ChatRoomMessage,
        args: string[],
    ): void {
        const match = this.manager.getMatchByPlayer(sender.MemberNumber);
        if (!match || match.state !== "active") {
            conn.reply(msg, "You are not in an active match.");
            return;
        }

        const currentTurn = match.participants[match.currentTurnIndex];
        if (!currentTurn || currentTurn.memberNumber !== sender.MemberNumber) {
            conn.reply(msg, "It is not your turn.");
            return;
        }

        const nums = args.map((a) => parseInt(a, 10)).filter((n) => !isNaN(n));
        if (nums.length === 0) {
            conn.reply(msg, "Usage: !combat wideswing <t1> [t2] [t3]");
            return;
        }

        const [mainTarget, ...extra] = nums;
        const result = this.manager.processAction(
            sender.MemberNumber,
            ActionType.WideSwing,
            mainTarget,
            extra,
        );
        if (!result) {
            conn.reply(msg, "Wide Swing failed — check weapon, targets, or action slots.");
            return;
        }

        this.dispatchActionResult(conn, match.id, result);
    }

    private handleSwitchWeapon(
        conn: API_Connector,
        sender: API_Character,
        msg: BC_Server_ChatRoomMessage,
        args: string[],
    ): void {
        const match = this.manager.getMatchByPlayer(sender.MemberNumber);
        if (!match || match.state !== "active") {
            conn.reply(msg, "You are not in an active match.");
            return;
        }

        const currentTurn = match.participants[match.currentTurnIndex];
        if (!currentTurn || currentTurn.memberNumber !== sender.MemberNumber) {
            conn.reply(msg, "It is not your turn.");
            return;
        }

        const validTypes: WeaponType[] = [
            "unarmed", "weapon", "dangerous", "ranged", "casting", "medical",
        ];
        const weaponArg = (args[0] ?? "").toLowerCase() as WeaponType;
        if (!validTypes.includes(weaponArg)) {
            conn.reply(
                msg,
                `Usage: !combat switchweapon <unarmed|weapon|dangerous|ranged|casting|medical>`,
            );
            return;
        }

        const result = this.manager.processAction(
            sender.MemberNumber,
            ActionType.SwitchWeapon,
            undefined,
            undefined,
            weaponArg,
        );
        if (!result) {
            conn.reply(msg, "Switch failed — check action slot.");
            return;
        }

        this.dispatchActionResult(conn, match.id, result);
    }

    private handleMove(
        conn: API_Connector,
        sender: API_Character,
        msg: BC_Server_ChatRoomMessage,
    ): void {
        const result = this.manager.processMove(sender.MemberNumber);
        if (!result) {
            conn.reply(msg, "You are not in an active match.");
            return;
        }

        conn.SendMessage("Emote", result.narrative);

        if (result.matchEnded) {
            const match = this.manager.getMatchByPlayer(sender.MemberNumber);
            if (match) this.clearTurnTimeout(match.id);
        }
    }

    // ── Judge command handler ────────────────────────────────────────────────

    private handleJudge(
        conn: API_Connector,
        sender: API_Character,
        msg: BC_Server_ChatRoomMessage,
        args: string[],
    ): void {
        if (!sender.IsRoomAdmin()) {
            conn.reply(msg, "Judge commands require room admin.");
            return;
        }

        const sub = (args[0] ?? "").toLowerCase();
        const rest = args.slice(1);

        switch (sub) {
            case "list": {
                const matches = this.manager.getActiveMatches();
                if (matches.length === 0) {
                    conn.reply(msg, "No active matches.");
                    return;
                }
                const lines = matches.map((m) => {
                    const teamA = m.participants
                        .filter((p) => p.teamId === 0)
                        .map((p) => `${p.name}(${p.hp}HP)`)
                        .join("+");
                    const teamB = m.participants
                        .filter((p) => p.teamId === 1)
                        .map((p) => `${p.name}(${p.hp}HP)`)
                        .join("+");
                    return `#${m.id}: ${teamA} vs ${teamB} [${m.state}] Round ${m.round}`;
                });
                conn.reply(msg, lines.join("\n"));
                break;
            }

            case "start": {
                const id = parseInt(rest[0] ?? "", 10);
                if (isNaN(id)) {
                    conn.reply(msg, "Usage: !combat judge start <matchId>");
                    return;
                }
                const sr = this.manager.judgeForceStart(id);
                if (!sr) {
                    conn.reply(
                        msg,
                        `Match #${id} not found or not in pending state.`,
                    );
                    return;
                }
                this.clearTurnTimeout(sr.match.id);
                conn.SendMessage("Emote", sr.announcement);
                conn.SendMessage("Emote", sr.turnAnnouncement);
                this.startTurnTimeout(conn, sr.match.id);
                break;
            }

            case "end": {
                const id = parseInt(rest[0] ?? "", 10);
                if (isNaN(id)) {
                    conn.reply(msg, "Usage: !combat judge end <matchId>");
                    return;
                }
                const narrative = this.manager.judgeEndMatch(id);
                if (!narrative) {
                    conn.reply(msg, `Match #${id} not found.`);
                    return;
                }
                this.clearTurnTimeout(id);
                conn.SendMessage("Emote", narrative);
                break;
            }

            case "sethp": {
                const targetNum = parseInt(rest[0] ?? "", 10);
                const hp = parseInt(rest[1] ?? "", 10);
                if (isNaN(targetNum) || isNaN(hp)) {
                    conn.reply(
                        msg,
                        "Usage: !combat judge sethp <memberNumber> <hp>",
                    );
                    return;
                }
                const narrative = this.manager.judgeSetHP(targetNum, hp);
                if (!narrative) {
                    conn.reply(
                        msg,
                        `Player ${targetNum} is not in an active match.`,
                    );
                    return;
                }
                conn.SendMessage("Emote", narrative);
                break;
            }

            case "setwep": {
                const targetNum = parseInt(rest[0] ?? "", 10);
                const weaponType = (rest[1] ?? "").toLowerCase() as WeaponType;
                const maxDmg = rest[2] ? parseInt(rest[2], 10) : undefined;
                const validTypes: WeaponType[] = [
                    "unarmed", "weapon", "dangerous", "ranged", "casting", "medical",
                ];
                if (isNaN(targetNum) || !validTypes.includes(weaponType)) {
                    conn.reply(
                        msg,
                        "Usage: !combat judge setwep <#> <unarmed|weapon|dangerous|ranged|casting|medical> [maxDmg]",
                    );
                    return;
                }
                const narrative = this.manager.judgeSetWeapon(
                    targetNum,
                    weaponType,
                    maxDmg,
                );
                if (!narrative) {
                    conn.reply(
                        msg,
                        `Player ${targetNum} is not in an active match.`,
                    );
                    return;
                }
                conn.SendMessage("Emote", narrative);
                break;
            }

            case "setduck": {
                const targetNum = parseInt(rest[0] ?? "", 10);
                if (isNaN(targetNum)) {
                    conn.reply(msg, "Usage: !combat judge setduck <memberNumber>");
                    return;
                }
                const narrative = this.manager.judgeSetDuck(targetNum);
                if (!narrative) {
                    conn.reply(
                        msg,
                        `Player ${targetNum} is not in an active match.`,
                    );
                    return;
                }
                conn.SendMessage("Emote", narrative);
                break;
            }

            case "revive": {
                const targetNum = parseInt(rest[0] ?? "", 10);
                if (isNaN(targetNum)) {
                    conn.reply(msg, "Usage: !combat judge revive <memberNumber>");
                    return;
                }
                const narrative = this.manager.judgeRevive(targetNum);
                if (!narrative) {
                    conn.reply(
                        msg,
                        `Player ${targetNum} is not in an active fainted state.`,
                    );
                    return;
                }
                conn.SendMessage("Emote", narrative);
                break;
            }

            case "stalemate": {
                const id = parseInt(rest[0] ?? "", 10);
                if (isNaN(id)) {
                    conn.reply(msg, "Usage: !combat judge stalemate <matchId>");
                    return;
                }
                const narrative = this.manager.judgeForceStalemate(id);
                if (!narrative) {
                    conn.reply(msg, `Match #${id} not found or not active.`);
                    return;
                }
                this.clearTurnTimeout(id);
                conn.SendMessage("Emote", narrative);
                break;
            }

            case "log": {
                const id = parseInt(rest[0] ?? "", 10);
                if (isNaN(id)) {
                    conn.reply(msg, "Usage: !combat judge log <matchId>");
                    return;
                }
                const log = this.manager.judgeGetLog(id);
                if (!log) {
                    conn.reply(msg, `Match #${id} not found.`);
                    return;
                }
                conn.reply(msg, `Match #${id} log:\n${log.join("\n")}`);
                break;
            }

            default:
                conn.reply(
                    msg,
                    "Judge subcommands: list | start <id> | end <id> | sethp <#> <hp> | " +
                    "setwep <#> <type> [maxDmg] | setduck <#> | revive <#> | stalemate <id> | log <id>",
                );
        }
    }

    // ── Action result dispatch ───────────────────────────────────────────────

    private dispatchActionResult(
        conn: API_Connector,
        matchId: number,
        result: ReturnType<CombatManager["processAction"]>,
    ): void {
        if (!result) return;

        conn.SendMessage("Emote", result.narrative);

        if (result.matchEnded) {
            this.clearTurnTimeout(matchId);
            return;
        }

        if (result.turnAdvanced) {
            this.clearTurnTimeout(matchId);
            if (result.statusAnnouncement) {
                conn.SendMessage("Emote", result.statusAnnouncement);
            }
            if (result.turnAnnouncement) {
                conn.SendMessage("Emote", result.turnAnnouncement);
                this.startTurnTimeout(conn, matchId);
            }
        }
    }

    // ── Turn-timeout management ──────────────────────────────────────────────

    private startTurnTimeout(conn: API_Connector, matchId: number): void {
        if (this.manager.turnTimeoutSeconds <= 0) return;

        const handle = setTimeout(() => {
            this.turnTimeouts.delete(matchId);

            const match = this.manager.getMatchById(matchId);
            if (!match || match.state !== "active") return;

            const current = match.participants[match.currentTurnIndex];
            if (!current) return;

            conn.SendMessage(
                "Emote",
                `*⏱️ ${current.name}'s turn timed out — auto-passing!*`,
            );

            const result = this.manager.processAction(
                current.memberNumber,
                ActionType.Pass,
            );
            if (!result) return;

            if (!result.matchEnded) {
                if (result.statusAnnouncement) {
                    conn.SendMessage("Emote", result.statusAnnouncement);
                }
                if (result.turnAnnouncement) {
                    conn.SendMessage("Emote", result.turnAnnouncement);
                    this.startTurnTimeout(conn, matchId);
                }
            }
        }, this.manager.turnTimeoutSeconds * 1000);

        this.turnTimeouts.set(matchId, handle);
    }

    private clearTurnTimeout(matchId: number): void {
        const handle = this.turnTimeouts.get(matchId);
        if (handle !== undefined) {
            clearTimeout(handle);
            this.turnTimeouts.delete(matchId);
        }
    }

    // ── LogicBase event hooks ────────────────────────────────────────────────

    protected override onCharacterEntered(
        conn: API_Connector,
        _character: API_Character,
    ): Promise<void> {
        // Re-send the invisible signal so the newly-entered player does not
        // see the bot in the room character list.
        conn.Player.SetInvisible(true);
        return Promise.resolve();
    }

    protected override onCharacterLeft(
        conn: API_Connector,
        character: API_Character,
        intentional: boolean,
    ): void {
        const match = this.manager.getMatchByPlayer(character.MemberNumber);
        if (!match) return;

        const narrative = this.manager.forfeit(character.MemberNumber);
        if (narrative) {
            this.clearTurnTimeout(match.id);
            conn.SendMessage("Emote", narrative);
        }
    }
}
