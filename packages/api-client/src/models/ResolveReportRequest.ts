/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
export type ResolveReportRequest = {
    action: ResolveReportRequest.action;
    note?: (string | null);
};
export namespace ResolveReportRequest {
    export enum action {
        WARN = 'warn',
        SUSPEND = 'suspend',
        DISMISS = 'dismiss',
    }
}

