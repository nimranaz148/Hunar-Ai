/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Request to update system operational settings.
 */
export type UpdateSettingsRequest = {
    agent_max_concurrent?: (number | null);
    agent_per_user_daily_limit?: (number | null);
    agent_kill_switch?: (boolean | null);
    rate_limit_per_minute?: (number | null);
    payment_account_title?: (string | null);
    payment_jazzcash_number?: (string | null);
    payment_easypaisa_number?: (string | null);
    payment_bank_name?: (string | null);
    payment_bank_iban?: (string | null);
};

