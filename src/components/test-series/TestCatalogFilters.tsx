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
  const [options, setOptions] = useState<{
    key: string;
    categories: TestCategory[];
    children: TestSubCategory[];
  } | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const readCategories = access.can("test_category", "read");
  const readSubCategories = access.can("test_sub_category", "read");
  const key = `${readCategories}:${readSubCategories}:${creatorId ?? "all"}:${access.account?.id ?? ""}`;
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setError("");
      try {
        const [categories, children] = await Promise.all([
          readCategories
            ? getActiveTestCategories(controller.signal)
            : Promise.resolve([]),
          readSubCategories
            ? getTestSubCategories(
                creatorId !== undefined ? { ownerId: creatorId } : {},
                controller.signal,
              )
            : Promise.resolve([]),
        ]);
        if (!controller.signal.aborted)
          setOptions({ key, categories, children });
      } catch (error) {
        if (!controller.signal.aborted) setError(errorText(error));
      }
    }
    void load();
    return () => controller.abort();
  }, [readCategories, readSubCategories, creatorId, key, revision]);
  const current = options?.key === key ? options : null;
  const categories = current?.categories.length
    ? current.categories
    : [
        ...new Map(
          current?.children.map((item) => [item.category.id, item.category]) ??
            [],
        ).values(),
      ];
  const subCategories =
    current?.children.filter(
      (item) => !value.category || String(item.category.id) === value.category,
    ) ?? [];
  return (
    <div className="basis-full">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {(readCategories || readSubCategories) && (
          <Select
            aria-label="Filter test category"
            value={value.category}
            disabled={!current}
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
            disabled={!current}
            onValueChange={(subCategory) => onChange({ ...value, subCategory })}
            options={[
              { value: "", label: "All subcategories" },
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
