"use client";

// ============================================================
// components/shared/venue-profile-modal.tsx
// Perfil breve de un complejo en un modal (vista de cliente): foto, nombre, dirección,
// descripción y servicios. Se abre, por ejemplo, desde el lugar de una franja de un entrenador
// cuando está en un complejo registrado (trainer_slots.venue_id, migración 077).
// ============================================================

import { Chip, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Button, Spinner } from "@heroui/react";
import { MapPinIcon } from "@heroicons/react/24/outline";
import { MediaImage } from "@/components/shared/media-image";
import { amenityEmoji } from "@/lib/amenities";
import { useVenue } from "@/hooks/use-venues";

interface Props {
    /** Complejo a mostrar; null = cerrado. */
    venueId: string | null;
    onClose: () => void;
}

export function VenueProfileModal({ venueId, onClose }: Props) {
    const { data: venue, isLoading, isError } = useVenue(venueId ?? "");
    const where = venue ? [venue.address, venue.city, venue.state].filter(Boolean).join(", ") : "";
    const amenities = venue?.amenities ?? [];

    return (
        <Modal isOpen={!!venueId} onClose={onClose} placement="center" scrollBehavior="inside" size="lg"
            classNames={{ base: "overflow-hidden", closeButton: "z-10 bg-background/80 hover:bg-background" }}>
            <ModalContent>
                {isLoading ? (
                    <ModalBody className="flex items-center justify-center py-12"><Spinner /></ModalBody>
                ) : isError || !venue ? (
                    <>
                        <ModalHeader>Complejo</ModalHeader>
                        <ModalBody><p className="text-sm text-default-500">No pudimos cargar este complejo.</p></ModalBody>
                        <ModalFooter><Button variant="bordered" onPress={onClose}>Cerrar</Button></ModalFooter>
                    </>
                ) : (
                    <>
                        <MediaImage src={venue.imageUrl} alt={`Foto de ${venue.name}`} className="h-48 w-full" />
                        <ModalHeader className="flex-col items-start gap-1 pb-1">
                            <span className="text-xl font-bold leading-tight">{venue.name}</span>
                            {where && (
                                <span className="flex items-start gap-1.5 text-sm font-normal text-default-500">
                                    <MapPinIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                    {where}
                                </span>
                            )}
                        </ModalHeader>
                        <ModalBody className="gap-5 pb-2">
                            {venue.description && <p className="text-sm leading-6 text-default-600">{venue.description}</p>}
                            {amenities.length > 0 && (
                                <section aria-labelledby="servicios-complejo">
                                    <h3 id="servicios-complejo" className="text-sm font-semibold">Servicios</h3>
                                    <ul className="mt-2 flex flex-wrap gap-1.5">
                                        {amenities.map((a) => (
                                            <li key={a}>
                                                <Chip size="sm" variant="flat"
                                                    className="border border-default-200 bg-default-50 text-default-600"
                                                    startContent={<span className="text-sm leading-none" aria-hidden="true">{amenityEmoji(a)}</span>}>
                                                    {a}
                                                </Chip>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            )}
                        </ModalBody>
                        <ModalFooter>
                            <Button variant="bordered" onPress={onClose}>Cerrar</Button>
                        </ModalFooter>
                    </>
                )}
            </ModalContent>
        </Modal>
    );
}
