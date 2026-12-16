import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type {
    HistoryEntry,
    HistoryPagination,
    HistoryParams,
} from "@/features/scales/history";
import { ScaleHistory } from "@/features/scales/scale-history";

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ refresh }),
}));

const entry: HistoryEntry = {
    id: "e1",
    sessionId: "s1",
    date: "2026-10-20",
    cleanBpm: 80,
    maxBpm: 96,
    durationMinutes: 10,
    notes: null,
};
const onePage: HistoryPagination = {
    page: 1,
    pageSize: 10,
    total: 1,
    totalPages: 1,
};
const defaults: HistoryParams = { page: 1, sort: "date", dir: "desc" };

function setup(
    props: Partial<React.ComponentProps<typeof ScaleHistory>> = {},
) {
    render(
        <ScaleHistory
            path="/scales/us1"
            scaleName="C major"
            entries={[entry]}
            pagination={onePage}
            params={defaults}
            {...props}
        />,
    );

    return userEvent.setup();
}

beforeEach(() => {
    refresh.mockClear();
});

describe("ScaleHistory", () => {
    it("shows an empty state with the call to action", () => {
        setup({
            entries: [],
            pagination: { ...onePage, total: 0, totalPages: 0 },
            emptyAction: <button type="button">Log practice</button>,
        });

        expect(
            screen.getByText("No practice logged for this scale yet."),
        ).toBeInTheDocument();
        expect(
            screen.getByRole("button", { name: "Log practice" }),
        ).toBeInTheDocument();
        expect(screen.queryByRole("table")).not.toBeInTheDocument();
    });

    it("lists the entries and marks the sorted column", () => {
        setup();

        expect(screen.getByText("Tue, Oct 20, 2026")).toBeInTheDocument();
        expect(screen.getByText("10 min")).toBeInTheDocument();
        expect(screen.getByRole("columnheader", { name: "Date" })).toHaveAttribute(
            "aria-sort",
            "descending",
        );
        expect(screen.getByRole("link", { name: "Date" })).toHaveAttribute(
            "href",
            "/scales/us1?sort=date&dir=asc",
        );
        expect(screen.getByRole("link", { name: "Clean BPM" })).toHaveAttribute(
            "href",
            "/scales/us1?sort=cleanBpm&dir=desc",
        );
    });

    it("links to the previous and next pages", () => {
        setup({
            pagination: { page: 2, pageSize: 10, total: 25, totalPages: 3 },
            params: { ...defaults, page: 2 },
        });

        expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Previous" })).toHaveAttribute(
            "href",
            "/scales/us1",
        );
        expect(screen.getByRole("link", { name: "Next" })).toHaveAttribute(
            "href",
            "/scales/us1?page=3",
        );
    });

    it("edits an entry and sends only the changed fields", async () => {
        const fetchSpy = vi
            .spyOn(globalThis, "fetch")
            .mockResolvedValue(new Response(null, { status: 200 }));
        const user = setup();

        await user.click(screen.getByRole("button", { name: /^Edit entry/ }));

        const max = screen.getByLabelText("Max BPM");

        await user.clear(max);
        await user.type(max, "100");
        await user.click(screen.getByRole("button", { name: "Save" }));

        await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
        expect(fetchSpy).toHaveBeenCalledWith(
            "/api/sessions/s1/scale-entries/e1",
            expect.objectContaining({ method: "PATCH" }),
        );
        expect(JSON.parse(String(fetchSpy.mock.calls[0][1]?.body))).toEqual({
            maxBpm: 100,
        });
        await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    });

    it("blocks a max tempo below the clean tempo before calling the API", async () => {
        const fetchSpy = vi.spyOn(globalThis, "fetch");
        const user = setup();

        await user.click(screen.getByRole("button", { name: /^Edit entry/ }));

        const clean = screen.getByLabelText("Clean BPM");

        await user.clear(clean);
        await user.type(clean, "120");
        await user.click(screen.getByRole("button", { name: "Save" }));

        expect(screen.getByRole("alert")).toHaveTextContent(
            "Max BPM must be greater than or equal to clean BPM.",
        );
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("deletes an entry after confirmation", async () => {
        const fetchSpy = vi
            .spyOn(globalThis, "fetch")
            .mockResolvedValue(new Response(null, { status: 204 }));
        const user = setup();

        await user.click(screen.getByRole("button", { name: /^Delete entry/ }));

        const dialog = await screen.findByRole("dialog", {
            name: "Delete this entry?",
        });

        expect(fetchSpy).not.toHaveBeenCalled();

        await user.click(
            within(dialog).getByRole("button", { name: "Delete entry" }),
        );

        await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
        expect(fetchSpy).toHaveBeenCalledWith(
            "/api/sessions/s1/scale-entries/e1",
            expect.objectContaining({ method: "DELETE" }),
        );
        await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    });
});