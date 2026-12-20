"use client";
import { toAppError } from '@/lib/error-messages'

import {
  Button, Chip, Spinner, Card, CardBody, CardHeader, Divider, Textarea,
  Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, useDisclosure, DatePicker,
} from "@heroui/react";
import { Select, SelectItem } from "@heroui/select";
import { formatDateTimeAr } from "@/lib/datetime";
import { today, getLocalTimeZone, CalendarDate } from "@internationalized/date";

// El DatePicker de HeroUI requiere instancias de CalendarDate
type CalDate = CalendarDate;
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { camelize, Tables } from "@/lib/supabase-helpers";
import { NoSymbolIcon, PencilIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useState } from "react";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import { useToastStore } from "@/stores/toast-store";
import { useAuthStore } from "@/stores/auth-store";
import { VenueFacilityPicker } from "@/components/shared/venue-facility-picker";

interface BlockedSlot {
  id: string;
  facilityId: string;
  startDatetime: string;
  endDatetime: string;
  reason?: string;
}

// Opciones de hora cada 30 min en formato 12h (AM/PM)
const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const hours = Math.floor(i / 2);
  const minutes = i % 2 === 0 ? "00" : "30";
  const value = `${hours.toString().padStart(2, "0")}:${minutes}`;
  const h12 = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
  const ampm = hours < 12 ? "am" : "pm";
  return { value, label: `${h12}:${minutes} ${ampm}` };
});

/** Convierte una fecha del calendario a string YYYY-MM-DD */
function calendarDateToISO(d: CalDate | null): string {
  if (!d) return "";
  const mm = String(d.month).padStart(2, "0");
  const dd = String(d.day).padStart(2, "0");
  return `${d.year}-${mm}-${dd}`;
}

/** "HH:MM" -> minutos */
function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Construye los datetimes de un bloqueo. Si la hora de fin es menor o igual a la
 * de inicio, se interpreta que cruza medianoche y el fin cae al día siguiente.
 */
function buildBlockRange(dateISO: string, startTime: string, endTime: string) {
  const start = new Date(`${dateISO}T${startTime}:00`);
  const end = new Date(`${dateISO}T${endTime}:00`);
  if (toMinutes(endTime) <= toMinutes(startTime)) {
    end.setDate(end.getDate() + 1); // cruza medianoche
  }
  return { startDatetime: start.toISOString(), endDatetime: end.toISOString() };
}

export default function AdminBlockedSlotsPage() {
  const queryClient = useQueryClient();
  const addToast = useToastStore((s) => s.addToast);
  const { user } = useAuthStore();
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const { isOpen, onOpen, onClose } = useDisclosure();
  const { isOpen: isEditOpen, onOpen: onEditOpen, onClose: onEditClose } = useDisclosure();
  const [selectedFacility, setSelectedFacility] = useState<string>("");
  const [dateValue, setDateValue] = useState<CalDate | null>(null);
  const [form, setForm] = useState({ startTime: "08:00", endTime: "22:00", reason: "" });
  // Estado del formulario de edición
  const [editId, setEditId] = useState<string>("");
  const [editDate, setEditDate] = useState<CalDate | null>(null);
  const [editForm, setEditForm] = useState({ startTime: "08:00", endTime: "22:00", reason: "" });

  const { data: blockedSlots, isLoading } = useQuery({
    queryKey: ["blocked-slots", selectedFacility],
    queryFn: async (): Promise<BlockedSlot[]> => {
      const { data, error } = await supabase
        .from("blocked_slots")
        .select("id, facility_id, start_datetime, end_datetime, reason")
        .eq("facility_id", selectedFacility)
        .order("start_datetime", { ascending: true });
      if (error) throw toAppError(error);
      return (data ?? []).map((r) => camelize(r as Tables<'blocked_slots'>) as unknown as BlockedSlot);
    },
    enabled: !!selectedFacility,
  });

  const createMutation = useMutation({
    mutationFn: async (payload: { startDatetime: string; endDatetime: string; reason?: string }) => {
      const { error } = await supabase
        .from("blocked_slots")
        .insert({
          facility_id: selectedFacility,
          start_datetime: payload.startDatetime,
          end_datetime: payload.endDatetime,
          reason: payload.reason || null,
          created_by: user?.id ?? '',
        });
      if (error) throw toAppError(error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["blocked-slots", selectedFacility] });
      onClose();
      addToast("Bloqueo creado correctamente");
    },
    onError: (error: any) => {
      addToast(error?.message || "No se pudo crear el bloqueo");
    },
  });

  // Crea el bloqueo validando el límite de 2 AM para rangos que cruzan medianoche
  const handleCreateBlock = () => {
    const crosses = toMinutes(form.endTime) <= toMinutes(form.startTime);
    if (crosses && toMinutes(form.endTime) > 2 * 60) {
      addToast("Los bloqueos que cruzan medianoche solo pueden terminar hasta las 2:00 AM");
      return;
    }
    createMutation.mutate({
      ...buildBlockRange(calendarDateToISO(dateValue), form.startTime, form.endTime),
      reason: form.reason || undefined,
    });
  };

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from("blocked_slots").delete().eq("id", id).select("id");
      if (error) throw toAppError(error);
      // La base no avisa cuando no deja borrar por permisos: simplemente no borra nada
      if (!data || data.length === 0) throw new Error("No se pudo eliminar: no tenés permiso sobre este registro.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["blocked-slots", selectedFacility] });
      addToast("Item eliminado correctamente");
    },
  });

  const editMutation = useMutation({
    mutationFn: async ({ id, startDatetime, endDatetime, reason }: { id: string; startDatetime: string; endDatetime: string; reason?: string }) => {
      const { error } = await supabase
        .from("blocked_slots")
        .update({
          start_datetime: startDatetime,
          end_datetime: endDatetime,
          reason: reason || null,
        })
        .eq("id", id);
      if (error) throw toAppError(error);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["blocked-slots", selectedFacility] });
      onEditClose();
      addToast("Bloqueo actualizado correctamente");
    },
    onError: (error: any) => {
      addToast(error?.message || "No se pudo actualizar el bloqueo");
    },
  });

  // Abre el modal de edición precargando los datos del bloqueo
  const handleEditOpen = (slot: BlockedSlot) => {
    const start = new Date(slot.startDatetime);
    const end = new Date(slot.endDatetime);
    const pad = (n: number) => String(n).padStart(2, "0");
    setEditId(slot.id);
    setEditDate(new CalendarDate(start.getFullYear(), start.getMonth() + 1, start.getDate()));
    setEditForm({
      startTime: `${pad(start.getHours())}:${pad(start.getMinutes())}`,
      endTime: `${pad(end.getHours())}:${pad(end.getMinutes())}`,
      reason: slot.reason || "",
    });
    onEditOpen();
  };

  const handleEditBlock = () => {
    const crosses = toMinutes(editForm.endTime) <= toMinutes(editForm.startTime);
    if (crosses && toMinutes(editForm.endTime) > 2 * 60) {
      addToast("Los bloqueos que cruzan medianoche solo pueden terminar hasta las 2:00 AM");
      return;
    }
    editMutation.mutate({
      id: editId,
      ...buildBlockRange(calendarDateToISO(editDate), editForm.startTime, editForm.endTime),
      reason: editForm.reason || undefined,
    });
  };

  const formatDT = (dt: string) => formatDateTimeAr(dt);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Bloqueo de Horarios</h1>
        <p className="text-sm text-default-500 mt-1">Bloquea horarios por mantenimiento, eventos u otras razones</p>
      </div>

      <VenueFacilityPicker
        selectedFacilityId={selectedFacility}
        onFacilityChange={setSelectedFacility}
        className="max-w-2xl"
      />

      {selectedFacility && (
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div className="flex items-center gap-2">
              <NoSymbolIcon className="h-4 w-4 text-danger" />
              <h2 className="text-lg font-semibold">Bloqueos activos</h2>
            </div>
            <Button size="sm" color="danger" variant="flat" startContent={<PlusIcon className="h-3 w-3" />} onPress={() => { setDateValue(today(getLocalTimeZone())); setForm({ startTime: "08:00", endTime: "22:00", reason: "" }); onOpen(); }}>
              Bloquear horario
            </Button>
          </CardHeader>
          <Divider />
          <CardBody>
            {isLoading ? (
              <Spinner />
            ) : blockedSlots && blockedSlots.length > 0 ? (
              <div className="space-y-2">
                {blockedSlots.map((slot) => (
                  <div key={slot.id} className="flex items-center justify-between rounded-lg bg-danger-50 px-4 py-3">
                    <div>
                      <p className="text-sm font-medium">{formatDT(slot.startDatetime)} → {formatDT(slot.endDatetime)}</p>
                      {slot.reason && <p className="text-xs text-default-500 mt-0.5">{slot.reason}</p>}
                    </div>
                    <div className="flex gap-1">
                      <Button size="sm" color="primary" variant="light" isIconOnly onPress={() => handleEditOpen(slot)}>
                        <PencilIcon className="h-4 w-4" />
                      </Button>
                      <Button size="sm" color="danger" variant="light" isIconOnly onPress={() => setDeleteId(slot.id)}>
                        <TrashIcon className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-default-500 text-center py-4">No hay bloqueos activos</p>
            )}
          </CardBody>
        </Card>
      )}

      <Modal isOpen={isOpen} onClose={onClose}>
        <ModalContent>
          <ModalHeader>Bloquear Horario</ModalHeader>
          <ModalBody className="gap-4">
            <DatePicker
              label="Fecha"
              variant="bordered"
              value={dateValue as any}
              onChange={(v: any) => setDateValue(v)}
              minValue={today(getLocalTimeZone()) as any}
              showMonthAndYearPickers
            />
            <div className="grid grid-cols-2 gap-4">
              <Select
                label="Desde"
                variant="bordered"
                selectedKeys={form.startTime ? [form.startTime] : []}
                onSelectionChange={(keys: any) => setForm({ ...form, startTime: Array.from(keys)[0] as string || "08:00" })}
              >
                {TIME_OPTIONS.map((t) => (
                  <SelectItem key={t.value}>{t.label}</SelectItem>
                ))}
              </Select>
              <Select
                label="Hasta"
                variant="bordered"
                selectedKeys={form.endTime ? [form.endTime] : []}
                onSelectionChange={(keys: any) => setForm({ ...form, endTime: Array.from(keys)[0] as string || "22:00" })}
              >
                {TIME_OPTIONS.map((t) => (
                  <SelectItem key={t.value}>{t.label}</SelectItem>
                ))}
              </Select>
            </div>
            <Textarea label="Motivo (opcional)" variant="bordered" value={form.reason} onValueChange={(v) => setForm({ ...form, reason: v })} placeholder="Ej: Mantenimiento de cancha" />
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={onClose}>Cancelar</Button>
            <Button
              color="danger"
              isDisabled={!dateValue}
              onPress={handleCreateBlock}
              isLoading={createMutation.isPending}
            >
              Bloquear
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Edit Modal */}
      <Modal isOpen={isEditOpen} onClose={onEditClose}>
        <ModalContent>
          <ModalHeader>Editar Bloqueo</ModalHeader>
          <ModalBody className="gap-4">
            <DatePicker
              label="Fecha"
              variant="bordered"
              value={editDate as any}
              onChange={(v: any) => setEditDate(v)}
              showMonthAndYearPickers
            />
            <div className="grid grid-cols-2 gap-4">
              <Select
                label="Desde"
                variant="bordered"
                selectedKeys={editForm.startTime ? [editForm.startTime] : []}
                onSelectionChange={(keys: any) => setEditForm({ ...editForm, startTime: Array.from(keys)[0] as string || "08:00" })}
              >
                {TIME_OPTIONS.map((t) => (
                  <SelectItem key={t.value}>{t.label}</SelectItem>
                ))}
              </Select>
              <Select
                label="Hasta"
                variant="bordered"
                selectedKeys={editForm.endTime ? [editForm.endTime] : []}
                onSelectionChange={(keys: any) => setEditForm({ ...editForm, endTime: Array.from(keys)[0] as string || "22:00" })}
              >
                {TIME_OPTIONS.map((t) => (
                  <SelectItem key={t.value}>{t.label}</SelectItem>
                ))}
              </Select>
            </div>
            <Textarea label="Motivo (opcional)" variant="bordered" value={editForm.reason} onValueChange={(v) => setEditForm({ ...editForm, reason: v })} placeholder="Ej: Mantenimiento de cancha" />
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={onEditClose}>Cancelar</Button>
            <Button
              color="primary"
              isDisabled={!editDate}
              onPress={handleEditBlock}
              isLoading={editMutation.isPending}
            >
              Guardar
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <ConfirmModal
        isOpen={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={() => { deleteMutation.mutate(deleteId!); setDeleteId(null); }}
        title="Eliminar"
        message="¿Estás seguro? Esta acción no se puede deshacer."
        confirmLabel="Eliminar"
      />
    </div>
  );
}
