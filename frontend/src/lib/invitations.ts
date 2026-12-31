/**
 * Invitaciones a reservas: tipos, validaciones y textos (funciones puras, sin React).
 * Las claves de los tipos replican lo que arman las RPC de la migración 114.
 */
import { formatDateShortAr, formatTimeAr } from "@/lib/datetime"
import { translateError } from "@/lib/error-messages"

/** Estado guardado en la base. */
export type InvitationStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "LEFT" | "REVOKED"
/** Estado que devuelven las RPC: VENCIDA = pendiente con el turno ya empezado. */
export type EffectiveStatus = InvitationStatus | "EXPIRED"
export type InvitationSource = "EMAIL" | "LINK"
export type RevokedReason = "OWNER" | "BOOKING_CANCELLED"
export type InvitationViewer = "owner" | "invitee"
export type InvitationChipColor =
  | "default"
  | "primary"
  | "secondary"
  | "success"
  | "warning"
  | "danger"

/** Fila de la lista del titular (`booking_invitations_owner`). */
export interface OwnerInvitation {
  id: string
  source: InvitationSource
  /** Solo en las de email. */
  email: string | null
  /** Solo si la persona ya respondió y tiene cuenta. */
  name: string | null
  status: EffectiveStatus
  revokedReason: RevokedReason | null
  respondedAt: string | null
}

export interface OwnerInvitationsData {
  /** null = la cancha no tiene límite. */
  capacity: number | null
  /** Titular + aceptados. */
  occupied: number
  canInvite: boolean
  blockedReason: "UNPAID" | "CLOSED" | null
  /** Token del link activo (null si todavía no se creó). */
  link: string | null
  invitations: OwnerInvitation[]
}

/** Ítem de `my_booking_invitations` y base del detalle. */
export interface MyInvitation {
  id: string
  status: EffectiveStatus
  revokedReason: RevokedReason | null
  facilityName: string
  venueName: string
  startDatetime: string
  endDatetime: string
  organizerName: string | null
  /** null = sin límite. */
  freeSpots: number | null
  canAccept: boolean
  canDecline: boolean
  canLeave: boolean
  overlap: boolean
  readOnly: boolean
  /** Foto de la cancha (Supabase Storage), si tiene. */
  imageUrl: string | null
  sportName: string | null
  /** null = sin límite. */
  capacity: number | null
  /** Titular + aceptados. */
  occupied: number
}

export interface MyInvitationsData {
  /** Hora del servidor: se manda al marcar como visto. */
  fetchedAt: string
  items: MyInvitation[]
}

export interface InvitationGuest {
  name: string | null
  isOrganizer: boolean
}

/** `booking_invitation_detail`: igual que el ítem, con los jugadores (solo si aceptó). */
export interface InvitationDetail extends MyInvitation {
  guests: InvitationGuest[] | null
}

/** `booking_invitation_by_token`: sin datos si no está disponible. */
export type TokenInfo =
  | { available: false }
  | {
      available: true
      facilityName: string
      venueName: string
      startDatetime: string
      endDatetime: string
      organizerName: string | null
      freeSpots: number | null
      myStatus: EffectiveStatus | null
      invitationId: string | null
      isOwner: boolean
      canAccept: boolean
      canDecline: boolean
      canLeave: boolean
      overlap: boolean
    imageUrl: string | null
    sportName: string | null
    capacity: number | null
    occupied: number
    }

export const INVITATION_MAX = 50

export const normalizeEmail = (s: string): string => s.trim().toLowerCase()

// Misma regla que invitation_email_ok en la base.
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export function isValidInviteEmail(s: string): boolean {
  const e = normalizeEmail(s)
  return e.length <= 254 && EMAIL_RE.test(e)
}

export const isPlausibleToken = (s: string): boolean => /^[0-9a-f]{64}$/.test(s)

export const invitationUrl = (origin: string, token: string): string =>
  `${origin}/invitacion/${token}`

export function invitationShareText(p: {
  facilityName: string
  startDatetime: string
  url: string
}): string {
  return `¡Te invito a jugar! ${p.facilityName}, ${formatDateShortAr(p.startDatetime)} a las ${formatTimeAr(p.startDatetime)}. Sumate desde acá: ${p.url}`
}

export function invitationStatusMeta(
  status: EffectiveStatus,
  revokedReason: RevokedReason | null,
  viewer: InvitationViewer,
): { label: string; color: InvitationChipColor } {
  switch (status) {
    case "PENDING":
      return { label: "Pendiente", color: "warning" }
    case "ACCEPTED":
      return { label: "Aceptada", color: "success" }
    case "DECLINED":
      return { label: "Rechazada", color: "default" }
    case "LEFT":
      return { label: viewer === "owner" ? "Salió" : "Saliste", color: "default" }
    case "EXPIRED":
      return { label: "Vencida", color: "default" }
    case "REVOKED":
      if (revokedReason === "BOOKING_CANCELLED") {
        return { label: "Reserva cancelada", color: "danger" }
      }
      return { label: "Revocada", color: "danger" }
  }
}

/** Reparte cada ítem en exactamente un grupo. */
export function groupInvitations<T extends { status: EffectiveStatus; readOnly: boolean }>(
  items: T[],
): { pending: T[]; accepted: T[]; history: T[] } {
  const pending: T[] = []
  const accepted: T[] = []
  const history: T[] = []
  for (const it of items) {
    if (it.status === "PENDING") pending.push(it)
    else if (it.status === "ACCEPTED" && !it.readOnly) accepted.push(it)
    else history.push(it)
  }
  return { pending, accepted, history }
}

export function placesLabel(occupied: number, capacity: number | null): string {
  if (capacity === null || capacity === undefined) {
    return `${occupied} ${occupied === 1 ? "lugar" : "lugares"}`
  }
  return `${occupied} de ${capacity} ${capacity === 1 ? "lugar" : "lugares"}`
}

/** Catálogo de los mensajes de la base (espejo de los RAISE EXCEPTION). */
export const INVITATION_MESSAGES = {
  noPermission: "No tenés permiso para invitar a esta reserva",
  closed: "Ya no se puede invitar a esta reserva",
  noSpots: "No quedan lugares disponibles",
  started: "El turno ya empezó",
  maxReached: "Llegaste al máximo de 50 invitaciones por reserva",
  alreadyInvited: "Esa persona ya está invitada",
  invalidEmail: "Ingresá un email válido",
  selfInvite: "No podés invitarte a vos mismo",
  notFound: "No encontramos esa invitación",
  linkUnavailable: "Este link ya no está disponible",
  ownBooking: "Esta es tu propia reserva",
  cannotJoin: "Ya no podés sumarte a esta reserva",
  unpaid: "Pagá la reserva para poder invitar jugadores",
  bookingUnavailable: "Esta reserva ya no está disponible",
  askAgain: "Pedile al organizador que te invite de nuevo",
  alreadyAccepted: "Ya aceptaste esta invitación. Si no podés ir, salí del turno",
  onlyLeaveAccepted: "Solo podés salir de un turno que aceptaste",
  notRegistered:
    "Esa persona no está registrada en SportBooking. Compartile el link por WhatsApp para que se registre",
} as const

export const INVITATION_FALLBACK = "No pudimos completar la acción. Probá de nuevo"

export function invitationErrorMessage(e: unknown): string {
  return translateError(e, INVITATION_FALLBACK)
}
