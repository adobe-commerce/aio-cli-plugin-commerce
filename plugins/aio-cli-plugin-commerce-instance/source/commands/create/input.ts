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

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { autocomplete, text } from "@clack/prompts";

import { offers } from "#lib/ccm/api-client";
import { toWord } from "#lib/ccm/words";

import type { Diagnostics, Input } from "@adobe/aio-cli-lib-commerce";
import type { Availability, CreateInput, Metadata } from "#lib/ccm/types";
import type { ProductWord } from "#lib/ccm/words";

// The product each word of `--product` names.
const CREATABLE = {
  accs: "COMMERCE_AS_A_CLOUD_SERVICE",
  aco: "COMMERCE_OPTIMIZER",
} as const satisfies Record<ProductWord, CreateInput["product"]>;

interface CreateFlags {
  name?: string;
  product: ProductWord;
  environment?: string;
  region?: string;
  "cloud-provider"?: string;
  "data-pack"?: string;
  description?: string;
}

/** A flag whose value the metadata doesn't allow, and the values it allows. */
interface Invalid {
  flag: string;
  value: string;
  /** What the metadata offers, or nothing for a free value such as the name. */
  allowed?: readonly string[];
}

const requiredInput = async (
  name: string,
  value: string | undefined,
  input: Input,
  choices?: string[]
) => {
  if (value !== undefined) {
    return value;
  }

  if (choices?.length === 0) {
    throw new CommandError({
      code: "no-available-values",
      message: `No ${name} is available for this product.`,
      next: [
        {
          label: "See what is available",
          command: ["aio", "commerce", "instance", "create", "options"],
        },
      ],
    });
  }

  return await input.ask(name, async (io) =>
    choices === undefined
      ? await text({
          ...io,
          message: `Instance ${name}?`,
          validate: (answer) =>
            (answer ?? "").trim() === "" ? `Enter the ${name}.` : undefined,
        })
      : await autocomplete({
          ...io,
          message: `Instance ${name}?`,
          options: choices.map((choice) => ({ value: choice })),
        })
  );
};

// The row of an invalid flag: an empty name, or a value the metadata doesn't offer.
const invalidRow = ({ flag, value, allowed }: Invalid) =>
  [
    `--${flag}`,
    allowed === undefined
      ? "It is empty."
      : `${value} is not available.${allowed.length === 0 ? "" : ` Use ${allowed.join(", ")}.`}`,
  ] as const;

// The error that names every invalid input of a kind of instance, such as `accs sandbox`.
const invalidInputError = (invalid: Invalid[], kind: string) =>
  new CommandError({
    code: "invalid-create-input",
    message: `Can't create the instance. ${invalid.length === 1 ? "One input is" : `${invalid.length} inputs are`} invalid for ${kind} instances.`,
    rows: invalid.map((entry) => invalidRow(entry)),
    next: [
      {
        label: "See what is available",
        command: ["aio", "commerce", "instance", "create", "options"],
      },
    ],
    exit: "usage",
    details: {
      invalid: invalid.map(({ flag, value, allowed }) => ({
        flag,
        value,
        allowed,
      })),
    },
  });

const wordsOf = (entries: Availability[]) =>
  entries.map(({ code }) => toWord(code));

// The invalid entry of a flag whose value names none of the offered entries.
const notOffered = (
  flag: string,
  value: string,
  found: Availability | undefined,
  offered: Availability[]
) => (found === undefined ? [{ flag, value, allowed: wordsOf(offered) }] : []);

/**
 * Asks for each input the flags leave out, then checks every input against the metadata, so all
 * the invalid ones fail together. The flags take words, such as `na`, and the metadata entry each
 * word names gives the code to send.
 *
 * @param flags - The command's flags.
 * @param metadata - What the organization can create.
 * @param command - The command's input, which asks on a terminal, and its diagnostics.
 *
 * @returns The request to send, with Commerce Cloud Manager's codes, the words of the inputs it
 * checked, and whether any input was asked for.
 *
 * @throws {CommandError} `invalid-create-input`, exit 2, with a row and a `details.invalid` entry
 * per invalid flag.
 */
export const creationInput = async (
  flags: CreateFlags,
  metadata: Metadata,
  { input, diagnostics }: { input: Input; diagnostics: Diagnostics }
) => {
  const product = CREATABLE[flags.product];

  const prompted = [flags.name, flags.environment, flags.region].includes(
    undefined
  );

  const answered = await requiredInput("name", flags.name, input);
  const name = answered.trim();

  const types = [
    ...new Set(
      metadata.regions
        .filter((region) => region.products.includes(product))
        .flatMap((region) => region.environments)
    ),
  ];

  const environment = await requiredInput(
    "environment",
    flags.environment,
    input,
    types.map((type) => toWord(type))
  );

  const type = types.find((code) => toWord(code) === environment);

  const offered = (entry: Availability) =>
    type !== undefined && offers(entry, product, type);

  const regions = metadata.regions.filter(offered);

  const region = await requiredInput(
    "region",
    flags.region,
    input,
    wordsOf(regions)
  );

  const offeredRegion = regions.find(({ code }) => toWord(code) === region);
  const cloudProviders = (offeredRegion?.cloudProviders ?? []).filter(offered);
  const cloudProviderWords = wordsOf(cloudProviders);
  let cloudProvider = flags["cloud-provider"] ?? cloudProviderWords[0] ?? "aws";

  if (flags["cloud-provider"] === undefined && cloudProviderWords.length > 1) {
    cloudProvider = prompted
      ? await input.ask(
          "cloud-provider",
          async (io) =>
            await autocomplete({
              ...io,
              message: "Instance cloud provider?",
              initialValue: cloudProviderWords.includes("aws")
                ? "aws"
                : undefined,
              options: cloudProviderWords.map((value) => ({
                value,
                hint: value === "aws" ? "default" : undefined,
              })),
            })
        )
      : "aws";
  }

  if (flags["cloud-provider"] === undefined) {
    diagnostics.debug("Picked the cloud provider", {
      cloudProvider,
      offered: cloudProviderWords,
      asked: prompted && cloudProviderWords.length > 1,
    });
  }

  const offeredCloudProvider = cloudProviders.find(
    ({ code }) => toWord(code) === cloudProvider
  );

  const dataPack = flags["data-pack"];
  const dataPacks = metadata.availableDataPacks.filter(offered);

  const offeredDataPack = dataPacks.find(
    ({ code }) => toWord(code) === dataPack
  );

  if (
    name === "" ||
    type === undefined ||
    offeredRegion === undefined ||
    offeredCloudProvider === undefined ||
    (dataPack !== undefined && offeredDataPack === undefined)
  ) {
    const invalid: Invalid[] = [
      ...(name === "" ? [{ flag: "name", value: name }] : []),
      ...notOffered("region", region, offeredRegion, regions),
      ...(offeredRegion === undefined
        ? []
        : notOffered(
            "cloud-provider",
            cloudProvider,
            offeredCloudProvider,
            cloudProviders
          )),
      ...(dataPack === undefined
        ? []
        : notOffered("data-pack", dataPack, offeredDataPack, dataPacks)),
    ];

    throw invalidInputError(invalid, `${flags.product} ${environment}`);
  }

  const request: CreateInput = {
    name,
    product,
    type,
    region: offeredRegion.code,
    cloudProvider: offeredCloudProvider.code,
    description: flags.description,
    dataPack:
      offeredDataPack === undefined
        ? undefined
        : { code: offeredDataPack.code },
  };

  return {
    request,
    words: { environment, region, cloudProvider, dataPack },
    prompted,
  };
};
