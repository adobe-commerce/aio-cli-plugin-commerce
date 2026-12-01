import config from "@adobe/aio-lib-core-config";
import { describe, expect, it } from "vite-plus/test";

import { tenant } from "./ccm.fixture.ts";
import { runScenario } from "./cli.test-utils.ts";
import type { Scenario } from "./cli.test-utils.ts";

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
      output: { error: { code: "missing-input" } },
      requests: "",
    },
  },
  {
    name: "selection rejects IDs and names",
    steps: [{ command: "use", args: ["--instance", "tenant-id"] }],
    expected: { code: 2, output: { error: { code: "invalid-instance-url" } } },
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
      output: { error: { code: "invalid-instance-url" } },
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
      output: { error: { code: "invalid-instance-url" } },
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
      output: { error: { code: "invalid-instance-url" } },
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
      output: { error: { code: "invalid-instance-url" } },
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
      {
        command: "create",
        args: [...createArgs, "--follow", "--timeout", "1s"],
      },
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
      output: { error: { code: "missing-input" } },
      mutations: 0,
    },
  },
  {
    name: "deletion dry-run does not confirm or DELETE",
    steps: [{ command: "delete", args: [...targetArgs, "--dry-run"] }],
    expected: {
      code: 0,
      output: { dryRun: true, target: { instance: { id: tenant.tenantId } } },
      mutations: 0,
      configChanged: false,
    },
  },
  {
    name: "deletion requires explicit noninteractive confirmation",
    steps: [{ command: "delete", args: targetArgs }],
    expected: {
      code: 2,
      output: { error: { code: "confirmation-required" } },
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
    name: "GraphQL preview requires authentication without sending a mutation",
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
      code: 1,
      output: { error: { code: "not-logged-in" } },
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
      output: { error: { code: "not-logged-in" } },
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
      output: {
        dryRun: true,
        changes: [{ request: { product: "COMMERCE_OPTIMIZER" } }],
      },
      mutations: 0,
    },
  },
  {
    name: "deletion waits for accepted exact-resource disappearance",
    steps: [
      {
        command: "delete",
        args: [...targetArgs, "--yes", "--follow", "--timeout", "1s"],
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
      output: { error: { code: "invalid-input" } },
      requests: "",
    },
  },
  {
    name: "create does not accept a reference-instance selector",
    steps: [{ command: "create", args: targetArgs }],
    expected: {
      code: 2,
      output: { error: { code: "invalid-input" } },
      requests: "",
    },
  },
];

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
