import { AppError } from "./errors";
import type { Message, Result } from "./types";
export function createClient(panelSessionId = crypto.randomUUID()) {
  const active = new Set<string>();
  const send = async <T>(
    type: string,
    payload: Record<string, unknown> = {},
  ): Promise<T> => {
    const requestId = crypto.randomUUID();
    const message: Message = {
      version: 1,
      requestId,
      panelSessionId,
      type,
      payload,
    };
    let timer: ReturnType<typeof setTimeout>;
    active.add(requestId);
    try {
      const response = await Promise.race([
        chrome.runtime.sendMessage(message) as Promise<Result<T>>,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            cancel(requestId);
            reject(new AppError("TIMEOUT", "查询超时，请重试"));
          }, 12000);
        }),
      ]);
      if (!response || response.requestId !== requestId)
        throw new AppError("NETWORK", "扩展连接已断开，请重新加载网页");
      if (!response.ok)
        throw new AppError(response.error.code, response.error.message);
      return response.data;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("NETWORK", "扩展连接已断开，请重新加载网页后启用");
    } finally {
      clearTimeout(timer!);
      active.delete(requestId);
    }
  };
  const cancel = (targetRequestId: string) => {
    try {
      void chrome.runtime
        .sendMessage({
          version: 1,
          requestId: crypto.randomUUID(),
          panelSessionId,
          type: "CANCEL_REQUEST",
          payload: { targetRequestId },
        })
        .catch(() => {});
    } catch {
      /* reloaded extension */
    }
  };
  return {
    send,
    cancelAll: () => {
      for (const id of active) cancel(id);
      active.clear();
    },
  };
}
