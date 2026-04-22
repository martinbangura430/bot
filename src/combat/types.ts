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
 * The item currently held by a combatant.
 *  unarmed    — no weapon; melee, 2 HP
 *  weapon     — generic melee weapon; 3 HP
 *  dangerous  — visually dangerous melee weapon; 2–6 HP (judge-configurable)
 *  ranged     — ranged weapon (bow, gun, …); 3 HP by default
 *  casting    — casting item; enables Buff / Debuff; melee = 2 HP
 *  medical    — medical injector; enables Heal; melee = 2 HP
 */
export type WeaponType =
    | "unarmed"
    | "weapon"
    | "dangerous"
    | "ranged"
    | "casting"
    | "medical";

/**
 * Secondary-action stances a combatant can be in.
 * Only one stance is active at a time; a new one replaces the old.
 */
export type StanceName =
    | "self_defence"    // halves next incoming melee hit
    | "ducking"         // ranged attacks miss on 1-3 (needs cover; judge-granted)
    | "overwatch"       // auto-attacks first opponent who moves into range
    | "retaliation"     // counterattacks next melee hit received
    | "taking_aim"      // next ranged attack: 1=2HP, 2-4=hit, 5-6=crit
    | "focused_swing"   // next melee attack: 1=2HP, 2-4=hit, 5-6=crit
    | "safe_distancing"; // next move won't trigger reaction attacks

/** Status effects applied to a combatant over time. */
export type StatusEffectName = "poisoned" | "stunned" | "buffed" | "debuffed";

export interface StatusEffect {
    name: StatusEffectName;
    /** Remaining turns (used by poisoned / stunned). */
    remainingTurns: number;
    /**
     * Remaining attacks before the effect expires.
     * Used by buffed / debuffed (they wear off per attack, not per turn).
     */
    remainingAttacks?: number;
}

export interface Combatant {
    memberNumber: number;
    name: string;
    hp: number;
    maxHp: number;
    /** 0 = team A (challengers), 1 = team B (defenders). */
    teamId: 0 | 1;
    /** True when HP has reached 0; the combatant skips turns until healed. */
    isFainted: boolean;
    /** Weapon currently held. Determines attack type and base damage. */
    weaponType: WeaponType;
    /**
     * Maximum damage for dangerous weapons (2–6).
     * For all other weapon types the manager derives a fixed value.
     */
    weaponMaxDamage: number;
    statusEffects: StatusEffect[];
    /** Currently active secondary-action stance, if any. */
    stance: StanceName | null;
}

export type MatchState = "pending" | "active" | "ended";

export interface CombatMatch {
    id: number;
    participants: Combatant[];
    /** Member numbers belonging to team A (challengers). */
    teamANumbers: number[];
    /** Member numbers belonging to team B (defenders). */
    teamBNumbers: number[];
    currentTurnIndex: number;
    /** Whether the current combatant has used their primary action this turn. */
    primaryUsed: boolean;
    /** Whether the current combatant has used their secondary action this turn. */
    secondaryUsed: boolean;
    round: number;
    state: MatchState;
    judgeNumbers: number[];
    log: string[];
    /**
     * Number of consecutive complete rounds in which neither team dealt any
     * HP damage.  When this reaches 3 a stalemate is declared automatically.
     */
    noProgressRounds: number;
    /**
     * Sum of HP for each team at the start of the current round, used to
     * detect whether any progress was made.
     * Index 0 = team A total HP, index 1 = team B total HP.
     */
    roundStartHP: [number, number];
}

export enum ActionType {
    // ── Primary actions ───────────────────────────────────────────────────
    Attack = "attack",
    Buff = "buff",
    Debuff = "debuff",
    Heal = "heal",
    Sprint = "sprint",
    // ── Secondary actions ─────────────────────────────────────────────────
    SelfDefence = "selfdefence",
    Duck = "duck",
    Overwatch = "overwatch",
    Retaliation = "retaliation",
    TakeAim = "takeaim",
    FocusedSwing = "focusedswing",
    WideSwing = "wideswing",
    SafeDistancing = "safedistancing",
    SwitchWeapon = "switchweapon",
    // ── Turn control ──────────────────────────────────────────────────────
    EndTurn = "end",
    Pass = "pass",
}

export interface RollResult {
    roll: number;
    modifier: number;
    total: number;
}
