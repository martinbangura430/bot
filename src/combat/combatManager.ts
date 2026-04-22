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

import {
    ActionType,
    Combatant,
    CombatMatch,
    MatchState,
    StatusEffect,
    WeaponType,
} from "./types.ts";
import { rollDie } from "./dice.ts";

export interface CombatConfig {
    /** Default max HP for each combatant (judges adjust per character). */
    defaultMaxHP?: number;
    /** Seconds before an idle player's turn is auto-passed (0 = disabled). */
    turnTimeoutSeconds?: number;
    /** LZ-string Base64 map code (BC export format) to apply on room create/join. */
    map_code?: string;
    /** Member numbers to add as room admins when creating/joining the room. */
    room_admins?: number[];
}

export interface ActionResult {
    /** Emote narrative to post publicly. */
    narrative: string;
    matchEnded: boolean;
    /** Winning team combatants (set when matchEnded = true). */
    winners?: Combatant[];
    /** True when the active turn changed to the next player. */
    turnAdvanced: boolean;
    newRound: boolean;
    /** Announcement for the next player's turn, set when turnAdvanced is true. */
    turnAnnouncement?: string;
    /** Status-effect messages applied at the start of the next turn. */
    statusAnnouncement?: string;
}

export interface ChallengeResult {
    match: CombatMatch;
    announcement: string;
}

export interface MatchStartResult {
    match: CombatMatch;
    announcement: string;
    turnAnnouncement: string;
}

// ── Constants ────────────────────────────────────────────────────────────────

const DEFAULT_MAX_HP = 10;

// ── Internal helpers ─────────────────────────────────────────────────────────

/** Resolve a combatant's base melee damage from their weapon type. */
function weaponMeleeDamage(c: Combatant): number {
    switch (c.weaponType) {
        case "weapon":
            return 3;
        case "dangerous":
            return c.weaponMaxDamage;
        default:
            // unarmed, ranged, casting, medical used in melee = 2 HP
            return 2;
    }
}

/** True when the weapon type implies a ranged attack. */
function isRangedWeapon(w: WeaponType): boolean {
    return w === "ranged";
}

/** True when the weapon type requires melee range for attacks. */
function isMeleeWeapon(w: WeaponType): boolean {
    return w === "unarmed" || w === "weapon" || w === "dangerous";
}

type AttackOutcome = "miss" | "minimal" | "hit" | "crit";

/**
 * Resolve a d6 attack roll into an outcome given the attacker's active
 * modifiers.  Mirrors the combined advantage/disadvantage table in the rules.
 *
 * hasAdvantage = Taking Aim (ranged) or Focused Swing (melee)
 * isBuffed     = attacker has an active Buff status
 * isDebuffed   = attacker has an active Debuff status
 */
function resolveAttackOutcome(
    roll: number,
    hasAdvantage: boolean,
    isBuffed: boolean,
    isDebuffed: boolean,
): AttackOutcome {
    // All three: 1-6 = crit
    if (hasAdvantage && isBuffed && isDebuffed) return "crit";

    // Advantage + Buffed: 1=minimal, 2-6=crit
    if (hasAdvantage && isBuffed) {
        return roll === 1 ? "minimal" : "crit";
    }

    // Advantage + Debuffed: 1-3=minimal, 4-6=crit
    if (hasAdvantage && isDebuffed) {
        return roll <= 3 ? "minimal" : "crit";
    }

    // Buffed + Debuffed: 1-3=miss, 4-6=crit (no regular hit zone)
    if (isBuffed && isDebuffed) {
        return roll <= 3 ? "miss" : "crit";
    }

    // Advantage alone (Taking Aim / Focused Swing): 1=minimal, 2-4=hit, 5-6=crit
    if (hasAdvantage) {
        if (roll === 1) return "minimal";
        if (roll <= 4) return "hit";
        return "crit";
    }

    // Buffed alone: 1=miss, 2-3=hit, 4-6=crit
    if (isBuffed) {
        if (roll === 1) return "miss";
        if (roll <= 3) return "hit";
        return "crit";
    }

    // Debuffed alone: 1-3=miss, 4-5=hit, 6=crit
    if (isDebuffed) {
        if (roll <= 3) return "miss";
        if (roll <= 5) return "hit";
        return "crit";
    }

    // Base: 1=miss, 2-5=hit, 6=crit
    if (roll === 1) return "miss";
    if (roll <= 5) return "hit";
    return "crit";
}

/** Compute team total HP (fainted players contribute 0). */
function teamHP(match: CombatMatch, teamId: 0 | 1): number {
    return match.participants
        .filter((p) => p.teamId === teamId)
        .reduce((s, p) => s + p.hp, 0);
}

/** True when every combatant on the given team has fainted. */
function teamAllFainted(match: CombatMatch, teamId: 0 | 1): boolean {
    return match.participants
        .filter((p) => p.teamId === teamId)
        .every((p) => p.isFainted);
}

/** Return the winning team's combatants or null if no team has fully fainted. */
function getWinners(match: CombatMatch): Combatant[] | null {
    if (teamAllFainted(match, 1)) {
        return match.participants.filter((p) => p.teamId === 0);
    }
    if (teamAllFainted(match, 0)) {
        return match.participants.filter((p) => p.teamId === 1);
    }
    return null;
}

// ── CombatManager ─────────────────────────────────────────────────────────────

export class CombatManager {
    private matches = new Map<number, CombatMatch>();
    /** Maps a member number to the match they are currently in. */
    private playerToMatch = new Map<number, number>();
    private nextId = 1;
    private readonly defaultMaxHP: number;
    readonly turnTimeoutSeconds: number;

    constructor(config: CombatConfig = {}) {
        this.defaultMaxHP = config.defaultMaxHP ?? DEFAULT_MAX_HP;
        this.turnTimeoutSeconds = config.turnTimeoutSeconds ?? 120;
    }

    // ── Challenge lifecycle ──────────────────────────────────────────────────

    /**
     * Issue a challenge from one team to another.
     * teamANumbers/teamANames describe Team A (the challengers).
     * teamBNumbers/teamBNames describe Team B (the challenged players).
     * Returns null if any participant is already in a match.
     */
    public createChallenge(
        teamANumbers: number[],
        teamANames: string[],
        teamBNumbers: number[],
        teamBNames: string[],
    ): ChallengeResult | null {
        for (const n of [...teamANumbers, ...teamBNumbers]) {
            if (this.playerToMatch.has(n)) return null;
        }

        const teamA: Combatant[] = teamANumbers.map((num, i) =>
            this.makeCombatant(num, teamANames[i]!, 0),
        );
        const teamB: Combatant[] = teamBNumbers.map((num, i) =>
            this.makeCombatant(num, teamBNames[i]!, 1),
        );

        const match: CombatMatch = {
            id: this.nextId++,
            participants: [...teamA, ...teamB],
            teamANumbers: [...teamANumbers],
            teamBNumbers: [...teamBNumbers],
            currentTurnIndex: 0,
            primaryUsed: false,
            secondaryUsed: false,
            round: 1,
            state: "pending" as MatchState,
            judgeNumbers: [],
            log: [],
            noProgressRounds: 0,
            roundStartHP: [0, 0],
        };

        this.matches.set(match.id, match);
        for (const num of [...teamANumbers, ...teamBNumbers]) {
            this.playerToMatch.set(num, match.id);
        }

        const teamAStr = teamANames.join(" & ");
        const teamBStr = teamBNames.join(", ");
        const announcement =
            `*⚔️ ${teamAStr} challenges ${teamBStr} to combat! ` +
            `${teamBStr} may type !combat accept or !combat decline.*`;
        match.log.push(announcement);

        return { match, announcement };
    }

    /**
     * Accept a pending challenge on behalf of a team-B member.
     * Rolls initiative for all participants and starts the match.
     */
    public acceptChallenge(defenderNumber: number): MatchStartResult | null {
        const match = this.getPendingMatchForTeamB(defenderNumber);
        if (!match) return null;

        match.state = "active";

        // ── Initiative roll: d(3 × n_players), lower = sooner ────────────
        const sides = 3 * match.participants.length;
        const rolls = match.participants.map((p) => ({
            p,
            roll: rollDie(sides),
        }));

        // Sort ascending by roll; ties broken alphabetically by name.
        rolls.sort((a, b) =>
            a.roll !== b.roll
                ? a.roll - b.roll
                : a.p.name.localeCompare(b.p.name),
        );

        match.participants = rolls.map((r) => r.p);
        // Rebuild team arrays to match new order (content unchanged, just reference).
        match.currentTurnIndex = 0;

        const initiativeLines = rolls
            .map((r, i) => `  ${i + 1}. ${r.p.name} (🎲 ${r.roll})`)
            .join("\n");

        // Snapshot HP for round-start stalemate tracking.
        match.roundStartHP = [teamHP(match, 0), teamHP(match, 1)];

        const announcement =
            `*⚔️ Combat begins! Initiative order (d${sides}):\n` +
            `${initiativeLines}*`;
        const turnAnnouncement = this.buildTurnAnnouncement(match);
        match.log.push(announcement, turnAnnouncement);

        return { match, announcement, turnAnnouncement };
    }

    /**
     * Decline a pending challenge on behalf of a team-B member.
     */
    public declineChallenge(
        defenderNumber: number,
    ): { match: CombatMatch; announcement: string } | null {
        const match = this.getPendingMatchForTeamB(defenderNumber);
        if (!match) return null;

        const defender = match.participants.find(
            (p) => p.memberNumber === defenderNumber,
        )!;
        const announcement = `*${defender.name} declined the challenge.*`;
        match.log.push(announcement);
        this.endMatchInternal(match);

        return { match, announcement };
    }

    // ── Action processing ────────────────────────────────────────────────────

    /**
     * Process a combat action taken by `actorNumber`.
     *
     * @param actorNumber  The member who is acting.
     * @param action       The action being taken.
     * @param targetNumber Member number of the primary target (for attacks,
     *                     buffs, debuffs, heals).
     * @param extraTargets Additional targets for Wide Swing (up to 2 extras).
     * @param weaponArg    New weapon type for SwitchWeapon action.
     */
    public processAction(
        actorNumber: number,
        action: ActionType,
        targetNumber?: number,
        extraTargets?: number[],
        weaponArg?: WeaponType,
    ): ActionResult | null {
        const matchId = this.playerToMatch.get(actorNumber);
        if (matchId === undefined) return null;

        const match = this.matches.get(matchId);
        if (!match || match.state !== "active") return null;

        const actor = match.participants[match.currentTurnIndex];
        if (!actor || actor.memberNumber !== actorNumber) return null;

        // Fainted players cannot act (should be auto-skipped by advanceTurn,
        // but guard here as a safety net).
        if (actor.isFainted) return null;

        const isPrimary = this.isPrimaryAction(action);
        const isSecondary = this.isSecondaryAction(action);
        const isTurnControl = action === ActionType.EndTurn || action === ActionType.Pass;

        // Validate action slot availability.
        if (isPrimary && match.primaryUsed) {
            return null; // already used primary this turn
        }
        if (isSecondary && match.secondaryUsed) {
            return null; // already used secondary this turn
        }

        let narrative = "";
        let matchEnded = false;
        let winners: Combatant[] | undefined;

        // ── Dispatch ─────────────────────────────────────────────────────────
        switch (action) {
            // ── PRIMARY ACTIONS ─────────────────────────────────────────────

            case ActionType.Attack: {
                const target = this.resolveTarget(match, actor, targetNumber);
                if (!target) {
                    narrative = `*${actor.name} looks around but finds no valid target!*`;
                    break;
                }
                narrative = this.executeAttack(match, actor, target, false);
                match.primaryUsed = true;
                break;
            }

            case ActionType.Buff: {
                const target = this.resolveAlly(match, actor, targetNumber);
                if (!target) {
                    narrative = `*${actor.name} can find no ally to buff!*`;
                    break;
                }
                if (actor.weaponType !== "casting") {
                    narrative = `*${actor.name} needs a Casting Item to buff!*`;
                    break;
                }
                narrative = this.executeBuff(actor, target);
                match.primaryUsed = true;
                break;
            }

            case ActionType.Debuff: {
                const target = this.resolveTarget(match, actor, targetNumber);
                if (!target) {
                    narrative = `*${actor.name} finds no valid target to debuff!*`;
                    break;
                }
                if (actor.weaponType !== "casting") {
                    narrative = `*${actor.name} needs a Casting Item to debuff!*`;
                    break;
                }
                narrative = this.executeDebuff(actor, target);
                match.primaryUsed = true;
                break;
            }

            case ActionType.Heal: {
                const target = this.resolveHealTarget(match, actor, targetNumber);
                if (!target) {
                    narrative = `*${actor.name} finds no valid heal target!*`;
                    break;
                }
                if (actor.weaponType !== "medical") {
                    narrative = `*${actor.name} needs a Medical Injector to heal!*`;
                    break;
                }
                narrative = this.executeHeal(actor, target);
                match.primaryUsed = true;
                break;
            }

            case ActionType.Sprint: {
                narrative =
                    `*${actor.name} sprints! +2 extra movement tiles this turn.*`;
                match.primaryUsed = true;
                break;
            }

            // ── SECONDARY ACTIONS ───────────────────────────────────────────

            case ActionType.SelfDefence: {
                actor.stance = "self_defence";
                narrative =
                    `*${actor.name} takes a Self Defence stance! ` +
                    `(Next incoming melee hit will be halved.)*`;
                match.secondaryUsed = true;
                break;
            }

            case ActionType.Duck: {
                // Spatial validity (cover) must be confirmed by a judge.
                actor.stance = "ducking";
                narrative =
                    `*${actor.name} ducks into cover! ` +
                    `(Ranged attacks against them fail on 1-3. ` +
                    `A judge must confirm valid cover.)*`;
                match.secondaryUsed = true;
                break;
            }

            case ActionType.Overwatch: {
                if (!isRangedWeapon(actor.weaponType)) {
                    narrative = `*${actor.name} needs a ranged weapon for Overwatch!*`;
                    break;
                }
                actor.stance = "overwatch";
                narrative =
                    `*${actor.name} enters Overwatch! ` +
                    `(Will auto-attack the first opponent who enters range.)*`;
                match.secondaryUsed = true;
                break;
            }

            case ActionType.Retaliation: {
                if (!isMeleeWeapon(actor.weaponType)) {
                    narrative = `*${actor.name} needs a melee weapon for Retaliation!*`;
                    break;
                }
                actor.stance = "retaliation";
                narrative =
                    `*${actor.name} enters Retaliation stance! ` +
                    `(Will counterattack the next melee hit they receive.)*`;
                match.secondaryUsed = true;
                break;
            }

            case ActionType.TakeAim: {
                if (!isRangedWeapon(actor.weaponType)) {
                    narrative = `*${actor.name} needs a ranged weapon to Take Aim!*`;
                    break;
                }
                actor.stance = "taking_aim";
                narrative =
                    `*${actor.name} takes aim! ` +
                    `(Next ranged attack: 1=2HP, 2-4=hit, 5-6=crit.)*`;
                match.secondaryUsed = true;
                break;
            }

            case ActionType.FocusedSwing: {
                if (!isMeleeWeapon(actor.weaponType)) {
                    narrative = `*${actor.name} needs a melee weapon for a Focused Swing!*`;
                    break;
                }
                actor.stance = "focused_swing";
                narrative =
                    `*${actor.name} prepares a Focused Swing! ` +
                    `(Next melee attack: 1=2HP, 2-4=hit, 5-6=crit.)*`;
                match.secondaryUsed = true;
                break;
            }

            case ActionType.WideSwing: {
                // Wide Swing uses BOTH the primary and secondary slots.
                if (match.primaryUsed) {
                    narrative = `*${actor.name} has already used their primary action this turn!*`;
                    break;
                }
                if (match.secondaryUsed) {
                    narrative = `*${actor.name} has already used their secondary action this turn!*`;
                    break;
                }
                if (!isMeleeWeapon(actor.weaponType)) {
                    narrative = `*${actor.name} needs a melee weapon for a Wide Swing!*`;
                    break;
                }
                const mainTarget = this.resolveTarget(match, actor, targetNumber);
                if (!mainTarget) {
                    narrative = `*${actor.name} finds no valid target for Wide Swing!*`;
                    break;
                }
                const secondaryTargets = (extraTargets ?? [])
                    .map((n) =>
                        match.participants.find(
                            (p) =>
                                p.memberNumber === n &&
                                p.teamId !== actor.teamId &&
                                !p.isFainted,
                        ),
                    )
                    .filter((p): p is Combatant => p !== undefined)
                    .slice(0, 2); // max 2 secondary targets
                narrative = this.executeWideSwing(
                    actor,
                    mainTarget,
                    secondaryTargets,
                );
                match.primaryUsed = true;
                match.secondaryUsed = true;
                break;
            }

            case ActionType.SafeDistancing: {
                actor.stance = "safe_distancing";
                narrative =
                    `*${actor.name} prepares Safe Distancing! ` +
                    `(Next move away from melee won't trigger Reaction Attacks.)*`;
                match.secondaryUsed = true;
                break;
            }

            case ActionType.SwitchWeapon: {
                if (weaponArg === undefined) {
                    narrative = `*${actor.name} fumbles — no weapon type specified.*`;
                    break;
                }
                const old = actor.weaponType;
                actor.weaponType = weaponArg;
                // Switching to a non-ranged weapon removes taking_aim; to a
                // non-melee weapon removes focused_swing / retaliation.
                if (
                    actor.stance === "taking_aim" &&
                    !isRangedWeapon(weaponArg)
                ) {
                    actor.stance = null;
                }
                if (
                    (actor.stance === "focused_swing" ||
                        actor.stance === "retaliation") &&
                    !isMeleeWeapon(weaponArg)
                ) {
                    actor.stance = null;
                }
                narrative = `*${actor.name} switches from ${old} to ${weaponArg}.*`;
                match.secondaryUsed = true;
                break;
            }

            // ── TURN CONTROL ────────────────────────────────────────────────

            case ActionType.EndTurn:
            case ActionType.Pass: {
                if (action === ActionType.Pass) {
                    narrative = `*${actor.name} passes their turn.*`;
                } else {
                    narrative = `*${actor.name} ends their turn.*`;
                }
                // Force turn to advance regardless of action slots.
                match.primaryUsed = true;
                match.secondaryUsed = true;
                break;
            }

            default:
                return null;
        }

        match.log.push(narrative);

        // ── Check for match end after any HP change ───────────────────────
        const winCheck = getWinners(match);
        if (winCheck) {
            const teamLabel = winCheck[0]!.teamId === 0 ? "Team A" : "Team B";
            const names = winCheck.map((w) => w.name).join(", ");
            const endMsg =
                `*🏆 ${teamLabel} wins! (${names}) — All opponents have fainted!*`;
            narrative = narrative + "\n" + endMsg;
            match.log.push(endMsg);
            this.endMatchInternal(match);
            matchEnded = true;
            winners = winCheck;
        }

        if (matchEnded) {
            return {
                narrative,
                matchEnded: true,
                winners,
                turnAdvanced: false,
                newRound: false,
            };
        }

        // ── Advance turn when both action slots are used ──────────────────
        let turnAdvanced = false;
        let newRound = false;
        let turnAnnouncement: string | undefined;
        let statusAnnouncement: string | undefined;

        if (match.primaryUsed && match.secondaryUsed) {
            const advanceResult = this.advanceTurn(match);
            turnAdvanced = true;
            newRound = advanceResult.newRound;
            statusAnnouncement = advanceResult.statusAnnouncement;
            turnAnnouncement = advanceResult.turnAnnouncement;

            // Check for match end caused by the advanceTurn (stalemate / status KO).
            if (advanceResult.matchEnded) {
                const endMsg = advanceResult.endMessage!;
                narrative = narrative + "\n" + endMsg;
                return {
                    narrative,
                    matchEnded: true,
                    winners: advanceResult.winners,
                    turnAdvanced,
                    newRound,
                    statusAnnouncement,
                };
            }
        }

        return {
            narrative,
            matchEnded: false,
            turnAdvanced,
            newRound,
            turnAnnouncement,
            statusAnnouncement,
        };
    }

    /**
     * Handle a player declaring movement.
     *
     * If any opponent with a melee weapon is in range (which the judge must
     * have confirmed positionally), and the mover does NOT have
     * safe_distancing, each such opponent gets a reaction attack roll.
     *
     * In the bot's model, "opponents in melee range" is whatever the judge
     * says — so we apply reaction attacks from ALL opponents with melee
     * weapons unless the actor has safe_distancing.  Judges can call
     * `!combat judge end <id>` to override if the spatial situation differs.
     */
    public processMove(actorNumber: number): ActionResult | null {
        const matchId = this.playerToMatch.get(actorNumber);
        if (matchId === undefined) return null;

        const match = this.matches.get(matchId);
        if (!match || match.state !== "active") return null;

        const actor = match.participants.find(
            (p) => p.memberNumber === actorNumber,
        );
        if (!actor || actor.isFainted) return null;

        // Safe Distancing suppresses reaction attacks (once).
        if (actor.stance === "safe_distancing") {
            actor.stance = null;
            const msg = `*${actor.name} moves safely — Safe Distancing prevents Reaction Attacks.*`;
            match.log.push(msg);
            return {
                narrative: msg,
                matchEnded: false,
                turnAdvanced: false,
                newRound: false,
            };
        }

        // Gather opponents who wield melee weapons.
        const meleeOpponents = match.participants.filter(
            (p) =>
                p.teamId !== actor.teamId &&
                !p.isFainted &&
                isMeleeWeapon(p.weaponType),
        );

        if (meleeOpponents.length === 0) {
            const msg = `*${actor.name} moves freely — no melee opponents in range.*`;
            match.log.push(msg);
            return {
                narrative: msg,
                matchEnded: false,
                turnAdvanced: false,
                newRound: false,
            };
        }

        const lines: string[] = [];
        for (const opp of meleeOpponents) {
            const roll = rollDie(6);
            let reactionNarrative: string;

            if (roll <= 2) {
                reactionNarrative =
                    `*⚡ Reaction Attack! ${opp.name} lashes out as ${actor.name} moves away! ` +
                    `🎲 d6: ${roll} — Miss!*`;
            } else if (roll <= 5) {
                const dmg = 2;
                actor.hp = Math.max(0, actor.hp - dmg);
                reactionNarrative =
                    `*⚡ Reaction Attack! ${opp.name} lashes out as ${actor.name} moves away! ` +
                    `🎲 d6: ${roll} — Hit! ${dmg} damage! ` +
                    `(${actor.hp}/${actor.maxHp} HP)*`;
                if (actor.hp <= 0) {
                    actor.isFainted = true;
                    reactionNarrative += ` ${actor.name} has fainted!`;
                }
            } else {
                const dmg = weaponMeleeDamage(opp);
                actor.hp = Math.max(0, actor.hp - dmg);
                reactionNarrative =
                    `*⚡ Reaction Attack! ${opp.name} lashes out as ${actor.name} moves away! ` +
                    `🎲 d6: ${roll} — Max hit! ${dmg} damage! ` +
                    `(${actor.hp}/${actor.maxHp} HP)*`;
                if (actor.hp <= 0) {
                    actor.isFainted = true;
                    reactionNarrative += ` ${actor.name} has fainted!`;
                }
            }
            lines.push(reactionNarrative);
            match.log.push(reactionNarrative);
        }

        // Check for match end.
        const winCheck = getWinners(match);
        if (winCheck) {
            const teamLabel = winCheck[0]!.teamId === 0 ? "Team A" : "Team B";
            const names = winCheck.map((w) => w.name).join(", ");
            const endMsg =
                `*🏆 ${teamLabel} wins! (${names}) — All opponents have fainted!*`;
            match.log.push(endMsg);
            this.endMatchInternal(match);
            return {
                narrative: lines.join("\n") + "\n" + endMsg,
                matchEnded: true,
                winners: winCheck,
                turnAdvanced: false,
                newRound: false,
            };
        }

        return {
            narrative: lines.join("\n"),
            matchEnded: false,
            turnAdvanced: false,
            newRound: false,
        };
    }

    // ── Forfeit / disconnect ─────────────────────────────────────────────────

    public forfeit(memberNumber: number): string | null {
        const matchId = this.playerToMatch.get(memberNumber);
        if (matchId === undefined) return null;

        const match = this.matches.get(matchId);
        if (!match) return null;

        const forfeiter = match.participants.find(
            (p) => p.memberNumber === memberNumber,
        );
        if (!forfeiter) return null;

        let msg: string;
        if (match.state === "pending") {
            msg = `*Challenge cancelled — ${forfeiter.name} withdrew.*`;
        } else {
            // Mark as fainted.
            forfeiter.isFainted = true;
            forfeiter.hp = 0;

            const winCheck = getWinners(match);
            if (winCheck) {
                const names = winCheck.map((w) => w.name).join(", ");
                msg = `*${forfeiter.name} forfeits! ${names} win(s)!*`;
                match.log.push(msg);
                this.endMatchInternal(match);
                return msg;
            }
            msg = `*${forfeiter.name} has withdrawn from combat.*`;
        }

        match.log.push(msg);
        this.endMatchInternal(match);
        return msg;
    }

    // ── Status queries ───────────────────────────────────────────────────────

    public getStatusMessage(memberNumber: number): string {
        const matchId = this.playerToMatch.get(memberNumber);
        if (matchId === undefined) return "You are not currently in combat.";

        const match = this.matches.get(matchId);
        if (!match) return "You are not currently in combat.";

        if (match.state === "pending") {
            return "You have a pending challenge. Waiting for acceptance.";
        }

        const self = match.participants.find(
            (p) => p.memberNumber === memberNumber,
        )!;
        const teammates = match.participants
            .filter((p) => p.teamId === self.teamId && p.memberNumber !== memberNumber)
            .map((p) => `${p.name} ${p.hp}/${p.maxHp}HP${p.isFainted ? " [FAINTED]" : ""}`)
            .join(", ");
        const enemies = match.participants
            .filter((p) => p.teamId !== self.teamId)
            .map((p) => `${p.name} ${p.hp}/${p.maxHp}HP${p.isFainted ? " [FAINTED]" : ""}`)
            .join(", ");

        const isMyTurn =
            match.participants[match.currentTurnIndex]!.memberNumber ===
            memberNumber;
        const effects =
            self.statusEffects
                .map((e) =>
                    e.remainingAttacks !== undefined
                        ? `${e.name}(${e.remainingAttacks} atk)`
                        : `${e.name}(${e.remainingTurns}t)`,
                )
                .join(", ") || "none";

        const stanceStr = self.stance ? ` | Stance: ${self.stance}` : "";
        const turnStr = isMyTurn
            ? ` | PRIMARY: ${match.primaryUsed ? "used" : "ready"}, SECONDARY: ${match.secondaryUsed ? "used" : "ready"}`
            : "";

        return (
            `HP: ${self.hp}/${self.maxHp}${self.isFainted ? " [FAINTED]" : ""}` +
            ` | Weapon: ${self.weaponType}` +
            ` | Effects: ${effects}${stanceStr}` +
            ` | ${isMyTurn ? "YOUR TURN" + turnStr : "Waiting for turn"}` +
            (teammates ? ` | Allies: ${teammates}` : "") +
            ` | Enemies: ${enemies}` +
            ` | Round ${match.round}`
        );
    }

    public getMatchByPlayer(memberNumber: number): CombatMatch | undefined {
        const matchId = this.playerToMatch.get(memberNumber);
        if (matchId === undefined) return undefined;
        return this.matches.get(matchId);
    }

    public getMatchById(id: number): CombatMatch | undefined {
        return this.matches.get(id);
    }

    public getActiveMatches(): CombatMatch[] {
        return Array.from(this.matches.values()).filter(
            (m) => m.state !== "ended",
        );
    }

    // ── Judge tools ──────────────────────────────────────────────────────────

    public judgeSetHP(targetNumber: number, newHP: number): string | null {
        const matchId = this.playerToMatch.get(targetNumber);
        if (matchId === undefined) return null;

        const match = this.matches.get(matchId);
        if (!match || match.state !== "active") return null;

        const combatant = match.participants.find(
            (p) => p.memberNumber === targetNumber,
        );
        if (!combatant) return null;

        combatant.hp = Math.max(0, Math.min(newHP, combatant.maxHp));
        if (combatant.hp > 0 && combatant.isFainted) {
            combatant.isFainted = false;
        }
        if (combatant.hp === 0) {
            combatant.isFainted = true;
        }
        const msg = `*⚖️ Judge sets ${combatant.name}'s HP to ${combatant.hp}/${combatant.maxHp}.*`;
        match.log.push(msg);
        return msg;
    }

    public judgeSetWeapon(
        targetNumber: number,
        weaponType: WeaponType,
        maxDamage?: number,
    ): string | null {
        const matchId = this.playerToMatch.get(targetNumber);
        if (matchId === undefined) return null;

        const match = this.matches.get(matchId);
        if (!match || match.state !== "active") return null;

        const combatant = match.participants.find(
            (p) => p.memberNumber === targetNumber,
        );
        if (!combatant) return null;

        combatant.weaponType = weaponType;
        if (weaponType === "dangerous" && maxDamage !== undefined) {
            combatant.weaponMaxDamage = Math.max(2, Math.min(6, maxDamage));
        } else {
            combatant.weaponMaxDamage = this.defaultWeaponDamage(weaponType);
        }

        const dmgStr =
            weaponType === "dangerous"
                ? ` (max ${combatant.weaponMaxDamage} HP)`
                : "";
        const msg = `*⚖️ Judge sets ${combatant.name}'s weapon to ${weaponType}${dmgStr}.*`;
        match.log.push(msg);
        return msg;
    }

    /** Grant Duck stance to a player (judge must verify cover exists). */
    public judgeSetDuck(targetNumber: number): string | null {
        const matchId = this.playerToMatch.get(targetNumber);
        if (matchId === undefined) return null;

        const match = this.matches.get(matchId);
        if (!match || match.state !== "active") return null;

        const combatant = match.participants.find(
            (p) => p.memberNumber === targetNumber,
        );
        if (!combatant) return null;

        combatant.stance = "ducking";
        const msg = `*⚖️ Judge confirms cover — ${combatant.name} enters Duck stance.*`;
        match.log.push(msg);
        return msg;
    }

    /** Revive a fainted player (heal to 1 HP if currently fainted). */
    public judgeRevive(targetNumber: number): string | null {
        const matchId = this.playerToMatch.get(targetNumber);
        if (matchId === undefined) return null;

        const match = this.matches.get(matchId);
        if (!match || match.state !== "active") return null;

        const combatant = match.participants.find(
            (p) => p.memberNumber === targetNumber,
        );
        if (!combatant || !combatant.isFainted) return null;

        combatant.hp = 1;
        combatant.isFainted = false;
        const msg = `*⚖️ Judge revives ${combatant.name}! (1/${combatant.maxHp} HP)*`;
        match.log.push(msg);
        return msg;
    }

    /** Manually trigger stalemate resolution for a match. */
    public judgeForceStalemate(matchId: number): string | null {
        const match = this.matches.get(matchId);
        if (!match || match.state !== "active") return null;

        return this.resolveStalemate(match);
    }

    public judgeEndMatch(matchId: number): string | null {
        const match = this.matches.get(matchId);
        if (!match || match.state === "ended") return null;

        const msg = `*⚖️ Match #${matchId} ended by judge.*`;
        match.log.push(msg);
        this.endMatchInternal(match);
        return msg;
    }

    public judgeForceStart(matchId: number): MatchStartResult | null {
        const match = this.matches.get(matchId);
        if (!match || match.state !== "pending") return null;

        match.state = "active";

        // Initiative roll for force-start.
        const sides = 3 * match.participants.length;
        const rolls = match.participants.map((p) => ({
            p,
            roll: rollDie(sides),
        }));
        rolls.sort((a, b) =>
            a.roll !== b.roll
                ? a.roll - b.roll
                : a.p.name.localeCompare(b.p.name),
        );
        match.participants = rolls.map((r) => r.p);
        match.currentTurnIndex = 0;
        match.roundStartHP = [teamHP(match, 0), teamHP(match, 1)];

        const initiativeLines = rolls
            .map((r, i) => `  ${i + 1}. ${r.p.name} (🎲 ${r.roll})`)
            .join("\n");

        const announcement =
            `*⚖️ Judge forces match start! Initiative order (d${sides}):\n` +
            `${initiativeLines}*`;
        const turnAnnouncement = this.buildTurnAnnouncement(match);
        match.log.push(announcement, turnAnnouncement);

        return { match, announcement, turnAnnouncement };
    }

    public judgeGetLog(matchId: number): string[] | null {
        const match = this.matches.get(matchId);
        if (!match) return null;
        return [...match.log];
    }

    // ── Status-effect helpers ────────────────────────────────────────────────

    /**
     * Apply status effects that tick at the start of a combatant's turn
     * (poisoned, stunned).  Buff/debuff are attack-count-based and are
     * decremented by the attack-execution helpers instead.
     */
    public applyStatusEffects(combatant: Combatant): string[] {
        const messages: string[] = [];
        const remaining: StatusEffect[] = [];

        for (const effect of combatant.statusEffects) {
            // Buff/debuff are attack-count-based; skip the turn-decrement path.
            if (effect.name === "buffed" || effect.name === "debuffed") {
                if ((effect.remainingAttacks ?? 0) > 0) {
                    remaining.push(effect);
                }
                continue;
            }

            if (effect.name === "poisoned") {
                const dmg = 2;
                combatant.hp = Math.max(0, combatant.hp - dmg);
                if (combatant.hp === 0) combatant.isFainted = true;
                messages.push(
                    `*${combatant.name} takes ${dmg} poison damage! ` +
                        `(${combatant.hp}/${combatant.maxHp} HP)*`,
                );
            }
            // Keep the effect if it has turns remaining after this one.
            if (effect.remainingTurns > 1) {
                remaining.push({
                    ...effect,
                    remainingTurns: effect.remainingTurns - 1,
                });
            }
        }

        combatant.statusEffects = remaining;
        return messages;
    }

    // ── Private helpers ──────────────────────────────────────────────────────

    private isPrimaryAction(action: ActionType): boolean {
        return [
            ActionType.Attack,
            ActionType.Buff,
            ActionType.Debuff,
            ActionType.Heal,
            ActionType.Sprint,
        ].includes(action);
    }

    private isSecondaryAction(action: ActionType): boolean {
        return [
            ActionType.SelfDefence,
            ActionType.Duck,
            ActionType.Overwatch,
            ActionType.Retaliation,
            ActionType.TakeAim,
            ActionType.FocusedSwing,
            ActionType.WideSwing,
            ActionType.SafeDistancing,
            ActionType.SwitchWeapon,
        ].includes(action);
    }

    /**
     * Resolve a primary enemy target.  If `targetNumber` is supplied, look
     * it up among non-fainted enemies; otherwise pick the first one.
     */
    private resolveTarget(
        match: CombatMatch,
        actor: Combatant,
        targetNumber?: number,
    ): Combatant | undefined {
        const enemies = match.participants.filter(
            (p) => p.teamId !== actor.teamId && !p.isFainted,
        );
        if (targetNumber !== undefined) {
            return enemies.find((p) => p.memberNumber === targetNumber);
        }
        return enemies[0];
    }

    /** Resolve an ally target (including self) for buffs/heals. */
    private resolveAlly(
        match: CombatMatch,
        actor: Combatant,
        targetNumber?: number,
    ): Combatant | undefined {
        const allies = match.participants.filter(
            (p) => p.teamId === actor.teamId,
        );
        if (targetNumber !== undefined) {
            return allies.find((p) => p.memberNumber === targetNumber);
        }
        return actor; // default: self
    }

    /** Resolve a heal target (ally or self, including fainted). */
    private resolveHealTarget(
        match: CombatMatch,
        actor: Combatant,
        targetNumber?: number,
    ): Combatant | undefined {
        const allies = match.participants.filter(
            (p) => p.teamId === actor.teamId,
        );
        if (targetNumber !== undefined) {
            return allies.find((p) => p.memberNumber === targetNumber);
        }
        // Prefer fainted ally if none specified.
        return allies.find((p) => p.isFainted) ?? actor;
    }

    /** Execute a standard attack (melee or ranged depending on weapon). */
    private executeAttack(
        match: CombatMatch,
        actor: Combatant,
        target: Combatant,
        isReaction: boolean,
    ): string {
        const ranged = isRangedWeapon(actor.weaponType);
        const isBuffed = actor.statusEffects.some((e) => e.name === "buffed" && (e.remainingAttacks ?? 0) > 0);
        const isDebuffed = actor.statusEffects.some((e) => e.name === "debuffed" && (e.remainingAttacks ?? 0) > 0);

        // Advantage comes from taking_aim (ranged) or focused_swing (melee).
        const hasAdvantage =
            (!ranged && actor.stance === "focused_swing") ||
            (ranged && actor.stance === "taking_aim");

        // Ducking defender: ranged attacks against a ducking player fail on 1-3
        // (unless the attacker is "taking aim" and opponent is not flanked).
        let duckBlock = false;
        if (
            ranged &&
            target.stance === "ducking" &&
            actor.stance !== "taking_aim" // Taking Aim vs Duck = regular ranged
        ) {
            duckBlock = true; // roll 1-3 will miss
        }

        const roll = rollDie(6);
        let outcome = resolveAttackOutcome(roll, hasAdvantage, isBuffed, isDebuffed);

        // Duck overrides: 1-3 become miss for non-aim ranged attacks.
        if (duckBlock && roll <= 3) {
            outcome = "miss";
        }

        // Consume buff/debuff charges.
        this.decrementAttackEffects(actor);

        // Remove advantage stance after use.
        if (hasAdvantage) actor.stance = null;

        const weaponDmg = ranged
            ? actor.weaponType === "dangerous"
                ? actor.weaponMaxDamage
                : 3
            : weaponMeleeDamage(actor);

        if (outcome === "miss") {
            return (
                `*${actor.name} ${ranged ? "shoots at" : "attacks"} ${target.name}! ` +
                `🎲 d6: ${roll} — Miss!*`
            );
        }

        let dmg: number;
        let outcomeLabel: string;

        if (outcome === "minimal") {
            dmg = 2;
            outcomeLabel = "Hit (2 HP minimal)!";
        } else if (outcome === "hit") {
            dmg = weaponDmg;
            outcomeLabel = "Hit!";
        } else {
            // crit — double weapon damage
            dmg = weaponDmg * 2;
            outcomeLabel = "💥 CRITICAL HIT!";
        }

        // Self-defence halves the first melee hit (not crits).
        let selfDefenceNote = "";
        if (
            !ranged &&
            target.stance === "self_defence" &&
            outcome !== "crit"
        ) {
            dmg = Math.floor(dmg / 2);
            selfDefenceNote = ` ${target.name}'s Self Defence halves damage!`;
            target.stance = null;
        } else if (!ranged && target.stance === "self_defence" && outcome === "crit") {
            // Crit negates self-defence completely.
            target.stance = null;
            selfDefenceNote = ` ${target.name}'s Self Defence is negated by the crit!`;
        }

        target.hp = Math.max(0, target.hp - dmg);
        let line =
            `*${actor.name} ${ranged ? "shoots at" : "attacks"} ${target.name}! ` +
            `🎲 d6: ${roll} — ${outcomeLabel} ${dmg} damage!` +
            `${selfDefenceNote} ` +
            `(${target.hp}/${target.maxHp} HP)*`;

        if (target.hp <= 0) {
            target.isFainted = true;
            line += ` ${target.name} has fainted!`;
        }

        // Retaliation: if target has retaliation stance and survived a melee
        // hit, they counter-attack immediately.
        if (
            !ranged &&
            !isReaction &&
            target.stance === "retaliation" &&
            !target.isFainted
        ) {
            target.stance = null;
            const retNarrative = this.executeRetaliationAttack(target, actor);
            line += "\n" + retNarrative;
        }

        return line;
    }

    /** Execute a retaliation counter-attack (no crit, 1-2 miss, 3-6 hit). */
    private executeRetaliationAttack(attacker: Combatant, target: Combatant): string {
        const roll = rollDie(6);
        if (roll <= 2) {
            return (
                `*⚡ Retaliation! ${attacker.name} counterattacks ${target.name}! ` +
                `🎲 d6: ${roll} — Miss!*`
            );
        }
        const dmg = weaponMeleeDamage(attacker);
        target.hp = Math.max(0, target.hp - dmg);
        let line =
            `*⚡ Retaliation! ${attacker.name} counterattacks ${target.name}! ` +
            `🎲 d6: ${roll} — Hit! ${dmg} damage! (${target.hp}/${target.maxHp} HP)*`;
        if (target.hp <= 0) {
            target.isFainted = true;
            line += ` ${target.name} has fainted!`;
        }
        return line;
    }

    private executeBuff(caster: Combatant, target: Combatant): string {
        const roll = rollDie(6);
        if (roll <= 2) {
            return (
                `*${caster.name} attempts to buff ${target.name}! ` +
                `🎲 d6: ${roll} — The buff fizzles!*`
            );
        }
        const isCrit = roll === 6;
        const attacks = isCrit ? 4 : 2;

        // Remove existing buff (buffs don't stack).
        target.statusEffects = target.statusEffects.filter(
            (e) => e.name !== "buffed",
        );
        target.statusEffects.push({
            name: "buffed",
            remainingTurns: 99,
            remainingAttacks: attacks,
        });

        return (
            `*${caster.name} ${isCrit ? "🌟 Critically buffs" : "buffs"} ${target.name}! ` +
            `🎲 d6: ${roll} — ${target.name} gains +crit for ${attacks} attacks!*`
        );
    }

    private executeDebuff(caster: Combatant, target: Combatant): string {
        const roll = rollDie(6);
        if (roll === 1) {
            return (
                `*${caster.name} attempts to debuff ${target.name}! ` +
                `🎲 d6: ${roll} — The debuff fizzles!*`
            );
        }
        const isCrit = roll === 6;
        const attacks = isCrit ? 4 : 2;

        // Debuffs don't stack — replace any existing debuff.
        target.statusEffects = target.statusEffects.filter(
            (e) => e.name !== "debuffed",
        );
        target.statusEffects.push({
            name: "debuffed",
            remainingTurns: 99,
            remainingAttacks: attacks,
        });

        return (
            `*${caster.name} ${isCrit ? "💀 Critically debuffs" : "debuffs"} ${target.name}! ` +
            `🎲 d6: ${roll} — ${target.name} suffers +fail for ${attacks} attacks!*`
        );
    }

    private executeHeal(healer: Combatant, target: Combatant): string {
        const roll = rollDie(6);
        let healAmt: number;
        let label: string;

        if (roll === 1) {
            healAmt = 1;
            label = "Minimal heal";
        } else if (roll <= 5) {
            healAmt = 3;
            label = "Healed";
        } else {
            healAmt = 6;
            label = "💚 Critical Heal";
        }

        const wasFainted = target.isFainted;
        target.hp = Math.min(target.maxHp, target.hp + healAmt);
        if (wasFainted) {
            target.isFainted = false;
        }

        return (
            `*${healer.name} heals ${target.name}! ` +
            `🎲 d6: ${roll} — ${label}: +${healAmt} HP! ` +
            `(${target.hp}/${target.maxHp} HP)` +
            `${wasFainted ? ` ${target.name} has been revived!` : ""}*`
        );
    }

    private executeWideSwing(
        actor: Combatant,
        mainTarget: Combatant,
        secondaryTargets: Combatant[],
    ): string {
        const isFocused = actor.stance === "focused_swing";
        if (isFocused) actor.stance = null;

        const isBuffed = actor.statusEffects.some((e) => e.name === "buffed" && (e.remainingAttacks ?? 0) > 0);
        const isDebuffed = actor.statusEffects.some((e) => e.name === "debuffed" && (e.remainingAttacks ?? 0) > 0);

        const roll = rollDie(6);
        const outcome = resolveAttackOutcome(roll, isFocused, isBuffed, isDebuffed);

        this.decrementAttackEffects(actor);

        const weaponDmg = weaponMeleeDamage(actor);
        const lines: string[] = [];

        if (outcome === "miss") {
            return (
                `*${actor.name} swings wide at ${mainTarget.name}` +
                (secondaryTargets.length > 0
                    ? ` and nearby foes`
                    : "") +
                `! 🎲 d6: ${roll} — Miss! The swing goes wild!*`
            );
        }

        // Main target.
        let mainDmg: number;
        let mainLabel: string;

        if (outcome === "minimal") {
            mainDmg = 2;
            mainLabel = "Hit (2 HP minimal)!";
        } else if (outcome === "hit") {
            mainDmg = weaponDmg;
            mainLabel = "Hit!";
        } else {
            mainDmg = weaponDmg * 2;
            mainLabel = "💥 CRITICAL HIT!";
        }

        // Self-defence on main target.
        if (mainTarget.stance === "self_defence" && outcome !== "crit") {
            mainDmg = Math.floor(mainDmg / 2);
            mainTarget.stance = null;
            mainLabel += " (Self Defence halves damage)";
        } else if (mainTarget.stance === "self_defence" && outcome === "crit") {
            mainTarget.stance = null;
            mainLabel += " (Self Defence negated by crit)";
        }

        mainTarget.hp = Math.max(0, mainTarget.hp - mainDmg);
        lines.push(
            `*${actor.name} launches a Wide Swing! 🎲 d6: ${roll} — ${mainLabel} ` +
            `${mainTarget.name}: ${mainDmg} damage (${mainTarget.hp}/${mainTarget.maxHp} HP)*`,
        );
        if (mainTarget.hp <= 0) {
            mainTarget.isFainted = true;
            lines.push(`*${mainTarget.name} has fainted!*`);
        }

        // Secondary targets: minimal (2 HP) on hit, max weapon damage on crit.
        for (const st of secondaryTargets) {
            const secDmg = outcome === "crit" ? weaponDmg : 2;
            // Self-defence on secondary target blocks unless crit.
            if (st.stance === "self_defence" && outcome !== "crit") {
                st.stance = null;
                lines.push(`*${st.name} blocks the swing with Self Defence! No damage.*`);
                continue;
            }
            if (st.stance === "self_defence" && outcome === "crit") {
                st.stance = null;
            }
            st.hp = Math.max(0, st.hp - secDmg);
            lines.push(
                `*${st.name} is also hit! ${secDmg} damage (${st.hp}/${st.maxHp} HP)*`,
            );
            if (st.hp <= 0) {
                st.isFainted = true;
                lines.push(`*${st.name} has fainted!*`);
            }
        }

        // Retaliation from any secondary targets.
        for (const st of secondaryTargets) {
            if (st.stance === "retaliation" && !st.isFainted) {
                st.stance = null;
                lines.push(this.executeRetaliationAttack(st, actor));
            }
        }

        return lines.join("\n");
    }

    /** Decrement buff/debuff remainingAttacks by 1, removing expired effects. */
    private decrementAttackEffects(actor: Combatant): void {
        actor.statusEffects = actor.statusEffects.map((e) => {
            if (
                (e.name === "buffed" || e.name === "debuffed") &&
                e.remainingAttacks !== undefined
            ) {
                return { ...e, remainingAttacks: e.remainingAttacks - 1 };
            }
            return e;
        }).filter((e) => {
            if (
                (e.name === "buffed" || e.name === "debuffed") &&
                e.remainingAttacks !== undefined
            ) {
                return e.remainingAttacks > 0;
            }
            return true;
        });
    }

    /**
     * Advance to the next non-fainted participant.  Handles round wrapping,
     * stalemate detection, and status-effect application.
     */
    private advanceTurn(match: CombatMatch): {
        newRound: boolean;
        statusAnnouncement: string | undefined;
        turnAnnouncement: string;
        matchEnded: boolean;
        endMessage?: string;
        winners?: Combatant[];
    } {
        const n = match.participants.length;
        let newRound = false;
        const statusParts: string[] = [];

        // Walk forward to find the next non-fainted combatant.
        let steps = 0;
        do {
            match.currentTurnIndex = (match.currentTurnIndex + 1) % n;
            steps++;
            if (match.currentTurnIndex === 0) {
                newRound = true;
                match.round++;

                // Stalemate check at end of each full round.
                const newTeamAHP = teamHP(match, 0);
                const newTeamBHP = teamHP(match, 1);
                if (
                    newTeamAHP === match.roundStartHP[0] &&
                    newTeamBHP === match.roundStartHP[1]
                ) {
                    match.noProgressRounds++;
                } else {
                    match.noProgressRounds = 0;
                }
                match.roundStartHP = [newTeamAHP, newTeamBHP];

                if (match.noProgressRounds >= 3) {
                    const msg = this.resolveStalemate(match);
                    return {
                        newRound: true,
                        statusAnnouncement: msg,
                        turnAnnouncement: msg,
                        matchEnded: true,
                        endMessage: msg,
                    };
                }
            }

            if (steps > n) break; // safety: all fainted (should be caught elsewhere)
        } while (match.participants[match.currentTurnIndex]!.isFainted);

        // Reset action slots for the new turn.
        match.primaryUsed = false;
        match.secondaryUsed = false;

        const next = match.participants[match.currentTurnIndex]!;

        // Apply turn-start status effects.
        const msgs = this.applyStatusEffects(next);
        if (msgs.length) statusParts.push(...msgs);

        // Check for KO from status effects.
        if (next.hp <= 0) {
            next.isFainted = true;
            const winCheck = getWinners(match);
            if (winCheck) {
                const names = winCheck.map((w) => w.name).join(", ");
                const endMsg =
                    `*${next.name} collapses from status effects! ` +
                    `🏆 ${names} win${winCheck.length > 1 ? "" : "s"}!*`;
                statusParts.push(endMsg);
                this.endMatchInternal(match);
                return {
                    newRound,
                    statusAnnouncement: statusParts.join(" "),
                    turnAnnouncement: endMsg,
                    matchEnded: true,
                    endMessage: endMsg,
                    winners: winCheck,
                };
            }
            // Status KO'd but match not over: advance again.
            return this.advanceTurn(match);
        }

        // Skip stunned combatant.
        const stunEffect = next.statusEffects.find((e) => e.name === "stunned");
        if (stunEffect) {
            const stunMsg = `*${next.name} is stunned and skips their turn!*`;
            statusParts.push(stunMsg);
            match.log.push(stunMsg);
            // applyStatusEffects already decremented remainingTurns.
            return this.advanceTurn(match);
        }

        const turnAnnouncement = this.buildTurnAnnouncement(match);
        match.log.push(turnAnnouncement);

        return {
            newRound,
            statusAnnouncement:
                statusParts.length > 0 ? statusParts.join(" ") : undefined,
            turnAnnouncement,
            matchEnded: false,
        };
    }

    private resolveStalemate(match: CombatMatch): string {
        const aHP = teamHP(match, 0);
        const bHP = teamHP(match, 1);

        let msg: string;
        if (aHP > bHP) {
            const winners = match.participants.filter((p) => p.teamId === 0);
            const names = winners.map((w) => w.name).join(", ");
            msg =
                `*⏸️ Stalemate after ${match.round} rounds! ` +
                `Team A (${names}) wins by HP (${aHP} vs ${bHP})!*`;
        } else if (bHP > aHP) {
            const winners = match.participants.filter((p) => p.teamId === 1);
            const names = winners.map((w) => w.name).join(", ");
            msg =
                `*⏸️ Stalemate after ${match.round} rounds! ` +
                `Team B (${names}) wins by HP (${bHP} vs ${aHP})!*`;
        } else {
            msg =
                `*⏸️ Stalemate after ${match.round} rounds! ` +
                `Equal HP — the match is declared a draw!*`;
        }

        match.log.push(msg);
        this.endMatchInternal(match);
        return msg;
    }

    private makeCombatant(
        memberNumber: number,
        name: string,
        teamId: 0 | 1,
    ): Combatant {
        return {
            memberNumber,
            name,
            hp: this.defaultMaxHP,
            maxHp: this.defaultMaxHP,
            teamId,
            isFainted: false,
            weaponType: "unarmed",
            weaponMaxDamage: 2,
            statusEffects: [],
            stance: null,
        };
    }

    private defaultWeaponDamage(w: WeaponType): number {
        switch (w) {
            case "weapon":
            case "ranged":
                return 3;
            case "dangerous":
                return 6;
            default:
                return 2;
        }
    }

    private buildTurnAnnouncement(match: CombatMatch): string {
        const current = match.participants[match.currentTurnIndex]!;
        const enemies = match.participants
            .filter((p) => p.teamId !== current.teamId && !p.isFainted)
            .map((p) => `${p.name} ${p.hp}/${p.maxHp}HP`)
            .join(", ");
        const roundInfo = ` | Round ${match.round}`;
        const stanceInfo = current.stance ? ` | Stance: ${current.stance}` : "";
        return (
            `*⚔️ ${current.name}'s turn — HP: ${current.hp}/${current.maxHp}` +
            ` | Weapon: ${current.weaponType}` +
            `${stanceInfo}` +
            ` | Enemies: ${enemies || "none"}` +
            `${roundInfo}*`
        );
    }

    private getPendingMatchForTeamB(
        memberNumber: number,
    ): CombatMatch | null {
        const matchId = this.playerToMatch.get(memberNumber);
        if (matchId === undefined) return null;
        const match = this.matches.get(matchId);
        if (!match || match.state !== "pending") return null;
        if (!match.teamBNumbers.includes(memberNumber)) return null;
        return match;
    }

    private endMatchInternal(match: CombatMatch): void {
        match.state = "ended";
        for (const p of match.participants) {
            this.playerToMatch.delete(p.memberNumber);
        }
    }
}
