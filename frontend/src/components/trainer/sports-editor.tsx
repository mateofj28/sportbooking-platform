"use client";

// Deportes que da un entrenador y cómo los da: duraciones (horas enteras) y cupo de alumnos.
// Lo usan "Mi perfil de entrenador" y el detalle del entrenador del admin general (migración 070).
import { Checkbox, CheckboxGroup, Input } from "@heroui/react";
import type { SportSetting } from "@/hooks/use-trainer";

export interface SportOption {
    id: string;
    name: string;
    /** El deporte ya no admite clases: solo se puede quitar. */
    disabled?: boolean;
}

/** Valor del editor: un registro por deporte elegido. El cupo se guarda como texto mientras se escribe. */
export type SportsDraft = Record<string, { durations: string[]; maxStudents: string }>;

const HOURS = ["1", "2", "3", "4", "5", "6", "7", "8"];

export function draftFromSettings(settings: { id: string; durations?: number[]; maxStudents?: number }[]): SportsDraft {
    const d: SportsDraft = {};
    for (const s of settings) {
        d[s.id] = { durations: (s.durations?.length ? s.durations : [1]).map(String), maxStudents: String(s.maxStudents ?? 1) };
    }
    return d;
}

export function settingsFromDraft(draft: SportsDraft): SportSetting[] {
    return Object.entries(draft).map(([sportId, v]) => ({
        sportId,
        durations: v.durations.map(Number).sort((a, b) => a - b),
        maxStudents: Number(v.maxStudents),
    }));
}

/** Primer problema del borrador (mismas reglas que la base), o null. */
export function draftError(draft: SportsDraft): string | null {
    const entries = Object.values(draft);
    if (entries.length === 0) return "Elegí al menos un deporte";
    if (entries.some((v) => v.durations.length === 0)) return "Elegí al menos una duración para cada deporte";
    if (entries.some((v) => !/^\d+$/.test(v.maxStudents) || Number(v.maxStudents) < 1 || Number(v.maxStudents) > 50)) {
        return "El cupo de cada deporte va de 1 a 50 alumnos";
    }
    return null;
}

export function SportsEditor({ options, value, onChange, label = "Deportes que enseñás" }: {
    options: SportOption[];
    value: SportsDraft;
    onChange: (v: SportsDraft) => void;
    label?: string;
}) {
    const toggle = (id: string, on: boolean) => {
        const next = { ...value };
        if (on) next[id] = { durations: ["1"], maxStudents: "1" };
        else delete next[id];
        onChange(next);
    };
    const set = (id: string, patch: Partial<SportsDraft[string]>) => onChange({ ...value, [id]: { ...value[id], ...patch } });

    if (options.length === 0) {
        return <p className="text-sm text-default-500">Todavía no hay deportes habilitados para clases. La administración los habilita en Deportes.</p>;
    }

    return (
        <div className="space-y-3" role="group" aria-label={label}>
            <p className="text-sm font-medium">{label}</p>
            {options.map((o) => {
                const v = value[o.id];
                const cupo = Number(v?.maxStudents);
                return (
                    <div key={o.id} className="rounded-xl border border-divider p-3">
                        <Checkbox isSelected={!!v} onValueChange={(on) => toggle(o.id, on)} isDisabled={o.disabled && !v}>
                            <span className="text-sm font-medium">{o.name}</span>
                            {o.disabled && <span className="ml-2 text-xs text-warning-600">ya no admite clases: quitalo</span>}
                        </Checkbox>
                        {v && !o.disabled && (
                            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr,200px]">
                                <CheckboxGroup label="Duración de las clases" orientation="horizontal" size="sm"
                                    value={v.durations} onValueChange={(d) => set(o.id, { durations: d })}
                                    isInvalid={v.durations.length === 0} errorMessage="Elegí al menos una"
                                    description="El alumno elige entre estas al reservar">
                                    {HOURS.map((h) => <Checkbox key={h} value={h}>{h} h</Checkbox>)}
                                </CheckboxGroup>
                                <Input type="number" label="Alumnos por clase" size="sm" variant="bordered" min={1} max={50}
                                    value={v.maxStudents} onValueChange={(t) => set(o.id, { maxStudents: t.replace(/\D/g, "").slice(0, 2) })}
                                    isInvalid={!!v.maxStudents && (cupo < 1 || cupo > 50)} errorMessage="Entre 1 y 50"
                                    description={cupo > 1 ? `Grupal: hasta ${cupo} alumnos por clase` : "1 = clase individual"} />
                            </div>
                        )}
                    </div>
                );
            })}
            <p className="text-xs text-default-500">Las clases ya reservadas no cambian: conservan la duración y el cupo con los que se reservaron.</p>
        </div>
    );
}
