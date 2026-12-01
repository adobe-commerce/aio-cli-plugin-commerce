export class InstanceError<TDetails extends object = object> extends Error {
  readonly code: string;
  readonly hint: string;
  readonly exitCode: number;
  readonly details?: TDetails;

  constructor(
    code: string,
    message: string,
    hint: string,
    exitCode = 1,
    details?: TDetails
  ) {
    super(message);

    this.name = "InstanceError";
    this.code = code;
    this.hint = hint;
    this.exitCode = exitCode;
    this.details = details;
  }
}
