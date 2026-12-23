/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * System-wide operational thresholds and flags.
 */
export type SettingsResponse = {
    agent_max_concurrent?: number;
    agent_per_user_daily_limit?: number;
    agent_kill_switch?: boolean;
    rate_limit_per_minute?: number;
    payment_account_title?: string;
    payment_jazzcash_number?: string;
    payment_easypaisa_number?: string;
    payment_bank_name?: string;
    payment_bank_iban?: string;
};

