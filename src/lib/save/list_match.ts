/** Finds lists by a part of their name. The best matches are first; equal ones keep their order. */
export function lists_match<List extends { name: string }>(lists: List[], query: string): List[] {
    return lists
        .map((list) => ({ list, score: match_score(list.name, query) }))
        .filter(({ score }) => score > 0)
        .sort((first, second) => second.score - first.score)
        .map(({ list }) => list);
}

export const name_is_same = (first: string, second: string) => normalize(first) === normalize(second);

const normalize = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** 0: no match. The name must have all characters of the query in the same order. */
function match_score(name: string, query: string): number {
    const text = normalize(name);
    const pattern = normalize(query).replace(/\s+/g, ' ');
    if (pattern === '') return 1;
    if (text === pattern) return 5;
    if (text.startsWith(pattern)) return 4;
    if (text.includes(` ${pattern}`)) return 3;
    if (text.includes(pattern)) return 2;

    let index = 0;
    let gaps_count = 0;
    for (const character of pattern.replaceAll(' ', '')) {
        const index_found = text.indexOf(character, index);
        if (index_found === -1) return 0;
        if (index_found > index) gaps_count += 1;
        index = index_found + 1;
    }
    return 1 / (1 + gaps_count);
}
