/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { ActionItemItem } from './ActionItemItem';
import type { BookingReviewResponse } from './BookingReviewResponse';
/**
 * Detailed booking view with full service context and payment state.
 */
export type BookingDetailResponse = {
    id: string;
    service_id: string;
    service_title: string;
    service_type: string;
    mentor_id: string;
    mentor_name: string;
    mentor_avatar_url?: (string | null);
    entrepreneur_id: string;
    entrepreneur_name: string;
    status: string;
    amount_pkr: number;
    duration_min: number;
    scheduled_at?: (string | null);
    created_at: string;
    payment_status: string;
    payment_mode?: string;
    receipt_status?: string;
    verified_minutes?: number;
    delivered?: boolean;
    no_show?: boolean;
    action_items?: (Array<ActionItemItem> | null);
    reminder_24h_sent?: boolean;
    reminder_15m_sent?: boolean;
    notes?: (string | null);
    session_notes?: (string | null);
    service_description: string;
    meeting_url?: (string | null);
    phone_contact?: (string | null);
    receipt_url?: (string | null);
    receipt_uploaded_at?: (string | null);
    receipt_note?: (string | null);
    review?: (BookingReviewResponse | null);
    updated_at?: (string | null);
};

