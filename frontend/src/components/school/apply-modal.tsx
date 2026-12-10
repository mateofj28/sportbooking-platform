"use client";

// Postular a un hijo (Req. 6.1–6.4, F10, F11, F27): se elige el hijo, la división y se responden
// las preguntas de la escuela. Se retiene el mes completo; si no lo aprueban, se devuelve todo.
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner, useDisclosure } from "@heroui/react";
import { Select, SelectItem } from "@heroui/select";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PlusIcon } from "@heroicons/react/24/outline";
import { InsufficientBalance } from "@/components/shared/insufficient-balance";
import { Credits } from "@/components/trainer/credits";
import { StudentFormModal } from "@/components/school/student-form-modal";
import { useApplyToSchool, useMyStudents, type PublicSchool } from "@/hooks/use-schools";
import { useMyBalance } from "@/hooks/use-wallet";
import { formatPoints } from "@/lib/points";
import { childrenMissingIn } from "@/lib/schools";
import { useToastStore } from "@/stores/toast-store";

export function ApplyModal({ school, divisionId, initialStudentId = null, isOpen, onClose }: {
    school: PublicSchool; divisionId: string | null; initialStudentId?: string | null; isOpen: boolean; onClose: () => void
}) {
    const router = useRouter();
    const addToast = useToastStore((x) => x.addToast);
    const { data: students, isLoading } = useMyStudents();
    const { data: balance = 0, isLoading: loadingBalance } = useMyBalance();
    const apply = useApplyToSchool();
    const childForm = useDisclosure();
    const [studentId, setStudentId] = useState<string | null>(null);
    const [division, setDivision] = useState<string | null>(divisionId);
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const [error, setError] = useState<string | null>(null);

    // Hijos que todavía no tienen una postulación o inscripción vigente en esta escuela
    const available = useMemo(() => childrenMissingIn(students, school.schoolId), [students, school.schoolId]);
    const d = school.divisions.find((x) => x.id === division) ?? null;
    const enough = !d || balance >= d.finalFee;

    useEffect(() => {
        if (isOpen) { setDivision(divisionId); setAnswers({}); setError(null); if (initialStudentId) setStudentId(initialStudentId); }
    }, [isOpen, divisionId, initialStudentId]);
    useEffect(() => { if (isOpen && !studentId && available.length === 1) setStudentId(available[0].studentId); }, [isOpen, available, studentId]);

    const onApply = () => {
        if (!studentId) { setError("Elegí a cuál de tus hijos postulás"); return; }
        if (!d) { setError("Elegí la división"); return; }
        const missing = school.questions.find((q) => q.required && !(answers[q.id] ?? "").trim());
        if (missing) { setError(`Respondé: ${missing.text}`); return; }
        setError(null);
        apply.mutate({ studentId, divisionId: d.id, answers, expected: d.finalFee }, {
            onSuccess: (r) => {
                onClose();
                addToast(r.status === "WAITLIST" ? "Quedó en lista de espera. La escuela te avisa cuando haya lugar." : "¡Postulación enviada! La escuela la va a revisar.");
                router.push("/mis-alumnos");
            },
            onError: (e) => setError(e.message),
        });
    };

    return (
        <>
            <Modal isOpen={isOpen} onClose={onClose} size="lg" scrollBehavior="inside" placement="center">
                <ModalContent>
                    <ModalHeader>Postular a {school.name}</ModalHeader>
                    <ModalBody className="gap-4">
                        {isLoading ? <Spinner size="sm" /> : (
                            <div className="flex items-end gap-2">
                                <Select label="Hijo" variant="bordered" className="flex-1" isRequired
                                    selectedKeys={studentId ? [studentId] : []} onSelectionChange={(k: any) => setStudentId(String(Array.from(k)[0] ?? "") || null)}
                                    description={available.length === 0 ? "Agregá a tu hijo para postularlo" : undefined}>
                                    {available.map((s) => <SelectItem key={s.studentId} textValue={`${s.firstName} ${s.lastName}`}>{s.firstName} {s.lastName} · {s.age} años</SelectItem>)}
                                </Select>
                                <Button variant="bordered" isIconOnly aria-label="Agregar hijo" onPress={childForm.onOpen}><PlusIcon className="h-4 w-4" /></Button>
                            </div>
                        )}
                        <Select label="División" variant="bordered" isRequired disallowEmptySelection
                            selectedKeys={division ? [division] : []} onSelectionChange={(k: any) => setDivision(String(Array.from(k)[0]))}
                            description="La escuela puede ubicarlo en otra división al aprobarlo.">
                            {school.divisions.map((x) => (
                                <SelectItem key={x.id} textValue={x.name}>
                                    {x.name} · {formatPoints(x.finalFee)}/mes · {x.spotsLeft > 0 ? `${x.spotsLeft} ${x.spotsLeft === 1 ? "lugar" : "lugares"}` : "lista de espera"}
                                </SelectItem>
                            ))}
                        </Select>
                        {school.questions.map((q) => (
                            <Input key={q.id} label={q.text} variant="bordered" isRequired={q.required} maxLength={500}
                                value={answers[q.id] ?? ""} onValueChange={(v) => setAnswers({ ...answers, [q.id]: v })} />
                        ))}
                        {d && (
                            <div className="space-y-1 rounded-xl border border-divider p-3 text-sm">
                                <div className="flex justify-between"><span className="text-default-500">Se retienen ahora</span><Credits amount={d.finalFee} className="font-semibold" /></div>
                                <div className="flex justify-between"><span className="text-default-500">Tu saldo</span><span>{loadingBalance ? "…" : formatPoints(balance)}</span></div>
                                <p className="pt-1 text-xs text-default-500">
                                    {d.spotsLeft > 0 ? "Si la escuela lo aprueba, se cobra la primera cuota con lo retenido." : "La división está llena: queda en lista de espera con los créditos retenidos."}
                                    {" "}Si no lo aprueban o retirás la postulación, te devolvemos todo. Una vez pagada, la cuota no se devuelve.
                                </p>
                            </div>
                        )}
                        {d && !loadingBalance && !enough && <InsufficientBalance needed={d.finalFee} available={balance} />}
                        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={onClose}>Cancelar</Button>
                        <Button color="primary" isLoading={apply.isPending} isDisabled={loadingBalance || !enough} onPress={onApply}>Postular</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
            <StudentFormModal isOpen={childForm.isOpen} onClose={childForm.onClose} student={null}
                onSaved={(id) => { setStudentId(id); addToast("Alumno agregado"); }} />
        </>
    );
}
