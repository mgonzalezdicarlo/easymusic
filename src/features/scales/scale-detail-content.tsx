import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/layout/page-header";
import { buttonVariants } from "@/components/ui/button";
import { LogPracticeButton } from "@/features/practice/log-practice-button";
import { scaleName } from "@/features/scales/catalog";
import { parseHistoryParams } from "@/features/scales/history";
import { ScaleDetailHeader } from "@/features/scales/scale-detail-header";
import { ScaleHistory } from "@/features/scales/scale-history";
import { requirePageUser } from "@/server/auth/require-page-user";
import { getScaleDetail } from "@/server/scales/detail";

type ScaleDetailContentProps = {
    params: Promise<{ userScaleId: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function ScaleDetailContent({
                                             params,
                                             searchParams,
                                         }: Readonly<ScaleDetailContentProps>) {
    const [{ userScaleId }, query] = await Promise.all([params, searchParams]);
    const user = await requirePageUser();
    const history = parseHistoryParams(query);
    const detail = await getScaleDetail(user.id, userScaleId, history);

    if (!detail) notFound();

    const name = scaleName(detail.scale);

    return (
        <>
            <div className="mb-3">
                <Link
                    href="/scales"
                    className={buttonVariants({ variant: "ghost", size: "sm" })}
                >
                    <ArrowLeft aria-hidden="true" />
                    All scales
                </Link>
            </div>
            <PageHeader
                title={name}
                description={
                    detail.status === "ARCHIVED"
                        ? "Archived setup. Its history is kept; restore it from the Scales page."
                        : "Configuration, personal bests and full practice history."
                }
            />
            <div className="space-y-6">
                <ScaleDetailHeader
                    tonic={detail.scale.tonic}
                    mode={detail.scale.mode}
                    octaves={detail.octaves}
                    handsMode={detail.handsMode}
                    targetBpm={detail.targetBpm}
                    bestClean={detail.bests.clean}
                    bestMax={detail.bests.max}
                    action={<LogPracticeButton />}
                />
                <ScaleHistory
                    path={`/scales/${detail.id}`}
                    scaleName={name}
                    entries={detail.entries}
                    pagination={detail.pagination}
                    params={{ ...history, page: detail.pagination.page }}
                    emptyAction={<LogPracticeButton />}
                />
            </div>
        </>
    );
}