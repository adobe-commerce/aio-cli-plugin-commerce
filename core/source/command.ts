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
import open from "open";

import { loginHeaders, readSelectedOrg, readToken } from "#auth";
import { createDiagnostics } from "#diagnostics";
import { classifyError, CommandError, EXIT_CODES, silentExit } from "#errors";
import { DEFAULT_FOLLOW_TIMEOUT_MS } from "#flags";
import { followOperation } from "#follow";
import { runPluginHook } from "#hook";
import { canPrompt, createInput, matchOptions, withoutOptions } from "#input";
import { resolveRequiredInstance } from "#instance";
import { reportFailure, unexpectedFailure } from "#output/failure";
import { plainText } from "#output/format";
import { layoutAfter } from "#output/layout";
import { renderPreview } from "#output/preview";
import { createOutput } from "#output/print";
import { createPaint } from "#output/style";

import type { Config, Interfaces } from "@oclif/core";
import type * as v from "valibot";
import type { Diagnostics } from "#diagnostics";
import type { FollowOperation } from "#follow";
import type { PluginHook } from "#hook";
import type { DestructiveStep, Input, InvalidValue } from "#input";
import type { InstanceRequest, ResolvedInstance } from "#instance";
import type { Layout } from "#output/layout";
import type { PreviewInput } from "#output/preview";
import type { CommandStreams, Output } from "#output/print";

/** The flags of a command of type `T`, with the base flags. */
type CommandFlags<T extends typeof Command> = Interfaces.InferredFlags<
  (typeof CommerceCommand)["baseFlags"] & T["flags"]
>;

/** Turns a service's error into the {@link CommandError} to report, or passes with `undefined`. */
type ErrorMap = (error: Error) => CommandError | undefined;

/** The arguments of a command of type `T`. */
type CommandArgs<T extends typeof Command> = Interfaces.InferredArgs<T["args"]>;

// oclif ends a parse error with a pointer to `--help`, which `next` gives, and opens a list of
// failed flag checks with this line.
const HELP_POINTER =
  /^See more help with --help$|^The following errors? occurred:$/u;

/**
 * Base of every `aio commerce` command. It parses the flags, sets up the output and diagnostics,
 * runs the shared steps of the conventions (confirmation, `--dry-run` preview, following an
 * operation, the token read) and turns anything thrown into the error output and exit code.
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

  /** Messages on stderr, results on stdout. */
  protected readonly output: Output;
  /** Prompts for missing input, on stdin and stderr. */
  protected readonly input: Input;
  /** Set by `init`. */
  protected flags!: CommandFlags<T>;
  /** Set by `init`. */
  protected args!: CommandArgs<T>;
  /** Every positional word, the declared args first, for a command with `strict = false`. Set by `init`. */
  protected positionals!: string[];
  /** Diagnostics on stderr with `--verbose` or `DEBUG`, secrets masked. Set by `init`. */
  protected diagnostics!: Diagnostics;
  /** The plugin's own secret keys, which diagnostics and error details mask too. */
  protected readonly secretKeys: readonly string[] = [];

  readonly #streams: CommandStreams;
  readonly #paint: ReturnType<typeof createPaint>;
  #exitAfterResult?: number;
  /** What the command printed so far, shared by its output, prompts, follows and errors. */
  readonly #layout: Layout = { tail: "start", flow: false };
  readonly #verbose: boolean;

  constructor(
    argv: string[],
    config: Config,
    streams: CommandStreams = process
  ) {
    super(argv, config);

    const json = this.jsonEnabled();

    // oclif parses `--verbose` later; read it from argv now, as `jsonEnabled` does.
    this.#verbose =
      argv.includes("--verbose") || (process.env.DEBUG ?? "") !== "";

    const interactive = canPrompt(streams, json);

    this.#streams = streams;
    this.#paint = createPaint(streams.stderr, this.config);

    this.output = createOutput({
      streams,
      json,
      interactive,
      verbose: this.#verbose,
      paint: {
        stdout: createPaint(streams.stdout, this.config),
        stderr: this.#paint,
      },
      layout: this.#layout,
    });

    this.input = createInput({
      streams,
      interactive,
      command: [...this.#words(), ...argv.filter((word) => word !== "--json")],
      positionals: Object.keys(this.ctor.args),
      layout: this.#layout,
      prompted: () => {
        Object.assign(this.#layout, layoutAfter("prompt", this.#layout));
      },
    });
  }

  /**
   * Parses the flags and arguments. A flag with `options` takes them in any case.
   *
   * @throws {CommandError} `invalid-usage`, exit 2, if they are invalid.
   * @throws {CommandError} `invalid-input`, exit 2, naming every flag value outside its `options`.
   */
  override async init() {
    this.diagnostics = createDiagnostics({
      config: this.config,
      stream: this.#streams.stderr,
      verbose: this.#verbose,
      secretKeys: this.secretKeys,
    });

    await super.init();

    let invalid: InvalidValue[] = [];

    try {
      const { args, argv, flags } = await this.parse({
        args: this.ctor.args,
        baseFlags: this.ctor.baseFlags,
        enableJsonFlag: this.ctor.enableJsonFlag,
        flags: withoutOptions(this.ctor.flags),
        strict: this.ctor.strict,
      });

      const matched = matchOptions(flags, this.ctor.flags);
      ({ invalid } = matched);
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- oclif types the flags it parsed from `this.ctor` loosely; they are the flags of T.
      this.flags = matched.values as CommandFlags<T>;
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- oclif types the args it parsed from `this.ctor` loosely; they are the args of T.
      this.args = args as CommandArgs<T>;
      this.positionals = argv.map(String);
    } catch (error) {
      // No `cause`: oclif's parse error holds the command and its config, which diagnostics would walk.
      throw new CommandError({
        code: "invalid-usage",
        exit: "usage",
        message: stripVTControlCharacters(stringifyError(error))
          .split("\n")
          .map((line) => line.trim())
          .filter((line) => line !== "" && !HELP_POINTER.test(line))
          .join(" "),
        next: [
          { label: "See the usage", command: [...this.#words(), "--help"] },
        ],
      });
    }

    if (invalid.length > 0) {
      throw this.input.invalid(invalid);
    }

    this.diagnostics.debug("Parsed the input", {
      command: this.id,
      args: this.args,
      flags: this.flags,
      interactive: this.input.interactive,
    });
  }

  /**
   * Turns a service's error into the {@link CommandError} the command reports, or passes with
   * `undefined`. Core calls it for the thrown error and each of its causes, outermost first, when
   * none is a {@link CommandError}.
   */
  protected mapError?: ErrorMap;

  /**
   * Reads the user's access token from aio's login: the current IMS context, else `cli`. With no
   * usable login, a terminal gets aio's browser login, unless `login` is `false`; where no prompt
   * can run, the read fails.
   *
   * @param options - `login: false` fails with `not-logged-in` instead of opening a browser.
   * `timeoutMs` bounds the read, for a process that can't answer a login.
   *
   * @throws {CommandError} `not-logged-in` when no token can be read.
   */
  protected async readToken(
    options: { login?: boolean; timeoutMs?: number } = {}
  ) {
    return await readToken({
      ...options,
      stderr: this.#streams.stderr,
      interactive: this.input.interactive,
      diagnostics: this.diagnostics,
    });
  }

  /**
   * Reads the token as {@link readToken} does and returns the headers that send aio's login with a
   * request: the bearer token and the API key of aio's login.
   *
   * @param options - As {@link readToken} takes them.
   */
  protected async readLoginHeaders(
    options: { login?: boolean; timeoutMs?: number } = {}
  ) {
    return loginHeaders(await this.readToken(options));
  }

  /**
   * Reads the IMS organization selected in aio. With none selected, it first reads the token as
   * {@link readToken} does, since selecting one needs a login, then fails with `org-required`.
   */
  protected async readSelectedOrg() {
    return await readSelectedOrg(async () => await this.readToken());
  }

  /**
   * Runs an oclif hook that another plugin answers and returns its answer parsed with
   * `hook.answer`. It throws the error the hook threw, `plugin-missing` when no installed plugin
   * answers, and `invalid-hook-answer` when the answer doesn't parse.
   *
   * @param hook - The hook, what it takes, its answer and the package that provides it.
   */
  protected async runHook<S extends v.GenericSchema>(hook: PluginHook<S>) {
    return await runPluginHook(hook, {
      config: this.config,
      diagnostics: this.diagnostics,
    });
  }

  /**
   * The instance a command outside the instance topic acts on, as the instance plugin's
   * `commerce:instance:resolve` hook resolves it: the one `selector` names, else the one this
   * project selects, else the saved default. Unless `selector` named it, it prints the instance
   * as context rows with where it came from.
   *
   * @param selector - What `--instance`, or the command's `<instance>`, names.
   * @param request - The plugin's schema of the hook's answer, and the hook's options.
   *
   * @throws {CommandError} `missing-input`, exit 2, when no instance is given, selected or saved.
   * @throws {CommandError} What {@link runHook} throws, and the hook's own errors.
   */
  protected async requireInstance<
    S extends v.GenericSchema<unknown, ResolvedInstance | null>,
  >(selector: string | undefined, request: InstanceRequest<S>) {
    const { instance, context } = await resolveRequiredInstance(
      selector,
      request,
      {
        config: this.config,
        diagnostics: this.diagnostics,
        command: this.input.command,
        positional: Object.hasOwn(this.ctor.args ?? {}, "instance"),
      }
    );

    if (context.length > 0) {
      this.output.context(context);
    }

    return instance;
  }

  /**
   * Confirms a destructive step. Call it after the `--dry-run` branch returned. With `-y` it
   * returns at once. Otherwise it asks on the terminal, No by default; a No ends the command like
   * Ctrl-C, exit 130, with nothing changed and no JSON document.
   *
   * @param step - The step, its target and its effects, and the details and commands the refusal
   * without a terminal carries.
   *
   * @throws {CommandError} `confirmation-required`, exit 2, when no prompt can run.
   * @throws {Error} When the command doesn't declare `commerceFlags.yes`.
   */
  protected async confirm(step: DestructiveStep) {
    if (!Object.hasOwn(this.ctor.flags ?? {}, "yes")) {
      throw new Error(
        `${this.id ?? "The command"} confirms a step without declaring commerceFlags.yes.`
      );
    }

    if (this.flags.yes === true) {
      return;
    }

    await this.input.confirm(step, {
      dryRun: Object.hasOwn(this.ctor.flags ?? {}, "dry-run"),
    });
  }

  /**
   * Opens a page in the browser where a prompt could run, saying so on stderr, and prints its URL
   * on stdout everywhere, linked where stdout shows hyperlinks. Elsewhere, diagnostics say the
   * browser was skipped.
   *
   * @param url - The page.
   * @param what - What the page is, for "Opening <what> in your browser.", such as "the Admin of
   * test-instance (tenant-code)".
   */
  protected async openInBrowser(url: string, what: string) {
    if (this.input.interactive) {
      this.output.log.step(`Opening ${what} in your browser.`);

      await open(url, { wait: false });
    } else {
      this.diagnostics.debug("Skipped the browser, no terminal to open it", {
        url,
      });
    }

    this.output.print(url, url);
  }

  /**
   * Prints a `--dry-run` for people and returns its `--json` document. Call it on the `--dry-run`
   * branch after every read and check, before the first change.
   *
   * @param preview - The target, the changes and what the preview could not check.
   */
  protected preview<P extends PreviewInput>(preview: P) {
    renderPreview(preview, this.output);

    return { dryRun: true as const, ...preview };
  }

  /**
   * Follows an operation to its end, with progress on stderr. The timeout is `--timeout`, else 5
   * minutes, for a command that declares `commerceFlags.follow` or `followByDefault`, else the
   * operation's own `timeoutMs`. When it passes, the command exits 4 after printing its result, or
   * 0 without `--timeout` when the operation names the log of a background process that keeps
   * following it.
   *
   * @param operation - The operation, how to poll it and how to describe its states.
   *
   * @throws {CommandError} On Ctrl-C, exit 130, naming the command that continues following.
   */
  protected async follow<S>(operation: FollowOperation<S>) {
    const declared = Object.hasOwn(this.ctor.flags ?? {}, "timeout");

    // oclif types a generic command's own flags as any. `--timeout` parses to milliseconds.
    const { timeout }: { timeout?: number; verbose: boolean } = this.flags;

    const { stderr } = this.#streams;

    // The tree leaves the trail: a blank line above it, and one before the output after it.
    if (!this.jsonEnabled()) {
      stderr.write("\n");
    }

    Object.assign(this.#layout, layoutAfter("tree", this.#layout));

    const followed = await followOperation(operation, {
      stderr,
      paint: this.#paint,
      json: this.jsonEnabled(),
      // A redraw would move the cursor over the diagnostics lines written between two polls.
      live:
        stderr.isTTY === true &&
        (process.env.CI ?? "") === "" &&
        !this.#verbose,
      timeoutMs: declared ? (timeout ?? DEFAULT_FOLLOW_TIMEOUT_MS) : undefined,
      mapError: this.mapError,
      diagnostics: this.diagnostics,
    });

    // A command without `--timeout`, such as a hook, succeeded once a background process keeps following.
    if (followed.timedOut && (declared || operation.watcherLog === undefined)) {
      this.#exitAfterResult = EXIT_CODES["not-ready"];
    }

    return followed;
  }

  /**
   * Marks the command to exit 1 after its result is printed, for a result that is a failure, such
   * as a `doctor` with failed checks.
   *
   * @param result - The result, returned as it is.
   */
  protected failWith<R>(result?: R) {
    this.#exitAfterResult = EXIT_CODES.failed;

    return result;
  }

  /**
   * Prints the error as the conventions shape it, on stderr or as the `--json` document, and exits
   * with its exit code.
   *
   * @param error - What the command threw.
   */
  protected override async catch(error: Error) {
    if (error instanceof Errors.ExitError) {
      throw silentExit(error.oclif.exit ?? EXIT_CODES.failed);
    }

    this.diagnostics.debug(error);

    await this.diagnostics.flush();

    const failure =
      classifyError(error, this.mapError) ??
      unexpectedFailure(error, {
        words: this.#words(),
        plugin: this.ctor.plugin,
        aioVersion: this.config.version,
      });

    reportFailure(failure, {
      json: this.jsonEnabled(),
      stderr: this.#streams.stderr,
      paint: this.#paint,
      secretKeys: this.secretKeys,
      logJson: (document) => {
        this.logJson(document);
      },
      layout: this.#layout,
    });

    throw silentExit(EXIT_CODES[failure.exit]);
  }

  /**
   * Prints the `--json` document on stdout: indented on a terminal, on one line elsewhere, without
   * the marks of `emphasize`.
   *
   * @param json - The command's result or error.
   */
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- oclif's signature: any result or error.
  override logJson(json: unknown) {
    const { stdout } = this.#streams;
    // No data a command passes through carries the marks, so removing them changes only core's text.
    const document = plainText(JSON.stringify(json));

    stdout.write(
      stdout.isTTY === true
        ? `${ux.colorizeJson(document, { pretty: true, theme: this.config.theme?.json })}\n`
        : `${document}\n`
    );
  }

  /**
   * Runs the command as oclif does, then exits with the code `failWith` or a follow timeout set.
   * It returns nothing, since oclif has printed the result by then.
   */
  // oxlint-disable-next-line landmines/no-explicit-return-types -- oclif declares _run generic, and an override must keep its signature.
  protected override async _run<R>(): Promise<R> {
    await super._run<R>();

    if (this.#exitAfterResult !== undefined) {
      throw silentExit(this.#exitAfterResult);
    }

    // aio-cli's `bin/run` passes the result to oclif's `flush` as its timeout, which https://github.com/adobe/aio-cli/pull/859 fixes.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- No R exists to return, and aio's launcher and oclif only pass the value on or drop it.
    return undefined as R;
  }

  #words() {
    return [this.config.bin, ...(this.id ?? "").split(":")];
  }
}
