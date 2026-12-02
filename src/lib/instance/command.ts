import { Flags } from "@oclif/core";

import { CommerceCommand } from "#source/lib/cli/command";
import { renderPreview } from "#source/lib/instance/preview";
import type { preview } from "#source/lib/instance/preview";

/** URL-only instance selection shared by commands with an existing target. */
export const instanceFlag = {
  instance: Flags.string({
    description: "Instance base URL (not an ID or name)",
  }),
};

/** Preview flags for commands that can change remote state or local context. */
export const previewFlag = {
  "dry-run": Flags.boolean({
    default: false,
    description: "Preview without executing mutations or saving context",
  }),
};

/** Base for `aio commerce instance` commands, adding instance previews. */
export abstract class InstanceCommand extends CommerceCommand {
  protected preview(data: ReturnType<typeof preview>) {
    if (!this.jsonEnabled()) {
      renderPreview(data);
    }

    return data;
  }
}
