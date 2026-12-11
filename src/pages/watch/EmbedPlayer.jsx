import React, { useEffect, useState } from "react";
import { IoPlay } from "react-icons/io5";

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

const EmbedPlayer = ({ src, title, backdrop, serverName, reloadKey, allowLeaveRef }) => {
    const [started, setStarted] = useState(false);

    // Embedded players sometimes try to redirect the whole tab; this makes the browser ask before leaving,
    // unless the user themself closed the player (allowLeaveRef).
    useEffect(() => {
        if (!started) return;
        const confirmLeave = (e) => {
            if (allowLeaveRef?.current) return;
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", confirmLeave);
        return () => window.removeEventListener("beforeunload", confirmLeave);
    }, [started, allowLeaveRef]);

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
