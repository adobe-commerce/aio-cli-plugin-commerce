import { homedir } from "node:os";
import path from "node:path";

import { log } from "@clack/prompts";

import type {
  CreateInput,
  Tenant,
} from "#source/lib/commerce-cloud-manager/types";

interface PreviewTarget {
  orgId: string;
  baseUrl?: string;
  tenant?: Tenant;
  name?: string;
}

interface Change {
  action: string;
  resource: string;
  id?: string;
  request?: CreateInput;
  method?: string;
  endpoint?: string;
  path?: string;
  hasBody?: boolean;
}

/** Describe a checked preview without inventing unmanaged or not-yet-created identity. */
export const preview = (
  target: PreviewTarget,
  changes: Change[],
  local = false
) => ({
  dryRun: true,
  target: {
    org: target.orgId,
    instance: {
      id: target.tenant?.tenantId ?? null,
      name: target.tenant?.name ?? target.name ?? null,
      baseUrl: target.baseUrl ?? null,
    },
    file: local
      ? (process.env.AIO_CONFIG_FILE ??
        path.join(
          process.env.XDG_CONFIG_HOME ?? path.join(homedir(), ".config"),
          process.env.AIO_CONFIG_KEY ?? "aio"
        ))
      : undefined,
  },
  changes,
  note: local
    ? "Local configuration preview; no file will be changed."
    : "Preview checked locally; server acceptance and permissions are not guaranteed.",
});

/** Present the target before the proposed changes, naming the file for local writes. */
export const renderPreview = (data: ReturnType<typeof preview>) => {
  const { target } = data;

  log.info(
    target.file ??
      [
        `Organization: ${target.org}`,
        `Instance: ${target.instance.id ?? "(not assigned)"}`,
        `Name: ${target.instance.name ?? "(unavailable)"}`,
        `Base URL: ${target.instance.baseUrl ?? "(not assigned)"}`,
      ].join("\n"),
    { output: process.stdout }
  );

  log.step(JSON.stringify(data.changes, null, 2), { output: process.stdout });

  log.message(data.note, { output: process.stdout });
};
