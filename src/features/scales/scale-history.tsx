"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    type KeyboardEvent,
    type ReactNode,
    useState,
    useTransition,
} from "react";
import { toast } from "sonner";

import { Button, buttonVariants } from "@/components/ui/button";
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { GENERIC_ERROR } from "@/features/auth/messages";
import { type FieldErrors, firstFieldErrors } from "@/features/auth/schemas";
import {
    deleteScaleEntryRequest,
    updateScaleEntryRequest,
} from "@/features/scales/api";
import {
    MAX_TARGET_BPM,
    MIN_TARGET_BPM,
} from "@/features/scales/configuration";
import {
    changedEntryFields,
    entryFormSchema,
    type HistoryEntry,
    historyHref,
    type HistoryPagination,
    type HistoryParams,
    type HistorySort,
    nextSort,
} from "@/features/scales/history";
import { toFormFailure } from "@/features/settings/api";
import {
    formatMinutes,
    formatSessionDate,
    MAX_SESSION_MINUTES,
    MAX_SESSION_NOTES_LENGTH,
} from "@/lib/practice-session";
import { parseGoalInput } from "@/lib/user-preferences";

const SORTABLE_COLUMNS: readonly { field: HistorySort; label: string }[] = [
    { field: "date", label: "Date" },
    { field: "cleanBpm", label: "Clean BPM" },
    { field: "maxBpm", label: "Max BPM" },
    { field: "durationMinutes", label: "Duration" },
];
// The sortable columns, plus notes and actions.
const COLUMN_COUNT = SORTABLE_COLUMNS.length + 2;

type ScaleHistoryProps = {
    /** Page path (/scales/<id>), the base of the sort and page links. */
    path: string;
    /** "C major". Used in labels. */
    scaleName: string;
    entries: readonly HistoryEntry[];
    pagination: HistoryPagination;
    params: HistoryParams;
    /** Call to action shown when there is no history yet. */
    emptyAction?: ReactNode;
};

export function ScaleHistory({
                                 path,
                                 scaleName,
                                 entries,
                                 pagination,
                                 params,
                                 emptyAction,
                             }: Readonly<ScaleHistoryProps>) {
    const router = useRouter();
    const [editingId, setEditingId] = useState<string | null>(null);
    const [deleting, setDeleting] = useState<HistoryEntry | null>(null);
    const [refreshing, startRefresh] = useTransition();

    function refresh() {
        startRefresh(() => router.refresh());
    }

    if (pagination.total === 0) {
        return (
            <Card className="max-w-xl">
                <CardHeader>
                    <CardTitle>Practice history</CardTitle>
                    <CardDescription>
                        No practice logged for this scale yet.
                    </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col items-start gap-3">
                    <p className="text-muted-foreground text-sm">
                        Log a session to see your tempo history and personal bests here.
                    </p>
                    {emptyAction}
                </CardContent>
            </Card>
        );
    }

    const locked = refreshing || editingId !== null;

    return (
        <Card aria-busy={refreshing || undefined}>
            <CardHeader>
                <CardTitle>Practice history</CardTitle>
                <CardDescription>
                    {`${pagination.total} ${
                        pagination.total === 1 ? "entry" : "entries"
                    } for ${scaleName}.`}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[40rem] text-sm">
                        <caption className="sr-only">
                            Practice history of {scaleName}, sortable by column
                        </caption>
                        <thead>
                        <tr className="text-muted-foreground border-b text-left">
                            {SORTABLE_COLUMNS.map(({ field, label }) => (
                                <SortHeader
                                    key={field}
                                    path={path}
                                    params={params}
                                    field={field}
                                    label={label}
                                />
                            ))}
                            <th scope="col" className="px-2 py-2 font-medium">
                                Notes
                            </th>
                            <th scope="col" className="px-2 py-2">
                                <span className="sr-only">Actions</span>
                            </th>
                        </tr>
                        </thead>
                        <tbody className="divide-y">
                        {entries.map((entry) =>
                            entry.id === editingId ? (
                                <EditRow
                                    key={entry.id}
                                    entry={entry}
                                    onCancel={() => setEditingId(null)}
                                    onSaved={() => {
                                        setEditingId(null);
                                        refresh();
                                    }}
                                />
                            ) : (
                                <ReadRow
                                    key={entry.id}
                                    entry={entry}
                                    locked={locked}
                                    onEdit={() => setEditingId(entry.id)}
                                    onDelete={() => setDeleting(entry)}
                                />
                            ),
                        )}
                        </tbody>
                    </table>
                </div>
                <Pager path={path} params={params} pagination={pagination} />
            </CardContent>

            {deleting ? (
                <DeleteEntryDialog
                    entry={deleting}
                    onClose={() => setDeleting(null)}
                    onDeleted={() => {
                        setDeleting(null);
                        refresh();
                    }}
                />
            ) : null}
        </Card>
    );
}

function SortHeader({
                        path,
                        params,
                        field,
                        label,
                    }: Readonly<{
    path: string;
    params: HistoryParams;
    field: HistorySort;
    label: string;
}>) {
    const active = params.sort === field;
    const Icon = !active ? ArrowUpDown : params.dir === "asc" ? ArrowUp : ArrowDown;

    return (
        <th
            scope="col"
            aria-sort={
                active ? (params.dir === "asc" ? "ascending" : "descending") : undefined
            }
            className="px-2 py-2 font-medium"
        >
            <Link
                href={historyHref(path, nextSort(params, field))}
                className="hover:text-foreground focus-visible:ring-ring inline-flex items-center gap-1 rounded-sm focus-visible:ring-2 focus-visible:outline-none"
            >
                {label}
                <Icon className="size-3.5" aria-hidden="true" />
            </Link>
        </th>
    );
}

function ReadRow({
                     entry,
                     locked,
                     onEdit,
                     onDelete,
                 }: Readonly<{
    entry: HistoryEntry;
    locked: boolean;
    onEdit: () => void;
    onDelete: () => void;
}>) {
    const date = formatSessionDate(entry.date);
    const summary = `${date}, clean ${entry.cleanBpm} BPM, max ${entry.maxBpm} BPM`;

    return (
        <tr>
            <td className="px-2 py-2 whitespace-nowrap">{date}</td>
            <td className="px-2 py-2 tabular-nums">{entry.cleanBpm}</td>
            <td className="px-2 py-2 tabular-nums">{entry.maxBpm}</td>
            <td className="px-2 py-2 whitespace-nowrap">
                {formatMinutes(entry.durationMinutes)}
            </td>
            <td className="text-muted-foreground max-w-56 px-2 py-2">
                <span className="line-clamp-2">{entry.notes ?? "—"}</span>
            </td>
            <td className="px-2 py-2">
                <div className="flex justify-end gap-1">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={locked}
                        aria-label={`Edit entry: ${summary}`}
                        onClick={onEdit}
                    >
                        <Pencil aria-hidden="true" />
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={locked}
                        aria-label={`Delete entry: ${summary}`}
                        onClick={onDelete}
                    >
                        <Trash2 aria-hidden="true" />
                    </Button>
                </div>
            </td>
        </tr>
    );
}

function EditRow({
                     entry,
                     onCancel,
                     onSaved,
                 }: Readonly<{
    entry: HistoryEntry;
    onCancel: () => void;
    onSaved: () => void;
}>) {
    const [clean, setClean] = useState(String(entry.cleanBpm));
    const [max, setMax] = useState(String(entry.maxBpm));
    const [duration, setDuration] = useState(String(entry.durationMinutes));
    const [notes, setNotes] = useState(entry.notes ?? "");
    const [errors, setErrors] = useState<FieldErrors>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    const messages = [...Object.values(errors), formError].filter(
        (message): message is string => Boolean(message),
    );

    async function save() {
        if (pending) return;

        setFormError(null);

        const parsed = entryFormSchema.safeParse({
            cleanBpm: parseGoalInput(clean),
            maxBpm: parseGoalInput(max),
            durationMinutes: parseGoalInput(duration),
            notes,
        });

        if (!parsed.success) {
            setErrors(firstFieldErrors(parsed.error));
            return;
        }

        setErrors({});

        const patch = changedEntryFields(entry, parsed.data);

        if (Object.keys(patch).length === 0) {
            onCancel();
            return;
        }

        setPending(true);

        try {
            await updateScaleEntryRequest(entry.sessionId, entry.id, patch);
            toast.success("Entry updated.");
            onSaved();
            return;
        } catch (error) {
            const failure = toFormFailure(error);

            setErrors(failure.fieldErrors);
            setFormError(failure.formError);
        }

        setPending(false);
    }

    function onKeyDown(event: KeyboardEvent<HTMLTableRowElement>) {
        if (event.key === "Escape") {
            onCancel();
        } else if (
            event.key === "Enter" &&
            event.target instanceof HTMLInputElement
        ) {
            event.preventDefault();
            void save();
        }
    }

    return (
        <>
            <tr onKeyDown={onKeyDown} className="bg-accent/30">
                <td className="px-2 py-2 align-top whitespace-nowrap">
                    {formatSessionDate(entry.date)}
                </td>
                <td className="w-28 px-2 py-2 align-top">
                    <Input
                        type="number"
                        inputMode="numeric"
                        aria-label="Clean BPM"
                        min={MIN_TARGET_BPM}
                        max={MAX_TARGET_BPM}
                        step={1}
                        value={clean}
                        disabled={pending}
                        onChange={(event) => setClean(event.target.value)}
                        aria-invalid={errors.cleanBpm ? true : undefined}
                    />
                </td>
                <td className="w-28 px-2 py-2 align-top">
                    <Input
                        type="number"
                        inputMode="numeric"
                        aria-label="Max BPM"
                        min={MIN_TARGET_BPM}
                        max={MAX_TARGET_BPM}
                        step={1}
                        value={max}
                        disabled={pending}
                        onChange={(event) => setMax(event.target.value)}
                        aria-invalid={errors.maxBpm ? true : undefined}
                    />
                </td>
                <td className="w-28 px-2 py-2 align-top">
                    <Input
                        type="number"
                        inputMode="numeric"
                        aria-label="Duration (minutes)"
                        min={0}
                        max={MAX_SESSION_MINUTES}
                        step={1}
                        value={duration}
                        disabled={pending}
                        onChange={(event) => setDuration(event.target.value)}
                        aria-invalid={errors.durationMinutes ? true : undefined}
                    />
                </td>
                <td className="px-2 py-2 align-top">
                    <Input
                        type="text"
                        aria-label="Notes"
                        maxLength={MAX_SESSION_NOTES_LENGTH}
                        value={notes}
                        disabled={pending}
                        onChange={(event) => setNotes(event.target.value)}
                        aria-invalid={errors.notes ? true : undefined}
                    />
                </td>
                <td className="px-2 py-2 align-top">
                    <div className="flex justify-end gap-1">
                        <Button
                            type="button"
                            size="sm"
                            disabled={pending}
                            onClick={() => void save()}
                        >
                            {pending ? "Saving…" : "Save"}
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={pending}
                            onClick={onCancel}
                        >
                            Cancel
                        </Button>
                    </div>
                </td>
            </tr>
            {messages.length > 0 ? (
                <tr className="bg-accent/30">
                    <td colSpan={COLUMN_COUNT} className="px-2 pb-3">
                        <p role="alert" className="text-destructive text-sm">
                            {messages.join(" ")}
                        </p>
                    </td>
                </tr>
            ) : null}
        </>
    );
}

function DeleteEntryDialog({
                               entry,
                               onClose,
                               onDeleted,
                           }: Readonly<{
    entry: HistoryEntry;
    onClose: () => void;
    onDeleted: () => void;
}>) {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function confirm() {
        setError(null);
        setPending(true);

        try {
            await deleteScaleEntryRequest(entry.sessionId, entry.id);
            toast.success("Entry deleted.");
            onDeleted();
            return;
        } catch (failure) {
            setError(toFormFailure(failure).formError ?? GENERIC_ERROR);
        }

        setPending(false);
    }

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !pending) onClose();
            }}
        >
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Delete this entry?</DialogTitle>
                    <DialogDescription>
                        {formatSessionDate(entry.date)} · clean {entry.cleanBpm} BPM, max{" "}
                        {entry.maxBpm} BPM. The practice time of its session is updated.
                        This cannot be undone.
                    </DialogDescription>
                </DialogHeader>
                {error ? (
                    <p role="alert" className="text-destructive text-sm">
                        {error}
                    </p>
                ) : null}
                <DialogFooter>
                    <Button
                        type="button"
                        variant="outline"
                        disabled={pending}
                        onClick={onClose}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="destructive"
                        disabled={pending}
                        onClick={() => void confirm()}
                    >
                        {pending ? "Deleting…" : "Delete entry"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

function Pager({
                   path,
                   params,
                   pagination,
               }: Readonly<{
    path: string;
    params: HistoryParams;
    pagination: HistoryPagination;
}>) {
    const { page, totalPages } = pagination;

    if (totalPages <= 1) return null;

    const href = (target: number) => historyHref(path, { ...params, page: target });
    const outline = buttonVariants({ variant: "outline", size: "sm" });

    return (
        <nav
            aria-label="History pages"
            className="flex items-center justify-between gap-3"
        >
            <p className="text-muted-foreground text-sm">
                Page {page} of {totalPages}
            </p>
            <div className="flex gap-2">
                {page > 1 ? (
                    <Link href={href(page - 1)} className={outline}>
                        Previous
                    </Link>
                ) : (
                    <Button type="button" variant="outline" size="sm" disabled>
                        Previous
                    </Button>
                )}
                {page < totalPages ? (
                    <Link href={href(page + 1)} className={outline}>
                        Next
                    </Link>
                ) : (
                    <Button type="button" variant="outline" size="sm" disabled>
                        Next
                    </Button>
                )}
            </div>
        </nav>
    );
}