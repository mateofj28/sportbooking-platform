"use client";

// Estadísticas de escuelas (Req. 13, migración 092).
// - Una escuela (schoolId): alumnos por división, asistencia, cuotas al día / vencidas e ingresos del período.
// - Todas (schoolId null, solo el admin general): lo mismo sumado, por escuela, con la comisión.
// Rangos cortados a medianoche AR. Ingresos por día de pago (la cuota se acredita al pagarse).
import { Card, CardBody, DateRangePicker, Spinner, TableBody, TableCell, TableColumn, TableHeader, TableRow } from "@heroui/react";
import { Select, SelectItem } from "@heroui/select";
import { parseDate, type CalendarDate } from "@internationalized/date";
import { useState } from "react";
import { DataTable } from "@/components/shared/data-table";
import { useSchoolStats } from "@/hooks/use-school-money";
import type { StatsRange } from "@/hooks/use-trainer-money";
import { addYearsToDate, todayAr } from "@/lib/ads";
import { formatPoints } from "@/lib/points";

const RANGES: { key: StatsRange; label: string }[] = [
    { key: "today", label: "Hoy" },
    { key: "yesterday", label: "Ayer" },
    { key: "week", label: "Últimos 7 días" },
    { key: "month", label: "Últimos 30 días" },
    { key: "custom", label: "Personalizado" },
    { key: "all", label: "Todo" },
];

const pct = (v: number | null) => (v == null ? "—" : `${Number(v)}%`);

export function SchoolStatsView({ schoolId }: { schoolId: string | null }) {
    const [range, setRange] = useState<StatsRange>("month");
    const [from, setFrom] = useState("");
    const [to, setTo] = useState("");
    const { data, isLoading, isFetching, error } = useSchoolStats({ schoolId, range, from, to });
    const today = todayAr();
    const minDay = addYearsToDate(today, -2);
    const t = data?.totals;
    const global = schoolId === null;

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-end gap-3" role="group" aria-label="Filtros">
                <Select label="Período" size="sm" variant="bordered" className="w-full max-w-[200px]" disallowEmptySelection
                    selectedKeys={[range]} onSelectionChange={(k: any) => setRange(String(Array.from(k)[0]) as StatsRange)}>
                    {RANGES.map((r) => <SelectItem key={r.key}>{r.label}</SelectItem>)}
                </Select>
                {range === "custom" && (
                    <DateRangePicker label="Fechas" size="sm" variant="bordered" className="w-full max-w-xs"
                        // Cast: HeroUI trae su copia de @internationalized/date (mismo runtime)
                        minValue={parseDate(minDay) as any} maxValue={parseDate(today) as any}
                        value={from && to ? { start: parseDate(from), end: parseDate(to) } as any : null}
                        onChange={(v) => {
                            const r = v as { start: CalendarDate; end: CalendarDate } | null;
                            setFrom(r?.start.toString() ?? ""); setTo(r?.end.toString() ?? "");
                        }} />
                )}
                <p className="text-xs text-default-400">Alumnos y cuotas son de hoy; el período aplica a ingresos, asistencia, altas y bajas.</p>
            </div>

            {error ? (
                <p role="alert" className="text-sm text-danger">{error.message}</p>
            ) : isLoading || !t ? (
                range === "custom" && (!from || !to)
                    ? <p className="text-sm text-default-500">Elegí las fechas del período.</p>
                    : <div className="flex justify-center py-12"><Spinner size="lg" /></div>
            ) : (
                <div className={`space-y-6 ${isFetching ? "opacity-70" : ""}`}>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <Stat label="Alumnos activos" value={String(t.active)} sub={`${t.waitlist} en lista de espera · ${t.pending} postulaciones`} />
                        <Stat label="Al día" value={String(t.upToDate)} sub={`${t.notUpToDate} no están al día`} />
                        <Stat label="Cuotas del mes pagadas" value={String(t.feesPaid)} sub={`${t.feesPending} por pagar · ${t.feesOverdue} vencidas (todos los meses)`} />
                        <Stat label="Asistencia" value={pct(t.attendanceRate)} sub={`${t.classes} clases con asistencia`} />
                        <Stat label={global ? "Ingresos de escuelas" : "Ingresos"} value={formatPoints(Number(t.earned))} sub="Cuotas cobradas, por día de pago" />
                        {global && t.commission != null && <Stat label="Comisión de cuotas" value={formatPoints(Number(t.commission))} sub={`Cobrado a padres: ${formatPoints(Number(t.revenue ?? 0))}`} />}
                        <Stat label="Altas" value={String(t.approved)} sub="Inscripciones aprobadas en el período" />
                        <Stat label="Bajas" value={String(t.dropped)} sub={`${t.droppedTotal} bajas en total`} />
                        {global && <Stat label="Escuelas" value={String(t.schools)} sub="Todas las escuelas creadas" />}
                    </div>

                    {!global && data!.byDivision && (
                        <section className="space-y-2">
                            <h2 className="text-lg font-semibold">Por división</h2>
                            <DataTable aria-label="Por división">
                                <TableHeader>
                                    <TableColumn>DIVISIÓN</TableColumn>
                                    <TableColumn align="end">ALUMNOS</TableColumn>
                                    <TableColumn align="end">ESPERA</TableColumn>
                                    <TableColumn align="end">NO AL DÍA</TableColumn>
                                    <TableColumn align="end">ASISTENCIA</TableColumn>
                                    <TableColumn align="end">INGRESOS</TableColumn>
                                </TableHeader>
                                <TableBody emptyContent="Todavía no hay divisiones">
                                    {data!.byDivision.map((d) => (
                                        <TableRow key={d.divisionId}>
                                            <TableCell>
                                                <span className={d.isActive ? "" : "text-default-400"}>{d.name}</span>
                                                {!d.isActive && <span className="ml-1 text-xs text-default-400">(inactiva)</span>}
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">{d.active} / {d.capacity}</TableCell>
                                            <TableCell className="text-right tabular-nums">{d.waitlist}</TableCell>
                                            <TableCell className="text-right tabular-nums">{d.notUpToDate}</TableCell>
                                            <TableCell className="text-right tabular-nums">{pct(d.attendanceRate)}<span className="ml-1 text-xs text-default-400">({d.classes} clases)</span></TableCell>
                                            <TableCell className="text-right tabular-nums">{formatPoints(Number(d.earned))}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </DataTable>
                        </section>
                    )}

                    {global && data!.bySchool && (
                        <section className="space-y-2">
                            <h2 className="text-lg font-semibold">Por escuela</h2>
                            <DataTable aria-label="Por escuela">
                                <TableHeader>
                                    <TableColumn>ESCUELA</TableColumn>
                                    <TableColumn align="end">ALUMNOS</TableColumn>
                                    <TableColumn align="end">ESPERA</TableColumn>
                                    <TableColumn align="end">NO AL DÍA</TableColumn>
                                    <TableColumn align="end">INGRESOS</TableColumn>
                                    <TableColumn align="end">COMISIÓN</TableColumn>
                                </TableHeader>
                                <TableBody emptyContent="Todavía no hay escuelas">
                                    {data!.bySchool.map((s) => (
                                        <TableRow key={s.schoolId}>
                                            <TableCell>{s.name}</TableCell>
                                            <TableCell className="text-right tabular-nums">{s.active}</TableCell>
                                            <TableCell className="text-right tabular-nums">{s.waitlist}</TableCell>
                                            <TableCell className="text-right tabular-nums">{s.notUpToDate}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatPoints(Number(s.earned))}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatPoints(Number(s.commission))}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </DataTable>
                        </section>
                    )}

                    {data!.byDay.length > 0 && (
                        <section className="space-y-2">
                            <h2 className="text-lg font-semibold">Ingresos por día</h2>
                            <DataTable aria-label="Ingresos por día">
                                <TableHeader>
                                    <TableColumn>DÍA</TableColumn>
                                    <TableColumn align="end">MONTO</TableColumn>
                                </TableHeader>
                                <TableBody>
                                    {[...data!.byDay].reverse().map((d) => (
                                        <TableRow key={d.date}>
                                            <TableCell>{d.date.split("-").reverse().join("/")}</TableCell>
                                            <TableCell className="text-right tabular-nums">{formatPoints(Number(d.earned))}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </DataTable>
                        </section>
                    )}
                </div>
            )}
        </div>
    );
}

function Stat({ label, value, sub }: { label: string; value: string; sub: string }) {
    return (
        <Card shadow="none" className="bg-content1">
            <CardBody className="gap-1 p-4">
                <p className="text-xs text-default-500">{label}</p>
                <p className="text-2xl font-bold tabular-nums">{value}</p>
                <p className="text-xs text-default-400">{sub}</p>
            </CardBody>
        </Card>
    );
}
