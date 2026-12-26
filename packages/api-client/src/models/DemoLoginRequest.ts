/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * One-click demo sign-in: which demo account to open. There is no admin demo.
 */
export type DemoLoginRequest = {
    role: DemoLoginRequest.role;
};
export namespace DemoLoginRequest {
    export enum role {
        ENTREPRENEUR = 'entrepreneur',
        MENTOR = 'mentor',
    }
}

