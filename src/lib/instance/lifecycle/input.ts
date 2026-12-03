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

import { autocomplete, text } from "@clack/prompts";
import { picklist, safeParse } from "valibot";

import { CommandError } from "#source/lib/cli/error";
import { promptValue, requirePrompt } from "#source/lib/cli/interaction";
import type {
  CreateInput,
  Metadata,
} from "#source/lib/commerce-cloud-manager/types";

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
  json: boolean,
  choices?: string[]
) => {
  if (value !== undefined) {
    return value;
  }

  requirePrompt(json, name);

  const context = { output: process.stdout };

  if (choices) {
    if (!choices.length) {
      throw new CommandError(
        "NO_AVAILABLE_VALUES",
        `No ${name} values are available.`,
        "Check instance metadata and organization entitlements."
      );
    }

    return promptValue(
      await autocomplete({
        ...context,
        message: `Choose ${name}`,
        options: choices.map((choice) => ({ value: choice })),
      })
    );
  }

  return promptValue(
    await text({
      ...context,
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
  json = false
) => {
  const product = safeParse(
    picklist(["COMMERCE_AS_A_CLOUD_SERVICE", "COMMERCE_OPTIMIZER"]),
    flags.product
  );

  if (!product.success) {
    throw new CommandError(
      "INVALID_PRODUCT",
      "Unsupported creation product.",
      "Choose COMMERCE_AS_A_CLOUD_SERVICE or COMMERCE_OPTIMIZER.",
      2
    );
  }

  const suppliedName = await requiredInput("name", flags.name, json);

  const name = suppliedName.trim();

  const suppliedType = await requiredInput("type", flags.type, json, [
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

  const region = await requiredInput("region", flags.region, json, regions);

  if (!name || !regions.includes(region)) {
    throw new CommandError(
      "INVALID_CREATE_INPUT",
      "The creation inputs do not match available metadata.",
      "Use instance metadata to choose a supported product, type and region.",
      2
    );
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
    throw new CommandError(
      "INVALID_DATA_PACK",
      "The data pack is unavailable for this product and type.",
      "Choose a compatible data pack from instance metadata.",
      2
    );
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
