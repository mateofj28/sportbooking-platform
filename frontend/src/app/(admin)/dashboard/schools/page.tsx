"use client";

// Escuelas de fútbol (admin general, F1): lista, filtros y alta. El detalle se gestiona en /dashboard/schools/[id].
import {
    Avatar, Button, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Radio, RadioGroup, Spinner, Tab, Tabs,
    TableBody, TableCell, TableColumn, TableHeader, TableRow, Textarea, useDisclosure,
} from "@heroui/react";
import { Select, SelectItem } from "@heroui/select";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { MagnifyingGlassIcon, PlusIcon } from "@heroicons/react/24/outline";
import { DataTable } from "@/components/shared/data-table";
import { LedgerPagination } from "@/components/shared/ledger-filters";
import { useAdminSchools, useCreateSchool, type FirstFeeMode } from "@/hooks/use-schools";
import { useSports } from "@/hooks/use-sports";
import { formatDateShortAr } from "@/lib/datetime";
import { FIRST_FEE_MODE_LABEL, SCHOOL_LIMITS, SCHOOL_STATUS_META } from "@/lib/schools";

const PAGE = 20;

export default function AdminSchoolsPage() {
    const router = useRouter();
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("ALL");
    const [page, setPage] = useState(1);
    const { data, isLoading } = useAdminSchools(search.trim(), status, page, PAGE);
    const { data: sports } = useSports();
    const activeSports = useMemo(() => (sports ?? []).filter((s) => s.isActive), [sports]);
    const create = useCreateSchool();
    const modal = useDisclosure();
    const [f, setF] = useState({ name: "", description: "", sportId: "", phone: "", commission: "10", mode: "FULL" as FirstFeeMode });
    const [error, setError] = useState<string | null>(null);

    const openNew = () => {
        const futbol = activeSports.find((s) => s.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes("futbol"));
        setF({ name: "", description: "", sportId: futbol?.id ?? activeSports[0]?.id ?? "", phone: "", commission: "10", mode: "FULL" });
        setError(null);
        modal.onOpen();
    };
    const onCreate = () => {
        const name = f.name.trim(), pct = Number(f.commission);
        if (name.length < SCHOOL_LIMITS.nameMin || name.length > SCHOOL_LIMITS.nameMax) { setError(`El nombre tiene que tener entre ${SCHOOL_LIMITS.nameMin} y ${SCHOOL_LIMITS.nameMax} caracteres`); return; }
        if (!f.sportId) { setError("Elegí el deporte"); return; }
        if (!Number.isFinite(pct) || pct < 1 || pct > 100) { setError("La comisión tiene que estar entre 1 y 100"); return; }
        setError(null);
        create.mutate({ name, description: f.description, sportId: f.sportId, phone: "", commission: pct, firstFeeMode: f.mode }, {
            onSuccess: (s) => { modal.onClose(); router.push(`/dashboard/schools/${s.schoolId}`); },
            onError: (e) => setError(e.message),
        });
    };

    const counts = data?.counts ?? {};
    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold">Escuelas de fútbol</h1>
                    <p className="mt-1 text-sm text-default-500">Las crea la administración. Después se suman sus administradores por DNI.</p>
                </div>
                <Button color="primary" startContent={<PlusIcon className="h-4 w-4" />} onPress={openNew}>Nueva escuela</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
                <Tabs aria-label="Estado" size="sm" selectedKey={status} onSelectionChange={(k) => { setStatus(String(k)); setPage(1); }}>
                    <Tab key="ALL" title={`Todas (${counts.ALL ?? 0})`} />
                    <Tab key="PUBLISHED" title={`Publicadas (${counts.PUBLISHED ?? 0})`} />
                    <Tab key="DRAFT" title={`Borrador (${counts.DRAFT ?? 0})`} />
                    <Tab key="SUSPENDED" title={`Suspendidas (${counts.SUSPENDED ?? 0})`} />
                </Tabs>
                <Input aria-label="Buscar escuela" placeholder="Buscar por nombre" size="sm" variant="bordered" className="max-w-xs"
                    startContent={<MagnifyingGlassIcon className="h-4 w-4 text-default-400" />} value={search} isClearable
                    onValueChange={(v) => { setSearch(v); setPage(1); }} onClear={() => { setSearch(""); setPage(1); }} />
            </div>
            <DataTable aria-label="Escuelas">
                <TableHeader>
                    <TableColumn>ESCUELA</TableColumn>
                    <TableColumn>ADMINISTRADORES</TableColumn>
                    <TableColumn align="end">DIVISIONES</TableColumn>
                    <TableColumn align="end">COMISIÓN</TableColumn>
                    <TableColumn>ESTADO</TableColumn>
                    <TableColumn>ALTA</TableColumn>
                </TableHeader>
                <TableBody isLoading={isLoading} loadingContent={<Spinner />} emptyContent={isLoading ? " " : "Todavía no hay escuelas"}>
                    {(data?.items ?? []).map((s) => (
                        <TableRow key={s.schoolId}>
                            <TableCell>
                                <Link href={`/dashboard/schools/${s.schoolId}`} className="flex items-center gap-2 font-medium text-foreground hover:text-primary">
                                    <Avatar size="sm" radius="lg" src={s.logoUrl ?? undefined} name={s.name} />{s.name}
                                </Link>
                            </TableCell>
                            <TableCell className="text-default-500">{s.admins.length ? s.admins.join(", ") : <span className="text-warning">Sin administrador</span>}</TableCell>
                            <TableCell className="text-right tabular-nums">{s.divisions}</TableCell>
                            <TableCell className="text-right tabular-nums">{Number(s.commissionPercent)}%</TableCell>
                            <TableCell><Chip size="sm" variant="flat" color={SCHOOL_STATUS_META[s.status].color}>{SCHOOL_STATUS_META[s.status].label}</Chip></TableCell>
                            <TableCell className="text-default-500">{formatDateShortAr(s.createdAt)}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </DataTable>
            <LedgerPagination total={data?.total ?? 0} page={page} size={PAGE} onPage={setPage} noun={["escuela", "escuelas"]} />

            <Modal isOpen={modal.isOpen} onClose={modal.onClose} size="lg" scrollBehavior="inside" placement="center">
                <ModalContent>
                    <ModalHeader>Nueva escuela</ModalHeader>
                    <ModalBody className="gap-4">
                        <Input label="Nombre" variant="bordered" isRequired maxLength={SCHOOL_LIMITS.nameMax}
                            value={f.name} onValueChange={(v) => setF({ ...f, name: v })} />
                        <Textarea label="Descripción (opcional)" variant="bordered" minRows={2} maxLength={SCHOOL_LIMITS.description}
                            value={f.description} onValueChange={(v) => setF({ ...f, description: v })} />
                        <Select label="Deporte" variant="bordered" disallowEmptySelection selectedKeys={f.sportId ? [f.sportId] : []}
                            onSelectionChange={(k: any) => setF({ ...f, sportId: String(Array.from(k)[0]) })}>
                            {activeSports.map((s) => <SelectItem key={s.id}>{s.name}</SelectItem>)}
                        </Select>
                        <Input type="number" label="Comisión de SportBooking (%)" variant="bordered" min={1} max={100}
                            value={f.commission} onValueChange={(v) => setF({ ...f, commission: v.replace(/[^\d.]/g, "").slice(0, 6) })}
                            description="Se suma a la cuota. La podés cambiar después." />
                        <RadioGroup label="Primera cuota (si se aprueba a mitad de mes)" value={f.mode} onValueChange={(v) => setF({ ...f, mode: v as FirstFeeMode })}>
                            {(["FULL", "PRORATED"] as FirstFeeMode[]).map((m) => <Radio key={m} value={m}>{FIRST_FEE_MODE_LABEL[m]}</Radio>)}
                        </RadioGroup>
                        <p className="text-xs text-default-500">Después de crearla, sumá a sus administradores en Miembros (por DNI).</p>
                        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                    </ModalBody>
                    <ModalFooter>
                        <Button variant="light" onPress={modal.onClose}>Cancelar</Button>
                        <Button color="primary" isLoading={create.isPending} onPress={onCreate}>Crear escuela</Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    );
}
