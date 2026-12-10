const STORAGE_KEY = "vmflix:server";

export const SERVERS = [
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
        key: "vidsrc2",
        name: "VidSrc 2",
        movie: (id) => `https://vidsrc.xyz/embed/movie?tmdb=${id}&autoplay=1`,
        tv: (id, s, e) => `https://vidsrc.xyz/embed/tv?tmdb=${id}&season=${s}&episode=${e}&autoplay=1`,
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
    {
        key: "autoembed",
        name: "AutoEmbed",
        movie: (id) => `https://autoembed.cc/movie/tmdb/${id}?autoplay=true`,
        tv: (id, s, e) => `https://autoembed.cc/tv/tmdb/${id}-${s}-${e}?autoplay=true`,
    },
];

export const findServer = (key) => SERVERS.find((s) => s.key === key) || SERVERS[0];

export const getEmbedUrl = (server, mediaType, id, season = 1, episode = 1) =>
    mediaType === "tv" ? server.tv(id, season, episode) : server.movie(id);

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
