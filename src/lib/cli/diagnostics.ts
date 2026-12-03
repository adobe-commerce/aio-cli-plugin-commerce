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

import { Logger } from "tslog";

/** Create masked, stderr-only diagnostics; fatal records report interrupted operations. */
export const createDiagnostics = (verbose = false) =>
  new Logger({
    name: "aio-commerce",
    type: "hidden",
    minLevel: verbose || (process.env.DEBUG ?? "") !== "" ? 2 : 6,
    stack: { capture: "off" },
    mask: {
      caseInsensitive: true,
      keys: [
        "token",
        "access_token",
        "accessToken",
        "refresh_token",
        "refreshToken",
        "authorization",
        "apiKey",
        "x-api-key",
        "clientSecret",
        "client_secret",
        "password",
        "secret",
        "cookie",
      ],
      regex: [/Bearer\s+\S+/giu],
    },
    attachedTransports: [
      {
        format: "json",
        write: (_record, line) => {
          process.stderr.write(`${line}\n`);
        },
      },
    ],
  });
