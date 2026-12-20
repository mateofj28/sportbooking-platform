"use client";
import { toAppError } from '@/lib/error-messages'

import {
    Button, Chip, Spinner, Table, TableHeader, TableColumn, TableBody, TableRow, TableCell,
    Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Input, RadioGroup, Radio, useDisclosure,
    Switch, Divider,
} from "@heroui/react";
import { DataTable } from "@/components/shared/data-table";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { camelize } from "@/lib/supabase-helpers";
import { useSportCategories, useSports } from "@/hooks/use-sports";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import { useToastStore } from "@/stores/toast-store";
import { PencilIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useState } from "react";
import type { Sport } from "@/types";

export default function AdminSportsPage() {
    const queryClient = useQueryClient();
    const addToast = useToastStore((s) => s.addToast);
    const { isOpen, onOpen, onClose } = useDisclosure();
    const { isOpen: isEditOpen, onOpen: onEditOpen, onClose: onEditClose } = useDisclosure();
    const [form, setForm] = useState({ name: "", description: "", maxPlayers: "", billingType: "PER_SESSION" });
    const [editForm, setEditForm] = useState({ id: "", name: "", description: "", maxPlayers: "", billingType: "PER_SESSION" });
    // Clases con entrenadores (spec entrenadores, Req. 1)
    // Solo se decide si el deporte admite clases: la duración y el cupo los define cada entrenador en sus franjas
    const [classForm, setClassForm] = useState({ enabled: false });
    // Categorías del deporte (migración 102), en orden: ej. Pádel 8ª a 1ª. Se guardan junto con el deporte.
    const { data: allCategories } = useSportCategories();
    const [catNames, setCatNames] = useState<string[]>([]);
    const [catError, setCatError] = useState<string | null>(null);
    const [deleteId, setDeleteId] = useState<string | null>(null);

    const { data: sports, isLoading } = useSports(false);

    const createMutation = useMutation({
        mutationFn: async (data: any) => {
            const { error } = await supabase.from("sports").insert({
                name: data.name,
                description: data.description || null,
                max_players: data.maxPlayers ?? null,
                billing_type: data.billingType,
            });
            if (error) throw toAppError(error);
        },
        onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["sports"] }); onClose(); setForm({ name: "", description: "", maxPlayers: "", billingType: "PER_SESSION" }); addToast("Deporte creado correctamente"); },
    });

    const deleteMutation = useMutation({
        mutationFn: async (id: string) => {
            const { data, error } = await supabase.from("sports").delete().eq("id", id).select("id");
            if (error?.code === "23503") {
                throw new Error("No se puede eliminar el deporte: hay instalaciones, entrenadores o clases que lo usan.");
            }
            if (error) throw toAppError(error);
            if (!data || data.length === 0) throw new Error("No se pudo eliminar el deporte. Solo el administrador general puede hacerlo.");
        },
        onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["sports"] }); addToast("Deporte eliminado"); },
        onError: (error: Error) => addToast(error.message),
    });

    const editMutation = useMutation({
        mutationFn: async ({ id, ...data }: any) => {
            const { error } = await supabase.from("sports").update({
                name: data.name,
                description: data.description || null,
                max_players: data.maxPlayers ?? null,
                billing_type: data.billingType,
                classes_enabled: data.classesEnabled,
            }).eq("id", id);
            if (error) throw toAppError(error);
            // Categorías: la lista completa reemplaza a la anterior (las que usa una franja se desactivan, no se borran)
            const { error: catErr } = await (supabase.rpc as any)("admin_set_sport_categories", { p_sport: id, p_names: data.categories });
            if (catErr) throw toAppError(catErr);
            void queryClient.invalidateQueries({ queryKey: ["sports", "categories"] });
        },
        onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["sports"] }); onEditClose(); addToast("Deporte actualizado"); },
        onError: (e: Error) => addToast(e.message, "error"),
    });

    const handleEdit = (sport: Sport) => {
        // Sin las categorías cargadas el editor saldría vacío y al guardar se borrarían las del deporte
        if (!allCategories) { addToast("Estamos cargando las categorías: probá de nuevo en un momento"); return; }
        setEditForm({ id: sport.id, name: sport.name, description: sport.description || "", maxPlayers: sport.maxPlayers != null ? String(sport.maxPlayers) : "", billingType: sport.billingType || "PER_SESSION" });
        setClassForm({ enabled: !!sport.classesEnabled });
        setCatNames((allCategories ?? []).filter((c) => c.sportId === sport.id).map((c) => c.name));
        setCatError(null);
        onEditOpen();
    };

    const buildPayload = (f: { name: string; description: string; maxPlayers: string; billingType: string }) => ({
        name: f.name,
        description: f.description || undefined,
        maxPlayers: f.maxPlayers ? parseInt(f.maxPlayers) : undefined,
        billingType: f.billingType,
    });

    if (isLoading) return <div className="flex items-center justify-center py-12"><Spinner size="lg" /></div>;

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold">Deportes</h1>
                    <p className="text-sm text-default-500 mt-1">Catálogo de deportes disponibles</p>
                </div>
                <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onPress={onOpen}>Nuevo Deporte</Button>
            </div>

            <DataTable aria-label="Deportes">
                <TableHeader>
                    <TableColumn>NOMBRE</TableColumn>
                    <TableColumn>DESCRIPCIÓN</TableColumn>
                    <TableColumn>JUGADORES</TableColumn>
                    <TableColumn>MODALIDAD</TableColumn>
                    <TableColumn>CLASES</TableColumn>
                    <TableColumn>ESTADO</TableColumn>
                    <TableColumn>ACCIONES</TableColumn>
                </TableHeader>
                <TableBody emptyContent="No hay deportes">
                    {(sports || []).map((sport) => (
                        <TableRow key={sport.id}>
                            <TableCell className="font-medium">{sport.name}</TableCell>
                            <TableCell className="text-default-500">{sport.description || "-"}</TableCell>
                            <TableCell className="text-default-500">{sport.maxPlayers != null ? sport.maxPlayers : "-"}</TableCell>
                            <TableCell>
                                <Chip color={sport.billingType === "MONTHLY" ? "secondary" : "primary"} size="sm" variant="flat">
                                    {sport.billingType === "MONTHLY" ? "Mensualidad" : "Por turno"}
                                </Chip>
                            </TableCell>
                            <TableCell>
                                {sport.classesEnabled ? (
                                    <span className="text-sm text-default-600">
                                        Sí{(() => { const n = (allCategories ?? []).filter((c) => c.sportId === sport.id).length; return n > 0 ? ` · ${n} ${n === 1 ? "categoría" : "categorías"}` : ""; })()}
                                    </span>
                                ) : (
                                    <span className="text-sm text-default-400">No</span>
                                )}
                            </TableCell>
                            <TableCell><Chip color={sport.isActive ? "success" : "danger"} size="sm" variant="flat">{sport.isActive ? "Activo" : "Inactivo"}</Chip></TableCell>
                            <TableCell>
                                <div className="flex gap-1">
                                    <Button size="sm" color="primary" variant="light" isIconOnly onPress={() => handleEdit(sport)}><PencilIcon className="h-4 w-4" /></Button>
                                    <Button size="sm" color="danger" variant="light" isIconOnly onPress={() => setDeleteId(sport.id)}><TrashIcon className="h-4 w-4" /></Button>
                                </div>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </DataTable>

            {/* Create Modal */}
            <Modal isOpen={isOpen} onClose={onClose}>
                <ModalContent>
                    <ModalHeader>Nuevo Deporte</ModalHeader>
                    <ModalBody className="gap-4">
                        <Input label="Nombre" placeholder="Ej: Fútbol" variant="bordered" value={form.name} onValueChange={(v) => setForm({ ...form, name: v })} />
                        <Input label="Descripción" placeholder="Descripción breve (opcional)" variant="bordered" value={form.description} onValueChange={(v) => setForm({ ...form, description: v })} />
                        <Input label="Cantidad de jugadores" type="number" min="1" placeholder="Ej: 22" variant="bordered" value={form.maxPlayers} onValueChange={(v) => setForm({ ...form, maxPlayers: v })} />
                        <RadioGroup
                            label="Modalidad de cobro"
                            value={form.billingType}
                            onValueChange={(v) => setForm({ ...form, billingType: v })}
                            description={form.billingType === "MONTHLY" ? "Los jugadores abonan una mensualidad, no un turno individual." : "Los jugadores reservan y abonan por turno."}
                        >
                            <Radio value="PER_SESSION">Por turno</Radio>
                            <Radio value="MONTHLY">Mensualidad</Radio>
                        </RadioGroup>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={onClose}>Cancelar</Button>
                        <Button color="primary" onPress={() => createMutation.mutate(buildPayload(form))} isLoading={createMutation.isPending} isDisabled={!form.name}>Crear</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Edit Modal */}
            <Modal isOpen={isEditOpen} onClose={onEditClose}>
                <ModalContent>
                    <ModalHeader>Editar Deporte</ModalHeader>
                    <ModalBody className="gap-4">
                        <Input label="Nombre" variant="bordered" value={editForm.name} onValueChange={(v) => setEditForm({ ...editForm, name: v })} />
                        <Input label="Descripción" variant="bordered" value={editForm.description} onValueChange={(v) => setEditForm({ ...editForm, description: v })} />
                        <Input label="Cantidad de jugadores" type="number" min="1" placeholder="Ej: 22" variant="bordered" value={editForm.maxPlayers} onValueChange={(v) => setEditForm({ ...editForm, maxPlayers: v })} />
                        <RadioGroup
                            label="Modalidad de cobro"
                            value={editForm.billingType}
                            onValueChange={(v) => setEditForm({ ...editForm, billingType: v })}
                            description={editForm.billingType === "MONTHLY" ? "Los jugadores abonan una mensualidad, no un turno individual." : "Los jugadores reservan y abonan por turno."}
                        >
                            <Radio value="PER_SESSION">Por turno</Radio>
                            <Radio value="MONTHLY">Mensualidad</Radio>
                        </RadioGroup>

                        <Divider />
                        <div className="space-y-3" role="group" aria-label="Clases con entrenadores">
                            <Switch isSelected={classForm.enabled} onValueChange={(v) => setClassForm({ ...classForm, enabled: v })}>
                                Admite clases con entrenadores
                            </Switch>
                            <p className="text-xs text-default-500">
                                Si lo activás, los entrenadores pueden dar clases de este deporte. Cuántas horas dura cada clase y cuántos alumnos
                                entran lo define cada entrenador en las franjas de su panel.
                            </p>
                        </div>

                        <Divider />
                        <div className="space-y-2" role="group" aria-label="Categorías del deporte">
                            <p className="text-sm font-medium">Categorías</p>
                            <p className="text-xs text-default-500">
                                Niveles del deporte, del más bajo al más alto (ej. Pádel: 8ª, 7ª … 1ª). El entrenador elige una o varias en cada franja
                                de este deporte. Si no tiene, dejalo vacío.
                            </p>
                            {catNames.length === 0 && <p className="text-xs text-default-400">Sin categorías.</p>}
                            {catNames.map((n, i) => (
                                <div key={i} className="flex items-center gap-2">
                                    <Input size="sm" variant="bordered" aria-label={`Categoría ${i + 1}`} placeholder={`Categoría ${i + 1}`}
                                        maxLength={40} value={n} onValueChange={(v) => { setCatNames(catNames.map((x, j) => (j === i ? v : x))); setCatError(null); }} />
                                    <Button size="sm" isIconOnly variant="light" color="danger" aria-label={`Quitar ${n || "categoría"}`}
                                        onPress={() => setCatNames(catNames.filter((_, j) => j !== i))}>
                                        <TrashIcon className="h-4 w-4" />
                                    </Button>
                                </div>
                            ))}
                            <Button size="sm" variant="flat" startContent={<PlusIcon className="h-4 w-4" />} isDisabled={catNames.length >= 20}
                                onPress={() => setCatNames([...catNames, ""])}>
                                Agregar categoría
                            </Button>
                            {catError && <p role="alert" className="text-xs text-danger">{catError}</p>}
                        </div>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={onEditClose}>Cancelar</Button>
                        <Button
                            color="primary"
                            onPress={() => {
                                // Categorías: sin vacías ni repetidas (lo mismo valida la base)
                                const names = catNames.map((n) => n.trim()).filter(Boolean);
                                if (new Set(names.map((n) => n.toLowerCase())).size !== names.length) { setCatError("Hay categorías repetidas"); return; }
                                editMutation.mutate({
                                    id: editForm.id,
                                    ...buildPayload(editForm),
                                    classesEnabled: classForm.enabled,
                                    categories: names,
                                });
                            }}
                            isLoading={editMutation.isPending}
                        >
                            Guardar
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Confirm Delete */}
            <ConfirmModal
                isOpen={!!deleteId}
                onClose={() => setDeleteId(null)}
                onConfirm={() => { deleteMutation.mutate(deleteId!); setDeleteId(null); }}
                title="Eliminar deporte"
                message="¿Estás seguro? Esta acción no se puede deshacer."
                confirmLabel="Eliminar"
            />
        </div>
    );
}
