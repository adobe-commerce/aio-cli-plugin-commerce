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

import { describe, expect, it } from "vite-plus/test";

import { runCli } from "#test/fixtures/cli.test-utils";
import { tenant } from "#test/fixtures/commerce-cloud-manager.fixture";

import type { FixtureRoute } from "#test/fixtures/http.fixture";

const target = [tenant.serviceURLs.rest];

const create = ["--name", "new", "--environment", "sandbox", "--region", "NA"];

const detail =
  "https://ccm.api.commerce.adobe.com/api/v1/tenants/:id/owner/:org";

const ready = { status: 200, text: JSON.stringify(tenant) };

const pending = {
  status: 200,
  text: JSON.stringify({ ...tenant, state: "IN_PROGRESS" }),
};

const transient = { status: 503, headers: { "retry-after": "0" } };

describe("lifecycle observation", () => {
  it("returns the latest submitted identity, not an error, on timeout", () => {
    expect(
      runCli("create", [...create, "--follow", "--timeout", "10s"], {
        scenario: "pending",
        clock: true,
      })
    ).toMatchObject({
      code: 4,
      output: {
        outcome: "accepted",
        timedOut: true,
        instance: { tenantId: tenant.tenantId, state: "IN_PROGRESS" },
      },
      mutations: 1,
      configChanged: false,
      stderr: "",
    });
  });

  it("defaults follow to five minutes instead of waiting for a later completion", () => {
    expect(
      runCli("info", [...target, "--follow"], {
        scenario: "default-timeout",
        clock: true,
      })
    ).toMatchObject({
      code: 4,
      output: { timedOut: true, instance: { state: "IN_PROGRESS" } },
    });
  });

  it("follows status to a terminal state with a single JSON document", () => {
    expect(runCli("info", [...target, "--follow"])).toMatchObject({
      code: 0,
      output: { instance: { state: "READY" } },
      stderr: "",
    });
  });

  it("reports failed operations rather than readiness", () => {
    expect(
      runCli("create", [...create, "--follow"], {
        routes: [
          {
            method: "get",
            url: detail,
            responses: [
              {
                status: 200,
                text: JSON.stringify({ ...tenant, state: "ERROR" }),
              },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 1,
      output: {
        error: {
          code: "operation-failed",
          details: { instance: { tenantId: tenant.tenantId } },
        },
      },
      mutations: 1,
    });
  });

  it("ends the follow after eight retries of a read and keeps the service's message", () => {
    const result = runCli("info", [...target, "--follow"], {
      clock: true,
      routes: [
        {
          method: "get",
          url: detail,
          responses: [
            pending,
            {
              status: 503,
              headers: {
                "retry-after": "0",
                "content-type": "application/json",
              },
              text: JSON.stringify({
                error: {
                  message: "IMS_PROFILE_UNAVAILABLE",
                  reason: "Service Unavailable",
                },
              }),
            },
          ],
        },
      ],
    });

    expect(result).toMatchObject({
      code: 1,
      output: {
        error: {
          code: "ccm-unavailable",
          retryable: true,
          details: {
            service: {
              code: "503",
              message: "IMS_PROFILE_UNAVAILABLE",
            },
          },
        },
      },
      mutations: 0,
    });

    expect(
      result.requests.match(/GET .*\/tenants\/[^/]+\/owner\//gu)
    ).toHaveLength(10);
  });

  it("gives each read its own retries", () => {
    expect(
      runCli("info", [...target, "--follow", "--timeout", "2m"], {
        clock: true,
        routes: [
          {
            method: "get",
            url: detail,
            responses: [
              pending,
              transient,
              transient,
              transient,
              pending,
              transient,
              transient,
              transient,
              ready,
            ],
          },
        ],
      })
    ).toMatchObject({ code: 0, output: { instance: { state: "READY" } } });
  });

  it.each([
    [401, 1],
    [403, 1],
    [404, 3],
  ])(
    "does not retry HTTP %s or mistake it for completed status",
    (status, exitCode) => {
      const result = runCli("info", [...target, "--follow"], {
        clock: true,
        routes: [
          { method: "get", url: detail, responses: [pending, { status }] },
        ],
      });

      expect(result.code).toBe(exitCode);

      expect(
        result.requests.match(/GET .*\/tenants\/[^/]+\/owner\//gu)
      ).toHaveLength(2);
    }
  );

  it.each<FixtureRoute["responses"][number]>([
    { status: 429, headers: { "retry-after": "0" } },
    { status: 200, networkError: true },
  ])(
    "retries a read that can pass later and shows the retry without the request's URL",
    (failure) => {
      const result = runCli("info", [...target, "--follow"], {
        clock: true,
        json: false,
        routes: [
          { method: "get", url: detail, responses: [pending, failure, ready] },
        ],
      });

      expect(result.code).toBe(0);

      expect(result.stderr).toContain("(1 of 8)");

      expect(result.stderr).not.toContain("ccm.api.commerce.adobe.com");
    }
  );

  it("can follow accepted deletion of an instance that was already in ERROR", () => {
    expect(
      runCli("delete", [...target, "-y", "--follow"], {
        routes: [
          {
            method: "get",
            url: detail,
            responses: [
              {
                status: 200,
                text: JSON.stringify({ ...tenant, state: "ERROR" }),
              },
              {
                status: 200,
                text: JSON.stringify({ ...tenant, state: "DEPROVISIONED" }),
              },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 0,
      mutations: 1,
      output: { outcome: "deleted", instance: { state: "DEPROVISIONED" } },
    });
  });

  it("stops following on Ctrl-C with exit 130 and the command that continues", () => {
    const result = runCli("info", [...target, "--follow"], {
      scenario: "interrupt",
    });

    expect(result).toMatchObject({ code: 130, stdout: "", mutations: 0 });

    expect(result.stderr).toContain(tenant.tenantId);

    expect(result.stderr).toContain(
      `aio commerce instance info ${tenant.serviceURLs.rest} --follow`
    );
  });

  it("prints progress and the command that continues on stderr at the timeout, and the instance on stdout", () => {
    const result = runCli("info", [...target, "--follow", "--timeout", "65s"], {
      scenario: "pending",
      clock: true,
      json: false,
    });

    expect(result.code).toBe(4);

    expect(result.stdout).toContain(tenant.tenantId);

    expect(result.stderr).toContain("IN_PROGRESS");

    expect(result.stderr).toContain(
      `aio commerce instance info ${tenant.serviceURLs.rest} --follow`
    );
  });

  it.each(["20", "0s", "-1m", "infinity", "90000000h"])(
    "rejects invalid duration %s before connecting",
    (duration) => {
      expect(
        runCli("create", [...create, "--follow", "--timeout", duration])
      ).toMatchObject({
        code: 2,
        output: { error: { code: "invalid-usage" } },
        requests: "",
      });
    }
  );
});
