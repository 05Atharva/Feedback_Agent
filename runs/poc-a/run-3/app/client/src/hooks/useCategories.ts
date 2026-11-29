import { api } from '../api';
import { useQuery } from './useQuery';

export function useCategories() {
  return useQuery((signal) => api.categories.list(undefined, signal), []);
}
