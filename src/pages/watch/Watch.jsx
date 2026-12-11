import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import dayjs from "dayjs";
import { IoClose } from "react-icons/io5";
import { FiRefreshCw } from "react-icons/fi";
import "./style.scss";
import useFetch from "../../hooks/useFetch";
import { PageNotFound } from "../404/PageNotFound";
import EmbedPlayer from "./EmbedPlayer";
import { SERVERS, findServer, getEmbedUrl, getInitialServerKey, resolveAudio, saveServerKey } from "./servers";

const MEDIA_TYPES = ["movie", "tv"];

const WatchPage = ({ mediaType, id }) => {
    const isTv = mediaType === "tv";
    const { data, loading } = useFetch(`/${mediaType}/${id}`);
    const [params, setParams] = useSearchParams();
    const navigate = useNavigate();
    const [{ audio, explicit }] = useState(() => resolveAudio(params.get("audio")));
    const [serverKey, setServerKey] = useState(() => getInitialServerKey(explicit ? audio : null));
    const [reloadKey, setReloadKey] = useState(0);
    const allowLeaveRef = useRef(false);

    const server = findServer(serverKey);
    const title = data?.title || data?.name;
    const date = data?.release_date || data?.first_air_date;
    const year = date ? dayjs(date).year() : null;

    const seasons = useMemo(
        () => (data?.seasons || []).filter((s) => s.season_number > 0 && s.episode_count > 0),
        [data]
    );
    const currentSeason = seasons.find((s) => s.season_number === parseInt(params.get("s"), 10)) || seasons[0];
    const season = currentSeason?.season_number ?? 1;
    const episodeCount = currentSeason?.episode_count ?? 1;
    const episode = Math.min(Math.max(1, parseInt(params.get("e"), 10) || 1), episodeCount);

    useEffect(() => {
        if (!title) return;
        const previous = document.title;
        document.title = `Watch ${title} • VMFlix`;
        return () => { document.title = previous; };
    }, [title]);

    const pickServer = (key) => {
        setServerKey(key);
        saveServerKey(key);
    };

    const pickEpisode = (s, e) => setParams({ s, e }, { replace: true });

    // Show the browser's previous page (even if it's another site); only fall back to details when there is no history at all.
    // The leave guard is skipped here so closing doesn't trigger the browser's "changes may not be saved" prompt.
    const closePlayer = () => {
        if (window.history.length > 1) {
            allowLeaveRef.current = true;
            window.history.back();
            // If the back navigation doesn't happen, re-arm the guard.
            setTimeout(() => { allowLeaveRef.current = false; }, 1500);
        } else {
            navigate(`/${mediaType}/${id}`, { replace: true });
        }
    };
    const heading = [title, year && `(${year})`, isTv && `S${season} E${episode}`].filter(Boolean).join(" ");

    if (loading === false && !data?.id) {
        return (
            <div className="watchPage">
                <div className="wpCard wpMissing">
                    <p>We couldn&apos;t find this title.</p>
                    <Link className="wpLink" to="/">Back to home</Link>
                </div>
            </div>
        );
    }

    return (
        <div className="watchPage">
            <div className="wpCard">
                <div className="wpHeader">
                    <span className="wpTitle">{heading || "Loading…"}</span>
                    <button className="wpClose" onClick={closePlayer} aria-label="Close player">
                        <IoClose />
                    </button>
                </div>

                <div className="wpStage">
                    {data ? (
                        <EmbedPlayer
                            src={getEmbedUrl(server, mediaType, id, season, episode, audio)}
                            title={title}
                            backdrop={data.backdrop_path ? `https://image.tmdb.org/t/p/w1280${data.backdrop_path}` : null}
                            serverName={server.name}
                            reloadKey={reloadKey}
                            allowLeaveRef={allowLeaveRef}
                        />
                    ) : (
                        <div className="wpLoading"><div className="wpSpinner" /></div>
                    )}
                </div>

                <div className="wpBar">
                    <div className="wpServers">
                        {SERVERS.map((s) => (
                            <button
                                key={s.key}
                                className={`wpServer${s.key === server.key ? " on" : ""}`}
                                onClick={() => pickServer(s.key)}
                            >
                                {s.name}
                            </button>
                        ))}
                    </div>
                    <div className="wpTools">
                        {isTv && seasons.length > 0 && (
                            <>
                                <select
                                    className="wpSelect"
                                    aria-label="Season"
                                    value={season}
                                    onChange={(e) => pickEpisode(e.target.value, 1)}
                                >
                                    {seasons.map((s) => (
                                        <option key={s.season_number} value={s.season_number}>Season {s.season_number}</option>
                                    ))}
                                </select>
                                <select
                                    className="wpSelect"
                                    aria-label="Episode"
                                    value={episode}
                                    onChange={(e) => pickEpisode(season, e.target.value)}
                                >
                                    {Array.from({ length: episodeCount }, (_, i) => (
                                        <option key={i + 1} value={i + 1}>Episode {i + 1}</option>
                                    ))}
                                </select>
                            </>
                        )}
                        <button className="wpReload" onClick={() => setReloadKey((k) => k + 1)} title="Reload player" aria-label="Reload player">
                            <FiRefreshCw />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

const Watch = () => {
    const { mediaType, id } = useParams();
    if (!MEDIA_TYPES.includes(mediaType)) return <PageNotFound />;
    return <WatchPage key={`${mediaType}-${id}`} mediaType={mediaType} id={id} />;
};

export default Watch;
