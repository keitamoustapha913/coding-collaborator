// Only use for read-only model requests. Never replay a tool or approval.
export async function retryGeneration<T>(
  signal: AbortSignal,
  generate: () => Promise<T>,
  onRetry?: () => void,
): Promise<T> {
  signal.throwIfAborted();
  try {
    return await generate();
  } catch (error) {
    signal.throwIfAborted();
    if (
      !(error instanceof Error) ||
      !/^Codex (timed out|disconnected)$/.test(error.message)
    )
      throw error;
    onRetry?.();
    signal.throwIfAborted();
    return generate();
  }
}
