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

declare module "@adobe/aio-lib-core-config" {
  const config: {
    // oxlint-disable-next-line anti-slop/no-unknown-returns -- External config values are validated at read boundaries.
    get: (key?: string, source?: "global" | "local" | "env") => unknown;
    // oxlint-disable-next-line anti-slop/no-unknown-parameters -- Match the external library's arbitrary configuration boundary.
    set: (key: string, value: unknown, local?: boolean) => void;
    delete: (key: string, local?: boolean) => void;
    reload: () => void;
  };

  export default config;
}

declare module "@adobe/aio-lib-env" {
  export function getCliEnv(): "prod" | "stage";
}

declare module "@adobe/aio-lib-ims" {
  /** The consumed IMS surface; upstream context declarations have invalid named imports. */
  const ims: {
    context: { getCurrent: () => Promise<string | undefined> };
    getToken: (
      contextName: string,
      options: Record<string, never>
    ) => Promise<string>;
  };

  export default ims;
}
