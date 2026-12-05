"use client";

// Preguntas propias de la escuela (Req. 5.3, F6): el padre las responde al postular a su hijo
// (Etapa 2). Hasta 10. Solo las respuestas las ve la escuela.
import { Button, Checkbox, Input } from "@heroui/react";
import { useEffect, useState } from "react";
import { PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useSaveQuestions, type SchoolPanel } from "@/hooks/use-schools";
import { SCHOOL_LIMITS } from "@/lib/schools";
import { useToastStore } from "@/stores/toast-store";

export function SchoolQuestionsTab({ school, canEdit }: { school: SchoolPanel; canEdit: boolean }) {
    const addToast = useToastStore((x) => x.addToast);
    const save = useSaveQuestions();
    const [items, setItems] = useState<{ text: string; required: boolean }[]>([]);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => { setItems(school.questions.map((q) => ({ text: q.text, required: q.required }))); }, [school.questions]);

    const set = (i: number, patch: Partial<{ text: string; required: boolean }>) =>
        setItems((list) => list.map((q, j) => (j === i ? { ...q, ...patch } : q)));

    const onSave = () => {
        const clean = items.map((q) => ({ ...q, text: q.text.trim() }));
        if (clean.some((q) => q.text.length < 1 || q.text.length > SCHOOL_LIMITS.question)) {
            setError(`Cada pregunta tiene que tener entre 1 y ${SCHOOL_LIMITS.question} caracteres`); return;
        }
        setError(null);
        save.mutate({ schoolId: school.schoolId, questions: clean }, {
            onSuccess: () => addToast("Preguntas guardadas"), onError: (e) => setError(e.message),
        });
    };

    return (
        <div className="max-w-2xl space-y-4 pt-2">
            <p className="text-sm text-default-500">
                Además del nombre, la fecha de nacimiento, el DNI y el contacto de emergencia, podés pedir otros datos
                (ej. &quot;Obra social&quot; o &quot;¿Tiene alguna alergia?&quot;). Hasta {SCHOOL_LIMITS.questions} preguntas.
            </p>
            {items.length === 0 && <p className="text-sm text-default-400">Sin preguntas propias.</p>}
            <ul className="space-y-3">
                {items.map((q, i) => (
                    <li key={i} className="flex items-start gap-2">
                        <Input aria-label={`Pregunta ${i + 1}`} variant="bordered" size="sm" isReadOnly={!canEdit}
                            maxLength={SCHOOL_LIMITS.question} value={q.text} onValueChange={(v) => set(i, { text: v })} />
                        <Checkbox size="sm" className="mt-2 shrink-0" isReadOnly={!canEdit} isSelected={q.required}
                            onValueChange={(v) => set(i, { required: v })}>Obligatoria</Checkbox>
                        {canEdit && (
                            <Button isIconOnly size="sm" variant="light" color="danger" aria-label="Quitar pregunta" className="mt-1"
                                onPress={() => setItems((list) => list.filter((_, j) => j !== i))}>
                                <TrashIcon className="h-4 w-4" />
                            </Button>
                        )}
                    </li>
                ))}
            </ul>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            {canEdit && (
                <div className="flex flex-wrap gap-2">
                    <Button variant="bordered" startContent={<PlusIcon className="h-4 w-4" />} isDisabled={items.length >= SCHOOL_LIMITS.questions}
                        onPress={() => setItems((list) => [...list, { text: "", required: false }])}>Agregar pregunta</Button>
                    <Button color="primary" isLoading={save.isPending} onPress={onSave}>Guardar preguntas</Button>
                </div>
            )}
        </div>
    );
}
