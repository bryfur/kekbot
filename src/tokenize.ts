// Splits a message into words the way natural's WordTokenizer did in the
// 2018 version: runs of letters, digits and underscores; everything else
// separates words. (The `natural` package was only used for this.)
export function tokenize(text: string): string[] {
    return text.split(/[^A-Za-zА-Яа-я0-9_]+/).filter(word => word.length > 0);
}
