/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Admin Agora RTC minutes consumption and 70% threshold guard (v3 Phase 4).
 */
export type AgoraUsageResponse = {
    month: string;
    total_minutes_used: number;
    free_allowance_minutes?: number;
    percentage_used: number;
    warning_threshold_percent?: number;
    is_warning: boolean;
    disclaimer?: string;
};

