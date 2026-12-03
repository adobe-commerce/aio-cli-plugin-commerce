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

import {
  CommandError,
  EXIT_CODES,
} from "@aio-cli-plugin-commerce/common/errors";
import {
  answerOrExit,
  requireInput,
} from "@aio-cli-plugin-commerce/common/prompts";
import type { PromptContext } from "@aio-cli-plugin-commerce/common/prompts";
import { autocomplete, text } from "@clack/prompts";
import { picklist, safeParse } from "valibot";

import type { CreateInput, Metadata } from "#lib/commerce-cloud-manager/types";

interface CreateFlags {
  name?: string;
  product: string;
  type?: string;
  region?: string;
  "data-pack"?: string;
  description?: string;
}

const requiredInput = async (
  name: string,
  value: string | undefined,
  context: PromptContext,
  choices?: string[]
) => {
  if (value !== undefined) {
    return value;
  }

  requireInput(context, name);

  const streams = {
    input: context.output.stdin,
    output: context.output.stdout,
  };

  if (choices) {
    if (!choices.length) {
      throw new CommandError({
        code: "no-available-values",
        message: `No ${name} values are available.`,
        hint: "Check instance metadata and organization entitlements.",
      });
    }

    return answerOrExit(
      await autocomplete({
        ...streams,
        message: `Choose ${name}`,
        options: choices.map((choice) => ({ value: choice })),
      })
    );
  }

  return answerOrExit(
    await text({
      ...streams,
      message: `Enter ${name}`,
      validate: (answer) =>
        (answer ?? "").trim() === "" ? `Enter ${name}.` : undefined,
    })
  );
};

/** Validate creation input against current metadata, prompting only when permitted. */
export const creationInput = async (
  flags: CreateFlags,
  metadata: Metadata,
  context: PromptContext
) => {
  const product = safeParse(
    picklist(["COMMERCE_AS_A_CLOUD_SERVICE", "COMMERCE_OPTIMIZER"]),
    flags.product
  );

  if (!product.success) {
    throw new CommandError({
      code: "invalid-product",
      message: "Unsupported creation product.",
      hint: "Choose COMMERCE_AS_A_CLOUD_SERVICE or COMMERCE_OPTIMIZER.",
      exitCode: EXIT_CODES.USAGE,
    });
  }

  const suppliedName = await requiredInput("name", flags.name, context);

  const name = suppliedName.trim();

  const suppliedType = await requiredInput("type", flags.type, context, [
    ...new Set(
      metadata.regions
        .filter((region) => region.products.includes(flags.product))
        .flatMap((region) =>
          region.environments.map((env) => env.toLowerCase())
        )
    ),
  ]);

  const type = suppliedType.toUpperCase();

  const regions = metadata.regions
    .filter(
      (region) =>
        region.products.includes(flags.product) &&
        region.environments.includes(type)
    )
    .map((region) => region.code);

  const region = await requiredInput("region", flags.region, context, regions);

  if (!name || !regions.includes(region)) {
    throw new CommandError({
      code: "invalid-create-input",
      message: "The creation inputs do not match available metadata.",
      hint: "Use instance metadata to choose a supported product, type and region.",
      exitCode: EXIT_CODES.USAGE,
    });
  }

  const dataPack = flags["data-pack"];

  if (
    dataPack !== undefined &&
    !metadata.availableDataPacks.some(
      (entry) =>
        entry.code === dataPack &&
        entry.products.includes(flags.product) &&
        entry.environments.includes(type)
    )
  ) {
    throw new CommandError({
      code: "invalid-data-pack",
      message: "The data pack is unavailable for this product and type.",
      hint: "Choose a compatible data pack from instance metadata.",
      exitCode: EXIT_CODES.USAGE,
    });
  }

  const result: CreateInput = {
    name,
    product: product.output,
    type,
    region,
    description: flags.description,
    dataPack: dataPack === undefined ? undefined : { code: dataPack },
  };

  return result;
};
