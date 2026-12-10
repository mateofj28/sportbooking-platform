"use client";

// Miembros de la escuela (F3, F4, F30): administradores y profesores con usuario. Se invitan por DNI;
// si la persona no tiene cuenta, hace falta su email. Tiene que aceptar la invitación.
import {
    Button, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Radio, RadioGroup,
    TableBody, TableCell, TableColumn, TableHeader, TableRow, useDisclosure,
} from "@heroui/react";
import { useState } from "react";
import { UserPlusIcon } from "@heroicons/react/24/outline";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import { DataTable } from "@/components/shared/data-table";
import {
    useCancelInvitation, useInviteMember, useSetMember, type SchoolMember, type SchoolMemberKind, type SchoolPanel,
} from "@/hooks/use-schools";
import { formatDateShortAr } from "@/lib/datetime";
import { MEMBER_KIND_LABEL } from "@/lib/schools";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";

export function SchoolMembersTab({ school, canEdit }: { school: SchoolPanel; canEdit: boolean }) {
    const addToast = useToastStore((x) => x.addToast);
    const me = useAuthStore((x) => x.user?.id);
    const invite = useInviteMember();
    const cancel = useCancelInvitation();
    const setMember = useSetMember();
    const modal = useDisclosure();
    const [f, setF] = useState({ dni: "", email: "", kind: "TEACHER" as SchoolMemberKind });
    const [error, setError] = useState<string | null>(null);
    const [toRemove, setToRemove] = useState<SchoolMember | null>(null);

    const onInvite = () => {
        if (!/^[0-9]{6,15}$/.test(f.dni)) { setError("Revisá el DNI (solo números, entre 6 y 15)"); return; }
        if (f.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) { setError("Revisá el email"); return; }
        setError(null);
        invite.mutate({ schoolId: school.schoolId, dni: f.dni, email: f.email.trim(), kind: f.kind }, {
            onSuccess: () => { modal.onClose(); addToast("Invitación enviada: la persona tiene que aceptarla"); },
            onError: (e) => setError(e.message),
        });
    };
    const onKind = (m: SchoolMember, kind: SchoolMemberKind) => setMember.mutate({ schoolId: school.schoolId, userId: m.userId, kind }, {
        onSuccess: () => addToast(`${m.firstName} ahora es ${MEMBER_KIND_LABEL[kind].toLowerCase()}`), onError: (e) => addToast(e.message),
    });

    return (
        <div className="space-y-6 pt-2">
            {canEdit && (
                <div className="flex justify-end">
                    <Button color="primary" startContent={<UserPlusIcon className="h-4 w-4" />}
                        onPress={() => { setF({ dni: "", email: "", kind: "TEACHER" }); setError(null); modal.onOpen(); }}>
                        Invitar
                    </Button>
                </div>
            )}
            <DataTable aria-label="Miembros de la escuela">
                <TableHeader>
                    <TableColumn>PERSONA</TableColumn>
                    <TableColumn>TIPO</TableColumn>
                    <TableColumn>DESDE</TableColumn>
                    <TableColumn align="end">ACCIONES</TableColumn>
                </TableHeader>
                <TableBody emptyContent="Todavía no hay miembros">
                    {school.members.map((m) => (
                        <TableRow key={m.userId}>
                            <TableCell>
                                <p className="font-medium">{m.firstName} {m.lastName}{m.userId === me && <span className="text-default-400"> (vos)</span>}</p>
                                {m.email && <p className="text-xs text-default-500">{m.email}</p>}
                            </TableCell>
                            <TableCell><Chip size="sm" variant="flat" color={m.kind === "ADMIN" ? "primary" : "default"}>{MEMBER_KIND_LABEL[m.kind]}</Chip></TableCell>
                            <TableCell className="text-default-500">{formatDateShortAr(m.createdAt)}</TableCell>
                            <TableCell className="text-right">
                                {canEdit && (
                                    <div className="flex justify-end gap-1">
                                        <Button size="sm" variant="light" color="primary" isDisabled={setMember.isPending}
                                            onPress={() => onKind(m, m.kind === "ADMIN" ? "TEACHER" : "ADMIN")}>
                                            {m.kind === "ADMIN" ? "Pasar a profesor" : "Hacer administrador"}
                                        </Button>
                                        <Button size="sm" variant="light" color="danger" onPress={() => setToRemove(m)}>Quitar</Button>
                                    </div>
                                )}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </DataTable>

            {school.invitations.length > 0 && (
                <section className="space-y-2" aria-labelledby="invitaciones">
                    <h3 id="invitaciones" className="text-sm font-semibold">Invitaciones pendientes</h3>
                    <ul className="divide-y divide-divider rounded-xl border border-divider">
                        {school.invitations.map((i) => (
                            <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                                <div>
                                    <p className="font-medium">{i.name || `DNI ${i.dni}`} · {MEMBER_KIND_LABEL[i.kind]}</p>
                                    <p className="text-xs text-default-500">
                                        {i.hasAccount ? "Tiene cuenta: la ve en Escuelas donde trabajo" : `Sin cuenta: le mandamos un email a ${i.email}`} · {formatDateShortAr(i.createdAt)}
                                    </p>
                                </div>
                                {canEdit && (
                                    <Button size="sm" variant="light" color="danger" isLoading={cancel.isPending}
                                        onPress={() => cancel.mutate(i.id, { onSuccess: () => addToast("Invitación cancelada"), onError: (e) => addToast(e.message) })}>
                                        Cancelar
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            <Modal isOpen={modal.isOpen} onClose={modal.onClose} placement="center">
                <ModalContent>
                    <ModalHeader>Invitar a la escuela</ModalHeader>
                    <ModalBody className="gap-4">
                        <RadioGroup label="¿Qué va a ser?" orientation="horizontal" value={f.kind} onValueChange={(v) => setF({ ...f, kind: v as SchoolMemberKind })}>
                            <Radio value="TEACHER" description="Asistencia y observaciones">Profesor</Radio>
                            <Radio value="ADMIN" description="Maneja toda la escuela">Administrador</Radio>
                        </RadioGroup>
                        <Input label="DNI" variant="bordered" isRequired inputMode="numeric" value={f.dni}
                            onValueChange={(v) => setF({ ...f, dni: v.replace(/\D/g, "").slice(0, 15) })} />
                        <Input type="email" label="Email (si todavía no tiene cuenta)" variant="bordered" value={f.email}
                            onValueChange={(v) => setF({ ...f, email: v })}
                            description="Si el DNI ya tiene cuenta, le avisamos a su email registrado." />
                        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={modal.onClose}>Cancelar</Button>
                        <Button color="primary" isLoading={invite.isPending} onPress={onInvite}>Invitar</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
            <ConfirmModal isOpen={!!toRemove} onClose={() => setToRemove(null)}
                onConfirm={() => toRemove && setMember.mutate({ schoolId: school.schoolId, userId: toRemove.userId, kind: null }, {
                    onSuccess: () => { setToRemove(null); addToast("Miembro quitado"); },
                    onError: (e) => { setToRemove(null); addToast(e.message); },
                })}
                title="Quitar de la escuela" message={`${toRemove?.firstName ?? ""} deja de ver la escuela por dentro.`}
                confirmLabel="Quitar" isLoading={setMember.isPending} />
        </div>
    );
}
