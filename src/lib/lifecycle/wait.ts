import { setTimeout } from "node:timers/promises";

import type { CcmClient } from "../ccm/client.ts";
import type { Tenant } from "../ccm/types.ts";
import { InstanceError } from "../cli/error.ts";

const durationPattern = /^(?<amount>\d+(?:\.\d+)?)(?<unit>ms|s|m|h)$/u;

export const parseTimeout = (value: string) => {
  const match = durationPattern.exec(value);
  const unit = match?.groups?.unit;

  const factors = new Map([
    ["ms", 1],
    ["s", 1000],
    ["m", 60_000],
    ["h", 3_600_000],
  ]);

  const duration =
    Number(match?.groups?.amount) * (factors.get(unit ?? "") ?? 0);

  if (
    !Number.isSafeInteger(duration) ||
    duration <= 0 ||
    duration > 2_147_483_647
  ) {
    throw new InstanceError(
      "INVALID_TIMEOUT",
      "Invalid wait timeout.",
      "Use a positive duration such as 30s or 20m.",
      2
    );
  }

  return duration;
};

export const waitForTenant = async (
  client: CcmClient,
  initial: Tenant,
  options: {
    operation: "create" | "delete";
    timeoutMs: number;
    signal?: AbortSignal;
    intervalMs?: number;
  }
) => {
  const deadline = AbortSignal.timeout(options.timeoutMs);

  const signal = options.signal
    ? AbortSignal.any([options.signal, deadline])
    : deadline;

  let latest = initial;

  const observe: () => Promise<Tenant> = async () => {
    if (signal.aborted) {
      throw signal.reason;
    }

    try {
      latest = await client.get(initial.tenantId, signal);
    } catch (error) {
      if (
        options.operation === "delete" &&
        error instanceof InstanceError &&
        error.code === "CCM_404"
      ) {
        return { ...latest, state: "DEPROVISIONED" };
      }

      throw error;
    }

    if (latest.state === "ERROR") {
      throw new InstanceError(
        "OPERATION_FAILED",
        "The instance operation failed.",
        "Inspect this exact instance before retrying.",
        1,
        { instance: latest }
      );
    }

    const complete = options.operation === "create" ? "READY" : "DEPROVISIONED";

    if (latest.state === complete) {
      return latest;
    }

    await setTimeout(options.intervalMs ?? 5000, undefined, { signal });

    return await observe();
  };

  try {
    return await observe();
  } catch (error) {
    if (signal.aborted) {
      throw new InstanceError(
        deadline.aborted ? "WAIT_TIMEOUT" : "WAIT_CANCELLED",
        "Stopped waiting; the remote operation was not cancelled.",
        "Use the returned tenant ID to reconcile the instance before retrying.",
        4,
        { instance: latest }
      );
    }

    throw error;
  }
};
