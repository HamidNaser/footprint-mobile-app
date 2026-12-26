/**
 * 092 T006: the rows of the New Friends tree (data model "Tree row"), from today's `toTreeData`
 * shape (`{ user, categories: [{ id, name, icon, organizations: [{ id, name, friends }] }] }`).
 *
 * One row per place, in today's order and grouping (every Education place, then every Work place,
 * each as `toTreeData` sorts them): `{ org, category | null, isLast }`. `category` (`{ id, name }`,
 * e.g. `education` / "Education") is set on the first place of its kind only, where the round icon
 * sits (FR-009); `isLast` marks the last place, where the upright stops at its branch (FR-021).
 */
export function treeRows(treeData) {
  const categories = Array.isArray(treeData?.categories) ? treeData.categories : [];
  const rows = [];
  categories.forEach((category) => {
    const places = Array.isArray(category?.organizations) ? category.organizations : [];
    places.forEach((org, index) => {
      rows.push({
        org,
        category: index === 0 ? { id: category.id, name: category.name } : null,
        isLast: false,
      });
    });
  });
  if (rows.length) rows[rows.length - 1].isLast = true;
  return rows;
}

export default treeRows;
