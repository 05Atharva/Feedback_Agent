import { api } from '../api/client';
import { useAsyncData } from './useAsyncData';

/** Loads every category (both types); callers filter client-side. */
export function useCategories() {
  return useAsyncData(() => api.listCategories(), 'categories');
}
