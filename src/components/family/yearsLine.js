/** 072 FR-004: the years a box shows ("Born 1921, died 2019"), or null when it has none. */
export function yearsLine({ birthYear, deathYear, hasDied }) {
  if (hasDied && !deathYear) return birthYear ? `Born ${birthYear}, died` : 'Died';
  if (birthYear && deathYear) return `Born ${birthYear}, died ${deathYear}`;
  if (birthYear) return `Born ${birthYear}`;
  if (deathYear) return `Died ${deathYear}`;
  return null;
}

export default yearsLine;
