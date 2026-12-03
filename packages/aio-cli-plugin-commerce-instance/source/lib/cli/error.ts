/*
 * Copyright 2026 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

/** A sanitized operational failure with an explicit process exit status. */
export class CommandError<TDetails extends object = object> extends Error {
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

    this.name = "CommandError";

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
