/**
 * 072: the saved copy of the family (written by `useFamilyTree`) and a read of it that costs no request.
 * v3 (072): the one-family answer (word-only rows, unplaced people, truncated) -- a v2 copy is never read.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const FAMILY_TREE_CACHE_KEY = '@footprint/family_tree_v3';

/** The people in the saved family, or an empty list when there is no saved copy. Never a network read. */
export async function readCachedFamilyPeople() {
  try {
    const cached = await AsyncStorage.getItem(FAMILY_TREE_CACHE_KEY);
    const parsed = cached ? JSON.parse(cached) : null;
    return Array.isArray(parsed?.people?.people) ? parsed.people.people : [];
  } catch {
    return [];
  }
}
