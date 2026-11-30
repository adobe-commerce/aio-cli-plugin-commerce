import { Command } from "@oclif/core";

export default class Hello extends Command {
  static override description =
    "Print a greeting to check that the plugin loads.";

  override async run() {
    await this.parse(Hello);

    this.log("Hello from aio commerce!");
  }
}
