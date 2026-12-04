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

import { readFile } from "node:fs/promises";

import { AdobeCommerceHttpClient } from "@adobe/aio-commerce-lib-api";
import { getForwardedImsAuthProvider } from "@adobe/aio-commerce-lib-auth";
import { CommandError, EXIT_CODES } from "@aio-cli-plugin-commerce/core/errors";
import ky from "ky";
import * as v from "valibot";

import type { Session } from "#lib/auth/session";
import type { Tenant } from "#lib/commerce-cloud-manager/types";
import { parseResponse } from "#lib/http/response";
import { parseInstanceUrl } from "#lib/instance/context/url";
import { preview } from "#lib/instance/preview";

interface RequestInput {
  baseUrl: string;
  method: string;
  path?: string;
  data?: string;
  graphql?: boolean;
  admin?: boolean;
  store?: string;
  dryRun?: boolean;
  tenant?: Tenant;
  session: Session;
}

const methodSchema = v.picklist([
  "get",
  "post",
  "put",
  "patch",
  "delete",
  "head",
]);

const graphSchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.looseObject({ query: v.string() })
);

const usage = (message: string) =>
  new CommandError({
    code: "invalid-request",
    message,
    hint: "Check the command arguments with --help.",
    exitCode: EXIT_CODES.USAGE,
  });

/** Read literal input or a caller-selected file without exposing file contents on failure. */
export const readInput = async (value: string) => {
  if (!value.startsWith("@")) {
    return value;
  }

  if (value.length === 1) {
    throw usage("A file path must follow @.");
  }

  try {
    return await readFile(value.slice(1), "utf-8");
  } catch {
    throw usage("The input file could not be read.");
  }
};

const hasControl = (value: string) =>
  Buffer.from(value).some((byte) => byte < 32);

const relativePath = (path: string) => {
  if (
    /^(?:\/\/|[a-z][a-z\d+.-]*:)/iu.test(path) ||
    /[\\#]/u.test(path) ||
    hasControl(path)
  ) {
    throw usage("The request path must be relative to the selected instance.");
  }

  const [pathname = ""] = path.split("?", 1);
  let decoded = pathname;

  try {
    for (let i = 0; i < 4; i += 1) {
      const next = decodeURIComponent(decoded);

      if (next.split("/").length !== decoded.split("/").length) {
        throw usage("The request path cannot contain encoded separators.");
      }

      if (next === decoded) {
        break;
      }

      decoded = next;
    }
  } catch {
    throw usage("The request path contains invalid encoding.");
  }

  if (
    /[%\\]/u.test(decoded) ||
    hasControl(decoded) ||
    decoded.split("/").some((part) => part === "." || part === "..")
  ) {
    throw usage(
      "The request path cannot contain traversal or encoded separators."
    );
  }

  return path.replace(/^\/+/u, "").replace(/^V1(?:\/|(?=\?|$))/iu, "");
};

const validate = (input: RequestInput) => {
  const parsed = v.safeParse(methodSchema, input.method.toLowerCase());

  if (!parsed.success) {
    throw usage(
      "The HTTP method must be GET, POST, PUT, PATCH, DELETE or HEAD."
    );
  }

  const method = parsed.output;

  if (
    input.graphql === true &&
    (method !== "post" || (input.path ?? "") !== "" || input.data === undefined)
  ) {
    throw usage("GraphQL requires POST and a query in --data, without a path.");
  }

  if (input.admin === true && input.graphql !== true) {
    throw usage("--admin requires a GraphQL request.");
  }

  if (input.graphql !== true && (input.path ?? "") === "") {
    throw usage("A REST request path is required.");
  }

  if (input.data !== undefined && (method === "get" || method === "head")) {
    throw usage("GET and HEAD requests cannot have a body.");
  }

  if (
    input.store !== undefined &&
    input.store !== "" &&
    !/^[a-z\d_-]+$/iu.test(input.store)
  ) {
    throw usage("The store code contains invalid characters.");
  }

  return {
    method,
    path: input.graphql === true ? "" : relativePath(input.path ?? ""),
  };
};

const buildClient = async (
  input: RequestInput,
  { baseUrl, type }: ReturnType<typeof parseInstanceUrl>
) => {
  const session = await input.session.getSession();

  const auth = getForwardedImsAuthProvider({
    from: "getter",
    getHeaders: () => session.headers,
  });

  const clientOptions = {
    auth,
    fetchOptions: {
      redirect: "error" as const,
      retry: 0,
      timeout: 15_000,
      throwHttpErrors: false,
    },
  };

  const client = new AdobeCommerceHttpClient(
    type === "saas"
      ? {
          ...clientOptions,
          config: { flavor: "saas", baseUrl, storeViewCode: input.store },
        }
      : {
          ...clientOptions,
          config: { flavor: "paas", baseUrl, storeViewCode: input.store },
        }
  );

  return { client, session };
};

const storefront = (baseUrl: string, store?: string) =>
  ky.create({
    prefix: baseUrl,
    headers: store === undefined || store === "" ? {} : { Store: store },
    redirect: "error",
    retry: 0,
    timeout: 15_000,
    throwHttpErrors: false,
  });

const requestBody = (input: RequestInput) => {
  if (input.data === undefined) {
    return null;
  }

  if (input.graphql !== true || v.safeParse(graphSchema, input.data).success) {
    return input.data;
  }

  return JSON.stringify({ query: input.data });
};

interface SendInput {
  client: Awaited<ReturnType<typeof buildClient>>["client"];
  baseUrl: string;
  input: RequestInput;
  method: v.InferOutput<typeof methodSchema>;
  path: string;
  anonymous: boolean;
}

const send = async ({
  client,
  baseUrl,
  input,
  method,
  path,
  anonymous,
}: SendInput) => {
  const body = requestBody(input);

  const options =
    body === null
      ? {}
      : { body, headers: { "content-type": "application/json" } };

  try {
    // The SaaS storefront rejects IMS tokens, so its public API is called anonymously.
    if (anonymous) {
      const response: Response = await storefront(baseUrl, input.store).post(
        path,
        options
      );

      return response;
    }

    const transport =
      input.graphql === true ? client.extend({ prefixUrl: baseUrl }) : client;

    return await transport[method](path, options);
  } catch {
    throw new CommandError({
      code: "commerce-unreachable",
      message: "The Commerce request did not complete.",
      hint: "Check connectivity and permissions. Reconcile mutations before retrying.",
    });
  }
};

/** Execute one SDK request or authenticate and return a mutation-free preview. */
export const executeRequest = async (input: RequestInput) => {
  const instance = parseInstanceUrl(input.baseUrl);
  const { baseUrl } = instance;
  const { method, path } = validate(input);
  const saas = instance.type === "saas";
  const rest = saas ? "/V1" : `/rest/${input.store ?? "all"}/V1`;
  const graphPath = input.admin === true ? "admin/graphql" : "graphql";

  if (input.admin === true && !saas) {
    throw usage("Admin GraphQL is only available on SaaS instances.");
  }

  const endpoint =
    input.graphql === true ? `${baseUrl}/${graphPath}` : `${baseUrl}${rest}`;

  const { client, session } = await buildClient(input, instance);

  if (input.dryRun === true) {
    return preview({ orgId: session.orgId, baseUrl, tenant: input.tenant }, [
      {
        action: "request",
        resource: input.graphql === true ? graphPath.replace("/", "-") : "rest",
        method: method.toUpperCase(),
        endpoint,
        path: path.split("?")[0],
        hasBody: input.data !== undefined,
      },
    ]);
  }

  const response = await send({
    client,
    baseUrl,
    input,
    method,
    path: input.graphql === true ? graphPath : path,
    anonymous: saas && input.graphql === true && input.admin !== true,
  });

  const secrets = [
    session.headers.Authorization,
    session.headers.Authorization.replace(/^Bearer\s+/iu, ""),
    session.headers["x-api-key"],
  ];

  const parsed = parseResponse(await response.text(), secrets);

  const result = { status: response.status, body: parsed.body };

  if (!response.ok) {
    throw new CommandError({
      code: "commerce-http-error",
      message: `Commerce returned HTTP ${response.status}.`,
      hint: "Verify the request, permissions and instance configuration.",
      exitCode: response.status === 404 ? 3 : 1,
      details: result,
    });
  }

  if (input.graphql === true && !parsed.graphValid) {
    throw new CommandError({
      code: "invalid-graphql-response",
      message: "Commerce did not return a valid GraphQL response.",
      hint: "Verify the instance base URL and its GraphQL capability.",
      details: result,
    });
  }

  if (input.graphql === true && parsed.graphErrors) {
    throw new CommandError({
      code: "graphql-error",
      message: "Commerce returned GraphQL errors.",
      hint: "Review the sanitized response and query permissions.",
      details: result,
    });
  }

  return result;
};
