"use client";
import { toAppError } from '@/lib/error-messages'

import {
    Button,
    Chip,
    Spinner,
    Table,
    TableHeader,
    TableColumn,
    TableBody,
    TableRow,
    TableCell,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Input,
    Textarea,
    useDisclosure,
} from "@heroui/react";
import { DataTable } from "@/components/shared/data-table";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useFacilities } from "@/hooks/use-facilities";
import { useSports } from "@/hooks/use-sports";
import { useAllVenues } from "@/hooks/use-venues";
import { BuildingOffice2Icon, MagnifyingGlassIcon, PencilIcon, PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { useState, useMemo } from "react";
import { Select, SelectItem } from "@heroui/select";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import { ImageUpload } from "@/components/shared/image-upload";
import { useToastStore } from "@/stores/toast-store";
import { useAuthStore } from "@/stores/auth-store";
import { durationOptionsForSport } from "@/components/shared/availability-picker";
import type { Sport, Venue, Facility } from "@/types";

// Servicios/amenidades que puede ofrecer un complejo
const AMENITIES = [
    "Vestuarios", "Duchas", "Baños", "WiFi", "Estacionamiento", "Parrilla",
    "Buffet", "Iluminación nocturna", "Alquiler de pecheras", "Cafetería",
    "Tribunas", "Aire acondicionado", "Kiosco", "Seguridad", "Accesible",
];

const SURFACE_TYPES = [
    "Césped sintético",
    "Césped natural",
    "Arcilla",
    "Cemento",
    "Madera",
    "Caucho",
    "Vidrio/Cristal",
    "Parquet",
    "Tartán",
];



// Superficie sugerida por deporte (debe coincidir con SURFACE_TYPES)
const SURFACE_BY_SPORT: Record<string, string> = {
    futbol: "Césped natural",
    tenis: "Arcilla",
    padel: "Césped sintético",
    basquetbol: "Cemento",
    voleibol: "Madera",
    yoga: "Parquet",
};

/** Normaliza el nombre del deporte a una clave (sin acentos, minúsculas) */
function sportKey(name?: string): string {
    return (name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export default function AdminFacilitiesPage() {
    const queryClient = useQueryClient();
    const addToast = useToastStore((s) => s.addToast);
    const { user } = useAuthStore();
    const isVenueAdmin = user?.role === "VENUE_ADMIN";
    const [deleteId, setDeleteId] = useState<string | null>(null);
    // Admin ve todas las instalaciones (activas e inactivas).
    // El admin de sede pasa su venueId como salvaguarda (además del scope del backend).
    const { data: facilities, isLoading } = useFacilities({
        includeInactive: true,
        ...(isVenueAdmin && user?.venueId ? { venueId: user.venueId } : {}),
    });
    const { data: sports } = useSports(false); // incluir inactivos para el select de filtro
    const { data: venues } = useAllVenues();

    // Nombre de la sede del admin de sede (para el título)
    const myVenueName = useMemo(
        () => venues?.find((v) => v.id === user?.venueId)?.name || "",
        [venues, user?.venueId],
    );

    // Filters
    const [searchName, setSearchName] = useState("");
    const [filterSport, setFilterSport] = useState("");
    const [filterVenue, setFilterVenue] = useState("");
    const [filterSurface, setFilterSurface] = useState("");

    const filteredFacilities = useMemo(() => {
        if (!facilities) return [];
        return facilities.filter((f) => {
            // El admin de sede solo ve las instalaciones de su propia sede
            if (isVenueAdmin && user?.venueId && f.venue?.id !== user.venueId) return false;
            if (searchName && !f.name.toLowerCase().includes(searchName.toLowerCase())) return false;
            if (filterSport && f.sport?.id !== filterSport) return false;
            if (filterVenue && f.venue?.id !== filterVenue) return false;
            if (filterSurface && f.surfaceType?.toLowerCase() !== filterSurface.toLowerCase()) return false;
            return true;
        });
    }, [facilities, isVenueAdmin, user?.venueId, searchName, filterSport, filterVenue, filterSurface]);

    const { isOpen, onOpen, onClose } = useDisclosure();
    const { isOpen: isEditOpen, onOpen: onEditOpen, onClose: onEditClose } = useDisclosure();
    // Modal para editar la información del complejo (nombre, dirección, foto, servicios)
    const { isOpen: isVenueOpen, onOpen: onVenueOpen, onClose: onVenueClose } = useDisclosure();
    const [venueForm, setVenueForm] = useState({
        id: "", name: "", address: "", description: "", amenities: [] as string[], imageUrl: "",
    });
    const myVenue = useMemo(
        () => venues?.find((v) => v.id === user?.venueId),
        [venues, user?.venueId],
    );
    const [form, setForm] = useState({
        name: "",
        description: "",
        venueId: "",
        sportId: "",
        surfaceType: "",
        isIndoor: false,
        minBookingDuration: "60",
        maxBookingDuration: "120",
        imageUrl: "",
    });
    const [editForm, setEditForm] = useState({
        id: "",
        name: "",
        description: "",
        surfaceType: "",
        isIndoor: false,
        sportName: "",
        minBookingDuration: "60",
        maxBookingDuration: "120",
        imageUrl: "",
    });

    const createMutation = useMutation({
        mutationFn: async (data: any) => {
            const { error } = await supabase.from("facilities").insert({
                venue_id: data.venueId,
                sport_id: data.sportId,
                name: data.name,
                description: data.description || null,
                image_url: data.imageUrl || null,
                surface_type: data.surfaceType || null,
                is_indoor: data.isIndoor ?? false,
                capacity: data.capacity ?? null,
                min_booking_duration: data.minBookingDuration,
                max_booking_duration: data.maxBookingDuration,
            });
            if (error) throw toAppError(error);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["facilities"] });
            onClose();
            addToast("Item creado correctamente");
        },
        onError: (error: any) => {
            addToast(error?.message || "No se pudo crear la instalación");
        },
    });

    const deleteMutation = useMutation({
        mutationFn: async (id: string) => {
            const { data, error } = await supabase.from("facilities").delete().eq("id", id).select("id");
            // Las reservas son registros de dinero: una instalación con reservas no se borra (se desactiva)
            if (error?.code === "23503") {
                throw new Error("Esta instalación tiene reservas registradas y no se puede eliminar. Desactivala (tocá el estado \"Activa\") para que deje de poder reservarse.");
            }
            if (error) throw toAppError(error);
            // La base no avisa cuando no te deja borrar por permisos: simplemente no borra nada
            if (!data || data.length === 0) {
                throw new Error("No se pudo eliminar. Solo el administrador general puede eliminar instalaciones; podés desactivarla.");
            }
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["facilities"] });
            addToast("Instalación eliminada");
        },
        onError: (error: Error) => addToast(error.message),
    });

    const toggleActiveMutation = useMutation({
        mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
            const { error } = await supabase.from("facilities").update({ is_active: isActive }).eq("id", id);
            if (error) throw toAppError(error);
        },
        onSuccess: (_data, variables) => {
            // Invalidate to refresh the list
            queryClient.invalidateQueries({ queryKey: ["facilities"] });
            addToast(variables.isActive ? "Instalación activada" : "Instalación desactivada");
        },
        onError: (error: any) => {
            const msg = error?.message || "No se pudo cambiar el estado";
            addToast(Array.isArray(msg) ? msg[0] : msg);
        },
    });

    const editMutation = useMutation({
        mutationFn: async ({ id, ...data }: { id: string; name: string; description: string; surfaceType: string; isIndoor: boolean; minBookingDuration: number; maxBookingDuration: number; imageUrl?: string }) => {
            const { error } = await supabase.from("facilities").update({
                name: data.name,
                description: data.description || null,
                surface_type: data.surfaceType || null,
                is_indoor: data.isIndoor,
                min_booking_duration: data.minBookingDuration,
                max_booking_duration: data.maxBookingDuration,
                image_url: data.imageUrl || null,
            }).eq("id", id);
            if (error) throw toAppError(error);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["facilities"] });
            onEditClose();
            addToast("Item actualizado correctamente");
        },
    });

    const venueMutation = useMutation({
        mutationFn: async ({ id, ...data }: typeof venueForm) => {
            const { error } = await supabase.from("venues").update({
                name: data.name,
                address: data.address,
                description: data.description || null,
                amenities: data.amenities,
                image_url: data.imageUrl || null,
            }).eq("id", id);
            if (error) throw toAppError(error);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ["venues"] });
            onVenueClose();
            addToast("Complejo actualizado correctamente");
        },
        onError: (error: any) => {
            const msg = error?.message || "No se pudo actualizar el complejo";
            addToast(Array.isArray(msg) ? msg[0] : msg);
        },
    });

    const handleEditVenue = () => {
        if (!myVenue) return;
        setVenueForm({
            id: myVenue.id,
            name: myVenue.name,
            address: myVenue.address,
            description: myVenue.description || "",
            amenities: myVenue.amenities || [],
            imageUrl: myVenue.imageUrl || "",
        });
        onVenueOpen();
    };

    const toggleVenueAmenity = (a: string) =>
        setVenueForm((f) => ({
            ...f,
            amenities: f.amenities.includes(a) ? f.amenities.filter((x) => x !== a) : [...f.amenities, a],
        }));

    const handleEdit = (facility: any) => {
        setEditForm({
            id: facility.id,
            name: facility.name,
            description: facility.description || "",
            surfaceType: facility.surfaceType || "",
            isIndoor: !!facility.isIndoor,
            sportName: facility.sport?.name || "",
            minBookingDuration: String(facility.minBookingDuration),
            maxBookingDuration: String(facility.maxBookingDuration),
            imageUrl: facility.imageUrl || "",
        });
        onEditOpen();
    };

    const handleEditSubmit = () => {
        editMutation.mutate({
            id: editForm.id,
            name: editForm.name,
            description: editForm.description,
            surfaceType: editForm.surfaceType,
            isIndoor: editForm.isIndoor,
            minBookingDuration: parseInt(editForm.minBookingDuration),
            maxBookingDuration: parseInt(editForm.maxBookingDuration),
            imageUrl: editForm.imageUrl || undefined,
        });
    };

    const handleCreate = () => {
        const defaultSport = sports?.[0];
        const key = defaultSport ? sportKey(defaultSport.name) : "";
        const opts = durationOptionsForSport(defaultSport?.name, 60, 120);
        setForm({
            name: "",
            description: "",
            // El admin de sede solo puede crear instalaciones en su propia sede
            venueId: isVenueAdmin && user?.venueId ? user.venueId : (venues?.[0]?.id || ""),
            sportId: defaultSport?.id || "",
            surfaceType: SURFACE_BY_SPORT[key] || "",
            isIndoor: false,
            minBookingDuration: String(opts[0]),
            maxBookingDuration: String(opts[opts.length - 1]),
            imageUrl: "",
        });
        onOpen();
    };

    const handleSubmit = () => {
        // La capacidad se deriva de la cantidad de jugadores del deporte seleccionado
        const selectedSport = sports?.find((s) => s.id === form.sportId);
        const capacity = selectedSport?.maxPlayers ?? undefined;
        createMutation.mutate({
            ...form,
            capacity,
            minBookingDuration: parseInt(form.minBookingDuration),
            maxBookingDuration: parseInt(form.maxBookingDuration),
        });
    };

    // Get unique surface types from existing facilities for the filter
    const availableSurfaces = useMemo(() => {
        if (!facilities) return [];
        const surfaces = new Set(facilities.map((f) => f.surfaceType).filter(Boolean));
        return Array.from(surfaces) as string[];
    }, [facilities]);

    if (isLoading) {
        return (
            <div className="flex items-center justify-center py-12">
                <Spinner size="lg" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold">
                        {isVenueAdmin && myVenueName
                            ? `Instalaciones de ${myVenueName}`
                            : "Instalaciones"}
                    </h1>
                    <p className="text-sm text-default-500 mt-1">Gestiona las canchas y campos</p>
                </div>
                <div className="flex gap-2">
                    {isVenueAdmin && myVenue && (
                        <Button variant="bordered" startContent={<BuildingOffice2Icon className="h-4 w-4" />} onPress={handleEditVenue}>
                            Editar complejo
                        </Button>
                    )}
                    <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onPress={handleCreate}>
                        Nueva Instalación
                    </Button>
                </div>
            </div>

            {/* Filters */}
            <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${isVenueAdmin ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
                <Input
                    placeholder="Buscar por nombre..."
                    variant="bordered"
                    size="sm"
                    value={searchName}
                    onValueChange={setSearchName}
                    startContent={<MagnifyingGlassIcon className="h-4 w-4 text-default-400" />}
                    isClearable
                    onClear={() => setSearchName("")}
                />
                <Select
                    placeholder="Filtrar por deporte"
                    variant="bordered"
                    size="sm"
                    selectedKeys={filterSport ? [filterSport] : []}
                    onSelectionChange={(keys: any) => setFilterSport(Array.from(keys)[0] as string || "")}
                >
                    {(sports || []).map((s) => (
                        <SelectItem key={s.id}>{s.name}</SelectItem>
                    ))}
                </Select>
                {!isVenueAdmin && (
                    <Select
                        placeholder="Filtrar por complejo"
                        variant="bordered"
                        size="sm"
                        selectedKeys={filterVenue ? [filterVenue] : []}
                        onSelectionChange={(keys: any) => setFilterVenue(Array.from(keys)[0] as string || "")}
                    >
                        {(venues || []).map((v) => (
                            <SelectItem key={v.id}>{v.name}</SelectItem>
                        ))}
                    </Select>
                )}
                <Select
                    placeholder="Filtrar por superficie"
                    variant="bordered"
                    size="sm"
                    selectedKeys={filterSurface ? [filterSurface] : []}
                    onSelectionChange={(keys: any) => setFilterSurface(Array.from(keys)[0] as string || "")}
                >
                    {availableSurfaces.map((s) => (
                        <SelectItem key={s}>{s}</SelectItem>
                    ))}
                </Select>
            </div>

            {/* Active filters indicator */}
            {(searchName || filterSport || filterVenue || filterSurface) && (
                <div className="flex items-center gap-2">
                    <span className="text-xs text-default-500">
                        {filteredFacilities.length} resultado{filteredFacilities.length !== 1 ? "s" : ""}
                    </span>
                    <Button size="sm" variant="light" color="danger" onPress={() => { setSearchName(""); setFilterSport(""); setFilterVenue(""); setFilterSurface(""); }}>
                        Limpiar filtros
                    </Button>
                </div>
            )}

            <DataTable aria-label="Instalaciones">
                <TableHeader>
                    {[
                        <TableColumn key="nombre">NOMBRE</TableColumn>,
                        <TableColumn key="deporte">DEPORTE</TableColumn>,
                        ...(!isVenueAdmin ? [<TableColumn key="sede">COMPLEJO</TableColumn>] : []),
                        <TableColumn key="superficie">SUPERFICIE</TableColumn>,
                        <TableColumn key="estado">ESTADO</TableColumn>,
                        <TableColumn key="acciones">ACCIONES</TableColumn>,
                    ]}
                </TableHeader>
                <TableBody emptyContent="No hay instalaciones que coincidan con los filtros">
                    {filteredFacilities.map((facility) => (
                        <TableRow key={facility.id}>
                            {[
                                <TableCell key="nombre" className="font-medium">{facility.name}</TableCell>,
                                <TableCell key="deporte">
                                    <Chip color="primary" size="sm" variant="flat">
                                        {facility.sport?.name ?? ""}
                                    </Chip>
                                </TableCell>,
                                ...(!isVenueAdmin ? [<TableCell key="sede">{facility.venue?.name ?? "-"}</TableCell>] : []),
                                <TableCell key="superficie">{facility.surfaceType || "-"}</TableCell>,
                                <TableCell key="estado">
                                    <button
                                        type="button"
                                        disabled={toggleActiveMutation.isPending && toggleActiveMutation.variables?.id === facility.id}
                                        onClick={() => toggleActiveMutation.mutate({ id: facility.id, isActive: !facility.isActive })}
                                        className="disabled:opacity-50"
                                        aria-label="Activar o desactivar instalación"
                                    >
                                        <Chip
                                            color={facility.isActive ? "success" : "danger"}
                                            size="sm"
                                            variant="flat"
                                            className="cursor-pointer"
                                            startContent={<span className={`mx-1 h-2 w-2 rounded-full ${facility.isActive ? "bg-success" : "bg-danger"}`} />}
                                        >
                                            {facility.isActive ? "Activa" : "Inactiva"}
                                        </Chip>
                                    </button>
                                </TableCell>,
                                <TableCell key="acciones">
                                    <div className="flex gap-1">
                                        <Button
                                            size="sm"
                                            color="primary"
                                            variant="light"
                                            isIconOnly
                                            onPress={() => handleEdit(facility)}
                                        >
                                            <PencilIcon className="h-4 w-4" />
                                        </Button>
                                        {/* Solo el administrador general elimina (la base lo exige); el de complejo desactiva */}
                                        {!isVenueAdmin && (
                                        <Button
                                            size="sm"
                                            color="danger"
                                            variant="light"
                                            isIconOnly
                                            aria-label="Eliminar instalación"
                                            onPress={() => setDeleteId(facility.id)}
                                        >
                                            <TrashIcon className="h-4 w-4" />
                                        </Button>
                                        )}
                                    </div>
                                </TableCell>,
                            ]}
                        </TableRow>
                    ))}
                </TableBody>
            </DataTable>

            <Modal isOpen={isOpen} onClose={onClose} size="2xl" scrollBehavior="inside" placement="center">
                <ModalContent>
                    <ModalHeader>Nueva Instalación</ModalHeader>
                    <ModalBody className="gap-4">
                        <Input label="Nombre" placeholder="Ej: Cancha de Fútbol 5 - A" variant="bordered" value={form.name} onValueChange={(v) => setForm({ ...form, name: v })} />
                        <div className="grid grid-cols-2 gap-4">
                            <Select
                                label="Complejo"
                                placeholder="Seleccionar complejo"
                                variant="bordered"
                                isDisabled={isVenueAdmin}
                                selectedKeys={form.venueId ? new Set([form.venueId]) as any : new Set() as any}
                                onSelectionChange={(keys: any) => setForm({ ...form, venueId: Array.from(keys)[0] as string || "" })}
                            >
                                {(isVenueAdmin
                                    ? (venues || []).filter((v) => v.id === user?.venueId)
                                    : (venues || [])
                                ).map((v) => (
                                    <SelectItem key={v.id} textValue={`${v.name} — ${v.city}`}>{v.name} — {v.city}</SelectItem>
                                ))}
                            </Select>
                            <Select
                                label="Deporte"
                                placeholder="Seleccionar deporte"
                                variant="bordered"
                                selectedKeys={form.sportId ? new Set([form.sportId]) as any : new Set() as any}
                                onSelectionChange={(keys: any) => {
                                    const sportId = Array.from(keys)[0] as string || "";
                                    const sport = sports?.find((s) => s.id === sportId);
                                    const key = sport ? sportKey(sport.name) : "";
                                    const opts = durationOptionsForSport(sport?.name, 60, 120);
                                    const surface = SURFACE_BY_SPORT[key] || form.surfaceType;
                                    setForm({ ...form, sportId, surfaceType: surface, minBookingDuration: String(opts[0]), maxBookingDuration: String(opts[opts.length - 1]) });
                                }}
                            >
                                {(sports || []).map((s) => (
                                    <SelectItem key={s.id}>{s.name}</SelectItem>
                                ))}
                            </Select>
                        </div>
                        {/* Capacidad derivada del deporte */}
                        {(() => {
                            const sport = sports?.find((s) => s.id === form.sportId);
                            if (!sport) return null;
                            return (
                                <div className="rounded-lg bg-default-100 px-3 py-2 text-sm">
                                    <span className="text-default-500">Capacidad (según deporte): </span>
                                    <span className="font-semibold">
                                        {sport.maxPlayers != null ? `${sport.maxPlayers} jugadores` : "No definida para este deporte"}
                                    </span>
                                </div>
                            );
                        })()}
                        <Textarea label="Descripción" placeholder="Descripción breve de la instalación" variant="bordered" value={form.description} onValueChange={(v) => setForm({ ...form, description: v })} />
                        <ImageUpload label="Foto de la instalación" value={form.imageUrl} onChange={(url) => setForm({ ...form, imageUrl: url })} />
                        <Select
                            label="Tipo de superficie"
                            placeholder="Seleccionar superficie"
                            variant="bordered"
                            selectedKeys={form.surfaceType ? new Set([form.surfaceType]) as any : new Set() as any}
                            onSelectionChange={(keys: any) => setForm({ ...form, surfaceType: Array.from(keys)[0] as string || "" })}
                        >
                            {SURFACE_TYPES.map((s) => (
                                <SelectItem key={s}>{s}</SelectItem>
                            ))}
                        </Select>
                        {/* Ubicación: Indoor / Exterior */}
                        <div>
                            <p className="text-xs text-default-500 mb-2">Ubicación</p>
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => setForm({ ...form, isIndoor: false })}
                                    className={`flex-1 rounded-lg border px-4 py-2 text-sm font-medium transition-all ${!form.isIndoor
                                        ? "border-primary bg-primary/10 text-primary"
                                        : "border-divider hover:border-primary"
                                        }`}
                                >
                                    ☀️ Exterior
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setForm({ ...form, isIndoor: true })}
                                    className={`flex-1 rounded-lg border px-4 py-2 text-sm font-medium transition-all ${form.isIndoor
                                        ? "border-primary bg-primary/10 text-primary"
                                        : "border-divider hover:border-primary"
                                        }`}
                                >
                                    🏠 Indoor
                                </button>
                            </div>
                        </div>
                        {/* Duration - auto-calculated from sport */}
                        <div>
                            <p className="text-xs text-default-500 mb-2">Duración de reserva (según deporte seleccionado)</p>
                            <div className="flex gap-2">
                                {(() => {
                                    const sport = sports?.find((s) => s.id === form.sportId);
                                    return durationOptionsForSport(sport?.name, 60, 120).map((d) => (
                                        <button
                                            key={d}
                                            type="button"
                                            onClick={() => setForm({ ...form, minBookingDuration: String(d), maxBookingDuration: String(d) })}
                                            className={`rounded-lg border px-4 py-2 text-sm font-medium transition-all ${form.minBookingDuration === String(d)
                                                    ? "border-primary bg-primary/10 text-primary"
                                                    : "border-divider hover:border-primary"
                                                }`}
                                        >
                                            {d} min
                                        </button>
                                    ));
                                })()}
                            </div>
                        </div>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={onClose}>Cancelar</Button>
                        <Button color="primary" onPress={handleSubmit} isLoading={createMutation.isPending}>Crear</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            <Modal isOpen={isEditOpen} onClose={onEditClose} size="2xl" scrollBehavior="inside" placement="center">
                <ModalContent>
                    <ModalHeader>Editar Instalación</ModalHeader>
                    <ModalBody className="gap-4">
                        <Input label="Nombre" variant="bordered" value={editForm.name} onValueChange={(v) => setEditForm({ ...editForm, name: v })} />
                        <Textarea label="Descripción" variant="bordered" value={editForm.description} onValueChange={(v) => setEditForm({ ...editForm, description: v })} />
                        <ImageUpload label="Foto de la instalación" value={editForm.imageUrl} onChange={(url) => setEditForm({ ...editForm, imageUrl: url })} />
                        <Select
                            label="Tipo de superficie"
                            placeholder="Seleccionar superficie"
                            variant="bordered"
                            selectedKeys={editForm.surfaceType ? new Set([editForm.surfaceType]) as any : new Set() as any}
                            onSelectionChange={(keys: any) => setEditForm({ ...editForm, surfaceType: Array.from(keys)[0] as string || "" })}
                        >
                            {SURFACE_TYPES.map((s) => (
                                <SelectItem key={s} textValue={s}>{s}</SelectItem>
                            ))}
                        </Select>
                        {/* Ubicación: Indoor / Exterior */}
                        <div>
                            <p className="text-xs text-default-500 mb-2">Ubicación</p>
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    onClick={() => setEditForm({ ...editForm, isIndoor: false })}
                                    className={`flex-1 rounded-lg border px-4 py-2 text-sm font-medium transition-all ${!editForm.isIndoor
                                        ? "border-primary bg-primary/10 text-primary"
                                        : "border-divider hover:border-primary"
                                        }`}
                                >
                                    ☀️ Exterior
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setEditForm({ ...editForm, isIndoor: true })}
                                    className={`flex-1 rounded-lg border px-4 py-2 text-sm font-medium transition-all ${editForm.isIndoor
                                        ? "border-primary bg-primary/10 text-primary"
                                        : "border-divider hover:border-primary"
                                        }`}
                                >
                                    🏠 Indoor
                                </button>
                            </div>
                        </div>
                        <div>
                            <p className="text-xs text-default-500 mb-2">Duración de reserva (según deporte)</p>
                            <div className="flex gap-2">
                                {durationOptionsForSport(editForm.sportName, 60, 120).map((d) => (
                                    <button
                                        key={d}
                                        type="button"
                                        onClick={() => setEditForm({ ...editForm, minBookingDuration: String(d), maxBookingDuration: String(d) })}
                                        className={`rounded-lg border px-4 py-2 text-sm font-medium transition-all ${editForm.minBookingDuration === String(d)
                                            ? "border-primary bg-primary/10 text-primary"
                                            : "border-divider hover:border-primary"
                                            }`}
                                    >
                                        {d} min
                                    </button>
                                ))}
                            </div>
                        </div>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={onEditClose}>Cancelar</Button>
                        <Button color="primary" onPress={handleEditSubmit} isLoading={editMutation.isPending}>Guardar</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Modal: editar información del complejo (venue admin) */}
            <Modal isOpen={isVenueOpen} onClose={onVenueClose} size="2xl" scrollBehavior="inside" placement="center">
                <ModalContent>
                    <ModalHeader>Editar complejo</ModalHeader>
                    <ModalBody className="gap-4">
                        <Input label="Nombre" variant="bordered" value={venueForm.name} onValueChange={(v) => setVenueForm({ ...venueForm, name: v })} />
                        <Input label="Dirección" variant="bordered" value={venueForm.address} onValueChange={(v) => setVenueForm({ ...venueForm, address: v })} />
                        <Textarea label="Descripción" variant="bordered" value={venueForm.description} onValueChange={(v) => setVenueForm({ ...venueForm, description: v })} />
                        <ImageUpload value={venueForm.imageUrl} onChange={(url) => setVenueForm({ ...venueForm, imageUrl: url })} />
                        <div>
                            <p className="text-xs text-default-500 mb-2">Servicios disponibles</p>
                            <div className="flex flex-wrap gap-2">
                                {AMENITIES.map((a) => {
                                    const active = venueForm.amenities.includes(a);
                                    return (
                                        <button
                                            key={a}
                                            type="button"
                                            onClick={() => toggleVenueAmenity(a)}
                                            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${active ? "border-primary bg-primary/10 text-primary" : "border-divider text-default-600 hover:border-primary"}`}
                                        >
                                            {a}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={onVenueClose}>Cancelar</Button>
                        <Button color="primary" onPress={() => venueMutation.mutate(venueForm)} isLoading={venueMutation.isPending} isDisabled={!venueForm.name}>Guardar</Button>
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
