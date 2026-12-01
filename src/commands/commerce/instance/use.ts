import {
  InstanceCommand,
  instanceFlag,
  previewFlag,
} from "#source/lib/cli/command";
import { preview } from "#source/lib/cli/preview";
import { setInstance } from "#source/lib/context/instance";
import { resolveInstance, selectInstance } from "#source/lib/context/resolve";

/** Save a URL-only global default, or preview the exact configuration change. */
export default class Use extends InstanceCommand {
  static override enableJsonFlag = true;
  static override description = "Select the global Commerce instance base URL";
  static override flags = {
    ...InstanceCommand.flags,
    ...instanceFlag,
    ...previewFlag,
  };

  override async run() {
    const { flags } = await this.parse(Use);

    const target =
      flags.instance === undefined
        ? await selectInstance(this.jsonEnabled())
        : await resolveInstance(flags.instance, this.jsonEnabled());

    if (flags["dry-run"]) {
      return this.preview(
        preview(
          target,
          [
            {
              action: "select",
              resource: "commerce.instance",
            },
          ],
          true
        )
      );
    }

    return this.output({
      instance: setInstance(target.baseUrl),
      dryRun: false,
    });
  }
}
