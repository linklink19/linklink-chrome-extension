/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
export type PaddleInfo = {
    customer_id: string;
    customer_token: string;
    customer_token_expires_at: string;
    paddle_environment: PaddleInfo.paddle_environment;
    paddle_public_key: string;
    paddle_vendor_id: number;
    price_id: string;
};
export namespace PaddleInfo {
    export enum paddle_environment {
        SANDBOX = 'sandbox',
        PRODUCTION = 'production',
    }
}

