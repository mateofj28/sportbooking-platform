'use client'

// ============================================================
// hooks/use-school-money.ts
// Escuelas — Etapa 5 (migración 092): billetera de la escuela, pagos del admin general y estadísticas.
// Mismo esquema que use-trainer-money.ts: todo cuelga de ['wallet'], así pagar, rechazar o solicitar
// invalida todo junto.
// ============================================================

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { callRpc } from '@/lib/supabase-helpers'
import { toAppError } from '@/lib/error-messages'
import type { PayoutRequest } from '@/hooks/use-wallet'
import type { StatsRange } from '@/hooks/use-trainer-money'

const WALLET_KEY = ['wallet'] as const
const STALE = 60_000

async function rpc<T>(fn: string, params?: Record<string, unknown>): Promise<T> {
    const { data, error } = await callRpc<T>(fn, params)
    if (error) throw new Error(error)
    return data as T
}

export type SchoolLedgerKind = 'FEE_CREDIT' | 'SETTLEMENT'

export interface SchoolLedgerItem {
    id: string
    kind: SchoolLedgerKind
    amount: number
    detail: string
    createdAt: string
    /** Solo para el admin general. */
    commission: number | null
    transferRef: string | null
    receiptPath: string | null
}

export interface SchoolWallet {
    schoolId: string
    /** Cuotas cobradas − pagos recibidos. */
    pending: number
    reserved: number
    available: number
    /** Solo los administradores de la escuela pueden solicitar el pago. */
    canRequest: boolean
    thisMonth: number
    pendingRequest: { id: string; amount: number; requestedAt: string } | null
    requests: PayoutRequest[]
    total: number
    sumIn: number
    sumOut: number
    sumNet: number
    items: SchoolLedgerItem[]
}

export function useSchoolWallet(schoolId: string, f: { from: string; to: string; kind: string; page: number; size: number }, enabled = true) {
    return useQuery({
        queryKey: [...WALLET_KEY, 'school', schoolId, f],
        enabled: enabled && !!schoolId,
        placeholderData: keepPreviousData,
        queryFn: () => rpc<SchoolWallet>('school_wallet', {
            p_school: schoolId, p_from: f.from || null, p_to: f.to || null, p_kind: f.kind || 'ALL',
            p_page: f.page, p_size: f.size,
        }),
    })
}

export function useRequestSchoolPayout() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: ({ schoolId, amount }: { schoolId: string; amount: number | null }) =>
            rpc<{ id: string; amount: number }>('request_school_payout', { p_school: schoolId, p_amount: amount }),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: WALLET_KEY }),
    })
}

// ---------------------------------------------------------------
// Admin general
// ---------------------------------------------------------------

export interface SchoolBalance {
    schoolId: string
    schoolName: string
    balance: number
    reserved: number
    available: number
    earned: number
    commission: number
    lastPaidAt: string | null
}

export interface PendingSchoolPayout {
    id: string
    schoolId: string
    schoolName: string
    requestedBy: string | null
    amount: number
    requestedAt: string
}

export interface SchoolPayment {
    id: string
    schoolId: string
    schoolName: string
    amount: number
    paidAt: string
    transferRef: string | null
    receiptPath: string | null
    requested: boolean
}

export function useAdminSchoolBalances(schoolId: string | null, page: number, size = 20) {
    return useQuery({
        queryKey: [...WALLET_KEY, 'school-balances', schoolId, page, size],
        staleTime: STALE,
        placeholderData: keepPreviousData,
        queryFn: () => rpc<{ total: number; items: SchoolBalance[]; totals: { balance: number; reserved: number; available: number; commission: number } }>(
            'admin_school_balances', { p_school: schoolId, p_page: page, p_size: size }),
    })
}

export function useAdminSchoolPayoutRequests(schoolId: string | null) {
    return useQuery({
        queryKey: [...WALLET_KEY, 'school-payout-requests', schoolId],
        staleTime: STALE,
        placeholderData: keepPreviousData,
        queryFn: () => rpc<PendingSchoolPayout[]>('admin_school_payout_requests', { p_school: schoolId }),
    })
}

export function useAdminSchoolPayments(f: { schoolId: string | null; from: string; to: string; search: string; page: number; size: number }) {
    return useQuery({
        queryKey: [...WALLET_KEY, 'school-payments', f],
        staleTime: STALE,
        placeholderData: keepPreviousData,
        queryFn: () => rpc<{ total: number; sumAmount: number; items: SchoolPayment[] }>('admin_school_payments', {
            p_school: f.schoolId, p_from: f.from || null, p_to: f.to || null, p_search: f.search || null,
            p_page: f.page, p_size: f.size,
        }),
    })
}

export function useRejectSchoolPayout() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: ({ requestId, reason }: { requestId: string; reason: string }) =>
            rpc<{ id: string }>('reject_school_payout', { p_request: requestId, p_reason: reason }),
        onSuccess: () => queryClient.invalidateQueries({ queryKey: WALLET_KEY }),
    })
}

/** Pagar a una escuela (una solicitud o por cuenta propia). Comprobante en schools/<id>/. */
export function usePaySchool() {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: async ({ schoolId, amount, requestId, transferRef, file }: {
            schoolId: string; amount: number | null; requestId: string | null; transferRef: string; file: File | null
        }) => {
            let path: string | null = null
            if (file) {
                const ext = (file.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '')
                path = `schools/${schoolId}/${Date.now()}.${ext}`
                const { error: upErr } = await supabase.storage.from('settlement-receipts')
                    .upload(path, file, { upsert: false, contentType: file.type })
                if (upErr) throw toAppError(upErr, 'No se pudo subir el comprobante')
            }
            return rpc<{ settlement_id: string; amount: number }>('pay_school', {
                p_school: schoolId, p_amount: requestId ? null : amount, p_request: requestId,
                p_transfer_ref: transferRef.trim() || null, p_receipt_path: path,
            })
        },
        onSuccess: () => queryClient.invalidateQueries({ queryKey: WALLET_KEY }),
    })
}

// ---------------------------------------------------------------
// Estadísticas (una escuela: sus administradores o el admin general; todas: solo el admin general)
// ---------------------------------------------------------------

export interface SchoolStats {
    totals: {
        schools: number
        active: number
        waitlist: number
        pending: number
        droppedTotal: number
        approved: number
        dropped: number
        notUpToDate: number
        upToDate: number
        feesPaid: number
        feesPending: number
        feesOverdue: number
        attendanceRate: number | null
        classes: number
        earned: number
        commission: number | null
        revenue: number | null
    }
    byDivision: {
        divisionId: string; name: string; isActive: boolean; capacity: number; active: number; waitlist: number
        notUpToDate: number; classes: number; attendanceRate: number | null; earned: number
    }[] | null
    bySchool: { schoolId: string; name: string; active: number; waitlist: number; notUpToDate: number; earned: number; commission: number }[] | null
    byDay: { date: string; earned: number }[]
}

export function useSchoolStats(f: { schoolId: string | null; range: StatsRange; from: string; to: string }, enabled = true) {
    return useQuery({
        queryKey: ['school-stats', f],
        enabled: enabled && (f.range !== 'custom' || (!!f.from && !!f.to)),
        placeholderData: keepPreviousData,
        staleTime: 30_000,
        queryFn: () => rpc<SchoolStats>('get_school_stats', {
            p_school: f.schoolId, p_range: f.range,
            p_from: f.range === 'custom' ? f.from : null, p_to: f.range === 'custom' ? f.to : null,
        }),
    })
}

export interface AdminSchoolStudent {
    enrollmentId: string
    status: 'ACTIVE' | 'DROPPED'
    schoolId: string
    schoolName: string
    divisionName: string | null
    studentName: string
    dni: string
    age: number | null
    guardianName: string | null
    since: string | null
    endedAt: string | null
    upToDate: boolean
}

export type StudentStatusFilter = 'ACTIVE' | 'DROPPED' | 'ALL'
export type StudentDebtFilter = 'ALL' | 'UP_TO_DATE' | 'OVERDUE'

/** Listado de alumnos de todas las escuelas (admin general, Req. 13.2). */
export function useAdminSchoolStudents(f: {
    schoolId: string | null; status: StudentStatusFilter; debt: StudentDebtFilter; search: string; page: number; size: number
}) {
    return useQuery({
        queryKey: ['admin-school-students', f],
        placeholderData: keepPreviousData,
        staleTime: 30_000,
        queryFn: () => rpc<{
            total: number
            counts: { active: number; dropped: number; upToDate: number; notUpToDate: number }
            items: AdminSchoolStudent[]
        }>('admin_school_students', {
            p_school: f.schoolId, p_status: f.status, p_debt: f.debt, p_search: f.search || null,
            p_page: f.page, p_size: f.size,
        }),
    })
}
