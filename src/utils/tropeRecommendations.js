export const MAX_RECOMMENDATION_PART_LENGTH = 3500;

export function takeRecommendationPart(text) {
  let end = Math.min(text.length, MAX_RECOMMENDATION_PART_LENGTH);
  if (end < text.length && text.codePointAt(end - 1) > 0xffff) end -= 1;
  return text.slice(0, end);
}
