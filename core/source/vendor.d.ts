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
  /** The part of aio's config the tests use to point aio at a temporary file. */
  const config: { reload: () => void };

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
    /** A valid access token for the context: cached, renewed, or from a new login. */
    getToken: (
      contextName: string,
      options: Record<string, never>
    ) => Promise<string>;
  };

  export default ims;
}
