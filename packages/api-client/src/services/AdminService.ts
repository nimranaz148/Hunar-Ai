/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { AdminAgentRunDetailResponse } from '../models/AdminAgentRunDetailResponse';
import type { AdminCreateUserRequest } from '../models/AdminCreateUserRequest';
import type { AdminCreateUserResponse } from '../models/AdminCreateUserResponse';
import type { AdminResetPasswordResponse } from '../models/AdminResetPasswordResponse';
import type { AdminUpdateUserRequest } from '../models/AdminUpdateUserRequest';
import type { AdminUserResponse } from '../models/AdminUserResponse';
import type { AgoraUsageResponse } from '../models/AgoraUsageResponse';
import type { CohortDashboardResponse } from '../models/CohortDashboardResponse';
import type { FeatureFlagResponse } from '../models/FeatureFlagResponse';
import type { KillSwitchResponse } from '../models/KillSwitchResponse';
import type { ManualPaymentConfirmRequest } from '../models/ManualPaymentConfirmRequest';
import type { ManualPaymentItemResponse } from '../models/ManualPaymentItemResponse';
import type { ManualPaymentRejectRequest } from '../models/ManualPaymentRejectRequest';
import type { ManualPayoutRequest } from '../models/ManualPayoutRequest';
import type { MentorApprovalActionResponse } from '../models/MentorApprovalActionResponse';
import type { MentorStatsResponse } from '../models/MentorStatsResponse';
import type { MentorVerificationCheckItem } from '../models/MentorVerificationCheckItem';
import type { NudgeStalledBusinessResponse } from '../models/NudgeStalledBusinessResponse';
import type { PaginatedResponse_AdminAgentRunResponse_ } from '../models/PaginatedResponse_AdminAgentRunResponse_';
import type { PaginatedResponse_AdminUserResponse_ } from '../models/PaginatedResponse_AdminUserResponse_';
import type { PaginatedResponse_ClientErrorResponse_ } from '../models/PaginatedResponse_ClientErrorResponse_';
import type { PaginatedResponse_dict_str__object__ } from '../models/PaginatedResponse_dict_str__object__';
import type { PaymentLedgerItemResponse } from '../models/PaymentLedgerItemResponse';
import type { PendingMentorApplicationItem } from '../models/PendingMentorApplicationItem';
import type { PilotDashboardResponse } from '../models/PilotDashboardResponse';
import type { SettingsResponse } from '../models/SettingsResponse';
import type { StalledListResponse } from '../models/StalledListResponse';
import type { StatsRecomputeResponse } from '../models/StatsRecomputeResponse';
import type { TierOverrideRequest } from '../models/TierOverrideRequest';
import type { UpdateFeatureFlagsRequest } from '../models/UpdateFeatureFlagsRequest';
import type { UpdateSettingsRequest } from '../models/UpdateSettingsRequest';
import type { UpdateVerificationCheckRequest } from '../models/UpdateVerificationCheckRequest';
import type { UsageStatsResponse } from '../models/UsageStatsResponse';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class AdminService {
    /**
     * Get Admin Users
     * List users with pagination and role/status filtering.
     * @returns PaginatedResponse_AdminUserResponse_ Successful Response
     * @throws ApiError
     */
    public static getAdminUsersApiV1AdminUsersGet({
        role,
        status,
        page = 1,
        pageSize = 20,
    }: {
        role?: (string | null),
        status?: (string | null),
        page?: number,
        pageSize?: number,
    }): CancelablePromise<PaginatedResponse_AdminUserResponse_> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/users',
            query: {
                'role': role,
                'status': status,
                'page': page,
                'page_size': pageSize,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Create User
     * Create a user with an auto-generated temporary password.
     * @returns AdminCreateUserResponse Successful Response
     * @throws ApiError
     */
    public static createUserApiV1AdminUsersPost({
        requestBody,
    }: {
        requestBody: AdminCreateUserRequest,
    }): CancelablePromise<AdminCreateUserResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/admin/users',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Update User
     * Modify user role, active status, or name.
     * @returns AdminUserResponse Successful Response
     * @throws ApiError
     */
    public static updateUserApiV1AdminUsersUserIdPatch({
        userId,
        requestBody,
    }: {
        userId: string,
        requestBody: AdminUpdateUserRequest,
    }): CancelablePromise<AdminUserResponse> {
        return __request(OpenAPI, {
            method: 'PATCH',
            url: '/api/v1/admin/users/{user_id}',
            path: {
                'user_id': userId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Reset User Password
     * Reset user password and force change on next login.
     * @returns AdminResetPasswordResponse Successful Response
     * @throws ApiError
     */
    public static resetUserPasswordApiV1AdminUsersUserIdResetPasswordPost({
        userId,
    }: {
        userId: string,
    }): CancelablePromise<AdminResetPasswordResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/admin/users/{user_id}/reset-password',
            path: {
                'user_id': userId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get Audit Logs
     * Retrieve paginated audit entries with filtering.
     * @returns PaginatedResponse_dict_str__object__ Successful Response
     * @throws ApiError
     */
    public static getAuditLogsApiV1AdminAuditGet({
        actorId,
        action,
        from,
        to,
        page = 1,
        pageSize = 20,
    }: {
        actorId?: (string | null),
        action?: (string | null),
        from?: (string | null),
        to?: (string | null),
        page?: number,
        pageSize?: number,
    }): CancelablePromise<PaginatedResponse_dict_str__object__> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/audit',
            query: {
                'actor_id': actorId,
                'action': action,
                'from': from,
                'to': to,
                'page': page,
                'page_size': pageSize,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Export Audit Logs
     * Download filtered audit logs as CSV stream.
     * @returns any Successful Response
     * @throws ApiError
     */
    public static exportAuditLogsApiV1AdminAuditExportGet({
        actorId,
        action,
        from,
        to,
    }: {
        actorId?: (string | null),
        action?: (string | null),
        from?: (string | null),
        to?: (string | null),
    }): CancelablePromise<any> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/audit/export',
            query: {
                'actor_id': actorId,
                'action': action,
                'from': from,
                'to': to,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get Agent Runs
     * Retrieve paginated agent runs for monitoring.
     * @returns PaginatedResponse_AdminAgentRunResponse_ Successful Response
     * @throws ApiError
     */
    public static getAgentRunsApiV1AdminRunsGet({
        workflow,
        status,
        userId,
        page = 1,
        pageSize = 20,
    }: {
        workflow?: (string | null),
        status?: (string | null),
        userId?: (string | null),
        page?: number,
        pageSize?: number,
    }): CancelablePromise<PaginatedResponse_AdminAgentRunResponse_> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/runs',
            query: {
                'workflow': workflow,
                'status': status,
                'user_id': userId,
                'page': page,
                'page_size': pageSize,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get Run Detail
     * Retrieve a single agent workflow run along with all child span steps.
     * @returns AdminAgentRunDetailResponse Successful Response
     * @throws ApiError
     */
    public static getRunDetailApiV1AdminRunsRunIdGet({
        runId,
    }: {
        runId: string,
    }): CancelablePromise<AdminAgentRunDetailResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/runs/{run_id}',
            path: {
                'run_id': runId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Read System Settings
     * Read all configuration settings.
     * @returns SettingsResponse Successful Response
     * @throws ApiError
     */
    public static readSystemSettingsApiV1AdminSettingsGet(): CancelablePromise<SettingsResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/settings',
        });
    }
    /**
     * Modify System Settings
     * Modify operational settings with audit log.
     * @returns SettingsResponse Successful Response
     * @throws ApiError
     */
    public static modifySystemSettingsApiV1AdminSettingsPatch({
        requestBody,
    }: {
        requestBody: UpdateSettingsRequest,
    }): CancelablePromise<SettingsResponse> {
        return __request(OpenAPI, {
            method: 'PATCH',
            url: '/api/v1/admin/settings',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Toggle Agent Kill Switch
     * Toggle emergency kill switch.
     * @returns KillSwitchResponse Successful Response
     * @throws ApiError
     */
    public static toggleAgentKillSwitchApiV1AdminKillSwitchPost(): CancelablePromise<KillSwitchResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/admin/kill-switch',
        });
    }
    /**
     * Get Pending Mentor Applications
     * Retrieve all pending mentor applications awaiting review (F-030 / PRD §10 W-006).
     * @returns PendingMentorApplicationItem Successful Response
     * @throws ApiError
     */
    public static getPendingMentorApplicationsApiV1AdminMentorsPendingGet(): CancelablePromise<Array<PendingMentorApplicationItem>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/mentors/pending',
        });
    }
    /**
     * Approve Mentor Application
     * Approve a mentor application, unlock Pro panel, and record audit log (F-030).
     * @returns MentorApprovalActionResponse Successful Response
     * @throws ApiError
     */
    public static approveMentorApplicationApiV1AdminMentorsMentorIdApprovePost({
        mentorId,
    }: {
        mentorId: string,
    }): CancelablePromise<MentorApprovalActionResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/admin/mentors/{mentor_id}/approve',
            path: {
                'mentor_id': mentorId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Decline Mentor Application
     * Decline a mentor application and record audit log (F-030).
     * @returns MentorApprovalActionResponse Successful Response
     * @throws ApiError
     */
    public static declineMentorApplicationApiV1AdminMentorsMentorIdDeclinePost({
        mentorId,
        reason,
    }: {
        mentorId: string,
        /**
         * Optional decline reason
         */
        reason?: (string | null),
    }): CancelablePromise<MentorApprovalActionResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/admin/mentors/{mentor_id}/decline',
            path: {
                'mentor_id': mentorId,
            },
            query: {
                'reason': reason,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get mentor verification checklist (v3 Phase 3)
     * Retrieve full verification checklist status for a mentor.
     * @returns MentorVerificationCheckItem Successful Response
     * @throws ApiError
     */
    public static getVerificationChecksApiV1AdminMentorsMentorIdChecksGet({
        mentorId,
    }: {
        mentorId: string,
    }): CancelablePromise<Array<MentorVerificationCheckItem>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/mentors/{mentor_id}/checks',
            path: {
                'mentor_id': mentorId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Update mentor verification check (v3 Phase 3)
     * Update check status (passed/failed/pending) and note for a mentor check.
     * @returns MentorVerificationCheckItem Successful Response
     * @throws ApiError
     */
    public static updateVerificationCheckApiV1AdminMentorsMentorIdChecksCheckKeyPut({
        mentorId,
        checkKey,
        requestBody,
    }: {
        mentorId: string,
        checkKey: string,
        requestBody: UpdateVerificationCheckRequest,
    }): CancelablePromise<MentorVerificationCheckItem> {
        return __request(OpenAPI, {
            method: 'PUT',
            url: '/api/v1/admin/mentors/{mentor_id}/checks/{check_key}',
            path: {
                'mentor_id': mentorId,
                'check_key': checkKey,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * List manual payments and receipts (v3 Phase 3)
     * List all manual mode bookings with receipts or payout workflows.
     * @returns ManualPaymentItemResponse Successful Response
     * @throws ApiError
     */
    public static listPaymentsAdminApiV1AdminPaymentsGet(): CancelablePromise<Array<ManualPaymentItemResponse>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/payments',
        });
    }
    /**
     * Confirm manual payment receipt (v3 Phase 3)
     * Admin confirms uploaded receipt, transitioning booking payment to held and creating charge ledger entry.
     * @returns ManualPaymentItemResponse Successful Response
     * @throws ApiError
     */
    public static confirmPaymentAdminApiV1AdminPaymentsBookingIdConfirmPost({
        bookingId,
        requestBody,
    }: {
        bookingId: string,
        requestBody: ManualPaymentConfirmRequest,
    }): CancelablePromise<ManualPaymentItemResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/admin/payments/{booking_id}/confirm',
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
     * Reject manual payment receipt (v3 Phase 3)
     * Admin rejects invalid or illegible payment receipt with a reason.
     * @returns ManualPaymentItemResponse Successful Response
     * @throws ApiError
     */
    public static rejectPaymentAdminApiV1AdminPaymentsBookingIdRejectPost({
        bookingId,
        requestBody,
    }: {
        bookingId: string,
        requestBody: ManualPaymentRejectRequest,
    }): CancelablePromise<ManualPaymentItemResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/admin/payments/{booking_id}/reject',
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
     * Mark mentor payout reference (v3 Phase 3)
     * Admin marks mentor payout as paid with bank/Easypaisa reference number.
     * @returns ManualPaymentItemResponse Successful Response
     * @throws ApiError
     */
    public static markPayoutAdminApiV1AdminPaymentsBookingIdPayoutPost({
        bookingId,
        requestBody,
    }: {
        bookingId: string,
        requestBody: ManualPayoutRequest,
    }): CancelablePromise<ManualPaymentItemResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/admin/payments/{booking_id}/payout',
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
     * View complete payments audit ledger (v3 Phase 3)
     * Retrieve full append-only payment ledger for all charges, refunds, and payouts.
     * @returns PaymentLedgerItemResponse Successful Response
     * @throws ApiError
     */
    public static getPaymentLedgerAdminApiV1AdminPaymentsLedgerGet(): CancelablePromise<Array<PaymentLedgerItemResponse>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/payments/ledger',
        });
    }
    /**
     * Get Admin Cohort Dashboard
     * Retrieve aggregate cohort conversion funnel, KPIs, and stalled business alerts.
     * @returns CohortDashboardResponse Successful Response
     * @throws ApiError
     */
    public static getAdminCohortDashboardApiV1AdminCohortDashboardGet({
        programId,
    }: {
        /**
         * Optional program/cohort filter UUID
         */
        programId?: (string | null),
    }): CancelablePromise<CohortDashboardResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/cohort/dashboard',
            query: {
                'program_id': programId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get Admin Stalled Businesses
     * Retrieve full paginated and filterable stalled businesses list (PRD §13.2 line 1071 / F-029).
     * @returns StalledListResponse Successful Response
     * @throws ApiError
     */
    public static getAdminStalledBusinessesApiV1AdminCohortStalledGet({
        programId,
        reasonFilter,
        search,
        page = 1,
        pageSize = 20,
    }: {
        /**
         * Optional program/cohort filter UUID
         */
        programId?: (string | null),
        /**
         * Filter by stalled cause ('all', 'no_post', 'no_metrics', 'overdue_tasks')
         */
        reasonFilter?: (string | null),
        /**
         * Search by business name, owner name, or owner email
         */
        search?: (string | null),
        /**
         * Page number
         */
        page?: number,
        /**
         * Items per page
         */
        pageSize?: number,
    }): CancelablePromise<StalledListResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/cohort/stalled',
            query: {
                'program_id': programId,
                'reason_filter': reasonFilter,
                'search': search,
                'page': page,
                'page_size': pageSize,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Trigger Admin Stalled Nudge
     * Record an administrator outreach/nudge event and log to audit trail (F-029).
     * @returns NudgeStalledBusinessResponse Successful Response
     * @throws ApiError
     */
    public static triggerAdminStalledNudgeApiV1AdminCohortStalledBusinessIdNudgePost({
        businessId,
    }: {
        businessId: string,
    }): CancelablePromise<NudgeStalledBusinessResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/admin/cohort/stalled/{business_id}/nudge',
            path: {
                'business_id': businessId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get Admin Feature Flags
     * Retrieve all system feature flags for super admin management (F-036).
     * @returns FeatureFlagResponse Successful Response
     * @throws ApiError
     */
    public static getAdminFeatureFlagsApiV1AdminFeatureFlagsGet(): CancelablePromise<Array<FeatureFlagResponse>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/feature-flags',
        });
    }
    /**
     * Modify Admin Feature Flags
     * Update one or more feature flags, record feature_flag.changed audit log, and return list.
     * @returns FeatureFlagResponse Successful Response
     * @throws ApiError
     */
    public static modifyAdminFeatureFlagsApiV1AdminFeatureFlagsPatch({
        requestBody,
    }: {
        requestBody: UpdateFeatureFlagsRequest,
    }): CancelablePromise<Array<FeatureFlagResponse>> {
        return __request(OpenAPI, {
            method: 'PATCH',
            url: '/api/v1/admin/feature-flags',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get System Usage Stats
     * Retrieve system-wide usage metrics, run activity, latencies, and top users (Task 54 / F-037 / D-004).
     * @returns UsageStatsResponse Successful Response
     * @throws ApiError
     */
    public static getSystemUsageStatsApiV1AdminUsageGet(): CancelablePromise<UsageStatsResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/usage',
        });
    }
    /**
     * Get Admin Agora Usage
     * Retrieve monthly Agora RTC minutes usage and 70% free tier warning guard.
     * @returns AgoraUsageResponse Successful Response
     * @throws ApiError
     */
    public static getAdminAgoraUsageApiV1AdminAgoraUsageGet(): CancelablePromise<AgoraUsageResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/agora/usage',
        });
    }
    /**
     * Get Admin Pilot Dashboard
     * Retrieve pilot cohort conversion funnel, engagement stats, and participants.
     * @returns PilotDashboardResponse Successful Response
     * @throws ApiError
     */
    public static getAdminPilotDashboardApiV1AdminPilotDashboardGet(): CancelablePromise<PilotDashboardResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/pilot/dashboard',
        });
    }
    /**
     * Get Admin Pilot Client Errors
     * Retrieve captured client-side frontend errors for pilot cohort monitoring.
     * @returns PaginatedResponse_ClientErrorResponse_ Successful Response
     * @throws ApiError
     */
    public static getAdminPilotClientErrorsApiV1AdminPilotErrorsGet({
        page = 1,
        pageSize = 50,
    }: {
        /**
         * Page number
         */
        page?: number,
        /**
         * Items per page
         */
        pageSize?: number,
    }): CancelablePromise<PaginatedResponse_ClientErrorResponse_> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/pilot/errors',
            query: {
                'page': page,
                'page_size': pageSize,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Trigger Stats Recompute
     * Manually trigger nightly batch job to recompute mentor and founder track records (Task 100).
     * @returns StatsRecomputeResponse Successful Response
     * @throws ApiError
     */
    public static triggerStatsRecomputeApiV1AdminStatsRecomputePost(): CancelablePromise<StatsRecomputeResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/admin/stats/recompute',
        });
    }
    /**
     * Set Mentor Tier Override
     * Manually override a mentor's tier with audit logging and notification (Task 101).
     * @returns MentorStatsResponse Successful Response
     * @throws ApiError
     */
    public static setMentorTierOverrideApiV1AdminMentorsMentorIdTierOverridePost({
        mentorId,
        requestBody,
    }: {
        mentorId: string,
        requestBody: TierOverrideRequest,
    }): CancelablePromise<MentorStatsResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/admin/mentors/{mentor_id}/tier-override',
            path: {
                'mentor_id': mentorId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * List Suspicious Mentors
     * List mentors flagged for suspicious anti-gaming patterns (Task 102).
     * @returns MentorStatsResponse Successful Response
     * @throws ApiError
     */
    public static listSuspiciousMentorsApiV1AdminMentorsSuspiciousGet(): CancelablePromise<Array<MentorStatsResponse>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/mentors/suspicious',
        });
    }
}
