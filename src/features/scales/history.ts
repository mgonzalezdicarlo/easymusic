import { z } from "zod";

import {
    MAX_TARGET_BPM,
    MIN_TARGET_BPM,
} from "@/features/scales/configuration";
import {
    MAX_SESSION_MINUTES,
    MAX_SESSION_NOTES_LENGTH,
} from "@/lib/practice-session";

// Pure rules for the scale detail page (E4-04): URL state for sorting and paging, and the
// validation of the inline entry edit. No React or server imports.

export const HISTORY_PAGE_SIZE = 10;
export const HISTORY_SORT_FIELDS = [
    "date",
    "cleanBpm",
    "maxBpm",
    "durationMinutes",
] as const;

export type HistorySort = (typeof HISTORY_SORT_FIELDS)[number];
export type SortDirection = "asc" | "desc";

export const DEFAULT_SORT: HistorySort = "date";
export const DEFAULT_DIRECTION: SortDirection = "desc";

export type HistoryParams = {
    page: number;
    sort: HistorySort;
    dir: SortDirection;
};

export type HistoryPagination = {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
};

/** One practice entry of a tracked scale. `date` is the session's YYYY-MM-DD date. */
export type HistoryEntry = {
    id: string;
    sessionId: string;
    date: string;
    cleanBpm: number;
    maxBpm: number;
    durationMinutes: number;
    notes: string | null;
};

const historyParamsSchema = z.object({
    page: z.coerce.number().int().min(1).catch(1),
    sort: z.enum(HISTORY_SORT_FIELDS).catch(DEFAULT_SORT),
    dir: z.enum(["asc", "desc"]).catch(DEFAULT_DIRECTION),
});

/** Reads page, sort and dir from the URL. Anything invalid falls back to its default. */
export function parseHistoryParams(
    raw: Readonly<Record<string, unknown>>,
): HistoryParams {
    return historyParamsSchema.parse(raw);
}

/** The URL for a history view. Default values are left out to keep links short. */
export function historyHref(path: string, params: HistoryParams): string {
    const query = new URLSearchParams();

    if (params.sort !== DEFAULT_SORT || params.dir !== DEFAULT_DIRECTION) {
        query.set("sort", params.sort);
        query.set("dir", params.dir);
    }

    if (params.page > 1) query.set("page", String(params.page));

    const text = query.toString();

    return text ? `${path}?${text}` : path;
}

/** Clicking the sorted column flips its direction. Another column starts with its highest value. */
export function nextSort(
    current: HistoryParams,
    field: HistorySort,
): HistoryParams {
    const dir: SortDirection =
        current.sort === field && current.dir === "desc" ? "asc" : "desc";

    return { page: 1, sort: field, dir };
}

export const TEMPO_ORDER_MESSAGE =
    "Max BPM must be greater than or equal to clean BPM.";

// Mirrors the API and the CHECK constraints: BPM 20-300, duration 0-1440 minutes.
const bpmSchema = z
    .number({ error: "Enter a whole number of BPM." })
    .int("Enter a whole number of BPM.")
    .min(MIN_TARGET_BPM, `Use at least ${MIN_TARGET_BPM} BPM.`)
    .max(MAX_TARGET_BPM, `Use at most ${MAX_TARGET_BPM} BPM.`);

export const entryFormSchema = z
    .object({
        cleanBpm: bpmSchema,
        maxBpm: bpmSchema,
        durationMinutes: z
            .number({ error: "Enter a whole number of minutes." })
            .int("Enter a whole number of minutes.")
            .min(0, "Duration cannot be negative.")
            .max(
                MAX_SESSION_MINUTES,
                `Use at most ${MAX_SESSION_MINUTES} minutes (one day).`,
            ),
        notes: z
            .string()
            .trim()
            .max(
                MAX_SESSION_NOTES_LENGTH,
                `Use at most ${MAX_SESSION_NOTES_LENGTH} characters.`,
            ),
    })
    .refine((value) => value.maxBpm >= value.cleanBpm, {
        path: ["maxBpm"],
        message: TEMPO_ORDER_MESSAGE,
    });

export type EntryFormValues = z.output<typeof entryFormSchema>;

/** Body of a PATCH request for an entry. `null` clears the notes. */
export type EntryPatch = {
    cleanBpm?: number;
    maxBpm?: number;
    durationMinutes?: number;
    notes?: string | null;
};

/** Only the fields that differ from the stored entry. */
export function changedEntryFields(
    entry: HistoryEntry,
    values: EntryFormValues,
): EntryPatch {
    const patch: EntryPatch = {};
    const notes = values.notes === "" ? null : values.notes;

    if (values.cleanBpm !== entry.cleanBpm) patch.cleanBpm = values.cleanBpm;
    if (values.maxBpm !== entry.maxBpm) patch.maxBpm = values.maxBpm;
    if (values.durationMinutes !== entry.durationMinutes) {
        patch.durationMinutes = values.durationMinutes;
    }
    if (notes !== entry.notes) patch.notes = notes;

    return patch;
}