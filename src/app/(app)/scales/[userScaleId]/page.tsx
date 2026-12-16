import type { Metadata } from "next";
import { Suspense } from "react";

import { ScaleDetailContent } from "@/features/scales/scale-detail-content";

export const metadata: Metadata = { title: "Scale detail" };

type ScaleDetailPageProps = {
    params: Promise<{ userScaleId: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default function ScaleDetailPage({
                                            params,
                                            searchParams,
                                        }: ScaleDetailPageProps) {
    return (
        <Suspense fallback={<DetailSkeleton />}>
    <ScaleDetailContent params={params} searchParams={searchParams} />
    </Suspense>
);
}

function DetailSkeleton() {
    return (
        <div aria-busy="true" className="space-y-6">
    <div className="bg-muted h-12 max-w-xl animate-pulse rounded-xl" />
    <div className="bg-muted h-40 animate-pulse rounded-xl" />
    <div className="bg-muted h-80 animate-pulse rounded-xl" />
        </div>
);
}