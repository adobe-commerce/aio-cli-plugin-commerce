import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  rmdirSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import config from "@adobe/aio-lib-core-config";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { tenant } from "./ccm.fixture.ts";

interface Scenario {
  name: string;
  steps: { command: string; args: string[]; scenario?: string }[];
  prepare?: () => void;
  local?: boolean;
  expected: object;
}

const fixture = fileURLToPath(new URL("cli.fixture.ts", import.meta.url));

interface Receipt {
  code: number | null;
  output: unknown;
  stderr: string;
  requests: string;
  mutations: number;
  configChanged: boolean;
}

const mutationPattern = /^(?:POST|DELETE) /gmu;

const createArgs = ["--name", "new", "--type", "sandbox", "--region", "NA"];

const targetArgs = ["--instance", tenant.serviceURLs.rest];

const scenarios: Scenario[] = [
  {
    name: "where reports missing selection without login or network",
    prepare: () => {
      config.delete("ims");
    },
    steps: [{ command: "where", args: [] }],
    expected: {
      code: 0,
      output: { status: "not-selected", instance: null },
      requests: "",
    },
  },
  {
    name: "selection persists globally and ignores project-local context",
    local: true,
    steps: [
      { command: "use", args: ["--instance", "https://shop.example.com/"] },
      { command: "where", args: [] },
    ],
    expected: {
      code: 0,
      output: {
        status: "selected",
        instance: {
          orgId: tenant.ownerId,
          baseUrl: "https://shop.example.com",
        },
      },
    },
  },
  {
    name: "selection dry-run does not write context",
    steps: [
      {
        command: "use",
        args: ["--instance", "https://shop.example.com", "--dry-run"],
      },
    ],
    expected: {
      code: 0,
      output: { dryRun: true },
      requests: "",
      configChanged: false,
    },
  },
  {
    name: "use without a target never reuses a saved default outside a TTY",
    prepare: () => {
      config.set("commerce.instance", {
        orgId: tenant.ownerId,
        baseUrl: "https://shop.example.com",
      });
    },
    steps: [{ command: "use", args: [] }],
    expected: {
      code: 2,
      output: { error: { code: "INSTANCE_REQUIRED" } },
      requests: "",
    },
  },
  {
    name: "selection rejects IDs and names",
    steps: [{ command: "use", args: ["--instance", "tenant-id"] }],
    expected: { code: 2, output: { error: { code: "INVALID_INSTANCE_URL" } } },
  },
  {
    name: "selection rejects a GraphQL endpoint without writes",
    steps: [
      {
        command: "use",
        args: ["--instance", "https://shop.example.com/tenant/graphql"],
      },
    ],
    expected: {
      code: 2,
      output: { error: { code: "INVALID_INSTANCE_URL" } },
      configChanged: false,
      requests: "",
    },
  },
  {
    name: "selection rejects a REST resource without writes",
    steps: [
      {
        command: "use",
        args: [
          "--instance",
          "https://shop.example.com/tenant/rest/default/V1/products",
        ],
      },
    ],
    expected: {
      code: 2,
      output: { error: { code: "INVALID_INSTANCE_URL" } },
      configChanged: false,
      requests: "",
    },
  },
  {
    name: "a saved GraphQL endpoint fails before network access",
    prepare: () => {
      config.set("commerce.instance", {
        orgId: tenant.ownerId,
        baseUrl: "https://shop.example.com/tenant/graphql",
      });
    },
    steps: [{ command: "http", args: ["GET", "products"] }],
    expected: {
      code: 2,
      output: { error: { code: "INVALID_INSTANCE_URL" } },
      configChanged: false,
      requests: "",
    },
  },
  {
    name: "a saved REST resource fails before network access",
    prepare: () => {
      config.set("commerce.instance", {
        orgId: tenant.ownerId,
        baseUrl: "https://shop.example.com/tenant/rest/default/V1/products",
      });
    },
    steps: [{ command: "http", args: ["GET", "products"] }],
    expected: {
      code: 2,
      output: { error: { code: "INVALID_INSTANCE_URL" } },
      configChanged: false,
      requests: "",
    },
  },
  {
    name: "listing does not require a default",
    steps: [{ command: "list", args: [] }],
    expected: {
      code: 0,
      output: { instances: [{ tenantId: tenant.tenantId }] },
    },
  },
  {
    name: "get resolves the authorized canonical resource",
    steps: [{ command: "get", args: targetArgs }],
    expected: { code: 0, output: { instance: { tenantId: tenant.tenantId } } },
  },
  {
    name: "open JSON returns the Admin destination without a browser",
    steps: [{ command: "open", args: targetArgs }],
    expected: {
      code: 0,
      output: {
        url: "https://experience.adobe.com/#/@org%40AdobeOrg/commerce/cloud-service/admin/tenant-code",
      },
    },
  },
  {
    name: "creation dry-run does not POST or change context",
    steps: [{ command: "create", args: [...createArgs, "--dry-run"] }],
    expected: {
      code: 0,
      output: { dryRun: true },
      mutations: 0,
      configChanged: false,
    },
  },
  {
    name: "creation waits for READY and preserves the global default",
    steps: [
      { command: "create", args: [...createArgs, "--wait", "--timeout", "1s"] },
    ],
    expected: {
      code: 0,
      output: { accepted: true, instance: { state: "READY" } },
      mutations: 1,
      configChanged: false,
    },
  },
  {
    name: "creation requires explicit CI inputs",
    steps: [{ command: "create", args: ["--name", "new"] }],
    expected: {
      code: 2,
      output: { error: { code: "INPUT_REQUIRED" } },
      mutations: 0,
    },
  },
  {
    name: "deletion dry-run does not confirm or DELETE",
    steps: [{ command: "delete", args: [...targetArgs, "--dry-run"] }],
    expected: {
      code: 0,
      output: { dryRun: true, instance: { tenantId: tenant.tenantId } },
      mutations: 0,
      configChanged: false,
    },
  },
  {
    name: "deletion requires explicit noninteractive confirmation",
    steps: [{ command: "delete", args: targetArgs }],
    expected: {
      code: 2,
      output: { error: { code: "CONFIRMATION_REQUIRED" } },
      mutations: 0,
    },
  },
  {
    name: "deletion with yes submits exactly one request",
    steps: [{ command: "delete", args: [...targetArgs, "--yes"] }],
    expected: {
      code: 0,
      output: { accepted: true, completed: false },
      mutations: 1,
      configChanged: false,
    },
  },
  {
    name: "HTTP uses authenticated SDK transport",
    steps: [
      {
        command: "http",
        args: [
          "GET",
          "/V1/store/storeConfigs",
          "--instance",
          "https://shop.example.com",
        ],
      },
    ],
    expected: { code: 0, output: { status: 200, body: [{ id: 1 }] } },
  },
  {
    name: "GraphQL executes through the shared transport",
    steps: [
      {
        command: "graphql",
        args: [
          "query { __typename }",
          "--instance",
          "https://shop.example.com",
        ],
      },
    ],
    expected: {
      code: 0,
      output: { status: 200, body: { data: { __typename: "Query" } } },
    },
  },
  {
    name: "GraphQL preview needs no token or network",
    prepare: () => {
      config.delete("ims");
    },
    steps: [
      {
        command: "graphql",
        args: [
          "mutation { example }",
          "--instance",
          "https://shop.example.com",
          "--dry-run",
        ],
      },
    ],
    expected: {
      code: 0,
      output: { dryRun: true, graphql: true },
      requests: "",
      configChanged: false,
    },
  },
  {
    name: "doctor performs read-only probes",
    steps: [
      {
        command: "doctor",
        args: [
          "--checks",
          "graphql,rest",
          "--instance",
          "https://shop.example.com",
        ],
      },
    ],
    expected: {
      code: 0,
      output: {
        checks: [
          { name: "graphql", status: "passed" },
          { name: "rest", status: "passed" },
        ],
      },
    },
  },
  {
    name: "missing login produces a JSON authentication error",
    prepare: () => {
      config.delete("ims");
    },
    steps: [{ command: "list", args: [] }],
    expected: {
      code: 1,
      output: { error: { code: "LOGIN_REQUIRED" } },
      requests: "",
    },
  },
  {
    name: "Optimizer creation is metadata validated",
    steps: [
      {
        command: "create",
        args: [...createArgs, "--product", "COMMERCE_OPTIMIZER", "--dry-run"],
      },
    ],
    expected: {
      code: 0,
      output: { dryRun: true, request: { product: "COMMERCE_OPTIMIZER" } },
      mutations: 0,
    },
  },
  {
    name: "deletion waits for accepted exact-resource disappearance",
    steps: [
      {
        command: "delete",
        args: [...targetArgs, "--yes", "--wait", "--timeout", "1s"],
        scenario: "delete-wait",
      },
    ],
    expected: {
      code: 0,
      output: {
        accepted: true,
        completed: true,
        instance: { state: "DEPROVISIONED" },
      },
      mutations: 1,
      configChanged: false,
    },
  },
  {
    name: "where does not accept a selector",
    steps: [{ command: "where", args: targetArgs }],
    expected: {
      code: 2,
      output: { error: { code: "COMMAND_FAILED" } },
      requests: "",
    },
  },
  {
    name: "create does not accept a reference-instance selector",
    steps: [{ command: "create", args: targetArgs }],
    expected: {
      code: 2,
      output: { error: { code: "COMMAND_FAILED" } },
      requests: "",
    },
  },
];

describe.each(scenarios)("$name", (scenario) => {
  let directory = "";

  let actual: Receipt | undefined;

  beforeEach(() => {
    directory = mkdtempSync(path.join(tmpdir(), "commerce-cli-test-"));

    const requestFile = path.join(directory, "requests");

    writeFileSync(requestFile, "");

    scenario.prepare?.();

    if (scenario.local === true) {
      writeFileSync(
        path.join(directory, ".aio"),
        JSON.stringify({
          console: { org: { id: 67_890, code: "local@AdobeOrg" } },
          commerce: {
            instance: {
              orgId: "local@AdobeOrg",
              baseUrl: "https://local.example.com",
            },
          },
        })
      );
    }

    const configFile = String(process.env.AIO_CONFIG_FILE);

    const before = readFileSync(configFile, "utf-8");

    for (const step of scenario.steps) {
      const result = spawnSync(
        process.execPath,
        [fixture, step.command, ...step.args, "--json"],
        {
          cwd: directory,
          env: {
            ...process.env,
            TEST_REQUEST_LOG: requestFile,
            TEST_SCENARIO: step.scenario,
          },
          encoding: "utf-8",
        }
      );

      const output: unknown =
        result.stdout.trim() === "" ? null : JSON.parse(result.stdout);

      const requests = readFileSync(requestFile, "utf-8");

      actual = {
        code: result.status,
        output,
        stderr: result.stderr,
        requests,
        mutations: requests.match(mutationPattern)?.length ?? 0,
        configChanged: readFileSync(configFile, "utf-8") !== before,
      };
    }
  });

  afterEach(() => {
    rmSync(path.join(directory, "requests"), { force: true });

    rmSync(path.join(directory, ".aio"), { force: true });

    rmdirSync(directory);
  });

  it("matches the expected CLI behavior", () => {
    expect(actual).toMatchObject(scenario.expected);
  });
});
