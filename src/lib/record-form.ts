import type { ModuleConfig } from "@/lib/module-config";

type DataRecord = Record<string, unknown>;

export function buildRecordPayload(
  config: ModuleConfig,
  formData: FormData,
  includeCreateDefaults = true,
): DataRecord {
  const result: DataRecord = {};
  const fields = config.fields ?? [];

  for (const field of fields) {
    if (field.kind === "image") continue;
    if (field.kind === "reference" && field.reference?.multiple) {
      const values = formData
        .getAll(field.name)
        .map((value) => String(value).trim())
        .filter(Boolean);
      if (values.length > 0) result[field.name] = values;
      continue;
    }

    const raw = String(formData.get(field.name) ?? "").trim();
    if (!raw) continue;

    if (field.kind === "number") {
      const value = Number(raw);
      if (!Number.isFinite(value)) {
        throw new Error(`${field.label} must be a valid number.`);
      }
      result[field.name] = value;
    } else if (field.kind === "comma-list") {
      result[field.name] = raw
        .split(",")
        .map((entry) => entry.trim())
        .filter(Boolean);
    } else {
      result[field.name] = raw;
    }
  }

  if ("latitude" in result || "longitude" in result) {
    result.coordinates = {
      latitude: Number(result.latitude),
      longitude: Number(result.longitude),
    };
    delete result.latitude;
    delete result.longitude;
  }

  if (
    includeCreateDefaults &&
    config.endpoint === "/volunteers" &&
    !result.availability
  ) {
    result.availability = "available";
  }

  return result;
}
