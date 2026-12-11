const STORAGE_KEY = "vmflix:server:v2";
const AUDIO_STORAGE_KEY = "vmflix:audio";

export const SERVERS = [
    {
        key: "cinemaos",
        name: "CinemaOS",
        audioHash: true,
        movie: (id) => `https://cinemaos.tech/player/${id}`,
        tv: (id, s, e) => `https://cinemaos.tech/player/${id}/${s}/${e}`,
    },
    {
        key: "vidlink",
        name: "VidLink",
        movie: (id) => `https://vidlink.pro/movie/${id}?autoplay=true&title=false&poster=false`,
        tv: (id, s, e) => `https://vidlink.pro/tv/${id}/${s}/${e}?autoplay=true&title=false&poster=false`,
    },
    {
        key: "vidsrc",
        name: "VidSrc",
        movie: (id) => `https://vidsrc.me/embed/movie?tmdb=${id}&autoplay=true`,
        tv: (id, s, e) => `https://vidsrc.me/embed/tv?tmdb=${id}&season=${s}&episode=${e}&autoplay=true`,
    },
    {
        key: "vidrock",
        name: "Vidrock",
        audioParam: "lang",
        movie: (id) => `https://vidrock.net/movie/${id}?autoplay=true`,
        tv: (id, s, e) => `https://vidrock.net/tv/${id}/${s}/${e}?autoplay=true`,
    },
    {
        key: "2embed",
        name: "2Embed",
        movie: (id) => `https://www.2embed.cc/embed/${id}?autoplay=true`,
        tv: (id, s, e) => `https://www.2embed.cc/embedtv/${id}&s=${s}&e=${e}`,
    },
    {
        key: "embedsu",
        name: "EmbedSu",
        movie: (id) => `https://embed.su/embed/movie/${id}?autoplay=1`,
        tv: (id, s, e) => `https://embed.su/embed/tv/${id}/${s}/${e}?autoplay=1`,
    },
];

export const findServer = (key) => SERVERS.find((s) => s.key === key) || SERVERS[0];

// Accepts a 2-3 letter language code from the ?audio= query param (e.g. "hi").
export const normalizeAudio = (value) => {
    const audio = value?.trim().toLowerCase();
    return audio && /^[a-z]{2,3}$/.test(audio) ? audio : null;
};

// audioParam: query param the player reads (Vidrock uses it as the default subtitle language).
// audioHash: the player ignores it, but userscripts/cinemaos-audio.user.js reads #audio=xx to pick that audio language.
const withAudio = (server, url, audio) => {
    if (!audio || !(server.audioParam || server.audioHash)) return url;
    const next = new URL(url);
    if (server.audioParam) next.searchParams.set(server.audioParam, audio);
    if (server.audioHash) next.hash = `audio=${audio}`;
    return next.toString();
};

export const getEmbedUrl = (server, mediaType, id, season = 1, episode = 1, audio = null) =>
    withAudio(server, mediaType === "tv" ? server.tv(id, season, episode) : server.movie(id), audio);

export const loadServerKey = () => {
    try {
        return localStorage.getItem(STORAGE_KEY);
    } catch {
        return null;
    }
};

export const saveServerKey = (key) => {
    try {
        localStorage.setItem(STORAGE_KEY, key);
    } catch {
        /* storage unavailable */
    }
};

// ?audio=xx always opens CinemaOS (it has an in-player audio picker), regardless of the saved server.
export const getInitialServerKey = (audio) => (audio ? "cinemaos" : loadServerKey());

const loadAudio = () => {
    try {
        return normalizeAudio(localStorage.getItem(AUDIO_STORAGE_KEY));
    } catch {
        return null;
    }
};

const saveAudio = (audio) => {
    try {
        if (audio) localStorage.setItem(AUDIO_STORAGE_KEY, audio);
        else localStorage.removeItem(AUDIO_STORAGE_KEY);
    } catch {
        /* storage unavailable */
    }
};

// ?audio=xx is remembered for later titles; ?audio=off forgets it. "explicit" is true when the query decided it.
export const resolveAudio = (queryValue) => {
    const raw = queryValue?.trim().toLowerCase();
    if (raw === "off") {
        saveAudio(null);
        return { audio: null, explicit: true };
    }
    const requested = normalizeAudio(raw);
    if (requested) {
        saveAudio(requested);
        return { audio: requested, explicit: true };
    }
    return { audio: loadAudio(), explicit: false };
};
