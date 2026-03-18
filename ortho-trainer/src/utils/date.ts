export const getDateKey = (value = new Date()): string => {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const daysBetweenIso = (
  earlierIso: string | null,
  laterIso: string | null = new Date().toISOString(),
): number => {
  if (!earlierIso || !laterIso) {
    return Number.POSITIVE_INFINITY;
  }

  const earlier = new Date(earlierIso).getTime();
  const later = new Date(laterIso).getTime();
  const diff = later - earlier;

  if (Number.isNaN(diff) || diff < 0) {
    return 0;
  }

  return Math.floor(diff / (1000 * 60 * 60 * 24));
};
