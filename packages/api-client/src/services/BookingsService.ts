/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { AddToPlanResponse } from '../models/AddToPlanResponse';
import type { BookingCreateRequest } from '../models/BookingCreateRequest';
import type { BookingDetailResponse } from '../models/BookingDetailResponse';
import type { BookingReviewRequest } from '../models/BookingReviewRequest';
import type { BookingUpdateRequest } from '../models/BookingUpdateRequest';
import type { MeetingLinkUpdateRequest } from '../models/MeetingLinkUpdateRequest';
import type { PaginatedResponse_BookingItemResponse_ } from '../models/PaginatedResponse_BookingItemResponse_';
import type { PaymentAccountsResponse } from '../models/PaymentAccountsResponse';
import type { PresenceActionRequest } from '../models/PresenceActionRequest';
import type { ReceiptUploadRequest } from '../models/ReceiptUploadRequest';
import type { ReminderProcessResponse } from '../models/ReminderProcessResponse';
import type { RoomTokenResponse } from '../models/RoomTokenResponse';
import type { SessionNotesCreateRequest } from '../models/SessionNotesCreateRequest';
import type { SessionPresenceResponse } from '../models/SessionPresenceResponse';
import type { SessionSummaryResponse } from '../models/SessionSummaryResponse';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class BookingsService {
    /**
     * Book a mentor service (F-019)
     * Create a new booking and hold simulated payment in escrow.
     * @returns BookingDetailResponse Successful Response
     * @throws ApiError
     */
    public static bookMentorServiceApiV1BookingsPost({
        requestBody,
    }: {
        requestBody: BookingCreateRequest,
    }): CancelablePromise<BookingDetailResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/bookings',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * List bookings (F-019, F-020)
     * Retrieve bookings scoped by participant role.
     * @returns PaginatedResponse_BookingItemResponse_ Successful Response
     * @throws ApiError
     */
    public static listUserBookingsApiV1BookingsGet({
        page = 1,
        pageSize = 20,
        status,
    }: {
        /**
         * Page number
         */
        page?: number,
        /**
         * Items per page
         */
        pageSize?: number,
        /**
         * Filter by booking status
         */
        status?: (string | null),
    }): CancelablePromise<PaginatedResponse_BookingItemResponse_> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/bookings',
            query: {
                'page': page,
                'page_size': pageSize,
                'status': status,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Manual payment accounts (where to send a payment)
     * @returns PaymentAccountsResponse Successful Response
     * @throws ApiError
     */
    public static readPaymentAccountsApiV1BookingsPaymentAccountsGet(): CancelablePromise<PaymentAccountsResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/bookings/payment-accounts',
        });
    }
    /**
     * Get booking detail (F-019)
     * Retrieve full detail of a booking if participant or super_admin.
     * @returns BookingDetailResponse Successful Response
     * @throws ApiError
     */
    public static getBookingDetailsApiV1BookingsBookingIdGet({
        bookingId,
    }: {
        bookingId: string,
    }): CancelablePromise<BookingDetailResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/bookings/{booking_id}',
            path: {
                'booking_id': bookingId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Update booking status or details (F-019, F-020)
     * Update booking status (cancel, accept, complete) or notes.
     * @returns BookingDetailResponse Successful Response
     * @throws ApiError
     */
    public static updateBookingDetailsApiV1BookingsBookingIdPatch({
        bookingId,
        requestBody,
    }: {
        bookingId: string,
        requestBody: BookingUpdateRequest,
    }): CancelablePromise<BookingDetailResponse> {
        return __request(OpenAPI, {
            method: 'PATCH',
            url: '/api/v1/bookings/{booking_id}',
            path: {
                'booking_id': bookingId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Add mentor session notes and complete session (F-027 / PRD §10 W-005, §13.2)
     * Submit post-session advisory notes. Automatically marks booking as completed and releases escrow payment.
     * @returns BookingDetailResponse Successful Response
     * @throws ApiError
     */
    public static submitSessionNotesApiV1BookingsBookingIdNotesPost({
        bookingId,
        requestBody,
    }: {
        bookingId: string,
        requestBody: SessionNotesCreateRequest,
    }): CancelablePromise<BookingDetailResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/bookings/{booking_id}/notes',
            path: {
                'booking_id': bookingId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Rate and review a completed mentoring session (F-041 / PRD §5, §10 W-005, §13.2)
     * Submit a 1-5 star review and optional comment for a completed mentoring session.
     * @returns BookingDetailResponse Successful Response
     * @throws ApiError
     */
    public static submitBookingReviewApiV1BookingsBookingIdReviewPost({
        bookingId,
        requestBody,
    }: {
        bookingId: string,
        requestBody: BookingReviewRequest,
    }): CancelablePromise<BookingDetailResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/bookings/{booking_id}/review',
            path: {
                'booking_id': bookingId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Update session meeting link and phone contact fallback (v3 Phase 3)
     * Mentor updates external meeting URL (Google Meet / Zoom) or phone number fallback.
     * @returns BookingDetailResponse Successful Response
     * @throws ApiError
     */
    public static updateBookingMeetingLinkApiV1BookingsBookingIdMeetingLinkPatch({
        bookingId,
        requestBody,
    }: {
        bookingId: string,
        requestBody: MeetingLinkUpdateRequest,
    }): CancelablePromise<BookingDetailResponse> {
        return __request(OpenAPI, {
            method: 'PATCH',
            url: '/api/v1/bookings/{booking_id}/meeting-link',
            path: {
                'booking_id': bookingId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Upload payment receipt for manual payment mode (v3 Phase 3)
     * Mentee submits screenshot URL / key of payment proof for admin review.
     * @returns BookingDetailResponse Successful Response
     * @throws ApiError
     */
    public static uploadPaymentReceiptApiV1BookingsBookingIdReceiptPost({
        bookingId,
        requestBody,
    }: {
        bookingId: string,
        requestBody: ReceiptUploadRequest,
    }): CancelablePromise<BookingDetailResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/bookings/{booking_id}/receipt',
            path: {
                'booking_id': bookingId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Generate Agora RTC session token (v3 Phase 4 Task 89)
     * Issue short-lived Agora RTC credentials strictly to booking participants within the join window.
     * @returns RoomTokenResponse Successful Response
     * @throws ApiError
     */
    public static getBookingRoomTokenApiV1BookingsBookingIdRoomTokenPost({
        bookingId,
    }: {
        bookingId: string,
    }): CancelablePromise<RoomTokenResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/bookings/{booking_id}/room/token',
            path: {
                'booking_id': bookingId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Log room join or leave presence and compute verified minutes (v3 Phase 4 Task 91)
     * Record live participant presence and recompute verified overlapping call minutes.
     * @returns SessionPresenceResponse Successful Response
     * @throws ApiError
     */
    public static postRoomPresenceApiV1BookingsBookingIdRoomPresencePost({
        bookingId,
        requestBody,
    }: {
        bookingId: string,
        requestBody: PresenceActionRequest,
    }): CancelablePromise<SessionPresenceResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/bookings/{booking_id}/room/presence',
            path: {
                'booking_id': bookingId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get room presence and delivery status (v3 Phase 4 Task 91)
     * Inspect participant presence, verified minutes, and delivery / no-show flag.
     * @returns SessionPresenceResponse Successful Response
     * @throws ApiError
     */
    public static getBookingRoomStatusApiV1BookingsBookingIdRoomStatusGet({
        bookingId,
    }: {
        bookingId: string,
    }): CancelablePromise<SessionPresenceResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/bookings/{booking_id}/room/status',
            path: {
                'booking_id': bookingId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Generate 3-5 action items from session notes via SessionSummaryAgent (v3 Phase 4 Task 94)
     * Run SessionSummaryAgent (with rule fallback) to extract actionable tasks for entrepreneur.
     * @returns SessionSummaryResponse Successful Response
     * @throws ApiError
     */
    public static triggerSessionSummaryApiV1BookingsBookingIdSummaryPost({
        bookingId,
    }: {
        bookingId: string,
    }): CancelablePromise<SessionSummaryResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/bookings/{booking_id}/summary',
            path: {
                'booking_id': bookingId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Add session action items to entrepreneur launch plan (v3 Phase 4 Task 94)
     * One-click addition of extracted session recommendations into the entrepreneur's launch plan.
     * @returns AddToPlanResponse Successful Response
     * @throws ApiError
     */
    public static addActionItemsToPlanApiV1BookingsBookingIdActionItemsAddToPlanPost({
        bookingId,
    }: {
        bookingId: string,
    }): CancelablePromise<AddToPlanResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/bookings/{booking_id}/action-items/add-to-plan',
            path: {
                'booking_id': bookingId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Process scheduled 24h and 15m session reminders (v3 Phase 4 Task 93)
     * Scan upcoming sessions and dispatch 24h / 15m reminder notifications.
     * @returns ReminderProcessResponse Successful Response
     * @throws ApiError
     */
    public static triggerSessionRemindersApiV1BookingsRemindersProcessPost(): CancelablePromise<ReminderProcessResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/bookings/reminders/process',
        });
    }
}
