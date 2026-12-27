/**
 * Hearing and speaking Japanese, shared by phrase cards and video immersion.
 * `voice` plays, `listen` hears, `match` judges.
 */
export { matchSpoken, type SpokenMatch, type SpokenTarget, type Verdict } from "./match";
export { isSpeechSupported, listenJapanese, type ListenError, type ListenOptions, type ListenResult, type Listening } from "./listen";
export { playJapanese, stopVoice, unlockVoice, type Playback, type PlaybackEnd, type PlayOptions } from "./voice";
export { useListening, useSpeechSupported, type ListeningState } from "./useListening";
