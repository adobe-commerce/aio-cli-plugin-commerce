import { isDeepStrictEqual } from "node:util";

import { HttpResponse, http } from "msw";
import {
  array,
  boolean,
  object,
  optional,
  parse,
  picklist,
  record,
  string,
  number,
  nullable,
} from "valibot";
import type { InferOutput } from "valibot";

const routeSchema = object({
  method: picklist(["get", "post", "put", "patch", "delete", "head"]),
  url: string(),
  requestHeaders: optional(record(string(), nullable(string()))),
  requestSearch: optional(record(string(), string())),
  requestBody: optional(string()),
  responses: array(
    object({
      status: optional(number(), 200),
      text: optional(string()),
      headers: optional(record(string(), string())),
      networkError: optional(boolean()),
    })
  ),
});

export type FixtureRoute = InferOutput<typeof routeSchema>;

/** Strict per-URL external responses for actual-command tests. */
export const fixtureHandlers = () => {
  const raw: unknown = JSON.parse(process.env.TEST_ROUTES ?? "[]");

  return parse(array(routeSchema), raw).map((route) => {
    let index = 0;

    return http[route.method](route.url, async ({ request }) => {
      const response =
        route.responses[Math.min(index, route.responses.length - 1)];

      index += 1;

      if (response === undefined) {
        throw new Error("A fixture route must contain a response");
      }

      const wrongHeaders = Object.entries(route.requestHeaders ?? {}).some(
        ([key, value]) => request.headers.get(key) !== value
      );

      const wrongSearch = Object.entries(route.requestSearch ?? {}).some(
        ([key, value]) => new URL(request.url).searchParams.get(key) !== value
      );

      const wrongBody =
        route.requestBody !== undefined &&
        !isDeepStrictEqual(
          JSON.parse(await request.text()),
          JSON.parse(route.requestBody)
        );

      if (wrongHeaders || wrongBody || wrongSearch) {
        return new HttpResponse(
          "The external request did not match the fixture.",
          { status: 400 }
        );
      }

      if (response.networkError === true) {
        return HttpResponse.error();
      }

      return new HttpResponse(response.text, {
        status: response.status,
        headers: response.headers,
      });
    });
  });
};
