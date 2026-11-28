export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "INVALID_JSON"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "FK_CONFLICT"
  | "VAULT_LOCKED"
  | "RATE_LIMITED"
  | "CRYPTO_ERROR"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_ERROR";

export interface ValidationIssueItem {
  path: string;
  message: string;
}

export interface ApiErrorShape {
  error: string;
  code?: ErrorCode;
  issues?: ValidationIssueItem[];
  locked?: boolean;
}
