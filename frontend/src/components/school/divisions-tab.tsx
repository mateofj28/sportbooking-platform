"use client";

// Divisiones de la escuela (Req. 4): nombre, edades (informativas), lugar (complejo registrado u otro),
// cuota mensual, cupo, grupo de WhatsApp, profesores y horarios semanales.
import {
    Autocomplete, AutocompleteItem, Button, Card, CardBody, Checkbox, CheckboxGroup, Chip, Input, Modal, ModalBody,
    ModalContent, ModalFooter, ModalHeader, Switch, useDisclosure,
} from "@heroui/react";
import { Select, SelectItem } from "@heroui/select";
import { useMemo, useState } from "react";
import { ClockIcon, MapPinIcon, PencilIcon, PlusIcon, TrashIcon, UsersIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import { PointsInput } from "@/components/shared/points-input";
import { Credits } from "@/components/trainer/credits";
import {
    useDeleteDivision, useDeleteSchedule, useSaveDivision, useSaveSchedule, type SchoolDivision, type SchoolPanel,
} from "@/hooks/use-schools";
import { useVenues } from "@/hooks/use-venues";
import { formatClock } from "@/lib/datetime";
import { agesLabel, scheduleLabel, SCHOOL_LIMITS, WHATSAPP_GROUP_RE } from "@/lib/schools";
import { HALF_HOURS, WEEKDAYS } from "@/lib/trainers";
import { useToastStore } from "@/stores/toast-store";

const OTHER_PLACE = "__other__";

interface DivisionForm {
    id: string | null; name: string; ageFrom: string; ageTo: string; placeKey: string | null; location: string
    fee: number | null; capacity: string; whatsapp: string; isActive: boolean; teacherIds: string[]
}
const EMPTY: DivisionForm = { id: null, name: "", ageFrom: "", ageTo: "", placeKey: null, location: "", fee: null, capacity: "20", whatsapp: "", isActive: true, teacherIds: [] };

/** "8" -> 8, "" -> null; fuera de 0..99 -> NaN (inválido). */
function age(v: string): number | null {
    if (v.trim() === "") return null;
    const n = Number(v);
    return Number.isInteger(n) && n >= 0 && n <= SCHOOL_LIMITS.ageMax ? n : NaN;
}

export function SchoolDivisionsTab({ school, canEdit }: { school: SchoolPanel; canEdit: boolean }) {
    const addToast = useToastStore((x) => x.addToast);
    const saveDivision = useSaveDivision();
    const removeDivision = useDeleteDivision();
    const saveSchedule = useSaveSchedule();
    const removeSchedule = useDeleteSchedule();
    const { data: venueList } = useVenues();
    const venues = useMemo(() => venueList ?? [], [venueList]);

    const modal = useDisclosure();
    const [f, setF] = useState<DivisionForm>(EMPTY);
    const [error, setError] = useState<string | null>(null);
    const [deleteId, setDeleteId] = useState<string | null>(null);
    // Horario: división a la que se le agrega uno
    const [schedFor, setSchedFor] = useState<SchoolDivision | null>(null);
    const [sched, setSched] = useState({ day: "0", start: "18:00", end: "19:30" });
    const [schedError, setSchedError] = useState<string | null>(null);

    const placeOptions = useMemo(() => [
        { key: OTHER_PLACE, label: "Otro lugar (escribirlo)", detail: "" },
        ...venues.map((v) => ({ key: v.id, label: v.name, detail: [v.address, v.city].filter(Boolean).join(", ") })),
    ], [venues]);
    const teacherName = (id: string) => {
        const t = school.teachers.find((x) => x.id === id);
        return t ? `${t.firstName} ${t.lastName}` : "";
    };

    const openNew = () => { setF(EMPTY); setError(null); modal.onOpen(); };
    const openEdit = (d: SchoolDivision) => {
        setF({
            id: d.id, name: d.name, ageFrom: d.ageFrom?.toString() ?? "", ageTo: d.ageTo?.toString() ?? "",
            placeKey: d.venueId ?? OTHER_PLACE, location: d.venueId ? "" : d.location, fee: d.monthlyFee,
            capacity: String(d.capacity), whatsapp: d.whatsappGroupUrl ?? "", isActive: d.isActive, teacherIds: d.teacherIds,
        });
        setError(null);
        modal.onOpen();
    };

    const onSave = () => {
        const name = f.name.trim();
        const from = age(f.ageFrom), to = age(f.ageTo), capacity = Number(f.capacity);
        const venueId = f.placeKey && f.placeKey !== OTHER_PLACE ? f.placeKey : null;
        const problem =
            name.length < SCHOOL_LIMITS.divisionNameMin || name.length > SCHOOL_LIMITS.divisionNameMax ? `El nombre tiene que tener entre ${SCHOOL_LIMITS.divisionNameMin} y ${SCHOOL_LIMITS.divisionNameMax} caracteres`
                : Number.isNaN(from) || Number.isNaN(to) || (from != null && to != null && from > to) ? "Revisá las edades: entre 0 y 99, y \"desde\" no puede ser mayor que \"hasta\""
                    : !f.placeKey ? "Elegí dónde se entrena"
                        : !venueId && (f.location.trim().length < 1 || f.location.trim().length > SCHOOL_LIMITS.location) ? "Escribí el lugar (hasta 200 caracteres)"
                            : !f.fee || f.fee < 1 ? "Cargá la cuota mensual"
                                : !Number.isInteger(capacity) || capacity < 1 || capacity > SCHOOL_LIMITS.capacityMax ? `El cupo tiene que ser entre 1 y ${SCHOOL_LIMITS.capacityMax}`
                                    : f.whatsapp.trim() && !WHATSAPP_GROUP_RE.test(f.whatsapp.trim()) ? "El grupo de WhatsApp tiene que ser un link de invitación (https://chat.whatsapp.com/...)"
                                        : null;
        if (problem) { setError(problem); return; }
        setError(null);
        saveDivision.mutate({
            schoolId: school.schoolId, id: f.id, name, ageFrom: from, ageTo: to, venueId, location: f.location.trim(),
            monthlyFee: f.fee!, capacity, whatsapp: f.whatsapp.trim(), isActive: f.isActive, teacherIds: f.teacherIds,
        }, {
            onSuccess: () => { modal.onClose(); addToast(f.id ? "División actualizada" : "División creada: ahora cargale los horarios"); },
            onError: (e) => setError(e.message),
        });
    };

    const onAddSchedule = () => {
        if (!schedFor) return;
        if (sched.end <= sched.start) { setSchedError("La hora de fin tiene que ser posterior a la de inicio"); return; }
        setSchedError(null);
        saveSchedule.mutate({ divisionId: schedFor.id, id: null, dayOfWeek: Number(sched.day), startTime: sched.start, endTime: sched.end }, {
            onSuccess: () => { setSchedFor(null); addToast("Horario agregado"); },
            onError: (e) => setSchedError(e.message),
        });
    };
    const onRemoveSchedule = (id: string) => removeSchedule.mutate(id, {
        onSuccess: () => addToast("Horario quitado"), onError: (e) => addToast(e.message),
    });

    return (
        <div className="space-y-4 pt-2">
            {canEdit && (
                <div className="flex justify-end">
                    <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onPress={openNew}>Nueva división</Button>
                </div>
            )}
            {school.divisions.length === 0 && (
                <p className="rounded-lg bg-default-100 px-4 py-6 text-center text-sm text-default-500">
                    Todavía no hay divisiones. {canEdit && "Creá la primera (ej. \"Sub 10\" o \"2015-2016\")."}
                </p>
            )}
            <div className="grid gap-4 lg:grid-cols-2">
                {school.divisions.map((d) => (
                    <Card key={d.id} shadow="none" className={`bg-content1 ${d.isActive ? "" : "opacity-60"}`}>
                        <CardBody className="gap-3 p-5">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className="text-base font-semibold">{d.name}</p>
                                        {!d.isActive && <Chip size="sm" variant="flat">Inactiva</Chip>}
                                    </div>
                                    {agesLabel(d.ageFrom, d.ageTo) && <p className="text-xs text-default-500">{agesLabel(d.ageFrom, d.ageTo)}</p>}
                                </div>
                                <div className="shrink-0 text-right">
                                    <p><Credits amount={d.finalFee} className="text-lg font-semibold" /></p>
                                    <p className="text-xs text-default-500">por mes · la escuela recibe <Credits amount={d.monthlyFee} /></p>
                                </div>
                            </div>

                            <ul className="space-y-1 text-sm text-default-500">
                                <li className="flex items-start gap-1.5"><MapPinIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{d.location}</li>
                                <li className="flex items-center gap-1.5"><UsersIcon className="h-4 w-4 shrink-0" aria-hidden="true" />Cupo: {d.capacity} alumnos</li>
                                {d.teacherIds.length > 0 && (
                                    <li className="pl-5.5 text-xs">Profes: {d.teacherIds.map(teacherName).filter(Boolean).join(", ")}</li>
                                )}
                            </ul>
                            <div>
                                <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-default-500">
                                    <ClockIcon className="h-4 w-4" aria-hidden="true" /> Horarios
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    {d.schedules.length === 0 && <span className="text-xs text-warning">Sin horarios: cargá al menos uno</span>}
                                    {d.schedules.map((h) => (
                                        <Chip key={h.id} size="sm" variant="flat"
                                            endContent={canEdit ? (
                                                <button type="button" aria-label={`Quitar ${scheduleLabel(h)}`} onClick={() => onRemoveSchedule(h.id)}
                                                    className="ml-0.5 rounded-full p-0.5 hover:bg-default-200">
                                                    <XMarkIcon className="h-3 w-3" aria-hidden="true" />
                                                </button>
                                            ) : undefined}>
                                            {scheduleLabel(h)}
                                        </Chip>
                                    ))}
                                    {canEdit && (
                                        <Button size="sm" variant="light" color="primary" startContent={<PlusIcon className="h-3.5 w-3.5" />}
                                            onPress={() => { setSchedFor(d); setSchedError(null); }}>Horario</Button>
                                    )}
                                </div>
                            </div>
                            {canEdit && (
                                <div className="flex justify-end gap-1 border-t border-divider pt-3">
                                    <Button size="sm" variant="light" color="primary" startContent={<PencilIcon className="h-4 w-4" />} onPress={() => openEdit(d)}>Editar</Button>
                                    <Button size="sm" variant="light" color="danger" startContent={<TrashIcon className="h-4 w-4" />} onPress={() => setDeleteId(d.id)}>Eliminar</Button>
                                </div>
                            )}
                        </CardBody>
                    </Card>
                ))}
            </div>

            <Modal isOpen={modal.isOpen} onClose={modal.onClose} size="2xl" scrollBehavior="inside" placement="center">
                <ModalContent>
                    <ModalHeader>{f.id ? "Editar división" : "Nueva división"}</ModalHeader>
                    <ModalBody className="gap-4">
                        <Input label="Nombre" variant="bordered" isRequired maxLength={SCHOOL_LIMITS.divisionNameMax}
                            placeholder="Ej. Sub 10 o 2015-2016" value={f.name} onValueChange={(v) => setF({ ...f, name: v })} />
                        <div className="grid grid-cols-2 gap-3">
                            <Input type="number" label="Edad desde (opcional)" variant="bordered" min={0} max={99}
                                value={f.ageFrom} onValueChange={(v) => setF({ ...f, ageFrom: v.replace(/\D/g, "").slice(0, 2) })} />
                            <Input type="number" label="Edad hasta (opcional)" variant="bordered" min={0} max={99}
                                value={f.ageTo} onValueChange={(v) => setF({ ...f, ageTo: v.replace(/\D/g, "").slice(0, 2) })} />
                        </div>
                        <p className="-mt-2 text-xs text-default-500">Es informativo: la escuela decide en qué división va cada alumno.</p>
                        <Autocomplete label="¿Dónde se entrena?" variant="bordered" isRequired defaultItems={placeOptions}
                            selectedKey={f.placeKey} onSelectionChange={(k) => setF({ ...f, placeKey: k == null ? null : String(k) })}
                            description="Elegí un complejo registrado o “Otro lugar” para escribirlo"
                            listboxProps={{ emptyContent: "Ningún complejo coincide" }}>
                            {(o) => (
                                <AutocompleteItem key={o.key} textValue={o.label}>
                                    <div className="flex flex-col">
                                        <span className={o.key === OTHER_PLACE ? "font-medium text-primary" : ""}>{o.label}</span>
                                        {o.detail && <span className="text-xs text-default-500">{o.detail}</span>}
                                    </div>
                                </AutocompleteItem>
                            )}
                        </Autocomplete>
                        {f.placeKey === OTHER_PLACE && (
                            <Input label="Lugar" variant="bordered" isRequired maxLength={SCHOOL_LIMITS.location}
                                description="Dirección o nombre del lugar" value={f.location} onValueChange={(v) => setF({ ...f, location: v })} />
                        )}
                        <div className="grid gap-3 sm:grid-cols-2">
                            <PointsInput label="Cuota mensual" value={f.fee} max={SCHOOL_LIMITS.feeMax} isRequired
                                onChange={(v) => setF({ ...f, fee: v })} />
                            <Input type="number" label="Cupo (alumnos)" variant="bordered" isRequired min={1} max={SCHOOL_LIMITS.capacityMax}
                                value={f.capacity} onValueChange={(v) => setF({ ...f, capacity: v.replace(/\D/g, "").slice(0, 3) })} />
                        </div>
                        {f.fee != null && f.fee > 0 && (
                            <p className="-mt-2 text-xs text-default-500">
                                El padre paga <Credits amount={f.fee + Math.round(f.fee * school.commissionPercent / 100)} /> por mes
                                (cuota + {Number(school.commissionPercent)}% de comisión de SportBooking).
                            </p>
                        )}

                        <Input label="Grupo de WhatsApp de la división (opcional)" variant="bordered" placeholder="https://chat.whatsapp.com/..."
                            value={f.whatsapp} onValueChange={(v) => setF({ ...f, whatsapp: v })} />
                        {school.teachers.length > 0 && (
                            <CheckboxGroup label="Profesores" orientation="horizontal" value={f.teacherIds} onValueChange={(v) => setF({ ...f, teacherIds: v })}>
                                {school.teachers.map((t) => <Checkbox key={t.id} value={t.id}>{t.firstName} {t.lastName}</Checkbox>)}
                            </CheckboxGroup>
                        )}
                        <Switch isSelected={f.isActive} onValueChange={(v) => setF({ ...f, isActive: v })} size="sm">
                            Activa (recibe alumnos y se muestra a los clientes)
                        </Switch>
                        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={modal.onClose}>Cancelar</Button>
                        <Button color="primary" isLoading={saveDivision.isPending} onPress={onSave}>Guardar</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            <Modal isOpen={!!schedFor} onClose={() => setSchedFor(null)} placement="center">
                <ModalContent>
                    <ModalHeader>Agregar horario · {schedFor?.name}</ModalHeader>
                    <ModalBody className="gap-3">
                        <Select label="Día" variant="bordered" disallowEmptySelection selectedKeys={[sched.day]}
                            onSelectionChange={(k: any) => setSched({ ...sched, day: String(Array.from(k)[0]) })}>
                            {WEEKDAYS.map((d, i) => <SelectItem key={String(i)}>{d}</SelectItem>)}
                        </Select>
                        <div className="grid grid-cols-2 gap-3">
                            <Select label="Desde" variant="bordered" disallowEmptySelection selectedKeys={[sched.start]}
                                onSelectionChange={(k: any) => setSched({ ...sched, start: String(Array.from(k)[0]) })}>
                                {HALF_HOURS.map((h) => <SelectItem key={h} textValue={formatClock(h)}>{formatClock(h)}</SelectItem>)}
                            </Select>
                            <Select label="Hasta" variant="bordered" disallowEmptySelection selectedKeys={[sched.end]}
                                onSelectionChange={(k: any) => setSched({ ...sched, end: String(Array.from(k)[0]) })}>
                                {HALF_HOURS.map((h) => <SelectItem key={h} textValue={formatClock(h)}>{formatClock(h)}</SelectItem>)}
                            </Select>
                        </div>
                        {schedError && <p role="alert" className="text-sm text-danger">{schedError}</p>}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={() => setSchedFor(null)}>Cancelar</Button>
                        <Button color="primary" isLoading={saveSchedule.isPending} onPress={onAddSchedule}>Agregar</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            <ConfirmModal isOpen={!!deleteId} onClose={() => setDeleteId(null)}
                onConfirm={() => deleteId && removeDivision.mutate(deleteId, {
                    onSuccess: () => { setDeleteId(null); addToast("División eliminada"); },
                    onError: (e) => { setDeleteId(null); addToast(e.message); },
                })}
                title="Eliminar división" message="¿Seguro que querés eliminarla? Se borran también sus horarios."
                confirmLabel="Eliminar" isLoading={removeDivision.isPending} />
        </div>
    );
}
