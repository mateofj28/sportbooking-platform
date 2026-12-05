"use client";

// Listado de alumnos de todas las escuelas (admin general, Req. 13.2, migración 092):
// escuela, división, estado (activo / baja) y si está al día con las cuotas.
import { Chip, Input, Spinner, Tab, Tabs, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@heroui/react";
import { Select, SelectItem } from "@heroui/select";
import { useState } from "react";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { DataTable } from "@/components/shared/data-table";
import { LedgerPagination } from "@/components/shared/ledger-filters";
import { useAdminSchools } from "@/hooks/use-schools";
import { useAdminSchoolStudents, type StudentDebtFilter, type StudentStatusFilter } from "@/hooks/use-school-money";
import { formatDateShortAr } from "@/lib/datetime";

const PAGE = 20;
const DEBT: { key: StudentDebtFilter; label: string }[] = [
    { key: "ALL", label: "Al día y no al día" },
    { key: "UP_TO_DATE", label: "Al día" },
    { key: "OVERDUE", label: "No están al día" },
];

export function AdminSchoolStudentsList() {
    const [status, setStatus] = useState<StudentStatusFilter>("ACTIVE");
    const [debt, setDebt] = useState<StudentDebtFilter>("ALL");
    const [schoolId, setSchoolId] = useState<string | null>(null);
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const { data, isLoading, isFetching } = useAdminSchoolStudents({ schoolId, status, debt, search: search.trim(), page, size: PAGE });
    const { data: schools } = useAdminSchools("", "ALL", 1, 100);
    const c = data?.counts;
    const reset = () => setPage(1);

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
                <Tabs aria-label="Estado del alumno" size="sm" selectedKey={status}
                    onSelectionChange={(k) => { setStatus(k as StudentStatusFilter); reset(); }}>
                    <Tab key="ACTIVE" title={`Activos (${c?.active ?? 0})`} />
                    <Tab key="DROPPED" title={`Bajas (${c?.dropped ?? 0})`} />
                    <Tab key="ALL" title="Todos" />
                </Tabs>
                <Select label="Cuotas" size="sm" variant="bordered" className="w-full max-w-[220px]" disallowEmptySelection
                    selectedKeys={[debt]} onSelectionChange={(k: any) => { setDebt(String(Array.from(k)[0]) as StudentDebtFilter); reset(); }}>
                    {DEBT.map((d) => <SelectItem key={d.key}>{d.label}</SelectItem>)}
                </Select>
                <Select label="Escuela" size="sm" variant="bordered" className="w-full max-w-[240px]" disallowEmptySelection
                    selectedKeys={[schoolId ?? "ALL"]}
                    onSelectionChange={(k: any) => { const v = String(Array.from(k)[0]); setSchoolId(v === "ALL" ? null : v); reset(); }}>
                    {[{ id: "ALL", name: "Todas las escuelas" }, ...(schools?.items ?? []).map((s) => ({ id: s.schoolId, name: s.name }))]
                        .map((s) => <SelectItem key={s.id}>{s.name}</SelectItem>)}
                </Select>
                <Input aria-label="Buscar alumno" placeholder="Nombre o DNI del alumno" size="sm" variant="bordered" className="w-full max-w-xs"
                    startContent={<MagnifyingGlassIcon className="h-4 w-4 text-default-400" />} value={search} isClearable
                    onValueChange={(v) => { setSearch(v); reset(); }} onClear={() => { setSearch(""); reset(); }} />
            </div>
            {c && (
                <p className="text-xs text-default-500">
                    {c.active} activos ({c.upToDate} al día, {c.notUpToDate} no al día) · {c.dropped} bajas
                    {schoolId || search.trim() ? " con estos filtros" : ""}
                </p>
            )}
            <div className={isFetching && !isLoading ? "opacity-70" : ""}>
                <DataTable aria-label="Alumnos de las escuelas">
                    <TableHeader>
                        <TableColumn>ALUMNO</TableColumn>
                        <TableColumn>ESCUELA</TableColumn>
                        <TableColumn>DIVISIÓN</TableColumn>
                        <TableColumn>ESTADO</TableColumn>
                        <TableColumn>CUOTAS</TableColumn>
                        <TableColumn>ADULTO RESPONSABLE</TableColumn>
                        <TableColumn>DESDE</TableColumn>
                    </TableHeader>
                    <TableBody isLoading={isLoading} loadingContent={<Spinner />} emptyContent={isLoading ? " " : "No hay alumnos con estos filtros"}>
                        {(data?.items ?? []).map((s) => (
                            <TableRow key={s.enrollmentId}>
                                <TableCell>
                                    <p className="font-medium">{s.studentName}</p>
                                    <p className="text-xs text-default-400">DNI {s.dni}{s.age != null ? ` · ${s.age} años` : ""}</p>
                                </TableCell>
                                <TableCell>{s.schoolName}</TableCell>
                                <TableCell className="text-default-500">{s.divisionName ?? "—"}</TableCell>
                                <TableCell>
                                    <Chip size="sm" variant="flat" color={s.status === "ACTIVE" ? "success" : "default"}>
                                        {s.status === "ACTIVE" ? "Activo" : "Baja"}
                                    </Chip>
                                    {s.endedAt && <p className="mt-0.5 text-xs text-default-400">{formatDateShortAr(s.endedAt)}</p>}
                                </TableCell>
                                <TableCell>
                                    {s.status !== "ACTIVE" ? <span className="text-xs text-default-300">—</span> : (
                                        <Chip size="sm" variant="flat" color={s.upToDate ? "success" : "danger"}>
                                            {s.upToDate ? "Al día" : "No está al día"}
                                        </Chip>
                                    )}
                                </TableCell>
                                <TableCell className="text-default-500">{s.guardianName ?? "—"}</TableCell>
                                <TableCell className="text-default-500">{s.since ? formatDateShortAr(s.since) : "—"}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </DataTable>
            </div>
            <LedgerPagination total={data?.total ?? 0} page={page} size={PAGE} onPage={setPage} noun={["alumno", "alumnos"]} />
        </div>
    );
}
