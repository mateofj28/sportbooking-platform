"use client";

// Deportes que da un entrenador (solo la lista). La duración de las clases y el cupo de alumnos
// se definen en cada franja de disponibilidad (migración 072).
import { Checkbox, CheckboxGroup } from "@heroui/react";

export interface SportOption {
    id: string;
    name: string;
    /** El deporte ya no admite clases: solo se puede quitar. */
    disabled?: boolean;
}

export function SportsPicker({ options, value, onChange, label = "Deportes que enseñás" }: {
    options: SportOption[];
    value: string[];
    onChange: (v: string[]) => void;
    label?: string;
}) {
    if (options.length === 0) {
        return <p className="text-sm text-default-500">Todavía no hay deportes habilitados para clases. La administración los habilita en Deportes.</p>;
    }
    return (
        <CheckboxGroup label={label} value={value} onValueChange={onChange}
            description="Cuántas horas dura la clase y cuántos alumnos entran se definen en cada franja de Disponibilidad.">
            {options.map((o) => (
                <Checkbox key={o.id} value={o.id} isDisabled={o.disabled && !value.includes(o.id)}>
                    <span className="text-sm">{o.name}</span>
                    {o.disabled && <span className="ml-2 text-xs text-warning-600">ya no admite clases: quitalo</span>}
                </Checkbox>
            ))}
        </CheckboxGroup>
    );
}
