import React, { useEffect, useState } from "react";
import { IoPlay } from "react-icons/io5";

// Embedded players sometimes try to redirect the whole tab; this makes the browser ask before leaving.
const confirmLeave = (e) => {
    e.preventDefault();
    e.returnValue = "";
};

const EmbedFrame = ({ src, title }) => {
    const [loading, setLoading] = useState(true);

    return (
        <>
            {loading && <div className="wpLoading"><div className="wpSpinner" /></div>}
            <iframe
                src={src}
                title={title}
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                allowFullScreen
                referrerPolicy="origin"
                onLoad={() => setLoading(false)}
            />
        </>
    );
};

const EmbedPlayer = ({ src, title, backdrop, serverName, reloadKey }) => {
    const [started, setStarted] = useState(false);

    useEffect(() => {
        if (!started) return;
        window.addEventListener("beforeunload", confirmLeave);
        return () => window.removeEventListener("beforeunload", confirmLeave);
    }, [started]);

    if (!started) {
        return (
            <div className="wpCover" style={backdrop ? { backgroundImage: `url(${backdrop})` } : undefined}>
                <div className="wpCoverShade" />
                <div className="wpCoverBody">
                    <button className="wpBigPlay" onClick={() => setStarted(true)} aria-label={`Play ${title}`}>
                        <IoPlay />
                    </button>
                    <p>Tap to play on <strong>{serverName}</strong></p>
                </div>
            </div>
        );
    }

    return <EmbedFrame key={`${src}|${reloadKey}`} src={src} title={title} />;
};

export default EmbedPlayer;
