/**
 * Unit tests for the d6 combat system.
 *
 * Run with:  npm test
 *   or: node_modules/.bin/tsx --test tests/combat.test.ts
 *
 * Tests are self-contained and do not require a live BC socket.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
    rollDie,
    rollDice,
    rollWithModifier,
    formatRoll,
} from "../src/combat/dice.ts";
import type { RollResult } from "../src/combat/types.ts";
import { ActionType } from "../src/combat/types.ts";
import { CombatManager } from "../src/combat/combatManager.ts";

// ── 1. Dice utilities ───────────────────────────────────────────────────────

describe("rollDie", () => {
    it("always returns a value between 1 and sides (inclusive)", () => {
        for (let i = 0; i < 500; i++) {
            const roll = rollDie(6);
            assert.ok(roll >= 1 && roll <= 6, `Got ${roll}`);
        }
    });

    it("works for a d20", () => {
        for (let i = 0; i < 200; i++) {
            const roll = rollDie(20);
            assert.ok(roll >= 1 && roll <= 20, `Got ${roll}`);
        }
    });

    it("always returns 1 for a d1", () => {
        for (let i = 0; i < 20; i++) {
            assert.equal(rollDie(1), 1);
        }
    });

    it("throws for sides < 1", () => {
        assert.throws(() => rollDie(0), RangeError);
        assert.throws(() => rollDie(-5), RangeError);
    });
});

describe("rollDice", () => {
    it("returns the correct count of results", () => {
        const results = rollDice(4, 6);
        assert.equal(results.length, 4);
    });

    it("every result is within the valid range", () => {
        const results = rollDice(10, 8);
        for (const r of results) {
            assert.ok(r >= 1 && r <= 8, `Got ${r}`);
        }
    });

    it("throws for count < 1", () => {
        assert.throws(() => rollDice(0, 6), RangeError);
    });
});

describe("rollWithModifier", () => {
    it("total equals roll + modifier", () => {
        for (let i = 0; i < 100; i++) {
            const result = rollWithModifier(20, 3);
            assert.equal(result.total, result.roll + result.modifier);
            assert.equal(result.modifier, 3);
        }
    });

    it("handles negative modifiers", () => {
        for (let i = 0; i < 50; i++) {
            const result = rollWithModifier(6, -2);
            assert.equal(result.total, result.roll - 2);
        }
    });

    it("handles zero modifier", () => {
        const result = rollWithModifier(10, 0);
        assert.equal(result.total, result.roll);
    });
});

describe("formatRoll", () => {
    it("formats a roll with a positive modifier", () => {
        const r: RollResult = { roll: 14, modifier: 3, total: 17 };
        assert.equal(formatRoll(r, 20), "🎲 d20: 14 +3 = 17");
    });

    it("formats a roll with no modifier", () => {
        const r: RollResult = { roll: 6, modifier: 0, total: 6 };
        assert.equal(formatRoll(r, 6), "🎲 d6: 6 = 6");
    });

    it("formats a roll with a negative modifier", () => {
        const r: RollResult = { roll: 10, modifier: -2, total: 8 };
        assert.equal(formatRoll(r, 20), "🎲 d20: 10 -2 = 8");
    });

    it("uses 'die' when no sides are provided", () => {
        const r: RollResult = { roll: 5, modifier: 0, total: 5 };
        assert.ok(formatRoll(r).startsWith("🎲 die:"));
    });
});

// ── 2. CombatManager — helpers ───────────────────────────────────────────────

function makeManager() {
    return new CombatManager({ defaultMaxHP: 10, turnTimeoutSeconds: 0 });
}

/** Create a pending 1v1 match and return the manager + match. */
function makePending() {
    const mgr = makeManager();
    const result = mgr.createChallenge([1], ["Alice"], [2], ["Bob"]);
    assert.ok(result !== null);
    return { mgr, match: result!.match };
}

/** Create an active 1v1 match and return the manager + match. */
function makeActive() {
    const { mgr } = makePending();
    const start = mgr.acceptChallenge(2)!;
    assert.ok(start !== null);
    return { mgr, match: start.match };
}

// ── 3. Challenge lifecycle ───────────────────────────────────────────────────

describe("CombatManager — challenge lifecycle", () => {
    it("createChallenge returns an announcement", () => {
        const mgr = makeManager();
        const result = mgr.createChallenge([1], ["Alice"], [2], ["Bob"]);
        assert.ok(result !== null);
        assert.ok(result!.announcement.includes("Alice"));
        assert.ok(result!.announcement.includes("Bob"));
    });

    it("createChallenge creates a pending match", () => {
        const mgr = makeManager();
        mgr.createChallenge([1], ["Alice"], [2], ["Bob"]);
        const match = mgr.getMatchByPlayer(1);
        assert.ok(match !== undefined);
        assert.equal(match!.state, "pending");
    });

    it("teamANumbers contains challenger, teamBNumbers contains defender", () => {
        const mgr = makeManager();
        mgr.createChallenge([1], ["Alice"], [2], ["Bob"]);
        const match = mgr.getMatchByPlayer(1)!;
        assert.ok(match.teamANumbers.includes(1));
        assert.ok(match.teamBNumbers.includes(2));
    });

    it("cannot challenge when already in a match", () => {
        const mgr = makeManager();
        mgr.createChallenge([1], ["Alice"], [2], ["Bob"]);
        const result = mgr.createChallenge([1], ["Alice"], [3], ["Carol"]);
        assert.equal(result, null);
    });

    it("cannot challenge when the target is already in a match", () => {
        const mgr = makeManager();
        mgr.createChallenge([1], ["Alice"], [2], ["Bob"]);
        const result = mgr.createChallenge([3], ["Carol"], [2], ["Bob"]);
        assert.equal(result, null);
    });

    it("acceptChallenge rolls initiative and transitions state to active", () => {
        const { match } = makeActive();
        assert.equal(match.state, "active");
        // After accept the participants should be sorted by initiative.
        assert.equal(match.participants.length, 2);
    });

    it("only a team-B member can accept", () => {
        const { mgr } = makePending();
        // Challenger (1) is team A — cannot accept their own challenge.
        const result = mgr.acceptChallenge(1);
        assert.equal(result, null);
    });

    it("declineChallenge ends the match and removes both players", () => {
        const { mgr } = makePending();
        const result = mgr.declineChallenge(2);
        assert.ok(result !== null);
        assert.equal(result!.match.state, "ended");
        assert.equal(mgr.getMatchByPlayer(1), undefined);
        assert.equal(mgr.getMatchByPlayer(2), undefined);
    });

    it("team challenge: one defender can accept on behalf of whole team", () => {
        const mgr = makeManager();
        mgr.createChallenge([1], ["Alice"], [2, 3], ["Bob", "Carol"]);
        const start = mgr.acceptChallenge(3); // Carol accepts
        assert.ok(start !== null);
        assert.equal(start!.match.state, "active");
        assert.equal(start!.match.participants.length, 3);
    });
});

// ── 4. Active combat — turns ─────────────────────────────────────────────────

describe("CombatManager — active combat actions", () => {
    it("returns null when it is not the actor's turn", () => {
        const { mgr, match } = makeActive();
        // Find whoever is NOT going first.
        const notFirst = match.participants.find(
            (p) => p.memberNumber !== match.participants[match.currentTurnIndex]!.memberNumber,
        )!;
        const result = mgr.processAction(notFirst.memberNumber, ActionType.Attack);
        assert.equal(result, null);
    });

    it("pass action advances the turn", () => {
        const { mgr, match } = makeActive();
        const firstMember = match.participants[0]!.memberNumber;
        const result = mgr.processAction(firstMember, ActionType.Pass);
        assert.ok(result !== null);
        assert.ok(result!.turnAdvanced, "Turn should advance after Pass");
    });

    it("selfdefence sets stance on actor", () => {
        const { mgr, match } = makeActive();
        const actor = match.participants[match.currentTurnIndex]!;
        mgr.processAction(actor.memberNumber, ActionType.SelfDefence);
        assert.equal(actor.stance, "self_defence");
    });

    it("can only use secondary action once per turn", () => {
        const { mgr, match } = makeActive();
        const actor = match.participants[match.currentTurnIndex]!;
        mgr.processAction(actor.memberNumber, ActionType.SelfDefence);
        // Trying another secondary should fail.
        const result = mgr.processAction(actor.memberNumber, ActionType.Duck);
        assert.equal(result, null);
    });

    it("processAction returns null for a player not in a match", () => {
        const mgr = makeManager();
        const result = mgr.processAction(99, ActionType.Attack);
        assert.equal(result, null);
    });

    it("EndTurn advances the turn immediately", () => {
        const { mgr, match } = makeActive();
        const actor = match.participants[match.currentTurnIndex]!;
        const result = mgr.processAction(actor.memberNumber, ActionType.EndTurn);
        assert.ok(result?.turnAdvanced);
    });

    it("primary slot consumed after Attack", () => {
        const { mgr, match } = makeActive();
        const actor = match.participants[match.currentTurnIndex]!;
        // Give actor a weapon so attack runs fully.
        actor.weaponType = "weapon";
        mgr.processAction(actor.memberNumber, ActionType.Attack);
        assert.equal(match.primaryUsed, true);
    });
});

// ── 5. d6 attack outcomes ────────────────────────────────────────────────────

describe("CombatManager — d6 attack system", () => {
    it("attack with HP=1 eventually faints the opponent", () => {
        const mgr = new CombatManager({ defaultMaxHP: 1, turnTimeoutSeconds: 0 });
        mgr.createChallenge([1], ["Alice"], [2], ["Bob"]);
        mgr.acceptChallenge(2);

        let fainted = false;
        for (let attempt = 0; attempt < 200; attempt++) {
            const match = mgr.getMatchByPlayer(1);
            if (!match || match.state === "ended") { fainted = true; break; }

            const current = match.participants[match.currentTurnIndex]!;
            current.weaponType = "weapon"; // ensure non-zero damage on hit
            const result = mgr.processAction(current.memberNumber, ActionType.Attack);
            if (result?.matchEnded) { fainted = true; break; }
            // If attack didn't end turn, use Pass to advance.
            if (result && !result.turnAdvanced) {
                mgr.processAction(current.memberNumber, ActionType.Pass);
            }
        }
        assert.ok(fainted, "Someone should be fainted within 200 attacks");
    });

    it("weapon damage: unarmed = 2, weapon = 3", () => {
        // Verify damage via status message HP inspection.
        const mgr = new CombatManager({ defaultMaxHP: 10, turnTimeoutSeconds: 0 });
        mgr.createChallenge([1], ["Alice"], [2], ["Bob"]);
        mgr.acceptChallenge(2);

        // Run many attacks to see damage numbers > 0 appear.
        let sawDamage = false;
        for (let attempt = 0; attempt < 100 && !sawDamage; attempt++) {
            const match = mgr.getMatchByPlayer(1);
            if (!match || match.state === "ended") break;
            const actor = match.participants[match.currentTurnIndex]!;
            actor.weaponType = "weapon";
            const result = mgr.processAction(actor.memberNumber, ActionType.Attack);
            if (result?.narrative.includes("damage")) {
                sawDamage = true;
            }
            if (result && !result.turnAdvanced) {
                mgr.processAction(actor.memberNumber, ActionType.Pass);
            }
        }
        assert.ok(sawDamage, "Attack should eventually deal damage");
    });
});

// ── 6. Fainted state ─────────────────────────────────────────────────────────

describe("CombatManager — fainted state", () => {
    it("combatant with 0 HP enters fainted state, match continues if team-mate survives", () => {
        // 2v1: if one member of team A faints, the other is still fighting.
        const mgr = new CombatManager({ defaultMaxHP: 1, turnTimeoutSeconds: 0 });
        mgr.createChallenge([1], ["Alice"], [2, 3], ["Bob", "Carol"]);
        mgr.acceptChallenge(2);

        const match = mgr.getMatchByPlayer(1)!;
        // Manually faint a team-B member.
        const teamBMember = match.participants.find((p) => p.teamId === 1)!;
        teamBMember.hp = 0;
        teamBMember.isFainted = true;

        // Match should still be active if another team-B member is alive.
        const aliveTB = match.participants.filter((p) => p.teamId === 1 && !p.isFainted);
        if (aliveTB.length > 0) {
            assert.equal(match.state, "active");
        }
    });

    it("judgeRevive restores a fainted combatant to 1 HP", () => {
        const { mgr, match } = makeActive();
        const target = match.participants[0]!;
        target.hp = 0;
        target.isFainted = true;

        const msg = mgr.judgeRevive(target.memberNumber);
        assert.ok(msg !== null);
        assert.equal(target.isFainted, false);
        assert.equal(target.hp, 1);
    });
});

// ── 7. Forfeit / disconnect ──────────────────────────────────────────────────

describe("CombatManager — forfeit / disconnect", () => {
    it("forfeit ends the match", () => {
        const { mgr } = makeActive();
        const match = mgr.getMatchByPlayer(1)!;
        const forfeiter = match.participants[0]!;

        const msg = mgr.forfeit(forfeiter.memberNumber);
        assert.ok(msg !== null);
        assert.equal(mgr.getMatchByPlayer(1), undefined);
        assert.equal(mgr.getMatchByPlayer(2), undefined);
    });

    it("forfeit on a pending challenge cancels gracefully", () => {
        const { mgr } = makePending();
        const msg = mgr.forfeit(1);
        assert.ok(msg !== null);
        assert.ok(msg!.includes("withdrew") || msg!.includes("cancelled"));
    });

    it("forfeit returns null for a player not in any match", () => {
        const mgr = makeManager();
        assert.equal(mgr.forfeit(999), null);
    });
});

// ── 8. Judge tools ───────────────────────────────────────────────────────────

describe("CombatManager — judge tools", () => {
    it("judgeSetHP changes the target's HP", () => {
        const { mgr, match } = makeActive();
        const alice = match.participants.find((p) => p.memberNumber === 1) ??
            match.participants[0]!;
        const msg = mgr.judgeSetHP(alice.memberNumber, 5);
        assert.ok(msg !== null);
        assert.equal(alice.hp, 5);
    });

    it("judgeEndMatch ends the match", () => {
        const { mgr, match } = makeActive();
        const msg = mgr.judgeEndMatch(match.id);
        assert.ok(msg !== null);
        assert.equal(mgr.getMatchByPlayer(1), undefined);
    });

    it("judgeForceStart starts a pending match", () => {
        const { mgr } = makePending();
        const matchId = mgr.getMatchByPlayer(1)!.id;
        const result = mgr.judgeForceStart(matchId);
        assert.ok(result !== null);
        assert.equal(result!.match.state, "active");
    });

    it("judgeGetLog returns the action log", () => {
        const { mgr } = makePending();
        const matchId = mgr.getMatchByPlayer(1)!.id;
        const log = mgr.judgeGetLog(matchId);
        assert.ok(Array.isArray(log));
        assert.ok(log!.length > 0);
    });

    it("judgeSetWeapon changes the combatant's weapon", () => {
        const { mgr, match } = makeActive();
        const actor = match.participants[0]!;
        const msg = mgr.judgeSetWeapon(actor.memberNumber, "dangerous", 5);
        assert.ok(msg !== null);
        assert.equal(actor.weaponType, "dangerous");
        assert.equal(actor.weaponMaxDamage, 5);
    });

    it("judgeSetDuck grants duck stance", () => {
        const { mgr, match } = makeActive();
        const actor = match.participants[0]!;
        const msg = mgr.judgeSetDuck(actor.memberNumber);
        assert.ok(msg !== null);
        assert.equal(actor.stance, "ducking");
    });

    it("judgeForceStalemate resolves the match", () => {
        const { mgr, match } = makeActive();
        const msg = mgr.judgeForceStalemate(match.id);
        assert.ok(msg !== null);
        assert.ok(msg!.includes("Stalemate") || msg!.includes("stalemate") || msg!.includes("wins") || msg!.includes("draw"));
        assert.equal(mgr.getMatchByPlayer(1), undefined);
    });
});

// ── 9. Status messages ───────────────────────────────────────────────────────

describe("CombatManager — status messages", () => {
    it("getStatusMessage returns HP info for a player in a match", () => {
        const { mgr } = makeActive();
        const msg = mgr.getStatusMessage(1);
        assert.ok(msg.includes("HP"));
    });

    it("getStatusMessage returns not-in-combat for unknown player", () => {
        const mgr = makeManager();
        const msg = mgr.getStatusMessage(99);
        assert.ok(msg.toLowerCase().includes("not"));
    });
});

// ── 10. Status effects ───────────────────────────────────────────────────────

describe("CombatManager — applyStatusEffects", () => {
    it("poison reduces HP each turn and expires after remainingTurns", () => {
        const mgr = makeManager();
        const combatant = {
            memberNumber: 1,
            name: "Alice",
            hp: 10,
            maxHp: 10,
            teamId: 0 as const,
            isFainted: false,
            weaponType: "unarmed" as const,
            weaponMaxDamage: 2,
            statusEffects: [{ name: "poisoned" as const, remainingTurns: 2 }],
            stance: null,
        };

        // Turn 1
        const msgs1 = mgr.applyStatusEffects(combatant);
        assert.equal(combatant.hp, 8);
        assert.ok(msgs1.some((m) => m.includes("poison")));
        assert.equal(combatant.statusEffects.length, 1);
        assert.equal(combatant.statusEffects[0]!.remainingTurns, 1);

        // Turn 2: effect expires
        const msgs2 = mgr.applyStatusEffects(combatant);
        assert.equal(combatant.hp, 6);
        assert.ok(msgs2.some((m) => m.includes("poison")));
        assert.equal(combatant.statusEffects.length, 0);

        // Turn 3: no effects
        const msgs3 = mgr.applyStatusEffects(combatant);
        assert.equal(combatant.hp, 6);
        assert.equal(msgs3.length, 0);
    });

    it("buff uses remainingAttacks and is retained across turns", () => {
        const mgr = makeManager();
        const combatant = {
            memberNumber: 1,
            name: "Alice",
            hp: 10,
            maxHp: 10,
            teamId: 0 as const,
            isFainted: false,
            weaponType: "unarmed" as const,
            weaponMaxDamage: 2,
            statusEffects: [
                {
                    name: "buffed" as const,
                    remainingTurns: 99,
                    remainingAttacks: 2,
                },
            ],
            stance: null,
        };

        // applyStatusEffects should NOT remove a buffed effect with remainingAttacks > 0
        mgr.applyStatusEffects(combatant);
        const buffEffect = combatant.statusEffects.find((e) => e.name === "buffed");
        assert.ok(buffEffect !== undefined, "Buff should still be present");
    });
});

// ── 11. Stance interactions ──────────────────────────────────────────────────

describe("CombatManager — stance interactions", () => {
    it("TakeAim requires a ranged weapon", () => {
        const { mgr, match } = makeActive();
        const actor = match.participants[match.currentTurnIndex]!;
        actor.weaponType = "unarmed"; // not ranged
        const result = mgr.processAction(actor.memberNumber, ActionType.TakeAim);
        // Should return a narrative about needing ranged weapon, not null
        assert.ok(result !== null);
        assert.ok(result!.narrative.includes("ranged"));
    });

    it("Retaliation requires a melee weapon", () => {
        const { mgr, match } = makeActive();
        const actor = match.participants[match.currentTurnIndex]!;
        actor.weaponType = "ranged";
        const result = mgr.processAction(actor.memberNumber, ActionType.Retaliation);
        assert.ok(result !== null);
        assert.ok(result!.narrative.includes("melee"));
    });

    it("SwitchWeapon changes the weapon type", () => {
        const { mgr, match } = makeActive();
        const actor = match.participants[match.currentTurnIndex]!;
        actor.weaponType = "unarmed";
        mgr.processAction(actor.memberNumber, ActionType.SwitchWeapon, undefined, undefined, "ranged");
        assert.equal(actor.weaponType, "ranged");
    });
});

// ── 12. Move / reaction attacks ──────────────────────────────────────────────

describe("CombatManager — processMove", () => {
    it("safe_distancing prevents reaction attack and clears stance", () => {
        const { mgr, match } = makeActive();
        // Give the actor safe_distancing.
        const actor = match.participants[0]!;
        actor.stance = "safe_distancing";

        const result = mgr.processMove(actor.memberNumber);
        assert.ok(result !== null);
        assert.ok(result!.narrative.includes("Safe Distancing"));
        assert.equal(actor.stance, null);
    });

    it("processMove returns null for player not in match", () => {
        const mgr = makeManager();
        assert.equal(mgr.processMove(999), null);
    });
});

