import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
    HISTORY_PAGE_SIZE,
    type HistoryParams,
} from "@/features/scales/history";
import { prisma } from "@/server/db";
import { getScaleDetail } from "@/server/scales/detail";
import { toDbDate } from "@/server/sessions/dates";

const first: HistoryParams = { page: 1, sort: "date", dir: "desc" };

let alice: { id: string };
let bob: { id: string };
let aliceScaleId: string;
let bobScaleId: string;

async function trackScale(userId: string) {
    const scale = await prisma.scale.upsert({
        where: { tonic_mode: { tonic: "C", mode: "MAJOR" } },
        update: {},
        create: { tonic: "C", mode: "MAJOR" },
    });
    const tracked = await prisma.userScale.create({
        data: {
            userId,
            scaleId: scale.id,
            octaves: 2,
            handsMode: "TOGETHER",
            targetBpm: 120,
        },
    });

    return tracked.id;
}

async function addEntry(
    userScaleId: string,
    userId: string,
    date: string,
    cleanBpm: number,
    maxBpm: number,
) {
    const session = await prisma.practiceSession.create({
        data: { userId, date: toDbDate(date), durationMinutes: 10 },
    });

    await prisma.scalePracticeEntry.create({
        data: {
            userScaleId,
            sessionId: session.id,
            cleanBpm,
            maxBpm,
            durationMinutes: 10,
        },
    });
}

beforeEach(async () => {
    // Cascades to tracked scales, sessions and entries. The scale catalog is kept.
    await prisma.user.deleteMany();
    alice = await prisma.user.create({
        data: { email: "alice@example.test", name: "Alice" },
    });
    bob = await prisma.user.create({
        data: { email: "bob@example.test", name: "Bob" },
    });
    aliceScaleId = await trackScale(alice.id);
    bobScaleId = await trackScale(bob.id);
});

afterAll(async () => {
    await prisma.$disconnect();
});

describe("getScaleDetail", () => {
    it("returns null for unknown tracked scales and other users' ones", async () => {
        expect(await getScaleDetail(alice.id, "missing", first)).toBeNull();
        expect(await getScaleDetail(bob.id, aliceScaleId, first)).toBeNull();
    });

    it("returns the configuration and no bests without history", async () => {
        expect(await getScaleDetail(alice.id, aliceScaleId, first)).toMatchObject({
            scale: { tonic: "C", mode: "MAJOR" },
            octaves: 2,
            handsMode: "TOGETHER",
            targetBpm: 120,
            status: "ACTIVE",
            bests: { clean: null, max: null },
            entries: [],
            pagination: { page: 1, total: 0, totalPages: 0 },
        });
    });

    describe("with history", () => {
        beforeEach(async () => {
            for (let day = 1; day <= 12; day++) {
                const date = `2026-01-${String(day).padStart(2, "0")}`;

                await addEntry(aliceScaleId, alice.id, date, 60 + day, 80 + day);
            }

            // Another user's entries never count.
            await addEntry(bobScaleId, bob.id, "2026-01-05", 250, 280);
        });

        it("computes the bests over the whole history and pages it, newest first", async () => {
            const page1 = await getScaleDetail(alice.id, aliceScaleId, first);
            const page2 = await getScaleDetail(alice.id, aliceScaleId, {
                ...first,
                page: 2,
            });

            expect(page1?.bests).toEqual({ clean: 72, max: 92 });
            expect(page1?.pagination).toMatchObject({ total: 12, totalPages: 2 });
            expect(page1?.entries).toHaveLength(HISTORY_PAGE_SIZE);
            expect(page1?.entries[0]).toMatchObject({
                date: "2026-01-12",
                cleanBpm: 72,
                maxBpm: 92,
            });
            expect(page2?.entries.map((entry) => entry.date)).toEqual([
                "2026-01-02",
                "2026-01-01",
            ]);
            expect(page2?.bests).toEqual({ clean: 72, max: 92 });
        });

        it("sorts by column and direction", async () => {
            const byClean = await getScaleDetail(alice.id, aliceScaleId, {
                page: 1,
                sort: "cleanBpm",
                dir: "asc",
            });
            const byMax = await getScaleDetail(alice.id, aliceScaleId, {
                page: 1,
                sort: "maxBpm",
                dir: "desc",
            });
            const oldest = await getScaleDetail(alice.id, aliceScaleId, {
                page: 1,
                sort: "date",
                dir: "asc",
            });

            expect(byClean?.entries[0].cleanBpm).toBe(61);
            expect(byMax?.entries[0].maxBpm).toBe(92);
            expect(oldest?.entries[0].date).toBe("2026-01-01");
        });

        it("returns the last page for a page beyond the end", async () => {
            const detail = await getScaleDetail(alice.id, aliceScaleId, {
                ...first,
                page: 99,
            });

            expect(detail?.pagination.page).toBe(2);
            expect(detail?.entries).toHaveLength(2);
        });
    });
});