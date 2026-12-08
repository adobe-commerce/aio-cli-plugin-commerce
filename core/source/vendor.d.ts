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
  /** The part of aio's config core uses. It loads the files when imported. */
  const config: {
    /** Loads the files again, such as after a change of the current folder. */
    reload: () => void;
    /**
     * A value of the config. `local` reads only the current folder's `.aio`, `global` only the
     * user's config, `env` only the `AIO_*` variables; without a source, all of them merged.
     */
    // oxlint-disable-next-line anti-slop/no-unknown-returns -- The files hold any JSON or YAML.
    get: (key: string, source?: "local" | "global" | "env") => unknown;
    /** Sets a value in the current folder's `.aio` when `local` is true, else in the user's config. */
    set: (
      key: string,
      value: import("type-fest").JsonValue,
      local?: boolean
    ) => void;
    /** Removes a value from the current folder's `.aio` when `local` is true, else from the user's config. */
    delete: (key: string, local?: boolean) => void;
  };

  export default config;
}

declare module "@adobe/aio-lib-ims" {
  /** The part of aio-lib-ims the plugins use. Its own context types resolve to error types. */
  const ims: {
    context: {
      /** The current context's name, if one is set. */
      getCurrent: () => Promise<string | undefined>;
      /** A context's name and its data, which is undefined for an unknown context. */
      // oxlint-disable-next-line anti-slop/no-unknown-returns -- Context data is parsed where it is read.
      get: (contextName: string) => Promise<unknown>;
      /** Writes the `cli` context's settings, merged into what is there. */
      setCli?: (
        data: Record<string, boolean>,
        local?: boolean
      ) => Promise<void>;
    };
    /**
     * A valid access token for the context: cached, renewed, or from a new login. The options
     * override the context's data for the login.
     */
    getToken: (
      contextName: string,
      options: Record<string, undefined>
    ) => Promise<string>;
  };

  export default ims;
}

declare module "@dotenvx/primitives" {
  /** The part of @dotenvx/primitives core uses. It ships no types, and its named exports don't load in ESM. */
  const primitives: {
    /** Reads the assignments without expanding them. `scanned` holds each name's values in file order. */
    scan: (source: string) => { scanned: Record<string, string[]> };
    /** Removes every line that sets `key`, keeping the other lines and their line endings. */
    remove: (source: string, key: string) => string;
    /** Replaces every line that sets `key`, or appends `key="value"`, quoted so it reads back as `value`. */
    upsert: (source: string, key: string, value: string) => string;
  };

  export default primitives;
}

declare module "@adobe/aio-lib-env" {
  /** aio's CLI environment: `AIO_CLI_ENV`, else `cli.env`, else `prod`. */
  export function getCliEnv(): "prod" | "stage";
}
