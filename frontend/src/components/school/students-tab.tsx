"use client";

// Alumnos de la escuela (Req. 8, F19, F20): por división, con el contacto del adulto responsable.
// Cambiar de división (con lugar; la cuota nueva rige desde el mes siguiente) y dar de baja (sin devolución).
import {
    Button, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner, Tab, Tabs,
    TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/react";
import { Select, SelectItem } from "@heroui/select";
import { useState } from "react";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import { DataTable } from "@/components/shared/data-table";
import { TrackingModal } from "@/components/school/tracking-modal";
import { useDropEnrollment, useMoveStudent, useSchoolStudents, type SchoolPanel, type SchoolStudentRow } from "@/hooks/use-schools";
import { formatDateShortAr } from "@/lib/datetime";
import { useToastStore } from "@/stores/toast-store";

const ALL = "ALL";

export function SchoolStudentsTab({ school, canEdit, canTrack = false }: { school: SchoolPanel; canEdit: boolean; canTrack?: boolean }) {
    const [tracking, setTracking] = useState<SchoolStudentRow | null>(null);
    const addToast = useToastStore((x) => x.addToast);
    const [status, setStatus] = useState<"ACTIVE" | "DROPPED">("ACTIVE");
    const [division, setDivision] = useState<string>(ALL);
    const [search, setSearch] = useState("");
    const { data: rows, isLoading } = useSchoolStudents(school.schoolId, division === ALL ? null : division, status, search.trim());
    const move = useMoveStudent();
    const drop = useDropEnrollment();
    const [moving, setMoving] = useState<SchoolStudentRow | null>(null);
    const [target, setTarget] = useState("");
    const [moveError, setMoveError] = useState<string | null>(null);
    const [dropping, setDropping] = useState<SchoolStudentRow | null>(null);

    const onMove = () => {
        if (!moving || !target) return;
        move.mutate({ enrollmentId: moving.enrollmentId, divisionId: target }, {
            onSuccess: () => { setMoving(null); addToast("Alumno cambiado de división: la cuota nueva rige desde el mes que viene"); },
            onError: (e) => setMoveError(e.message),
        });
    };

    return (
        <div className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center gap-3">
                <Tabs aria-label="Estado" size="sm" selectedKey={status} onSelectionChange={(k) => setStatus(k as "ACTIVE" | "DROPPED")}>
                    <Tab key="ACTIVE" title="Activos" />
                    <Tab key="DROPPED" title="Dados de baja" />
                </Tabs>
                <Select aria-label="División" size="sm" variant="bordered" className="max-w-[220px]" disallowEmptySelection
                    selectedKeys={[division]} onSelectionChange={(k: any) => setDivision(String(Array.from(k)[0]))}>
                    {[{ id: ALL, name: "Todas las divisiones" }, ...school.divisions].map((d) => <SelectItem key={d.id}>{d.name}</SelectItem>)}
                </Select>
                <Input aria-label="Buscar alumno" placeholder="Nombre o DNI" size="sm" variant="bordered" className="max-w-xs"
                    startContent={<MagnifyingGlassIcon className="h-4 w-4 text-default-400" />} value={search} isClearable
                    onValueChange={setSearch} onClear={() => setSearch("")} />
            </div>
            <DataTable aria-label="Alumnos de la escuela">
                <TableHeader>
                    <TableColumn>ALUMNO</TableColumn>
                    <TableColumn>DIVISIÓN</TableColumn>
                    <TableColumn>RESPONSABLE</TableColumn>
                    <TableColumn>EMERGENCIA</TableColumn>
                    <TableColumn>{status === "ACTIVE" ? "DESDE" : "BAJA"}</TableColumn>
                    <TableColumn>CUOTA</TableColumn>
                    <TableColumn align="end">ACCIONES</TableColumn>
                </TableHeader>
                <TableBody isLoading={isLoading} loadingContent={<Spinner />} emptyContent={isLoading ? " " : "Sin alumnos"}>
                    {(rows ?? []).map((r) => (
                        <TableRow key={r.enrollmentId}>
                            <TableCell>
                                <p className="font-medium">{r.student.firstName} {r.student.lastName}</p>
                                <p className="text-xs text-default-500">{r.student.age} años · DNI {r.student.dni}</p>
                            </TableCell>
                            <TableCell>{r.divisionName ?? "—"}</TableCell>
                            <TableCell>
                                <p>{r.guardian.name}</p>
                                <p className="text-xs text-default-500">{[r.guardian.phone, r.guardian.email].filter(Boolean).join(" · ")}</p>
                            </TableCell>
                            <TableCell className="text-sm">{r.student.emergencyName}<p className="text-xs text-default-500">{r.student.emergencyPhone}</p></TableCell>
                            <TableCell className="text-default-500">{formatDateShortAr((status === "ACTIVE" ? r.since : r.endedAt) ?? "")}</TableCell>
                            <TableCell>
                                <Chip size="sm" variant="flat" color={r.upToDate ? "success" : "danger"}>{r.upToDate ? "Al día" : `No está al día (${r.overdueFees})`}</Chip>
                            </TableCell>
                            <TableCell className="text-right">
                                <div className="flex justify-end gap-1">
                                    {canTrack && <Button size="sm" variant="light" color="primary" onPress={() => setTracking(r)}>Seguimiento</Button>}
                                    {canEdit && status === "ACTIVE" && (
                                        <>
                                        <Button size="sm" variant="light" color="primary"
                                            onPress={() => { setMoving(r); setTarget(r.divisionId ?? ""); setMoveError(null); }}>Cambiar división</Button>
                                        <Button size="sm" variant="light" color="danger" onPress={() => setDropping(r)}>Dar de baja</Button>
                                        </>
                                    )}
                                </div>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </DataTable>

            <TrackingModal enrollmentId={tracking?.enrollmentId ?? null} canAdmin={canEdit}
                studentName={tracking ? `${tracking.student.firstName} ${tracking.student.lastName}` : ""} onClose={() => setTracking(null)} />
            <Modal isOpen={!!moving} onClose={() => setMoving(null)} placement="center">
                <ModalContent>
                    <ModalHeader>Cambiar de división · {moving?.student.firstName}</ModalHeader>
                    <ModalBody className="gap-3">
                        <Select label="División nueva" variant="bordered" disallowEmptySelection selectedKeys={target ? [target] : []}
                            onSelectionChange={(k: any) => setTarget(String(Array.from(k)[0]))}>
                            {school.divisions.filter((d) => d.isActive).map((d) => <SelectItem key={d.id}>{d.name}</SelectItem>)}
                        </Select>
                        <p className="text-sm text-default-500">El mes ya pagado no cambia. Desde el mes que viene paga la cuota de la división nueva.</p>
                        {moveError && <p role="alert" className="text-sm text-danger">{moveError}</p>}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={() => setMoving(null)}>Cancelar</Button>
                        <Button color="primary" isLoading={move.isPending} isDisabled={!target || target === moving?.divisionId} onPress={onMove}>Cambiar</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
            <ConfirmModal isOpen={!!dropping} onClose={() => setDropping(null)}
                onConfirm={() => dropping && drop.mutate(dropping.enrollmentId, {
                    onSuccess: () => { setDropping(null); addToast("Alumno dado de baja"); },
                    onError: (e) => { setDropping(null); addToast(e.message); },
                })}
                title="Dar de baja" message={`${dropping?.student.firstName ?? ""} deja de estar inscripto. La cuota ya pagada no se devuelve.`}
                confirmLabel="Dar de baja" isLoading={drop.isPending} />
        </div>
    );
}
