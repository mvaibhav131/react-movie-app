const PROVIDER_PRIORITY = { catalog: 2, archive: 1, youtube: 0 }

const heightScore = (height, target) => {
  if (!height) return 0
  if (target === 'auto') return Math.min(height, 1080) / 1080
  const wanted = Number(target)
  // Closest to the preference wins, slightly favouring equal-or-lower so we never overshoot data caps.
  const distance = Math.abs(height - wanted) / wanted
  return 1 - distance - (height > wanted ? 0.05 : 0)
}

/** A viewer who asks for an audio language gets it; otherwise the original-language upload beats a dub of the same film. */
const audioScore = (source, audio) => (audio ? (source.audioLanguage === audio ? 20 : 0) : source.audioLanguage ? -5 : 0)

/**
 * Orders playable sources best-first. A requested `audio` language comes first, then adaptive HLS (it can pick quality on
 * its own), then progressive files by closeness to the preferred quality; ties go to the more trusted provider.
 */
export const rankSources = (sources, { quality = 'auto', audio } = {}) =>
  [...sources]
    .map((source) => ({
      source,
      score: audioScore(source, audio) + (source.kind === 'hls' ? 10 : 0) + (PROVIDER_PRIORITY[source.provider] || 0) + heightScore(source.height, quality),
    }))
    .sort((a, b) => b.score - a.score)
    .map(({ source }) => source)
