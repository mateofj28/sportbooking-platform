"use client";

// Alta / edición de un hijo del adulto responsable (F6, F31): nombre, fecha de nacimiento, DNI y
// contacto de emergencia. El DNI de un alumno existe una sola vez en la app (lo valida la base).
import { Button, DatePicker, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader } from "@heroui/react";
import { parseDate, type CalendarDate } from "@internationalized/date";
import { useEffect, useMemo, useState } from "react";
import { MAX_STUDENT_AGE } from "@/lib/schools";
import { PhoneInput } from "@/components/shared/phone-input";
import { useSaveStudent, type MyStudent } from "@/hooks/use-schools";
import { arTodayStr } from "@/lib/clock";
import { splitPhone } from "@/lib/phone";

export function StudentFormModal({ isOpen, onClose, student, onSaved }: {
    isOpen: boolean; onClose: () => void; student: MyStudent | null; onSaved?: (id: string) => void
}) {
    const save = useSaveStudent();
    const [f, setF] = useState({ firstName: "", lastName: "", birthDate: "", dni: "", emergencyName: "", phone: "" });
    const [code, setCode] = useState("+54");
    const [phoneError, setPhoneError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const today = arTodayStr();
    const maxDate = useMemo(() => parseDate(today), [today]);
    // Un alumno tiene entre 0 y 18 años (migración 093): el más grande cumple 19 mañana
    const minDate = useMemo(() => parseDate(today).subtract({ years: MAX_STUDENT_AGE + 1 }).add({ days: 1 }), [today]);
    const tooOld = !!f.birthDate && f.birthDate < minDate.toString();

    useEffect(() => {
        if (!isOpen) return;
        const p = splitPhone(student?.emergencyPhone);
        setCode(p.code);
        setF(student
            ? { firstName: student.firstName, lastName: student.lastName, birthDate: student.birthDate, dni: student.dni, emergencyName: student.emergencyName, phone: p.number }
            : { firstName: "", lastName: "", birthDate: "", dni: "", emergencyName: "", phone: "" });
        setError(null); setPhoneError(null);
    }, [isOpen, student]);

    const onSave = () => {
        const problem = !f.firstName.trim() || !f.lastName.trim() ? "El nombre y el apellido son obligatorios"
            : !f.birthDate ? "Elegí la fecha de nacimiento"
                : tooOld || f.birthDate > today ? `El alumno tiene que tener ${MAX_STUDENT_AGE} años o menos: revisá la fecha de nacimiento`
                : !/^[0-9]{6,15}$/.test(f.dni) ? "Revisá el DNI (solo números, entre 6 y 15)"
                    : !f.emergencyName.trim() ? "Cargá el nombre del contacto de emergencia"
                        : !f.phone.trim() ? "Cargá el teléfono del contacto de emergencia"
                            : phoneError;
        if (problem) { setError(problem); return; }
        setError(null);
        save.mutate({
            id: student?.studentId ?? null, firstName: f.firstName.trim(), lastName: f.lastName.trim(), birthDate: f.birthDate,
            dni: f.dni, emergencyName: f.emergencyName.trim(), emergencyPhone: `${code} ${f.phone.trim()}`,
        }, { onSuccess: (id) => { onClose(); onSaved?.(id as string); }, onError: (e) => setError(e.message) });
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} size="lg" scrollBehavior="inside" placement="center">
            <ModalContent>
                <ModalHeader>{student ? "Editar alumno" : "Agregar a mi hijo/a"}</ModalHeader>
                <ModalBody className="gap-4">
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Input label="Nombre" variant="bordered" isRequired maxLength={60} value={f.firstName} onValueChange={(v) => setF({ ...f, firstName: v })} />
                        <Input label="Apellido" variant="bordered" isRequired maxLength={60} value={f.lastName} onValueChange={(v) => setF({ ...f, lastName: v })} />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                        <DatePicker label="Fecha de nacimiento" variant="bordered" isRequired showMonthAndYearPickers
                            // Cast: HeroUI trae su copia de @internationalized/date (mismo runtime)
                            minValue={minDate as any} maxValue={maxDate as any}
                            value={f.birthDate ? parseDate(f.birthDate) as any : null}
                            isInvalid={tooOld} errorMessage={tooOld ? `Tiene que tener ${MAX_STUDENT_AGE} años o menos` : undefined}
                            description={tooOld ? undefined : `De 0 a ${MAX_STUDENT_AGE} años`}
                            onChange={(v) => setF({ ...f, birthDate: (v as CalendarDate | null)?.toString() ?? "" })} />
                        <Input label="DNI" variant="bordered" isRequired inputMode="numeric" value={f.dni}
                            onValueChange={(v) => setF({ ...f, dni: v.replace(/\D/g, "").slice(0, 15) })} />
                    </div>
                    <p className="-mb-1 text-sm font-medium">Contacto de emergencia</p>
                    <Input label="Nombre" variant="bordered" isRequired maxLength={120} value={f.emergencyName}
                        onValueChange={(v) => setF({ ...f, emergencyName: v })} />
                    <PhoneInput label="Teléfono" isRequired value={f.phone} onChange={(v) => setF({ ...f, phone: v })}
                        countryCode={code} onCountryCodeChange={setCode} error={phoneError} onError={setPhoneError} />
                    <p className="text-xs text-default-500">Estos datos solo los ve la escuela a la que se postula.</p>
                    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                </ModalBody>
                <ModalFooter>
                    <Button variant="light" onPress={onClose}>Cancelar</Button>
                    <Button color="primary" isLoading={save.isPending} onPress={onSave}>Guardar</Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}
