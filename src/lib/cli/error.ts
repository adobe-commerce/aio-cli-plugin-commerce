/** A sanitized operational failure with an explicit process exit status. */
export class InstanceError<TDetails extends object = object> extends Error {
  readonly code: string;
  readonly hint: string;
  readonly exitCode: number;
  readonly details?: TDetails;
  readonly retryable: boolean;
  readonly retryAfterMs?: number;
  readonly status?: number;

  constructor(
    code: string,
    message: string,
    hint: string,
    exitCode = 1,
    details?: TDetails,
    options: {
      serviceCode?: boolean;
      retryable?: boolean;
      retryAfterMs?: number;
      status?: number;
    } = {}
  ) {
    super(message);

    this.name = "InstanceError";

    this.code =
      options.serviceCode === true
        ? code
        : code.toLowerCase().replaceAll("_", "-");

    this.hint = hint;
    this.exitCode = exitCode;
    this.details = details;
    this.retryable = options.retryable ?? false;
    this.retryAfterMs = options.retryAfterMs;
    this.status = options.status;
  }
}
