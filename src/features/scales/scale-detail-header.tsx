import type { ReactNode } from "react";

import {
    Card,
    CardAction,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { modeLabel, type ScaleModeValue } from "@/features/scales/catalog";
import {
    HANDS_MODES,
    type HandsModeValue,
} from "@/features/scales/configuration";

type ScaleDetailHeaderProps = {
    tonic: string;
    mode: ScaleModeValue;
    octaves: number;
    handsMode: HandsModeValue;
    targetBpm: number;
    bestClean: number | null;
    bestMax: number | null;
    /** Call to action shown in the card header, for example the "Log practice" button. */
    action?: ReactNode;
};

const bpm = (value: number | null) => (value === null ? "—" : `${value} BPM`);

function Fact({ label, value }: Readonly<{ label: string; value: string }>) {
    return (
        <div>
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd className="font-medium">{value}</dd>
        </div>
    );
}

function Best({
                  label,
                  value,
                  hint,
              }: Readonly<{ label: string; value: number | null; hint: string }>) {
    return (
        <Card size="sm">
            <CardContent className="space-y-1">
                <p className="text-muted-foreground text-sm">{label}</p>
                <p className="text-2xl font-semibold tracking-tight">{bpm(value)}</p>
                <p className="text-muted-foreground text-xs">{hint}</p>
            </CardContent>
        </Card>
    );
}

export function ScaleDetailHeader({
                                      tonic,
                                      mode,
                                      octaves,
                                      handsMode,
                                      targetBpm,
                                      bestClean,
                                      bestMax,
                                      action,
                                  }: Readonly<ScaleDetailHeaderProps>) {
    const hands = HANDS_MODES.find((item) => item.value === handsMode)?.label;

    return (
        <div className="space-y-4">
            <Card>
                <CardHeader>
                    <CardTitle>Setup</CardTitle>
                    {action ? <CardAction>{action}</CardAction> : null}
                </CardHeader>
                <CardContent>
                    <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-5">
                        <Fact label="Key" value={tonic} />
                        <Fact label="Mode" value={modeLabel(mode)} />
                        <Fact
                            label="Octaves"
                            value={`${octaves} ${octaves === 1 ? "octave" : "octaves"}`}
                        />
                        <Fact label="Hands" value={hands ?? handsMode} />
                        <Fact label="Target tempo" value={bpm(targetBpm)} />
                    </dl>
                </CardContent>
            </Card>
            <section
                aria-label="Personal bests"
                className="grid max-w-xl grid-cols-2 gap-3"
            >
                <Best
                    label="Best clean tempo"
                    value={bestClean}
                    hint="Fastest tempo played cleanly."
                />
                <Best
                    label="Best max tempo"
                    value={bestMax}
                    hint="Fastest tempo reached, even if sloppy."
                />
            </section>
        </div>
    );
}