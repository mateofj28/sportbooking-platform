"use client";

import { use, useState, useMemo } from "react";
import {
  Avatar, Card, CardBody, Chip, Spinner, Button, Link, Input, TableBody, TableCell, TableColumn, TableHeader, TableRow,
} from "@heroui/react";
import { Select, SelectItem } from "@heroui/select";
import { useAdminVenueClients, useVenue } from "@/hooks/use-venues";
import { DataTable } from "@/components/shared/data-table";
import { LedgerPagination } from "@/components/shared/ledger-filters";
import { Credits } from "@/components/trainer/credits";
import { formatDateShortAr } from "@/lib/datetime";
import { useFacilities } from "@/hooks/use-facilities";
import { ArrowLeftIcon, MagnifyingGlassIcon, MapPinIcon, TrophyIcon } from "@heroicons/react/24/outline";
import type { Facility } from "@/types";

/** Devuelve el emoji correspondiente al deporte (por nombre normalizado) */
function getSportEmoji(sportName?: string): string {
  const key = (sportName || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const map: Record<string, string> = {
    futbol: "⚽",
    "futbol sala": "⚽",
    futsal: "⚽",
    tenis: "🎾",
    "tenis de mesa": "🏓",
    "ping pong": "🏓",
    pingpong: "🏓",
    padel: "🎾",
    padle: "🎾",
    basquetbol: "🏀",
    baloncesto: "🏀",
    voleibol: "🏐",
    volleyball: "🏐",
    voley: "🏐",
    yoga: "🧘",
    natacion: "🏊",
    boxeo: "🥊",
    golf: "⛳",
    rugby: "🏉",
    beisbol: "⚾",
    hockey: "🏒",
    ciclismo: "🚴",
    running: "🏃",
    gimnasio: "🏋️",
    crossfit: "🏋️",
  };
  return map[key] || "🏆";
}

export default function VenueDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const { data: venue, isLoading: loadingVenue } = useVenue(id);

  const { data: allFacilities, isLoading: loadingFacilities } = useFacilities({ includeInactive: true });

  const venueFacilities = useMemo(
    () => (allFacilities || []).filter((f) => f.venueId === id),
    [allFacilities, id]
  );

  // Filters
  const [search, setSearch] = useState("");
  const [filterSport, setFilterSport] = useState("");
  const [filterSurface, setFilterSurface] = useState("");
  const [filterLocation, setFilterLocation] = useState("");

  // Unique sports and surfaces from this venue's facilities
  const sportOptions = useMemo(() => {
    const map = new Map<string, string>();
    venueFacilities.forEach((f) => { if (f.sport) map.set(f.sport.id, f.sport.name); });
    return Array.from(map, ([id, name]) => ({ id, name }));
  }, [venueFacilities]);

  const surfaceOptions = useMemo(() => {
    const set = new Set(venueFacilities.map((f) => f.surfaceType).filter(Boolean));
    return Array.from(set) as string[];
  }, [venueFacilities]);

  const facilities = useMemo(() => {
    return venueFacilities.filter((f) => {
      if (search && !f.name.toLowerCase().includes(search.toLowerCase())) return false;
      if (filterSport && f.sport?.id !== filterSport) return false;
      if (filterSurface && f.surfaceType?.toLowerCase() !== filterSurface.toLowerCase()) return false;
      if (filterLocation === "indoor" && !f.isIndoor) return false;
      if (filterLocation === "exterior" && f.isIndoor) return false;
      return true;
    });
  }, [venueFacilities, search, filterSport, filterSurface, filterLocation]);

  const hasActiveFilters = !!(search || filterSport || filterSurface || filterLocation);

  if (loadingVenue || loadingFacilities) {
    return <div className="flex items-center justify-center py-12"><Spinner size="lg" /></div>;
  }

  if (!venue) {
    return <div className="py-12 text-center text-default-500">Complejo no encontrado</div>;
  }

  return (
    <div className="space-y-6">
      {/* Back + Header */}
      <div>
        <Button as={Link} href="/dashboard/venues" variant="light" size="sm" startContent={<ArrowLeftIcon className="h-4 w-4" />} className="mb-3">
          Volver a Complejos
        </Button>
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-2xl font-bold">{venue.name}</h1>
            <p className="text-sm text-default-500 flex items-center gap-1 mt-1">
              <MapPinIcon className="h-3.5 w-3.5" />
              {venue.address}, {venue.city}, {venue.country}
            </p>
            {venue.description && (
              <p className="text-sm text-default-500 mt-2">{venue.description}</p>
            )}
            {venue.amenities && venue.amenities.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-3">
                {venue.amenities.map((a) => (
                  <Chip key={a} size="sm" variant="flat" color="default">{a}</Chip>
                ))}
              </div>
            )}
          </div>
          <Chip color={venue.isActive ? "success" : "danger"} variant="flat">
            {venue.isActive ? "Activa" : "Inactiva"}
          </Chip>
        </div>
      </div>

      {/* Installations */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold">
            Instalaciones ({hasActiveFilters ? `${facilities.length} de ${venueFacilities.length}` : venueFacilities.length})
          </h2>
          <Button as={Link} href="/dashboard/facilities" size="sm" color="primary" variant="flat">
            Gestionar instalaciones
          </Button>
        </div>

        {/* Filters */}
        {venueFacilities.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <Input
              placeholder="Buscar por nombre..."
              variant="bordered"
              size="sm"
              value={search}
              onValueChange={setSearch}
              startContent={<MagnifyingGlassIcon className="h-4 w-4 text-default-400" />}
              isClearable
              onClear={() => setSearch("")}
            />
            <Select
              placeholder="Deporte"
              variant="bordered"
              size="sm"
              selectedKeys={filterSport ? [filterSport] : []}
              onSelectionChange={(keys: any) => setFilterSport(Array.from(keys)[0] as string || "")}
            >
              {sportOptions.map((s) => (
                <SelectItem key={s.id}>{s.name}</SelectItem>
              ))}
            </Select>
            <Select
              placeholder="Superficie"
              variant="bordered"
              size="sm"
              selectedKeys={filterSurface ? [filterSurface] : []}
              onSelectionChange={(keys: any) => setFilterSurface(Array.from(keys)[0] as string || "")}
            >
              {surfaceOptions.map((s) => (
                <SelectItem key={s}>{s}</SelectItem>
              ))}
            </Select>
            <Select
              placeholder="Ubicación"
              variant="bordered"
              size="sm"
              selectedKeys={filterLocation ? [filterLocation] : []}
              onSelectionChange={(keys: any) => setFilterLocation(Array.from(keys)[0] as string || "")}
            >
              <SelectItem key="indoor">Indoor</SelectItem>
              <SelectItem key="exterior">Exterior</SelectItem>
            </Select>
          </div>
        )}

        {hasActiveFilters && (
          <div className="flex items-center gap-2 mb-4">
            <span className="text-xs text-default-500">{facilities.length} resultado{facilities.length !== 1 ? "s" : ""}</span>
            <Button size="sm" variant="light" color="danger" onPress={() => { setSearch(""); setFilterSport(""); setFilterSurface(""); setFilterLocation(""); }}>
              Limpiar filtros
            </Button>
          </div>
        )}

        {facilities.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {facilities.map((facility) => (
              <Card key={facility.id} className="border border-divider overflow-hidden">
                {/* Colored header bar */}
                <div className="flex items-center justify-between bg-primary/5 px-4 py-2.5 border-b border-divider">
                  <div className="flex items-center gap-2">
                    <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-base leading-none">
                      <span aria-hidden>{getSportEmoji(facility.sport?.name ?? "")}</span>
                    </div>
                    <span className="text-xs font-semibold text-primary">{facility.sport?.name ?? ""}</span>
                  </div>
                  <Chip size="sm" color={facility.isActive ? "success" : "danger"} variant="flat" className="text-[10px]">
                    {facility.isActive ? "Activa" : "Inactiva"}
                  </Chip>
                </div>

                <CardBody className="p-4 gap-3">
                  {/* Name + description */}
                  <div>
                    <h3 className="font-bold text-base">{facility.name}</h3>
                    {facility.description && (
                      <p className="text-xs text-default-500 mt-1 line-clamp-2">{facility.description}</p>
                    )}
                  </div>

                  {/* Stats row */}
                  <div className="grid grid-cols-3 gap-2 py-2">
                    <div className="text-center rounded-lg bg-default-50 py-2">
                      <p className="text-xs text-default-400">Superficie</p>
                      <p className="text-[11px] font-semibold mt-0.5">{facility.surfaceType || "—"}</p>
                    </div>
                    <div className="text-center rounded-lg bg-default-50 py-2">
                      <p className="text-xs text-default-400">Capacidad</p>
                      <p className="text-[11px] font-semibold mt-0.5">{facility.capacity ? `${facility.capacity} jug.` : "—"}</p>
                    </div>
                    <div className="text-center rounded-lg bg-default-50 py-2">
                      <p className="text-xs text-default-400">Duración</p>
                      <p className="text-[11px] font-semibold mt-0.5">{facility.minBookingDuration} min</p>
                    </div>
                  </div>

                  {/* Tags */}
                  <div className="flex flex-wrap gap-1.5">
                    {facility.isIndoor && (
                      <Chip size="sm" variant="flat" color="secondary" className="text-[10px]">🏠 Indoor</Chip>
                    )}
                    {!facility.isIndoor && (
                      <Chip size="sm" variant="flat" color="warning" className="text-[10px]">☀️ Exterior</Chip>
                    )}
                  </div>


                </CardBody>
              </Card>
            ))}
          </div>
        ) : hasActiveFilters ? (
          <Card className="border border-divider">
            <CardBody className="flex flex-col items-center py-10">
              <TrophyIcon className="h-10 w-10 text-default-200" />
              <p className="mt-3 text-sm text-default-500">No hay instalaciones que coincidan con los filtros</p>
            </CardBody>
          </Card>
        ) : (
          <Card className="border border-divider">
            <CardBody className="flex flex-col items-center py-10">
              <TrophyIcon className="h-10 w-10 text-default-200" />
                  <p className="mt-3 text-sm text-default-500">Este complejo no tiene instalaciones aún</p>
              <Button as={Link} href="/dashboard/facilities" size="sm" color="primary" variant="flat" className="mt-3">
                Crear instalación
              </Button>
            </CardBody>
          </Card>
        )}
      </div>

      <VenueClientsSection venueId={id} />
    </div>
  );
}

const CLIENTS_PAGE = 20;

/** Clientes que usaron el complejo (migración 084): turno pagado y ya jugado en una de sus canchas. */
function VenueClientsSection({ venueId }: { venueId: string }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const { data, isLoading } = useAdminVenueClients(venueId, search.trim(), page, CLIENTS_PAGE);
  const total = data?.total ?? 0;

  return (
    <section className="space-y-3" aria-labelledby="clientes">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="clientes" className="text-lg font-semibold">
            Clientes {!isLoading && !search.trim() && <span className="text-default-500">({total})</span>}
          </h2>
          <p className="text-xs text-default-500">Personas que ya jugaron al menos un turno pagado en este complejo.</p>
        </div>
        <Input aria-label="Buscar cliente" placeholder="Buscar por nombre o email" size="sm" variant="bordered"
          className="w-full max-w-xs" value={search} isClearable
          onValueChange={(v) => { setSearch(v); setPage(1); }} onClear={() => { setSearch(""); setPage(1); }}
          startContent={<MagnifyingGlassIcon className="h-4 w-4 text-default-400" aria-hidden="true" />} />
      </div>
      <DataTable aria-label="Clientes del complejo">
        <TableHeader>
          <TableColumn>CLIENTE</TableColumn>
          <TableColumn>TELÉFONO</TableColumn>
          <TableColumn align="end">TURNOS</TableColumn>
          <TableColumn>PRIMER TURNO</TableColumn>
          <TableColumn>ÚLTIMO TURNO</TableColumn>
          <TableColumn align="end">PAGÓ</TableColumn>
        </TableHeader>
        <TableBody isLoading={isLoading} loadingContent={<Spinner />}
          emptyContent={isLoading ? " " : search.trim() ? "Ningún cliente coincide con la búsqueda" : "Todavía nadie jugó en este complejo"}>
          {(data?.items ?? []).map((c) => (
            <TableRow key={c.clientId}>
              <TableCell>
                <div className="flex items-center gap-2">
                  <Avatar size="sm" src={c.avatarUrl ?? undefined} name={`${c.firstName} ${c.lastName}`} />
                  <div className="min-w-0">
                    <p className="truncate font-medium">{c.firstName} {c.lastName}</p>
                    {c.email && <p className="truncate text-xs text-default-500">{c.email}</p>}
                  </div>
                </div>
              </TableCell>
              <TableCell>{c.phone ?? <span className="text-default-400">—</span>}</TableCell>
              <TableCell className="text-right tabular-nums">{c.bookings}</TableCell>
              <TableCell className="text-default-500">{formatDateShortAr(c.firstAt)}</TableCell>
              <TableCell className="text-default-500">{formatDateShortAr(c.lastAt)}</TableCell>
              <TableCell className="text-right"><Credits amount={Number(c.paid)} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </DataTable>
      <LedgerPagination total={total} page={page} size={CLIENTS_PAGE} onPage={setPage} noun={["cliente", "clientes"]} />
    </section>
  );
}
