// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
    changedEntryFields,
    entryFormSchema,
    type HistoryEntry,
    historyHref,
    nextSort,
    parseHistoryParams,
} from "@/features/scales/history";

describe("parseHistoryParams", () => {
    it("uses the defaults without a query", () => {
        expect(parseHistoryParams({})).toEqual({
            page: 1,
            sort: "date",
            dir: "desc",
        });
    });

    it("reads valid values", () => {
        expect(
            parseHistoryParams({ page: "3", sort: "maxBpm", dir: "asc" }),
        ).toEqual({ page: 3, sort: "maxBpm", dir: "asc" });
    });

    it.each([
        [{ page: "0" }, 1],
        [{ page: "abc" }, 1],
        [{ page: "1.5" }, 1],
        [{ page: ["2", "3"] }, 1],
    ])("falls back to page 1 for %j", (raw, page) => {
        expect(parseHistoryParams(raw).page).toBe(page);
    });

    it("falls back to the defaults for unknown sort fields and directions", () => {
        expect(parseHistoryParams({ sort: "notes", dir: "up" })).toMatchObject({
            sort: "date",
            dir: "desc",
        });
    });
});

describe("historyHref", () => {
    const path = "/scales/s1";

    it("leaves out default values", () => {
        expect(historyHref(path, { page: 1, sort: "date", dir: "desc" })).toBe(
            path,
        );
    });

    it("writes sort, direction and page", () => {
        expect(historyHref(path, { page: 2, sort: "cleanBpm", dir: "asc" })).toBe(
            "/scales/s1?sort=cleanBpm&dir=asc&page=2",
        );
        expect(historyHref(path, { page: 3, sort: "date", dir: "desc" })).toBe(
            "/scales/s1?page=3",
        );
    });
});

describe("nextSort", () => {
    it("flips the direction of the sorted column and goes back to page 1", () => {
        expect(nextSort({ page: 4, sort: "date", dir: "desc" }, "date")).toEqual({
            page: 1,
            sort: "date",
            dir: "asc",
        });
        expect(nextSort({ page: 1, sort: "date", dir: "asc" }, "date").dir).toBe(
            "desc",
        );
    });

    it("starts another column with its highest value first", () => {
        expect(nextSort({ page: 2, sort: "date", dir: "asc" }, "maxBpm")).toEqual({
            page: 1,
            sort: "maxBpm",
            dir: "desc",
        });
    });
});

describe("entryFormSchema", () => {
    const valid = {
        cleanBpm: 80,
        maxBpm: 96,
        durationMinutes: 10,
        notes: "  Slow  ",
    };

    it("trims the notes", () => {
        expect(entryFormSchema.parse(valid)).toEqual({ ...valid, notes: "Slow" });
    });

    it.each([
        [{ cleanBpm: 19 }, "Use at least 20 BPM."],
        [{ maxBpm: 301 }, "Use at most 300 BPM."],
        [{ cleanBpm: 90.5 }, "Enter a whole number of BPM."],
        [{ cleanBpm: Number.NaN }, "Enter a whole number of BPM."],
        [{ durationMinutes: -1 }, "Duration cannot be negative."],
        [{ durationMinutes: 1441 }, "Use at most 1440 minutes (one day)."],
        [
            { cleanBpm: 100, maxBpm: 90 },
            "Max BPM must be greater than or equal to clean BPM.",
        ],
    ])("rejects %j", (extra, message) => {
        const result = entryFormSchema.safeParse({ ...valid, ...extra });

        expect(result.success).toBe(false);

        if (!result.success) {
            expect(result.error.issues.map((issue) => issue.message)).toContain(
                message,
            );
        }
    });
});

describe("changedEntryFields", () => {
    const entry: HistoryEntry = {
        id: "e1",
        sessionId: "s1",
        date: "2026-10-20",
        cleanBpm: 80,
        maxBpm: 96,
        durationMinutes: 10,
        notes: null,
    };

    it("returns only what changed", () => {
        expect(
            changedEntryFields(entry, {
                cleanBpm: 80,
                maxBpm: 100,
                durationMinutes: 10,
                notes: "",
            }),
        ).toEqual({ maxBpm: 100 });
    });

    it("clears notes with null and returns nothing when unchanged", () => {
        expect(
            changedEntryFields(
                { ...entry, notes: "Slow" },
                { cleanBpm: 80, maxBpm: 96, durationMinutes: 10, notes: "" },
            ),
        ).toEqual({ notes: null });
        expect(
            changedEntryFields(entry, {
                cleanBpm: 80,
                maxBpm: 96,
                durationMinutes: 10,
                notes: "",
            }),
        ).toEqual({});
    });
});