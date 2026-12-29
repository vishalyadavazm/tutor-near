"use client";

import { useEffect, useState } from "react";
import Select from "@/components/ui/Select";
import type { TestCategory, TestSubCategory } from "@/lib/test-series";
import type { TestCatalogFilterValue } from "@/lib/test-catalog";
import {
  getActiveTestCategories,
  getTestSubCategories,
} from "@/services/test-series.service";
import { usePermissions } from "./PermissionsProvider";
import { ErrorNote, errorText } from "./TestUI";

export default function TestCatalogFilters({
  value,
  onChange,
  creatorId,
}: {
  value: TestCatalogFilterValue;
  onChange: (value: TestCatalogFilterValue) => void;
  creatorId?: number;
}) {
  const access = usePermissions();
  const [parents, setParents] = useState<{ key: string; data: TestCategory[]; error: string } | null>(null);
  const [options, setOptions] = useState<{ key: string; data: TestSubCategory[]; error: string } | null>(null);
  const [requested, setRequested] = useState(!!value.category || !!value.subCategory);
  const [revision, setRevision] = useState(0);
  const readCategories = access.can("test_category", "read");
  const readSubCategories = access.can("test_sub_category", "read");
  const parentKey = `${readCategories}:${access.account?.id ?? ""}:${revision}`;
  const key = `${readSubCategories}:${creatorId ?? "all"}:${value.category}:${access.account?.id ?? ""}:${revision}`;
  const shouldLoad = readSubCategories && (requested || !!value.category || !!value.subCategory);
  useEffect(() => {
    if (!readCategories) return;
    const controller = new AbortController();
    getActiveTestCategories(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setParents({ key: parentKey, data, error: "" });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setParents({ key: parentKey, data: [], error: errorText(error) });
      });
    return () => controller.abort();
  }, [readCategories, parentKey]);
  useEffect(() => {
    if (!shouldLoad) return;
    const controller = new AbortController();
    getTestSubCategories({
      ...(creatorId !== undefined ? { ownerId: creatorId } : {}),
      ...(value.category ? { categoryId: Number(value.category) } : {}),
    }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setOptions({ key, data, error: "" });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setOptions({ key, data: [], error: errorText(error) });
      });
    return () => controller.abort();
  }, [shouldLoad, creatorId, value.category, key]);
  const current = options?.key === key ? options : null;
  const parentOptions = parents?.key === parentKey ? parents : null;
  const error = [readCategories ? parentOptions?.error : "", current?.error].filter(Boolean).join(" ");
  const loading = shouldLoad && !current;
  const categories = readCategories
    ? parentOptions?.data ?? []
    : [...new Map(current?.data.map((item) => [item.category.id, item.category]) ?? []).values()];
  const subCategories = current?.data.filter(
    (item) => !value.category || String(item.category.id) === value.category,
  ) ?? [];
  return (
    <div className="basis-full">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {(readCategories || readSubCategories) && (
          <Select
            aria-label="Filter test category"
            value={value.category}
            disabled={readCategories && !parentOptions}
            onOpen={() => { if (!readCategories) setRequested(true); }}
            onValueChange={(category) =>
              onChange({ ...value, category, subCategory: "" })
            }
            options={[
              { value: "", label: "All categories" },
              ...categories.map((item) => ({
                value: item.id,
                label: item.name,
              })),
            ]}
          />
        )}
        {readSubCategories && (
          <Select
            aria-label="Filter test subcategory"
            value={value.subCategory}
            onOpen={() => setRequested(true)}
            onValueChange={(subCategory) => onChange({ ...value, subCategory })}
            options={[
              { value: "", label: loading ? "Loading subcategories..." : "All subcategories", disabled: loading },
              ...(value.subCategory && !subCategories.some((item) => String(item.id) === value.subCategory)
                ? [{ value: value.subCategory, label: "Selected subcategory" }]
                : []),
              ...subCategories.map((item) => ({
                value: item.id,
                label: `${item.name} · ${item.category.name}${subCategories.some((other) => other.id !== item.id && other.name === item.name && other.category.id === item.category.id) ? ` (#${item.id})` : ""}`,
              })),
            ]}
          />
        )}
        <Select
          aria-label="Filter test activity"
          value={value.activity}
          onValueChange={(activity) => onChange({ ...value, activity })}
          options={[
            { value: "", label: "All tests" },
            { value: "is_saved", label: "Saved by me" },
            { value: "is_liked", label: "Liked by me" },
            { value: "is_attempted", label: "Attempted by me" },
          ]}
        />
        <Select
          aria-label="Sort tests"
          value={value.sort}
          onValueChange={(sort) => onChange({ ...value, sort })}
          options={[
            { value: "-id", label: "Newest first" },
            { value: "-average_rating,id", label: "Highest rated" },
            { value: "-total_likes,id", label: "Most liked" },
            { value: "name,id", label: "Name A–Z" },
          ]}
        />
      </div>
      <ErrorNote message={error} />
      {error && (
        <button
          type="button"
          onClick={() => setRevision((value) => value + 1)}
          className="mt-1 text-xs font-semibold text-brand-orange hover:underline"
        >
          Retry filter options
        </button>
      )}
    </div>
  );
}
