import {
    HISTORY_PAGE_SIZE,
    type HistoryParams,
    type HistorySort,
    type SortDirection,
} from "@/features/scales/history";
import type { Prisma } from "@/generated/prisma/client";
import { buildPaginationMeta, toSkipTake } from "@/server/api/pagination";
import { prisma } from "@/server/db";
import { fromDbDate } from "@/server/sessions/dates";

type EntryOrder = Prisma.ScalePracticeEntryOrderByWithRelationInput;

function primaryOrder(sort: HistorySort, dir: SortDirection): EntryOrder {
    switch (sort) {
        case "date":
            return { session: { date: dir } };
        case "cleanBpm":
            return { cleanBpm: dir };
        case "maxBpm":
            return { maxBpm: dir };
        case "durationMinutes":
            return { durationMinutes: dir };
    }
}

/** The tie-breakers keep the order stable, so entries never move between pages. */
function historyOrderBy(sort: HistorySort, dir: SortDirection): EntryOrder[] {
    const tieDir: SortDirection = sort === "date" ? dir : "desc";
    const order: EntryOrder[] = [primaryOrder(sort, dir)];

    if (sort !== "date") order.push({ session: { date: "desc" } });

    order.push({ practicedAt: tieDir }, { id: tieDir });

    return order;
}

/**
 * A tracked scale with its personal bests and one page of its practice history (E4-04).
 * The bests cover the whole history, not only the visible page. Returns null when the
 * tracked scale does not exist or belongs to another user. A page beyond the last one
 * returns the last page.
 */
export async function getScaleDetail(
    userId: string,
    userScaleId: string,
    { page: requestedPage, sort, dir }: HistoryParams,
    pageSize: number = HISTORY_PAGE_SIZE,
) {
    const userScale = await prisma.userScale.findFirst({
        where: { id: userScaleId, userId },
        select: {
            id: true,
            octaves: true,
            handsMode: true,
            targetBpm: true,
            status: true,
            scale: { select: { tonic: true, mode: true } },
        },
    });

    if (!userScale) return null;

    const where = { userScaleId: userScale.id };
    const totals = await prisma.scalePracticeEntry.aggregate({
        where,
        _count: true,
        _max: { cleanBpm: true, maxBpm: true },
    });
    const totalPages = Math.ceil(totals._count / pageSize);
    const page = Math.min(requestedPage, Math.max(totalPages, 1));

    const rows = await prisma.scalePracticeEntry.findMany({
        where,
        select: {
            id: true,
            sessionId: true,
            cleanBpm: true,
            maxBpm: true,
            durationMinutes: true,
            notes: true,
            session: { select: { date: true } },
        },
        orderBy: historyOrderBy(sort, dir),
        ...toSkipTake({ page, pageSize }),
    });

    return {
        ...userScale,
        bests: { clean: totals._max.cleanBpm, max: totals._max.maxBpm },
        entries: rows.map(({ session, ...entry }) => ({
            ...entry,
            date: fromDbDate(session.date),
        })),
        pagination: buildPaginationMeta({ page, pageSize }, totals._count),
    };
}