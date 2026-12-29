import { API } from "@/constants/api";
import { getApiErrorMessage } from "@/lib/api-error";
import { collectAllOptions } from "@/lib/collect-options";
import type { TestCategory, TestPage, TestSubCategory } from "@/lib/test-series";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

class OptionsError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
const json = (body: unknown, status = 200) => Response.json(body, {
  status, headers: { "Cache-Control": "private, no-store" },
});

/** Complete dropdown data in one browser request; upstream permissions still apply. */
export async function GET(request: Request) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const timeout = setTimeout(cancel, 45_000);
  request.signal.addEventListener("abort", cancel, { once: true });
  try {
    if (request.signal.aborted) controller.abort();
    const params = new URL(request.url).searchParams;
    const kind = params.get("kind");
    if (kind !== "categories" && kind !== "sub-categories")
      throw new OptionsError("Invalid dropdown kind.", 400);
    for (const key of params.keys()) {
      if (!["kind", "owner_id", "category_id", "active_only"].includes(key) || params.getAll(key).length !== 1)
        throw new OptionsError("Invalid dropdown query.", 400);
    }
    function id(key: string) {
      const value = params.get(key);
      if (value === null) return null;
      if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))
        throw new OptionsError("Invalid dropdown ID.", 400);
      return Number(value);
    }
    const owner = id("owner_id");
    const category = id("category_id");
    const active = params.get("active_only");
    if (active !== null && active !== "true" && active !== "false")
      throw new OptionsError("Invalid dropdown activity filter.", 400);
    if (kind === "categories" && (owner !== null || category !== null))
      throw new OptionsError("Invalid category dropdown filters.", 400);
    const cookie = request.headers.get("cookie");
    const authorization = request.headers.get("authorization");
    if (!cookie && !authorization) throw new OptionsError("Sign in to load dropdown options.", 401);
    const base = process.env.BACKEND_URL?.replace(/\/+$/, "");
    if (!base) throw new OptionsError("The backend URL is not configured.", 503);
    const headers = new Headers({ Accept: "application/json" });
    if (cookie) headers.set("Cookie", cookie);
    if (authorization) headers.set("Authorization", authorization);
    const endpoint = kind === "categories" ? API.TEST_CATEGORIES : API.TEST_SUB_CATEGORIES;
    const filter = [
      owner !== null ? `created_by:eq:${owner}` : "",
      category !== null ? `category:eq:${category}` : "",
      active === "true" ? "is_active:eq:true" : "",
    ].filter(Boolean).join(",");
    const data = await collectAllOptions<TestCategory | TestSubCategory>(async (page, signal) => {
      const url = new URL(`${base}/v1/api${endpoint}`);
      url.searchParams.set("page", String(page));
      url.searchParams.set("per_page", "200");
      url.searchParams.set("sort", kind === "categories" ? "name,id" : "order,name,id");
      if (filter) url.searchParams.set("filter", filter);
      const response = await fetch(url, { headers, signal, cache: "no-store", redirect: "manual" });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new OptionsError(
        getApiErrorMessage(body) || "Unable to load dropdown options from the backend.",
        response.status >= 400 && response.status <= 599 ? response.status : 502,
      );
      if (!body || !Array.isArray(body.data) || !body.info)
        throw new OptionsError("The backend returned invalid dropdown data.", 502);
      return body as TestPage<TestCategory | TestSubCategory>;
    }, controller.signal);
    return json({ data });
  } catch (error) {
    // Stop other pages immediately if any part of this lookup fails.
    const aborted = controller.signal.aborted;
    controller.abort();
    if (error instanceof OptionsError) return json({ error: error.message }, error.status);
    if (aborted) return json({ error: "Loading dropdown options timed out or was cancelled. Please retry." }, 504);
    return json({ error: "Unable to load complete dropdown options. Please retry." }, 502);
  } finally {
    clearTimeout(timeout);
    request.signal.removeEventListener("abort", cancel);
  }
}
