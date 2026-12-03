"use client";

// Detalle de un entrenador (solo admin general): perfil, franjas con su comisión, bloqueos
// y suspensión. La comisión por franja solo la cambia el admin general (spec entrenadores, Etapa 1).
import {
    Avatar, Button, Card, CardBody, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader,
    Spinner, TableBody, TableCell, TableColumn, TableHeader, TableRow, Textarea, useDisclosure,
} from "@heroui/react";
import Link from "next/link";
import { use, useState } from "react";
import { ArrowLeftIcon, ExclamationTriangleIcon, MagnifyingGlassIcon, PencilIcon } from "@heroicons/react/24/outline";
import { DataTable } from "@/components/shared/data-table";
import { Credits } from "@/components/trainer/credits";
import { useAdminSetTrainerProfile, useAdminSetTrainerPublished, useAdminSetTrainerSports, useAdminTrainerDetail, useSetSlotCommission, useSetTrainerStatus, type TrainerSlot } from "@/hooks/use-trainer";
import { useSports } from "@/hooks/use-sports";
import { ImageUpload } from "@/components/shared/image-upload";
import { PhoneInput } from "@/components/shared/phone-input";
import { splitPhone } from "@/lib/phone";
import { SportsPicker } from "@/components/trainer/sports-editor";
import { formatDateAr, formatDateShortAr, formatDateTimeAr } from "@/lib/datetime";
import { useAdminTrainerStudents } from "@/hooks/use-trainer-students";
import { LedgerPagination } from "@/components/shared/ledger-filters";
import { durationsLabel, finalRate, slotRangeLabel, sortSlots, TRAINER_LIMITS, TRAINER_STATUS_META, WEEKDAYS } from "@/lib/trainers";
import { slotCommissionSchema, suspendReasonSchema } from "@/lib/validations/trainer.schema";
import { useToastStore } from "@/stores/toast-store";

function dayLabel(ymd: string): string {
    return formatDateAr(`${ymd}T12:00:00-03:00`, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

const STUDENTS_PAGE = 20;

/** Alumnos que tuvo el entrenador (migración 083): clase pagada y ya terminada con él. */
function StudentsSection({ trainerId }: { trainerId: string }) {
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const { data, isLoading } = useAdminTrainerStudents(trainerId, search.trim(), page, STUDENTS_PAGE);
    const total = data?.total ?? 0;

    return (
        <section className="space-y-3" aria-labelledby="alumnos">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h2 id="alumnos" className="text-lg font-semibold">
                        Alumnos {!isLoading && !search.trim() && <span className="text-default-500">({total})</span>}
                    </h2>
                    <p className="text-xs text-default-500">Personas que completaron al menos una clase pagada con este entrenador.</p>
                </div>
                <Input aria-label="Buscar alumno" placeholder="Buscar por nombre o email" size="sm" variant="bordered"
                    className="w-full max-w-xs" value={search} isClearable
                    onValueChange={(v) => { setSearch(v); setPage(1); }} onClear={() => { setSearch(""); setPage(1); }}
                    startContent={<MagnifyingGlassIcon className="h-4 w-4 text-default-400" aria-hidden="true" />} />
            </div>
            <DataTable aria-label="Alumnos del entrenador">
                <TableHeader>
                    <TableColumn>ALUMNO</TableColumn>
                    <TableColumn>TELÉFONO</TableColumn>
                    <TableColumn align="end">CLASES</TableColumn>
                    <TableColumn>PRIMERA CLASE</TableColumn>
                    <TableColumn>ÚLTIMA CLASE</TableColumn>
                    <TableColumn align="end">PAGÓ</TableColumn>
                </TableHeader>
                <TableBody isLoading={isLoading} loadingContent={<Spinner />}
                    emptyContent={isLoading ? " " : search.trim() ? "Ningún alumno coincide con la búsqueda" : "Todavía no tuvo alumnos"}>
                    {(data?.items ?? []).map((s) => (
                        <TableRow key={s.studentId}>
                            <TableCell>
                                <div className="flex items-center gap-2">
                                    <Avatar size="sm" src={s.avatarUrl ?? undefined} name={`${s.firstName} ${s.lastName}`} />
                                    <div className="min-w-0">
                                        <p className="truncate font-medium">{s.firstName} {s.lastName}</p>
                                        {s.email && <p className="truncate text-xs text-default-500">{s.email}</p>}
                                    </div>
                                </div>
                            </TableCell>
                            <TableCell>{s.phone ?? <span className="text-default-400">—</span>}</TableCell>
                            <TableCell className="text-right tabular-nums">{s.completedClasses}</TableCell>
                            <TableCell className="text-default-500">{formatDateShortAr(s.firstClassAt)}</TableCell>
                            <TableCell className="text-default-500">{formatDateShortAr(s.lastClassAt)}</TableCell>
                            <TableCell className="text-right"><Credits amount={Number(s.paid)} /></TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </DataTable>
            <LedgerPagination total={total} page={page} size={STUDENTS_PAGE} onPage={setPage} noun={["alumno", "alumnos"]} />
        </section>
    );
}

export default function AdminTrainerDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const { data: t, isLoading, error } = useAdminTrainerDetail(id);
    const setStatus = useSetTrainerStatus();
    const setCommission = useSetSlotCommission();
    const addToast = useToastStore((s) => s.addToast);

    const statusModal = useDisclosure();
    const [reason, setReason] = useState("");
    const [reasonError, setReasonError] = useState<string | null>(null);

    const commissionModal = useDisclosure();
    const [slot, setSlot] = useState<TrainerSlot | null>(null);
    const [percent, setPercent] = useState("");
    const [percentError, setPercentError] = useState<string | null>(null);

    // El admin general también puede cambiar los deportes del entrenador (duración y cupo, migración 070)
    const sportsModal = useDisclosure();
    const setSports = useAdminSetTrainerSports();
    const { data: allSports } = useSports();
    const [sportsDraft, setSportsDraft] = useState<string[]>([]);
    const [sportsError, setSportsError] = useState<string | null>(null);

    // Foto, nombre, teléfono, descripción y experiencia (migración 071) y publicar / ocultar
    const profileModal = useDisclosure();
    const setProfile = useAdminSetTrainerProfile();
    const setPublished = useAdminSetTrainerPublished();
    const [pf, setPf] = useState({ firstName: "", lastName: "", phone: "", bio: "", experience: "", avatarUrl: "" });
    const [pfCode, setPfCode] = useState("+54");
    const [pfPhoneError, setPfPhoneError] = useState<string | null>(null);
    const [pfError, setPfError] = useState<string | null>(null);

    if (isLoading) return <div className="flex justify-center py-12"><Spinner size="lg" /></div>;
    if (error || !t) {
        return (
            <div className="space-y-3">
                <p className="text-sm text-danger">{error?.message || "No encontramos este entrenador."}</p>
                <Button as={Link} href="/dashboard/trainers" variant="bordered">Volver a Entrenadores</Button>
            </div>
        );
    }

    const meta = TRAINER_STATUS_META[t.status];
    const sportOptions = [
        ...(allSports ?? []).filter((s) => s.classesEnabled).map((s) => ({ id: s.id, name: s.name })),
        ...t.sports.filter((s) => !(allSports ?? []).some((x) => x.id === s.id && x.classesEnabled))
            .map((s) => ({ id: s.id, name: s.name, disabled: true })),
    ];
    const onSaveSports = () => {
        if (sportsDraft.length === 0) { setSportsError("Elegí al menos un deporte"); return; }
        setSportsError(null);
        setSports.mutate({ trainerId: t.trainerId, sportIds: sportsDraft }, {
            onSuccess: () => { sportsModal.onClose(); addToast("Deportes del entrenador actualizados"); },
            onError: (e) => setSportsError(e.message),
        });
    };
    const suspended = t.status === "SUSPENDED";
    const slots = sortSlots(t.slots);

    const openProfile = () => {
        const { code, number } = splitPhone(t.phone);
        setPfCode(code);
        setPf({ firstName: t.firstName, lastName: t.lastName, phone: number, bio: t.bio ?? "", experience: t.experience ?? "", avatarUrl: t.avatarUrl ?? "" });
        setPfPhoneError(null);
        setPfError(null);
        profileModal.onOpen();
    };
    const onSaveProfile = () => {
        if (!pf.firstName.trim() || !pf.lastName.trim()) { setPfError("El nombre y el apellido son obligatorios"); return; }
        if (pfPhoneError) return;
        setPfError(null);
        setProfile.mutate({
            trainerId: t.trainerId, firstName: pf.firstName, lastName: pf.lastName,
            phone: pf.phone.trim() ? `${pfCode} ${pf.phone.trim()}` : "",
            bio: pf.bio, experience: pf.experience, avatarUrl: pf.avatarUrl,
        }, {
            onSuccess: () => { profileModal.onClose(); addToast("Datos del entrenador actualizados"); },
            onError: (e) => setPfError(e.message),
        });
    };
    const onTogglePublished = (publish: boolean) => setPublished.mutate({ trainerId: t.trainerId, publish }, {
        onSuccess: () => addToast(publish ? "Perfil publicado: los clientes ya lo ven" : "Perfil oculto para los clientes"),
        onError: (e) => addToast(e.message),
    });

    const onStatus = () => {
        let r: string | null = null;
        if (!suspended) {
            const parsed = suspendReasonSchema.safeParse(reason);
            if (!parsed.success) { setReasonError(parsed.error.issues[0].message); return; }
            r = parsed.data;
        }
        setReasonError(null);
        setStatus.mutate({ trainerId: t.trainerId, suspend: !suspended, reason: r }, {
            onSuccess: () => {
                statusModal.onClose();
                addToast(suspended ? "Entrenador reactivado: quedó en borrador hasta que publique" : "Entrenador suspendido");
            },
            onError: (e) => addToast(e.message),
        });
    };

    const openCommission = (s: TrainerSlot) => {
        setSlot(s);
        setPercent(String(Number(s.commissionPercent)));
        setPercentError(null);
        commissionModal.onOpen();
    };
    const pctNumber = percent.trim() === "" ? NaN : Number(percent.replace(",", "."));
    const onCommission = () => {
        if (!slot) return;
        const parsed = slotCommissionSchema.safeParse(pctNumber);
        if (!parsed.success) { setPercentError(parsed.error.issues[0].message); return; }
        // numeric(5,2) en la base: hasta 2 decimales
        const value = Math.round(parsed.data * 100) / 100;
        setPercentError(null);
        setCommission.mutate({ slotId: slot.id, percent: value }, {
            onSuccess: () => { commissionModal.onClose(); addToast("Comisión actualizada"); },
            onError: (e) => addToast(e.message),
        });
    };

    return (
        <div className="space-y-6">
            <Button as={Link} href="/dashboard/trainers" variant="light" size="sm" startContent={<ArrowLeftIcon className="h-4 w-4" />}>
                Entrenadores
            </Button>

            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                    <Avatar src={t.avatarUrl ?? undefined} name={`${t.firstName} ${t.lastName}`} className="h-14 w-14 shrink-0" />
                <div>
                    <div className="flex items-center gap-2">
                        <h1 className="text-2xl font-bold">{t.firstName} {t.lastName}</h1>
                        <Chip size="sm" variant="flat" color={meta.color}>{meta.label}</Chip>
                    </div>
                    <p className="text-sm text-default-500 mt-1">
                        {t.email} · {t.phone || "sin teléfono"} · DNI {t.dni || "—"}
                    </p>
                    <p className="text-xs text-default-500 mt-0.5">
                        Alta {formatDateTimeAr(t.createdAt)}{t.publishedAt ? ` · Publicado por primera vez ${formatDateTimeAr(t.publishedAt)}` : ""}
                    </p>
                    {t.role !== "TRAINER" && <p className="text-xs text-warning mt-1">Esta cuenta ya no tiene rol de entrenador.</p>}
                    {!t.isActive && <p className="text-xs text-danger mt-1">La cuenta está desactivada.</p>}
                </div>
                </div>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                    <Button variant="bordered" className="w-full sm:w-auto" startContent={<PencilIcon className="h-4 w-4" />} onPress={openProfile}>
                        Editar datos
                    </Button>
                    {t.status === "PUBLISHED" && (
                        <Button variant="bordered" className="w-full sm:w-auto" isLoading={setPublished.isPending} onPress={() => onTogglePublished(false)}>
                            Ocultar perfil
                        </Button>
                    )}
                    {t.status === "DRAFT" && (
                        <Button color="primary" variant="flat" className="w-full sm:w-auto" isLoading={setPublished.isPending}
                            isDisabled={t.publishProblems.length > 0} onPress={() => onTogglePublished(true)}>
                            Publicar perfil
                        </Button>
                    )}
                    <Button as={Link} href={`/dashboard/classes?trainer=${t.trainerId}`} variant="bordered" className="w-full sm:w-auto">
                        Ver clases
                    </Button>
                    <Button color={suspended ? "primary" : "danger"} variant={suspended ? "solid" : "flat"} className="w-full sm:w-auto"
                        onPress={() => { setReason(""); setReasonError(null); statusModal.onOpen(); }}>
                        {suspended ? "Reactivar" : "Suspender"}
                    </Button>
                </div>
            </div>

            {suspended && (
                <div role="alert" className="flex gap-2 rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
                    <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
                    <p>Suspendido {t.suspendedAt ? formatDateTimeAr(t.suspendedAt) : ""}. Motivo: {t.suspendedReason}. Los clientes no lo ven.</p>
                </div>
            )}
            {t.status === "DRAFT" && t.publishProblems.length > 0 && (
                <div className="rounded-lg bg-warning-50 px-4 py-3 text-sm">
                    <p className="font-semibold">Le falta para publicar:</p>
                    <ul className="mt-1 list-disc pl-5 text-default-600">
                        {t.publishProblems.map((p) => <li key={p}>{p}</li>)}
                    </ul>
                </div>
            )}

            <Card shadow="none" className="bg-content1">
                <CardBody className="gap-3 p-5 text-sm">
                    <div>
                        <p className="text-xs text-default-500">Descripción</p>
                        <p>{t.bio || "—"}</p>
                    </div>
                    <div>
                        <p className="text-xs text-default-500">Experiencia</p>
                        <p className="whitespace-pre-line">{t.experience || "—"}</p>
                    </div>
                    <div>
                        <div className="mb-1 flex items-center justify-between gap-2">
                            <p className="text-xs text-default-500">Deportes</p>
                            <Button size="sm" variant="light" color="primary" startContent={<PencilIcon className="h-3.5 w-3.5" />}
                                onPress={() => { setSportsDraft(t.sports.map((s) => s.id)); setSportsError(null); sportsModal.onOpen(); }}>
                                Editar
                            </Button>
                        </div>
                        <div className="flex flex-wrap gap-1">
                            {t.sports.length === 0 && "—"}
                            {t.sports.map((s) => (
                                <Chip key={s.id} size="sm" variant="flat">
                                    {s.name}
                                </Chip>
                            ))}
                        </div>
                    </div>
                </CardBody>
            </Card>

            <section className="space-y-2">
                <h2 className="text-lg font-semibold">Franjas semanales</h2>
                <DataTable aria-label="Franjas del entrenador">
                    <TableHeader>
                        <TableColumn>DÍA</TableColumn>
                        <TableColumn>HORARIO</TableColumn>
                        <TableColumn>LUGAR</TableColumn>
                        <TableColumn>DEPORTES</TableColumn>
                        <TableColumn>CLASES</TableColumn>
                        <TableColumn>INDIVIDUAL</TableColumn>
                        <TableColumn>GRUPAL</TableColumn>
                        <TableColumn>COMISIÓN</TableColumn>
                    </TableHeader>
                    <TableBody emptyContent="Todavía no cargó franjas">
                        {slots.map((s) => (
                            <TableRow key={s.id}>
                                <TableCell className="font-medium">{WEEKDAYS[s.dayOfWeek]}</TableCell>
                                <TableCell>{slotRangeLabel(s)}</TableCell>
                                <TableCell className="max-w-[220px] truncate" title={s.location}>{s.location}</TableCell>
                                <TableCell>{s.sports.map((x) => x.name).join(", ")}</TableCell>
                                <TableCell>{durationsLabel(s.durations)} · {s.maxStudents > 1 ? `grupal, hasta ${s.maxStudents}` : "individual"}</TableCell>
                                <TableCell>
                                    <Credits amount={s.rateIndividual} />
                                    <p className="text-xs text-default-500">cliente paga <Credits amount={s.finalIndividual} /></p>
                                </TableCell>
                                <TableCell>
                                    {s.rateGroup != null ? (
                                        <>
                                            <Credits amount={s.rateGroup} />
                                            <p className="text-xs text-default-500">cliente paga <Credits amount={s.finalGroup ?? 0} /></p>
                                        </>
                                    ) : "—"}
                                </TableCell>
                                <TableCell>
                                    <Button size="sm" variant="light" color="primary" endContent={<PencilIcon className="h-3.5 w-3.5" />}
                                        onPress={() => openCommission(s)} aria-label={`Cambiar comisión (${Number(s.commissionPercent)}%)`}>
                                        {Number(s.commissionPercent)}%
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </DataTable>
                <p className="text-xs text-default-500">
                    Tarifas por hora. La comisión se suma a la tarifa del entrenador; él la ve pero no la puede cambiar.
                    Una franja nueva toma la comisión de la franja modificada más recientemente (10% si es la primera).
                </p>
            </section>

            <StudentsSection trainerId={t.trainerId} />

            <section className="space-y-2">
                <h2 className="text-lg font-semibold">Bloqueos</h2>
                <DataTable aria-label="Bloqueos del entrenador">
                    <TableHeader>
                        <TableColumn>DESDE</TableColumn>
                        <TableColumn>HASTA</TableColumn>
                        <TableColumn>MOTIVO</TableColumn>
                    </TableHeader>
                    <TableBody emptyContent="Sin días bloqueados">
                        {t.blocks.map((b) => (
                            <TableRow key={b.id}>
                                <TableCell>{dayLabel(b.startDate)}</TableCell>
                                <TableCell>{dayLabel(b.endDate)}</TableCell>
                                <TableCell>{b.reason || "—"}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </DataTable>
            </section>

            <Modal isOpen={statusModal.isOpen} onClose={statusModal.onClose} placement="center">
                <ModalContent>
                    <ModalHeader>{suspended ? "Reactivar entrenador" : "Suspender entrenador"}</ModalHeader>
                    <ModalBody className="gap-3">
                        {suspended ? (
                            <p className="text-sm">El perfil vuelve a borrador. El entrenador tiene que publicarlo de nuevo para que los clientes lo vean.</p>
                        ) : (
                            <>
                                <p className="text-sm">Los clientes dejan de verlo. El entrenador ve el motivo en su panel.</p>
                                <Textarea label="Motivo" variant="bordered" isRequired value={reason} onValueChange={setReason}
                                    maxLength={TRAINER_LIMITS.suspendReasonMax}
                                    isInvalid={!!reasonError} errorMessage={reasonError} />
                            </>
                        )}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={statusModal.onClose}>Cancelar</Button>
                        <Button color={suspended ? "primary" : "danger"} isLoading={setStatus.isPending} onPress={onStatus}>
                            {suspended ? "Reactivar" : "Suspender"}
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            <Modal isOpen={profileModal.isOpen} onClose={profileModal.onClose} size="2xl" scrollBehavior="inside" placement="center">
                <ModalContent>
                    <ModalHeader>Datos de {t.firstName} {t.lastName}</ModalHeader>
                    <ModalBody className="gap-4">
                        <ImageUpload bucket="avatars" ownerId={t.trainerId} label="Foto" heightClass="h-32"
                            value={pf.avatarUrl} onChange={(url) => setPf({ ...pf, avatarUrl: url })} />
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <Input label="Nombre" variant="bordered" isRequired maxLength={60} value={pf.firstName} onValueChange={(v) => setPf({ ...pf, firstName: v })} />
                            <Input label="Apellido" variant="bordered" isRequired maxLength={60} value={pf.lastName} onValueChange={(v) => setPf({ ...pf, lastName: v })} />
                        </div>
                        <PhoneInput value={pf.phone} onChange={(v) => setPf({ ...pf, phone: v })} countryCode={pfCode} onCountryCodeChange={setPfCode}
                            error={pfPhoneError} onError={setPfPhoneError} />
                        <Textarea label="Descripción corta" variant="bordered" maxLength={TRAINER_LIMITS.bio} value={pf.bio}
                            onValueChange={(v) => setPf({ ...pf, bio: v })} description={`${pf.bio.length}/${TRAINER_LIMITS.bio}`} />
                        <Textarea label="Experiencia" variant="bordered" minRows={3} maxLength={TRAINER_LIMITS.experience} value={pf.experience}
                            onValueChange={(v) => setPf({ ...pf, experience: v })} description={`${pf.experience.length}/${TRAINER_LIMITS.experience}`} />
                        <p className="text-xs text-default-500">El DNI y el email no se cambian desde acá.</p>
                        {pfError && <p role="alert" className="text-sm text-danger">{pfError}</p>}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={profileModal.onClose}>Cancelar</Button>
                        <Button color="primary" isLoading={setProfile.isPending} onPress={onSaveProfile}>Guardar</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            <Modal isOpen={sportsModal.isOpen} onClose={sportsModal.onClose} size="2xl" scrollBehavior="inside" placement="center">
                <ModalContent>
                    <ModalHeader>Deportes de {t.firstName} {t.lastName}</ModalHeader>
                    <ModalBody className="gap-3">
                        <p className="text-sm text-default-600">
                            Los deportes que da el entrenador. La duración de las clases y el cupo se definen en cada franja de su disponibilidad.
                        </p>
                        <SportsPicker options={sportOptions} value={sportsDraft} onChange={(v) => { setSportsDraft(v); setSportsError(null); }} label="Deportes" />
                        {sportsError && <p role="alert" className="text-sm text-danger">{sportsError}</p>}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={sportsModal.onClose}>Cancelar</Button>
                        <Button color="primary" isLoading={setSports.isPending} onPress={onSaveSports}>Guardar</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            <Modal isOpen={commissionModal.isOpen} onClose={commissionModal.onClose} placement="center">
                <ModalContent>
                    <ModalHeader>Comisión de la franja</ModalHeader>
                    <ModalBody className="gap-3">
                        {slot && (
                            <p className="text-sm text-default-600">{WEEKDAYS[slot.dayOfWeek]} {slotRangeLabel(slot)} · {slot.location}</p>
                        )}
                        <Input type="number" label="Comisión" variant="bordered" min={1} max={100} step="0.01"
                            value={percent} onValueChange={setPercent}
                            endContent={<span className="text-sm text-default-400">%</span>}
                            isInvalid={!!percentError} errorMessage={percentError} />
                        {slot && Number.isFinite(pctNumber) && pctNumber >= 1 && pctNumber <= 100 && (
                            <p className="text-sm text-default-600">
                                El cliente pagaría <Credits amount={finalRate(slot.rateIndividual, pctNumber)} /> por hora individual
                                {slot.rateGroup != null && <> y <Credits amount={finalRate(slot.rateGroup, pctNumber)} /> por hora grupal</>}.
                            </p>
                        )}
                        <p className="text-xs text-default-500">Las clases ya pagadas mantienen su precio.</p>
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={commissionModal.onClose}>Cancelar</Button>
                        <Button color="primary" isLoading={setCommission.isPending} onPress={onCommission}>Guardar</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}
