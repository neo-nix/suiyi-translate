import type { ApiError, ErrorCode } from "./types";
export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}
export function apiError(error: unknown): ApiError {
  if (error instanceof AppError)
    return { code: error.code, message: error.message };
  if (error instanceof Error && error.name === "AbortError")
    return { code: "CANCELLED", message: "查询已取消" };
  return { code: "NETWORK", message: "服务连接失败，请检查网络后重试" };
}
