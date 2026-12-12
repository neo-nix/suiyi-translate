import { AppError } from "../shared/errors";
const cooldown = new Map<string, number>();
export async function fetchResponse(
  url: URL,
  signal: AbortSignal,
): Promise<Response> {
  const allowed =
    (url.origin === "https://translate.googleapis.com" &&
      url.pathname === "/translate_a/single" &&
      !url.searchParams.has("key")) ||
    (url.origin === "https://translate.google.com" &&
      url.pathname === "/translate_tts" &&
      url.searchParams.get("client") === "tw-ob" &&
      url.searchParams.get("ie") === "UTF-8" &&
      ["en", "zh-CN"].includes(url.searchParams.get("tl") ?? "") &&
      [...url.searchParams.keys()].every((key) =>
        ["client", "ie", "tl", "q"].includes(key),
      )) ||
    (url.origin === "https://api.dictionaryapi.dev" &&
      /^\/api\/v2\/entries\/en\/[^/]+$/.test(url.pathname)) ||
    (url.origin === "https://dict.youdao.com" &&
      url.pathname === "/jsonapi" &&
      [...url.searchParams.keys()].every((key) => key === "q")) ||
    (url.origin === "https://api.mymemory.translated.net" &&
      url.pathname === "/get" &&
      url.searchParams.get("langpair") === "en|zh-CN" &&
      [...url.searchParams.keys()].every((key) =>
        ["q", "langpair"].includes(key),
      ));
  if (!allowed || url.username || url.password)
    throw new AppError("INVALID_REQUEST", "不允许访问此服务地址");
  if ((cooldown.get(url.origin) ?? 0) > Date.now())
    throw new AppError("RATE_LIMITED", "免费服务暂时限流，请稍后再试");
  const response = await fetch(url, {
    signal,
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
  });
  if (response.status === 404)
    throw new AppError("NOT_FOUND", "暂无词典条目，可尝试查询原形");
  if (response.status === 429) {
    const raw = response.headers.get("Retry-After");
    const seconds = Number(raw);
    const duration =
      raw && Number.isFinite(seconds)
        ? seconds * 1000
        : raw
          ? Date.parse(raw) - Date.now()
          : 60000;
    cooldown.set(
      url.origin,
      Date.now() + Math.min(Math.max(duration || 60000, 1000), 3600000),
    );
    throw new AppError("RATE_LIMITED", "免费服务暂时限流，请稍后再试");
  }
  if (!response.ok)
    throw new AppError("PROVIDER_UNAVAILABLE", "免费服务暂不可用，请稍后重试");
  return response;
}
export async function fetchJson(
  url: URL,
  signal: AbortSignal,
): Promise<unknown> {
  const response = await fetchResponse(url, signal);
  if (!(response.headers.get("Content-Type") ?? "").includes("json"))
    throw new AppError("BAD_RESPONSE", "服务返回了无法识别的内容");
  try {
    return await response.json();
  } catch {
    throw new AppError("BAD_RESPONSE", "服务返回的数据格式异常");
  }
}
