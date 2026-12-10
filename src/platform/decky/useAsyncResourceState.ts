import { useEffect, useState } from "react";
import type { ResourceState } from "@core/cache";

export async function loadAsyncResourceState<T>(loader: AsyncResourceLoader<T>): Promise<ResourceState<T>> {
  try {
    return await loader();
  } catch {
    return {
      status: "error",
      error: { kind: "unknown", userMessage: "Unable to load this content. Please try again.", retryable: true },
      isStale: false,
      isRefreshing: false,
    };
  }
}

export type AsyncResourceLoader<T> = () => Promise<ResourceState<T>>;

export function useAsyncResourceState<T>(
  loader: AsyncResourceLoader<T>,
  initialState: ResourceState<T>,
  trackPending = false,
): ResourceState<T> {
  const [state, setState] = useState<ResourceState<T>>(() => trackPending && initialState.status === "idle"
    ? { ...initialState, status: "loading" } : initialState);

  useEffect(() => {
    let cancelled = false;
    if (trackPending) {
      setState(({ error: _previousError, ...current }) => current.data === undefined
        ? { ...current, status: "loading", isRefreshing: false }
        : { ...current, isRefreshing: true });
    }

    void loadAsyncResourceState(loader)
      .then((nextState) => {
        if (!cancelled) {
          setState((currentState) => {
            if (currentState.data !== undefined && nextState.status === "error") {
              return {
                ...currentState,
                ...(trackPending ? { isRefreshing: false } : {}),
                ...(nextState.error !== undefined ? { error: nextState.error } : {}),
              };
            }

            return nextState;
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loader, trackPending]);

  return state;
}
