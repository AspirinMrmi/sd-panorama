export type ApplicationErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "VERSION_CONFLICT"
  | "PROJECT_CODE_EXISTS"
  | "PROJECT_HAS_OPEN_NODES"
  | "PROJECT_HAS_PROGRESS"
  | "COMPLETED_PROJECT_LOCKED"
  | "SAVE_FAILED";

export class ApplicationError extends Error {
  constructor(readonly code: ApplicationErrorCode) {
    super(code);
    this.name = "ApplicationError";
  }
}

export function isApplicationError(error: unknown): error is ApplicationError {
  return error instanceof ApplicationError;
}
