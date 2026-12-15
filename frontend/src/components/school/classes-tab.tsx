"use client";

// Clases de la semana (Req. 10.1): las fechas salen de los horarios de cada división. Al tocar una se
// abre la clase (asistencia, actividad, suspender). Administradores y profesores con usuario.
import { Button, Card, CardBody, Chip, Spinner } from "@heroui/react";
import { Select, SelectItem } from "@heroui/select";
import { useMemo, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import { ClassModal } from "@/components/school/class-modal";
import { useSchoolCalendar, type SchoolPanel } from "@/hooks/use-schools";
import { arTodayStr } from "@/lib/clock";
import { dayParts, formatClock } from "@/lib/datetime";
import { addDays, mondayOf } from "@/lib/schools";

const ALL = "ALL";

export function SchoolClassesTab({ school, canAdmin }: { school: SchoolPanel; canAdmin: boolean }) {
    const today = arTodayStr();
    const [from, setFrom] = useState(() => mondayOf(today));
    const [division, setDivision] = useState(ALL);
    const { data: items, isLoading, isFetching } = useSchoolCalendar(school.schoolId, from, 7, division === ALL ? null : division);
    const [open, setOpen] = useState<{ divisionId: string; date: string; startTime: string } | null>(null);

    const byDay = useMemo(() => {
        const map = new Map<string, NonNullable<typeof items>>();
        for (const c of items ?? []) map.set(c.date, [...(map.get(c.date) ?? []), c]);
        return [...map.entries()];
    }, [items]);
    const a = dayParts(from), b = dayParts(addDays(from, 6));

    return (
        <div className="space-y-4 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <Button isIconOnly size="sm" variant="bordered" aria-label="Semana anterior" onPress={() => setFrom(addDays(from, -7))}><ChevronLeftIcon className="h-4 w-4" /></Button>
                    <p className="min-w-[10rem] text-center text-sm font-medium">{a.day} {a.month} – {b.day} {b.month}</p>
                    <Button isIconOnly size="sm" variant="bordered" aria-label="Semana siguiente" onPress={() => setFrom(addDays(from, 7))}><ChevronRightIcon className="h-4 w-4" /></Button>
                    {from !== mondayOf(today) && <Button size="sm" variant="light" onPress={() => setFrom(mondayOf(today))}>Esta semana</Button>}
                </div>
                <Select aria-label="División" size="sm" variant="bordered" className="max-w-[220px]" disallowEmptySelection
                    selectedKeys={[division]} onSelectionChange={(k: any) => setDivision(String(Array.from(k)[0]))}>
                    {[{ id: ALL, name: "Todas las divisiones" }, ...school.divisions.filter((d) => d.isActive)].map((d) => <SelectItem key={d.id}>{d.name}</SelectItem>)}
                </Select>
            </div>

            {isLoading ? <div className="flex justify-center py-8"><Spinner /></div>
                : byDay.length === 0 ? (
                    <p className="rounded-lg bg-default-100 px-4 py-6 text-center text-sm text-default-500">No hay clases esta semana. Cargá los horarios en Divisiones.</p>
                ) : (
                    <div className={`space-y-4 ${isFetching ? "opacity-70" : ""}`}>
                        {byDay.map(([date, list]) => {
                            const p = dayParts(date);
                            const isToday = date === today;
                            return (
                                <section key={date} aria-label={`${p.weekday} ${p.day} ${p.month}`}>
                                    <p className={`mb-2 text-xs font-medium uppercase tracking-wide ${isToday ? "text-primary" : "text-default-500"}`}>
                                        {p.weekday} {p.day} {p.month}{isToday && " · hoy"}
                                    </p>
                                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                        {list.map((c) => {
                                            const future = date > today;
                                            return (
                                                <Card key={`${c.divisionId}-${c.startTime}`} shadow="none" isPressable
                                                    onPress={() => setOpen({ divisionId: c.divisionId, date: c.date, startTime: c.startTime })}
                                                    className={`bg-content1 text-left ${c.status === "SUSPENDED" ? "opacity-60" : ""}`}>
                                                    <CardBody className="gap-1.5 p-3">
                                                        <div className="flex items-start justify-between gap-2">
                                                            <p className="font-semibold">{c.divisionName}</p>
                                                            <span className="text-xs text-default-500">{formatClock(c.startTime)}</span>
                                                        </div>
                                                        <div className="flex flex-wrap gap-1">
                                                            {c.status === "SUSPENDED" ? <Chip size="sm" variant="flat" color="warning">Suspendida</Chip>
                                                                : future ? <Chip size="sm" variant="flat">Próxima</Chip>
                                                                    : c.roster === 0 ? <Chip size="sm" variant="flat">Sin alumnos</Chip>
                                                                    : c.marked > 0 ? <Chip size="sm" variant="flat" color="success">{c.present}/{c.roster} presentes</Chip>
                                                                        : <Chip size="sm" variant="flat" color="danger">Sin asistencia</Chip>}
                                                            {c.hasActivity && <Chip size="sm" variant="flat" color={c.activityShared ? "primary" : "default"}>
                                                                {c.activityShared ? "Actividad compartida" : "Actividad"}</Chip>}
                                                        </div>
                                                    </CardBody>
                                                </Card>
                                            );
                                        })}
                                    </div>
                                </section>
                            );
                        })}
                    </div>
                )}
            <ClassModal target={open} onClose={() => setOpen(null)} canAdmin={canAdmin} />
        </div>
    );
}
