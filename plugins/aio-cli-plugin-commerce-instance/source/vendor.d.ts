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
  /** A value aio stores in its config files as JSON or YAML. An undefined field is left out. */
  type ConfigValue =
    | string
    | number
    | boolean
    | null
    | ConfigValue[]
    | { [key: string]: ConfigValue | undefined };

  const config: {
    // oxlint-disable-next-line anti-slop/no-unknown-returns -- aio's config holds any value a user wrote.
    get: (key?: string, source?: "global" | "local" | "env") => unknown;
    set: (key: string, value: ConfigValue, local?: boolean) => void;
    delete: (key: string, local?: boolean) => void;
    reload: () => void;
  };

  export default config;
}

declare module "@adobe/aio-lib-env" {
  export function getCliEnv(): "prod" | "stage";
}
