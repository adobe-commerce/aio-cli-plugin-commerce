import { input, select } from "@inquirer/prompts";
import { picklist, safeParse } from "valibot";

import type { CreateInput, Metadata } from "../ccm/types.ts";
import { InstanceError } from "../cli/error.ts";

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
  choices?: string[]
) => {
  if (value !== undefined) {
    return value;
  }

  if (!process.stdin.isTTY) {
    throw new InstanceError(
      "INPUT_REQUIRED",
      `Missing --${name}.`,
      `Pass --${name} explicitly in non-interactive sessions.`,
      2
    );
  }

  const context = { output: process.stderr };

  if (choices) {
    if (!choices.length) {
      throw new InstanceError(
        "NO_AVAILABLE_VALUES",
        `No ${name} values are available.`,
        "Check instance metadata and organization entitlements."
      );
    }

    return await select(
      {
        message: `Choose ${name}`,
        choices: choices.map((choice) => ({ value: choice })),
      },
      context
    );
  }

  return await input({ message: `Enter ${name}`, required: true }, context);
};

export const creationInput = async (flags: CreateFlags, metadata: Metadata) => {
  const product = safeParse(
    picklist(["COMMERCE_AS_A_CLOUD_SERVICE", "COMMERCE_OPTIMIZER"]),
    flags.product
  );

  if (!product.success) {
    throw new InstanceError(
      "INVALID_PRODUCT",
      "Unsupported creation product.",
      "Choose COMMERCE_AS_A_CLOUD_SERVICE or COMMERCE_OPTIMIZER.",
      2
    );
  }

  const suppliedName = await requiredInput("name", flags.name);

  const name = suppliedName.trim();

  const suppliedType = await requiredInput("type", flags.type, [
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

  const region = await requiredInput("region", flags.region, regions);

  if (!name || !regions.includes(region)) {
    throw new InstanceError(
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
    throw new InstanceError(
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
