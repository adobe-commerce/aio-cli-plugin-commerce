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

import { stripVTControlCharacters } from "node:util";

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import { Command, Errors, Flags, ux } from "@oclif/core";
import type { Config, Interfaces } from "@oclif/core";

import { createDiagnostics } from "#diagnostics";
import type { Diagnostics } from "#diagnostics";
import { CommandError, EXIT_CODES, toCommandError } from "#errors";
import type { ErrorMapper } from "#errors";
import { maskSecrets, maskText } from "#mask";
import { createLog, silentLog } from "#output/log";
import type { CommandStreams, Output } from "#output/streams";

/** The flags of a command of type `T`, with the base flags. */
type CommandFlags<T extends typeof Command> = Interfaces.InferredFlags<
  (typeof CommerceCommand)["baseFlags"] & T["flags"]
>;

/** The arguments of a command of type `T`. */
type CommandArgs<T extends typeof Command> = Interfaces.InferredArgs<T["args"]>;

/**
 * Base of every `aio commerce` command. It parses the flags into `this.flags`, sets up the output
 * and the diagnostics, and turns any thrown error into the error output and exit code of the
 * conventions.
 */
export abstract class CommerceCommand<
  T extends typeof Command,
> extends Command {
  static override baseFlags = {
    verbose: Flags.boolean({
      description: "Print diagnostics to stderr. Setting DEBUG does the same.",
      helpGroup: "GLOBAL",
    }),
  };

  /** Where the command writes everything it prints. */
  protected readonly output: Output;
  /** Set by `init`. */
  protected flags!: CommandFlags<T>;
  /** Set by `init`. */
  protected args!: CommandArgs<T>;
  /** Diagnostics on stderr, with `--verbose` or `DEBUG`. */
  protected diagnostics!: Diagnostics;
  /** The plugin's own secret keys, which diagnostics and error details mask too. */
  protected readonly secretKeys: readonly string[] = [];
  /** The plugin's mappers for the errors of the services it calls. */
  protected readonly errorMappers: readonly ErrorMapper[] = [];

  constructor(
    argv: string[],
    config: Config,
    streams: CommandStreams = process
  ) {
    super(argv, config);

    this.output = {
      ...streams,
      log: this.jsonEnabled() ? silentLog : createLog(streams.stdout),
      stderrLog: createLog(streams.stderr),
    };
  }

  /** The output and `--json` state that prompts check. */
  protected get promptContext() {
    return { output: this.output, json: this.jsonEnabled() };
  }

  /**
   * Parses the flags and arguments.
   *
   * @throws {CommandError} `invalid-usage` with exit code 2 if they are invalid.
   */
  override async init() {
    // oclif parses `--verbose` later; read it from argv now, as `jsonEnabled` does.
    this.diagnostics = createDiagnostics({
      enabled:
        this.argv.includes("--verbose") || (process.env.DEBUG ?? "") !== "",
      stream: this.output.stderr,
      secretKeys: this.secretKeys,
    });

    await super.init();

    try {
      const { args, flags } = await this.parse({
        args: this.ctor.args,
        baseFlags: this.ctor.baseFlags,
        enableJsonFlag: this.ctor.enableJsonFlag,
        flags: this.ctor.flags,
        strict: this.ctor.strict,
      });

      // SAFETY: oclif types what it parsed from `this.ctor` loosely; these are the flags and args of T.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See the SAFETY note.
      this.flags = flags as CommandFlags<T>;
      // SAFETY: as above, for the args.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See the SAFETY note.
      this.args = args as CommandArgs<T>;
    } catch (error) {
      // No `cause`: oclif's parse error holds the command and its config, which diagnostics would walk.
      throw new CommandError({
        code: "invalid-usage",
        exitCode: EXIT_CODES.USAGE,
        // oclif ends its message with a pointer to `--help`, which the hint already gives.
        message: stringifyError(error).replace(
          /\nSee more help with --help$/u,
          ""
        ),
        hint: "Check the flags and arguments with `--help`.",
      });
    }
  }

  /**
   * Prints the error as the conventions shape it, on stderr or as the `--json` document, and exits
   * with its exit code. A cancelled prompt prints nothing.
   *
   * @param error - What the command threw.
   */
  protected override async catch(error: Error) {
    if (error instanceof Errors.ExitError) {
      // A command's own `this.exit(code)`: see the flag below.
      error.skipOclifErrorHandling = true;

      throw error;
    }

    this.diagnostics.debug(error);

    await this.diagnostics.flush();

    const failure = toCommandError(error, this.errorMappers);
    const message = maskText(stripVTControlCharacters(failure.message));

    const hint =
      failure.hint === undefined
        ? undefined
        : maskText(stripVTControlCharacters(failure.hint));

    const details =
      failure.details === undefined
        ? undefined
        : maskSecrets(failure.details, this.secretKeys);

    if (failure.exitCode === EXIT_CODES.INTERRUPTED) {
      if (message !== "") {
        this.output.stderrLog.warn(message);
      }
    } else if (this.jsonEnabled()) {
      this.logJson({ error: { code: failure.code, message, hint, details } });
    } else {
      this.output.stderrLog.error(
        [message, hint].filter((line) => line !== undefined).join("\n")
      );

      if (details !== undefined) {
        this.output.stderrLog.message(JSON.stringify(details, null, 2));
      }
    }

    const exit = new Errors.ExitError(failure.exitCode);

    // aio's launcher passes this to its own copy of oclif's `handle`, where `instanceof ExitError`
    // fails for this copy's error, so it would print "EEXIT: <code>". This flag stops that.
    exit.skipOclifErrorHandling = true;

    throw exit;
  }

  /**
   * Prints the `--json` document on the command's stdout.
   *
   * @param json - The command's result or error, printed as indented JSON.
   */
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- oclif's signature: any result or error.
  override logJson(json: unknown) {
    this.output.stdout.write(
      `${ux.colorizeJson(json, { pretty: true, theme: this.config.theme?.json })}\n`
    );
  }

  /**
   * Workaround for aio-cli 11.2.0, whose `bin/run` does `run().then(flush)`: it passes the
   * command's result to oclif's `flush(ms)` as its timeout, so Node warns about a NaN timeout and
   * flush gives up after 1 ms. oclif has already printed the result by the time `super._run()`
   * returns, so nothing is lost by returning nothing.
   * Remove once https://github.com/adobe/aio-cli/pull/859 is released.
   */
  // oxlint-disable-next-line landmines/no-explicit-return-types -- oclif declares _run generic, and an override must keep its signature.
  protected override async _run<R>(): Promise<R> {
    await super._run<R>();

    // SAFETY: aio's launcher and oclif's execute only pass this value on (to flush) or drop it.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- No R exists to return; see above.
    return undefined as R;
  }
}
