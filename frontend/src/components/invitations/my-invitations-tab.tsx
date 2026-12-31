"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button, Card, CardBody, Chip, Spinner } from "@heroui/react";
import { ExclamationTriangleIcon, EnvelopeIcon } from "@heroicons/react/24/outline";
import {
  useAcceptInvitation,
  useDeclineInvitation,
  useInvitationsUnseen,
  useLeaveInvitation,
  useMarkInvitationsSeen,
  useMyInvitations,
} from "@/hooks/use-invitations";
import {
  groupInvitations,
  invitationErrorMessage,
  invitationStatusMeta,
  type MyInvitation,
} from "@/lib/invitations";
import { formatDateShortAr, formatTimeAr } from "@/lib/datetime";
import { DateBadge } from "@/components/invitations/date-badge";
import { initialsOf } from "@/components/invitations/invitation-card";
import { useToastStore } from "@/stores/toast-store";
import { ConfirmModal } from "@/components/shared/confirm-modal";

export function MyInvitationsTab() {
  const addToast = useToastStore((s) => s.addToast);
  const { data, isLoading, isError, error, refetch } = useMyInvitations();
  const { data: unseen } = useInvitationsUnseen();
  const accept = useAcceptInvitation();
  const decline = useDeclineInvitation();
  const leave = useLeaveInvitation();
  const markSeen = useMarkInvitationsSeen();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [toLeave, setToLeave] = useState<MyInvitation | null>(null);

  // Marca como visto una sola vez con la hora del servidor de la lista cargada.
  const markedRef = useRef(false);
  const fetchedAt = data?.fetchedAt;
  useEffect(() => {
    if (markedRef.current || !fetchedAt || unseen !== true) return;
    markedRef.current = true;
    markSeen.mutate(fetchedAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchedAt, unseen]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner aria-label="Cargando invitaciones" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Card shadow="none">
        <CardBody className="gap-3">
          <p role="alert" className="text-sm text-danger">
            {invitationErrorMessage(error)}
          </p>
          <div>
            <Button variant="bordered" onPress={() => void refetch()}>Reintentar</Button>
          </div>
        </CardBody>
      </Card>
    );
  }

  if (data.items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-divider bg-content1 px-4 py-10 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-default-100">
          <EnvelopeIcon className="h-6 w-6 text-default-500" aria-hidden="true" />
        </span>
        <p className="font-semibold">No tenés invitaciones</p>
        <p className="text-sm text-default-500">Cuando alguien te invite a un turno, lo vas a ver acá.</p>
      </div>
    );
  }

  const run = (
    mutation: typeof accept,
    id: string,
    okMessage: string,
    after?: () => void,
  ) => {
    setBusyId(id);
    mutation.mutate(id, {
      onSuccess: () => addToast(okMessage, "success"),
      onError: (err) => addToast(invitationErrorMessage(err), "error"),
      onSettled: () => {
        setBusyId(null);
        after?.();
      },
    });
  };

  const groups = groupInvitations(data.items);

  const renderCard = (inv: MyInvitation) => {
    const meta = invitationStatusMeta(inv.status, inv.revokedReason, "invitee");
    const busy = busyId === inv.id;
    return (
      <article key={inv.id} className="flex flex-col gap-3 rounded-2xl border border-divider bg-content1 p-4">
        <div className="flex items-start gap-3">
          <DateBadge iso={inv.startDatetime} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="truncate font-semibold">{inv.facilityName}</p>
              <Chip size="sm" variant="flat" color={meta.color} className="shrink-0">{meta.label}</Chip>
            </div>
            <p className="truncate text-sm text-default-500">
              {inv.sportName ? `${inv.sportName} · ${inv.venueName}` : inv.venueName}
            </p>
            <p className="text-sm">
              {formatDateShortAr(inv.startDatetime)}, {formatTimeAr(inv.startDatetime)} a {formatTimeAr(inv.endDatetime)}
            </p>
            {inv.organizerName && (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-default-500">
                <span
                  aria-hidden="true"
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-default-100 text-[10px] font-semibold text-foreground"
                >
                  {initialsOf(inv.organizerName)}
                </span>
                <span className="truncate">Te invita {inv.organizerName}</span>
              </p>
            )}
          </div>
        </div>

        {inv.overlap && (
          <p className="flex items-center gap-2 text-sm text-warning-700">
            <ExclamationTriangleIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            Ya tenés otro turno a esa hora
          </p>
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
            {inv.canAccept && (
              <Button
                color="primary"
                isLoading={busy && accept.isPending}
                isDisabled={busy}
                onPress={() => run(accept, inv.id, "Aceptaste la invitación")}
              >
                Aceptar
              </Button>
            )}
            {inv.canDecline && (
              <Button
                variant="bordered"
                isLoading={busy && decline.isPending}
                isDisabled={busy}
                onPress={() => run(decline, inv.id, "Rechazaste la invitación")}
              >
                Rechazar
              </Button>
            )}
            {inv.canLeave && (
              <Button variant="bordered" isDisabled={busy} onPress={() => setToLeave(inv)}>
                Salir
              </Button>
            )}
            <Button as={Link} href={`/bookings/invitaciones/${inv.id}`} variant="light" color="primary">
              Ver detalle
            </Button>
        </div>
      </article>
    );
  };

  const section = (title: string, items: MyInvitation[]) =>
    items.length > 0 && (
      <section className="flex flex-col gap-3" aria-label={title}>
        <h2 className="flex items-baseline gap-2 text-lg font-semibold">
          {title}
          <span className="text-sm font-normal text-default-500" aria-hidden="true">{items.length}</span>
        </h2>
        {items.map(renderCard)}
      </section>
    );

  return (
    <div className="flex flex-col gap-6">
      {section("Por responder", groups.pending)}
      {section("Vas a jugar", groups.accepted)}
      {section("Historial", groups.history)}

      <ConfirmModal
        isOpen={!!toLeave}
        onClose={() => setToLeave(null)}
        onConfirm={() => {
          if (!toLeave) return;
          run(leave, toLeave.id, "Saliste del turno", () => setToLeave(null));
        }}
        isLoading={leave.isPending}
        title="Salir del turno"
        message="Vas a perder tu lugar en este turno. Si querés volver, el organizador tiene que invitarte de nuevo."
        confirmLabel="Salir"
      />
    </div>
  );
}
