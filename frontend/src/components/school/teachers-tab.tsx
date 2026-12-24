"use client";

// Lista de profesores de la escuela (Req. 3, F5): la maneja el administrador. Un profesor puede estar
// vinculado a un miembro con usuario (toma asistencia y escribe observaciones desde la Etapa 4).
import {
    Avatar, Button, Card, CardBody, Checkbox, CheckboxGroup, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
    useDisclosure,
} from "@heroui/react";
import { Select, SelectItem } from "@heroui/select";
import { useState } from "react";
import { PencilIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import { ImageUpload } from "@/components/shared/image-upload";
import { PhoneInput } from "@/components/shared/phone-input";
import { useDeleteTeacher, useSaveTeacher, type SchoolPanel, type SchoolTeacher } from "@/hooks/use-schools";
import { splitPhone } from "@/lib/phone";
import { SCHOOL_LIMITS } from "@/lib/schools";
import { useToastStore } from "@/stores/toast-store";

const NO_USER = "__none__";
interface TeacherForm { id: string | null; firstName: string; lastName: string; photoUrl: string; phone: string; member: string; divisionIds: string[] }
const EMPTY: TeacherForm = { id: null, firstName: "", lastName: "", photoUrl: "", phone: "", member: NO_USER, divisionIds: [] };

export function SchoolTeachersTab({ school, canEdit }: { school: SchoolPanel; canEdit: boolean }) {
    const addToast = useToastStore((x) => x.addToast);
    const save = useSaveTeacher();
    const remove = useDeleteTeacher();
    const modal = useDisclosure();
    const [f, setF] = useState<TeacherForm>(EMPTY);
    const [code, setCode] = useState("+54");
    const [phoneError, setPhoneError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [deleteId, setDeleteId] = useState<string | null>(null);

    const divisionName = (id: string) => school.divisions.find((d) => d.id === id)?.name ?? "";
    const memberName = (id: string | null) => {
        const m = school.members.find((x) => x.userId === id);
        return m ? `${m.firstName} ${m.lastName}` : null;
    };

    const open = (t: SchoolTeacher | null) => {
        const p = splitPhone(t?.phone);
        setCode(p.code);
        setF(t ? {
            id: t.id, firstName: t.firstName, lastName: t.lastName, photoUrl: t.photoUrl ?? "", phone: p.number,
            member: t.memberUserId ?? NO_USER, divisionIds: t.divisionIds
        } : EMPTY);
        setError(null); setPhoneError(null);
        modal.onOpen();
    };

    const onSave = () => {
        if (!f.firstName.trim() || !f.lastName.trim()) { setError("El nombre y el apellido son obligatorios"); return; }
        if (phoneError) return;
        setError(null);
        save.mutate({
            schoolId: school.schoolId, id: f.id, firstName: f.firstName.trim(), lastName: f.lastName.trim(), photoUrl: f.photoUrl,
            phone: f.phone.trim() ? `${code} ${f.phone.trim()}` : "", memberUserId: f.member === NO_USER ? null : f.member,
            divisionIds: f.divisionIds,
        }, { onSuccess: () => { modal.onClose(); addToast(f.id ? "Profesor actualizado" : "Profesor agregado"); }, onError: (e) => setError(e.message) });
    };

    return (
        <div className="space-y-4 pt-2">
            {canEdit && (
                <div className="flex justify-end">
                    <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onPress={() => open(null)}>Nuevo profesor</Button>
                </div>
            )}
            {school.teachers.length === 0 && (
                <p className="rounded-lg bg-default-100 px-4 py-6 text-center text-sm text-default-500">Todavía no hay profesores en la lista.</p>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {school.teachers.map((t) => (
                    <Card key={t.id} shadow="none" className="bg-content1">
                        <CardBody className="gap-3 p-4">
                            <div className="flex items-center gap-3">
                                <Avatar src={t.photoUrl ?? undefined} name={`${t.firstName} ${t.lastName}`} />
                                <div className="min-w-0">
                                    <p className="truncate font-semibold">{t.firstName} {t.lastName}</p>
                                    <p className="truncate text-xs text-default-500">
                                        {memberName(t.memberUserId) ? `Usuario: ${memberName(t.memberUserId)}` : "Sin usuario en la app"}
                                    </p>
                                </div>
                            </div>
                            <p className="text-xs text-default-500">
                                {t.divisionIds.length ? t.divisionIds.map(divisionName).filter(Boolean).join(", ") : "Sin divisiones asignadas"}
                                {t.phone && ` · ${t.phone}`}
                            </p>
                            {canEdit && (
                                <div className="flex justify-end gap-1 border-t border-divider pt-2">
                                    <Button size="sm" variant="light" color="primary" isIconOnly aria-label="Editar" onPress={() => open(t)}><PencilIcon className="h-4 w-4" /></Button>
                                    <Button size="sm" variant="light" color="danger" isIconOnly aria-label="Eliminar" onPress={() => setDeleteId(t.id)}><TrashIcon className="h-4 w-4" /></Button>
                                </div>
                            )}
                        </CardBody>
                    </Card>
                ))}
            </div>

            <Modal isOpen={modal.isOpen} onClose={modal.onClose} size="2xl" scrollBehavior="inside" placement="center">
                <ModalContent>
                    <ModalHeader>{f.id ? "Editar profesor" : "Nuevo profesor"}</ModalHeader>
                    <ModalBody className="gap-4">
                        <div className="grid gap-4 sm:grid-cols-[140px_1fr]">
                            <ImageUpload value={f.photoUrl} onChange={(url) => setF({ ...f, photoUrl: url })} bucket="schools"
                                ownerId={school.schoolId} label="Foto" heightClass="h-36" allowGif={false} />
                            <div className="space-y-3">
                                <Input label="Nombre" variant="bordered" isRequired maxLength={SCHOOL_LIMITS.teacherName}
                                    value={f.firstName} onValueChange={(v) => setF({ ...f, firstName: v })} />
                                <Input label="Apellido" variant="bordered" isRequired maxLength={SCHOOL_LIMITS.teacherName}
                                    value={f.lastName} onValueChange={(v) => setF({ ...f, lastName: v })} />
                            </div>
                        </div>
                        <PhoneInput label="Teléfono (no lo ven los clientes)" value={f.phone} onChange={(v) => setF({ ...f, phone: v })}
                            countryCode={code} onCountryCodeChange={setCode} error={phoneError} onError={setPhoneError} />
                        <Select label="Usuario en la app (opcional)" variant="bordered" disallowEmptySelection selectedKeys={[f.member]}
                            onSelectionChange={(k: any) => setF({ ...f, member: String(Array.from(k)[0]) })}
                            description="Para que tome asistencia y escriba observaciones. Primero sumalo en Miembros.">
                            {[{ key: NO_USER, label: "Sin usuario" }, ...school.members.map((m) => ({ key: m.userId, label: `${m.firstName} ${m.lastName}` }))]
                                .map((o) => <SelectItem key={o.key}>{o.label}</SelectItem>)}
                        </Select>
                        {school.divisions.length > 0 && (
                            <CheckboxGroup label="Divisiones" orientation="horizontal" value={f.divisionIds} onValueChange={(v) => setF({ ...f, divisionIds: v })}>
                                {school.divisions.map((d) => <Checkbox key={d.id} value={d.id}>{d.name}</Checkbox>)}
                            </CheckboxGroup>
                        )}
                        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={modal.onClose}>Cancelar</Button>
                        <Button color="primary" isLoading={save.isPending} onPress={onSave}>Guardar</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
            <ConfirmModal isOpen={!!deleteId} onClose={() => setDeleteId(null)}
                onConfirm={() => deleteId && remove.mutate(deleteId, {
                    onSuccess: () => { setDeleteId(null); addToast("Profesor eliminado"); },
                    onError: (e) => { setDeleteId(null); addToast(e.message); },
                })}
                title="Eliminar profesor" message="Se quita de la lista y de sus divisiones." confirmLabel="Eliminar" isLoading={remove.isPending} />
        </div>
    );
}
