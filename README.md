# Word Frequency Sprint

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/himiiiuuu/word-freq-sprint-01/rank.svg)](https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/himiiiuuu/word-freq-sprint-01/reward.svg)](https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for the [make.fun](https://make.fun) bounty "Fastest Top-10 Word
Frequency Sprint in Node": read the text in `/input/<id>.in` (lowercase
a-z words separated by whitespace) and write the ten most frequent words
to `/output/<id>.out` as `<word> <count>`, count descending, ties in
ascending byte order. Lowest CPU time wins.

## Approach

`main.ts` (Node 22, standard library only) makes one pass over the raw
input bytes with a custom open-addressing hash table — no string is
allocated per word occurrence. A slot stores the word's offset and
length in the input buffer plus its count. The base-27 hash is
injective for words up to six letters, so those compare exactly by
hash and length; longer words are verified byte by byte, so a hash
collision can never merge two different words.

The 10th-highest count is the threshold: words above it are in, and
the lexicographically smallest of the words tied at it take the
remaining places, selected by successive byte bucketing (radix
selection) so a tie among tens of thousands of words stays cheap.

MIT licensed.
