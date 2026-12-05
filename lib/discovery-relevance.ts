import type { ZhihuQuestionRecommendation } from "./zhihu-discovery-types";
import { understandSearchQuery } from "./search-knowledge";

export type RecommendationRelevance = {
  items: ZhihuQuestionRecommendation[];
  upstreamCount: number;
  filteredCount: number;
  terms: string[];
  conceptual: boolean;
};

function normalize(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase("zh-CN").trim();
}

export function filterRecommendationRelevance(
  query: string,
  items: ZhihuQuestionRecommendation[],
): RecommendationRelevance {
  const understanding = understandSearchQuery(query);
  if (!understanding.matchedConcept) {
    return {
      items,
      upstreamCount: items.length,
      filteredCount: 0,
      terms: [],
      conceptual: false,
    };
  }

  const terms = [
    understanding.matchedConcept.canonical,
    understanding.matchedConcept.matchedTerm,
    ...understanding.aliases.map((alias) => alias.term),
    ...understanding.relatedConcepts.map((concept) => concept.term),
  ]
    .filter((term): term is string => Boolean(term.trim()))
    .map(normalize)
    .filter((term, index, all) => all.indexOf(term) === index)
    .sort((left, right) => right.length - left.length);

  const relevant = items.filter((item) => {
    const title = normalize(item.Title);
    return terms.some((term) => title.includes(term));
  });

  return {
    items: relevant,
    upstreamCount: items.length,
    filteredCount: items.length - relevant.length,
    terms,
    conceptual: true,
  };
}
