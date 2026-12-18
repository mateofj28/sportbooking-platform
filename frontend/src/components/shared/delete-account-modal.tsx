"use client";

// Eliminar mi cuenta (migración 109 + Edge Function delete-account).
// No se borran filas: los datos personales se anonimizan y se bloquea el acceso; el historial (reservas, créditos,
// cuotas) queda sin nombre. Si hay algo pendiente (reservas próximas, escuela, cuotas) se explica y no se deja seguir.
import { Button, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner } from "@heroui/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import { useAuth } from "@/hooks/use-auth";
import { callRpc, invokeFunction } from "@/lib/supabase-helpers";
import { formatPoints } from "@/lib/points";
import { useAuthStore } from "@/stores/auth-store";
import { useToastStore } from "@/stores/toast-store";

const CONFIRM_WORD = "ELIMINAR";

interface DeletionStatus { canDelete: boolean; blockers: string[]; balance: number }

export function DeleteAccountModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
    const userId = useAuthStore((s) => s.user?.id);
    const { logout } = useAuth();
    const router = useRouter();
    const addToast = useToastStore((s) => s.addToast);
    const [password, setPassword] = useState("");
    const [word, setWord] = useState("");
    const [error, setError] = useState<string | null>(null);
    useEffect(() => { if (isOpen) { setPassword(""); setWord(""); setError(null); } }, [isOpen]);

    const { data: status, isLoading } = useQuery({
        queryKey: ["account-deletion-status", userId],
        enabled: isOpen && !!userId,
        staleTime: 0,
        queryFn: async () => {
            const { data, error: e } = await callRpc<DeletionStatus>("account_deletion_status");
            if (e) throw new Error(e);
            return data as DeletionStatus;
        },
    });

    const remove = useMutation({
        mutationFn: async () => {
            const { error: e } = await invokeFunction("delete-account", { password, confirm: CONFIRM_WORD });
            if (e) throw new Error(e);
        },
        onSuccess: async () => {
            onClose();
            addToast("Tu cuenta fue eliminada. Gracias por haber sido parte de SportBooking.", "info");
            await logout();
            router.replace("/");
        },
        onError: (e: Error) => setError(e.message),
    });

    const ready = word === CONFIRM_WORD && password.length > 0;

    return (
        <Modal isOpen={isOpen} onClose={() => !remove.isPending && onClose()} placement="center" scrollBehavior="inside">
            <ModalContent>
                <ModalHeader>Eliminar mi cuenta</ModalHeader>
                <ModalBody className="gap-4">
                    {isLoading || !status ? <div className="flex justify-center py-6"><Spinner /></div>
                        : !status.canDelete ? (
                            <>
                                <p className="text-sm">Todavía no podés eliminar tu cuenta:</p>
                                <ul className="list-disc space-y-1 pl-5 text-sm text-default-600">
                                    {status.blockers.map((b) => <li key={b}>{b}</li>)}
                                </ul>
                                <p className="text-xs text-default-500">Cuando lo resuelvas, volvé a intentarlo.</p>
                            </>
                        ) : (
                            <>
                                <div className="flex gap-3 rounded-xl bg-danger-50 p-3 text-sm text-danger-700">
                                    <ExclamationTriangleIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
                                    <p>Esta acción es definitiva: no se puede deshacer ni recuperar la cuenta.</p>
                                </div>
                                <ul className="list-disc space-y-1.5 pl-5 text-sm text-default-600">
                                    <li>Borramos tu nombre, DNI, teléfono, foto y email. No vas a poder volver a ingresar con esta cuenta.</li>
                                    <li>Tus reservas y movimientos pasados se conservan sin tu nombre, porque son registros de dinero que debemos guardar.</li>
                                    <li>
                                        {status.balance > 0
                                            ? <>Perdés tus <strong>{formatPoints(status.balance)}</strong> disponibles: los créditos no se devuelven en dinero ni se transfieren.</>
                                            : "No tenés créditos disponibles."}
                                    </li>
                                    <li>Podés volver a registrarte más adelante con el mismo email, pero empezás de cero.</li>
                                </ul>
                                <Input type="password" label="Tu contraseña" variant="bordered" autoComplete="current-password"
                                    value={password} onValueChange={(v) => { setPassword(v); setError(null); }} />
                                <Input label={`Escribí ${CONFIRM_WORD} para confirmar`} variant="bordered" autoComplete="off"
                                    value={word} onValueChange={(v) => { setWord(v); setError(null); }}
                                    isInvalid={!!error} errorMessage={error ?? undefined} />
                            </>
                        )}
                </ModalBody>
                <ModalFooter>
                    <Button variant="light" onPress={onClose} isDisabled={remove.isPending}>{status?.canDelete ? "Cancelar" : "Entendido"}</Button>
                    {status?.canDelete && (
                        <Button color="danger" isDisabled={!ready} isLoading={remove.isPending} onPress={() => remove.mutate()}>
                            Eliminar definitivamente
                        </Button>
                    )}
                </ModalFooter>
            </ModalContent>
        </Modal>
    );
}
