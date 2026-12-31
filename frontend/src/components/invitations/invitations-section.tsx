"use client";

import { useState } from "react";
import { Button, Card, CardBody, Chip, Input, Spinner } from "@heroui/react";
import {
  ArrowPathIcon,
  ClipboardDocumentIcon,
  LockClosedIcon,
  PaperAirplaneIcon,
  ShareIcon,
  UserPlusIcon,
} from "@heroicons/react/24/outline";
import {
  useBookingInvitations,
  useGetInviteLink,
  useInviteByEmail,
  useRegenerateInviteLink,
  useRevokeInvitation,
} from "@/hooks/use-invitations";
import {
  invitationErrorMessage,
  invitationShareText,
  invitationStatusMeta,
  invitationUrl,
  isValidInviteEmail,
  normalizeEmail,
  placesLabel,
  INVITATION_MAX,
  INVITATION_MESSAGES,
  type OwnerInvitation,
} from "@/lib/invitations";
import { whatsappShareUrl } from "@/lib/whatsapp";
import { useToastStore } from "@/stores/toast-store";
import { ConfirmModal } from "@/components/shared/confirm-modal";

interface InvitationsSectionProps {
  bookingId: string;
  facilityName: string;
  startDatetime: string;
}

export function InvitationsSection({ bookingId, facilityName, startDatetime }: InvitationsSectionProps) {
  const addToast = useToastStore((s) => s.addToast);
  const { data, isLoading, isError, error, refetch } = useBookingInvitations(bookingId);
  const invite = useInviteByEmail();
  const revoke = useRevokeInvitation();
  const getLink = useGetInviteLink();
  const regenerate = useRegenerateInviteLink();

  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [toRevoke, setToRevoke] = useState<OwnerInvitation | null>(null);
  const [confirmRegen, setConfirmRegen] = useState(false);
  // Token recién creado: se usa hasta que la consulta se actualice.
  const [localToken, setLocalToken] = useState<string | null>(null);

  const header = (occupied?: number, capacity?: number | null) => (
    <div className="flex items-center justify-between gap-2">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <UserPlusIcon className="h-5 w-5" aria-hidden="true" />
        Invitar jugadores
      </h2>
      {occupied !== undefined && capacity !== undefined && (
        <span className="text-sm text-default-500">{placesLabel(occupied, capacity)}</span>
      )}
    </div>
  );

  if (isLoading) {
    return (
      <Card shadow="none">
        <CardBody className="flex items-center justify-center gap-3 py-8">
          <Spinner size="sm" aria-label="Cargando invitaciones" />
        </CardBody>
      </Card>
    );
  }

  if (isError || !data) {
    return (
      <Card shadow="none">
        <CardBody className="gap-3">
          {header()}
          <p role="alert" className="text-sm text-danger">
            {error ? invitationErrorMessage(error) : invitationErrorMessage(null)}
          </p>
          <div>
            <Button variant="bordered" onPress={() => void refetch()}>Reintentar</Button>
          </div>
        </CardBody>
      </Card>
    );
  }

  // Reserva impaga: sección deshabilitada, sin formulario, link ni acciones.
  if (!data.canInvite && data.blockedReason === "UNPAID") {
    return (
      <Card shadow="none" aria-disabled="true">
        <CardBody className="gap-3 opacity-70">
          {header(data.occupied, data.capacity)}
          <p className="flex items-center gap-2 text-sm text-default-500">
            <LockClosedIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {INVITATION_MESSAGES.unpaid}
          </p>
        </CardBody>
      </Card>
    );
  }

  const token = data.link ?? localToken;
  const url = token && typeof window !== "undefined" ? invitationUrl(window.location.origin, token) : null;
  const shareHref = url
    ? whatsappShareUrl(invitationShareText({ facilityName, startDatetime, url }))
    : null;

  const submitEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidInviteEmail(email)) {
      setEmailError(INVITATION_MESSAGES.invalidEmail);
      return;
    }
    setEmailError(null);
    invite.mutate(
      { bookingId, email: normalizeEmail(email) },
      {
        onSuccess: () => {
          addToast("Invitación enviada", "success");
          setEmail("");
        },
        onError: (err) => setEmailError(invitationErrorMessage(err)),
      },
    );
  };

  const createLink = () =>
    getLink.mutate(bookingId, {
      onSuccess: (t) => setLocalToken(t),
      onError: (err) => addToast(invitationErrorMessage(err), "error"),
    });

  const copyLink = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      addToast("Link copiado", "success");
    } catch {
      addToast("No pudimos copiar el link. Copialo manualmente", "error");
    }
  };

  const doRegenerate = () =>
    regenerate.mutate(bookingId, {
      onSuccess: (t) => {
        setLocalToken(t);
        setConfirmRegen(false);
        addToast("Generamos un link nuevo", "success");
      },
      onError: (err) => {
        setConfirmRegen(false);
        addToast(invitationErrorMessage(err), "error");
      },
    });

  const doRevoke = () => {
    if (!toRevoke) return;
    revoke.mutate(toRevoke.id, {
      onSuccess: () => {
        setToRevoke(null);
        addToast("Invitación revocada", "success");
      },
      onError: (err) => {
        setToRevoke(null);
        addToast(invitationErrorMessage(err), "error");
      },
    });
  };

  return (
    <Card shadow="none">
      <CardBody className="gap-5">
        {header(data.occupied, data.capacity)}

        {data.canInvite && (
          <>
            <form onSubmit={submitEmail} className="flex flex-col gap-2 sm:flex-row sm:items-start" noValidate>
              <Input
                type="email"
                label="Email del jugador (debe tener cuenta en SportBooking)"
                placeholder="jugador@email.com"
                value={email}
                onValueChange={(v) => {
                  setEmail(v);
                  if (emailError) setEmailError(null);
                }}
                isInvalid={!!emailError}
                errorMessage={emailError}
                isDisabled={invite.isPending}
                autoComplete="off"
              />
              <Button
                type="submit"
                color="primary"
                isLoading={invite.isPending}
                startContent={!invite.isPending ? <PaperAirplaneIcon className="h-4 w-4" aria-hidden="true" /> : undefined}
              >
                Invitar
              </Button>
            </form>

            {emailError === INVITATION_MESSAGES.notRegistered && (
              <div>
                {shareHref ? (
                  <Button
                    as="a"
                    href={shareHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="bordered"
                    startContent={<ShareIcon className="h-4 w-4" aria-hidden="true" />}
                  >
                    Compartir link por WhatsApp
                  </Button>
                ) : (
                  <Button
                    variant="bordered"
                    onPress={createLink}
                    isLoading={getLink.isPending}
                    startContent={!getLink.isPending ? <ShareIcon className="h-4 w-4" aria-hidden="true" /> : undefined}
                  >
                    Compartir link por WhatsApp
                  </Button>
                )}
              </div>
            )}

            <div className="flex flex-col gap-2 border-t border-divider pt-4">
              <p className="text-sm text-default-500">O compartí un link para sumar jugadores por WhatsApp.</p>
              {!token ? (
                <div>
                  <Button
                    variant="bordered"
                    onPress={createLink}
                    isLoading={getLink.isPending}
                    startContent={!getLink.isPending ? <ShareIcon className="h-4 w-4" aria-hidden="true" /> : undefined}
                  >
                    Crear link para compartir
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  {shareHref && (
                    <Button
                      as="a"
                      href={shareHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      color="primary"
                      startContent={<ShareIcon className="h-4 w-4" aria-hidden="true" />}
                    >
                      Compartir por WhatsApp
                    </Button>
                  )}
                  <Button
                    variant="bordered"
                    onPress={() => void copyLink()}
                    startContent={<ClipboardDocumentIcon className="h-4 w-4" aria-hidden="true" />}
                  >
                    Copiar link
                  </Button>
                  <Button
                    variant="bordered"
                    onPress={() => setConfirmRegen(true)}
                    startContent={<ArrowPathIcon className="h-4 w-4" aria-hidden="true" />}
                  >
                    Generar uno nuevo
                  </Button>
                </div>
              )}
            </div>
          </>
        )}

        <div className="border-t border-divider pt-4">
          {data.invitations.length === 0 ? (
            <p className="text-sm text-default-500">
              Todavía no invitaste a nadie. Máximo {INVITATION_MAX} invitaciones por reserva.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-divider">
              {data.invitations.map((inv) => {
                const meta = invitationStatusMeta(inv.status, inv.revokedReason, "owner");
                const canRevoke = data.canInvite && (inv.status === "PENDING" || inv.status === "ACCEPTED");
                return (
                  <li key={inv.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {inv.name ?? inv.email ?? "Jugador"}
                      </p>
                      {inv.name && inv.email && (
                        <p className="truncate text-xs text-default-500">{inv.email}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Chip size="sm" variant="flat" color={meta.color}>{meta.label}</Chip>
                      {canRevoke && (
                        <Button size="sm" variant="bordered" onPress={() => setToRevoke(inv)}>
                          Revocar
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CardBody>

      <ConfirmModal
        isOpen={confirmRegen}
        onClose={() => setConfirmRegen(false)}
        onConfirm={doRegenerate}
        isLoading={regenerate.isPending}
        title="Generar un link nuevo"
        message="El link anterior deja de funcionar. Quienes ya aceptaron siguen en el turno."
        confirmLabel="Generar link nuevo"
        confirmColor="primary"
      />
      <ConfirmModal
        isOpen={!!toRevoke}
        onClose={() => setToRevoke(null)}
        onConfirm={doRevoke}
        isLoading={revoke.isPending}
        title="Revocar invitación"
        message={
          toRevoke?.status === "ACCEPTED"
            ? "Esta persona pierde su lugar en el turno."
            : "Esta persona ya no va a poder aceptar la invitación."
        }
        confirmLabel="Revocar"
      />
    </Card>
  );
}
