"use client";

import { useQuery } from "@tanstack/react-query";

import { apiFetch, type ApiEnvelope } from "@/lib/api";
import type { FormFieldConfig, ReferenceFieldConfig } from "@/lib/module-config";

type DataRecord = Record<string, unknown>;

interface ReferenceSelectProps {
  name: string;
  label: string;
  reference: ReferenceFieldConfig;
  token: string | null;
  className: string;
  required?: boolean;
  defaultValue?: string | string[];
  emptyLabel?: string;
  value?: string | string[];
  onValueChange?: (value: string | string[]) => void;
  filterValue?: string;
}

function recordId(record: DataRecord): string {
  if (typeof record._id === "string") return record._id;
  if (typeof record.id === "string") return record.id;
  return "";
}

function optionText(record: DataRecord, keys: string[]): string {
  const parts = keys.flatMap((key) => {
    const value = record[key];
    if (typeof value === "string" || typeof value === "number") {
      return [String(value).replaceAll("_", " ")];
    }
    if (Array.isArray(value)) {
      return value.filter((item): item is string => typeof item === "string");
    }
    return [];
  });
  return parts.join(" · ") || recordId(record);
}

function isSelectable(
  record: DataRecord,
  reference: ReferenceFieldConfig,
  filterValue?: string,
): boolean {
  if (reference.statuses && !reference.statuses.includes(String(record.status))) {
    return false;
  }
  if (
    reference.availability &&
    record.availability !== reference.availability
  ) {
    return false;
  }
  if (
    reference.hasRemainingQuantity &&
    Number(record.allocatedQuantity ?? 0) >= Number(record.requiredQuantity ?? 0)
  ) {
    return false;
  }
  if (
    reference.hasAvailableStock &&
    Number(record.availableQuantity ?? 0) <= 0
  ) {
    return false;
  }
  if (
    reference.dependsOn &&
    filterValue &&
    String(record[reference.dependsOn.recordKey] ?? "") !== filterValue
  ) {
    return false;
  }
  return true;
}

export function ReferenceSelect({
  name,
  label,
  reference,
  token,
  className,
  required = false,
  defaultValue,
  emptyLabel,
  value,
  onValueChange,
  filterValue,
}: ReferenceSelectProps) {
  const query = useQuery({
    queryKey: ["reference-options", reference.endpoint, token],
    queryFn: () =>
      apiFetch<ApiEnvelope<DataRecord[]>>(reference.endpoint, token!),
    enabled: Boolean(token),
    staleTime: 30_000,
  });
  const options = (query.data?.data ?? []).filter((record) =>
    isSelectable(record, reference, filterValue),
  );

  return (
    <>
      <select
        key={`${name}-${query.data ? "loaded" : "loading"}`}
        name={name}
        required={required}
        multiple={reference.multiple}
        size={reference.multiple ? Math.min(Math.max(options.length, 4), 8) : undefined}
        {...(value === undefined
          ? { defaultValue: defaultValue ?? (reference.multiple ? [] : "") }
          : { value })}
        onChange={
          onValueChange
            ? (event) => {
                onValueChange(
                  reference.multiple
                    ? Array.from(
                        event.currentTarget.selectedOptions,
                        (option) => option.value,
                      )
                    : event.currentTarget.value,
                );
              }
            : undefined
        }
        className={className}
      >
        {!reference.multiple && (
          <option value="" disabled={required}>
            {query.isPending
              ? `Loading ${label.toLowerCase()}…`
              : emptyLabel ?? `Select ${label.toLowerCase()}`}
          </option>
        )}
        {options.map((record) => {
          const id = recordId(record);
          return id ? (
            <option key={id} value={id}>
              {optionText(record, reference.labelKeys)}
            </option>
          ) : null;
        })}
        {!query.isPending && !query.isError && options.length === 0 && (
          <option value="" disabled>
            No matching records available
          </option>
        )}
      </select>
      {query.isError && (
        <span role="alert" className="mt-1 block text-xs text-rose-700 dark:text-rose-300">
          Could not load {label.toLowerCase()}: {query.error.message}{" "}
          <button
            type="button"
            onClick={() => void query.refetch()}
            className="font-semibold underline"
          >
            Retry
          </button>
        </span>
      )}
      {reference.multiple && !query.isError && (
        <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
          Select multiple items with Ctrl (Windows/Linux) or Command (Mac).
        </span>
      )}
      {!query.isError && !query.isPending && options.length === 100 && (
        <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
          Showing the first 100 records.
        </span>
      )}
    </>
  );
}

export function ReferenceFieldInput({
  field,
  token,
  className,
  defaultValue,
  emptyLabel,
  value,
  onValueChange,
  filterValue,
}: {
  field: FormFieldConfig;
  token: string | null;
  className: string;
  defaultValue?: string | string[];
  emptyLabel?: string;
  value?: string | string[];
  onValueChange?: (value: string | string[]) => void;
  filterValue?: string;
}) {
  if (field.kind !== "reference" || !field.reference) return null;
  return (
    <ReferenceSelect
      name={field.name}
      label={field.label}
      reference={field.reference}
      token={token}
      className={className}
      required={field.required}
      defaultValue={defaultValue}
      emptyLabel={emptyLabel}
      value={value}
      onValueChange={onValueChange}
      filterValue={filterValue}
    />
  );
}
