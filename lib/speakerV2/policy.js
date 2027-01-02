// ספי פתיחה ניסיוניים, לא הסתברות ולא תוצאות כיול על הקלטות אמיתיות.
export const VOICE_POLICY=Object.freeze({
  minClip:3.5,
  knownSimilarity:0.72,
  knownMargin:0.15,
  unknownSimilarity:0.45,
  clusterSimilarity:0.80,
  profileCoherence:0.60,
  minCluster:2,
});
export const UNKNOWN_PREFIX='דובר לא מזוהה ';
export const isProvisional=name=>typeof name==='string'&&name.startsWith(UNKNOWN_PREFIX);
