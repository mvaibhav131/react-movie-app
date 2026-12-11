// ==UserScript==
// @name         CinemaOS: auto-select audio language
// @namespace    https://github.com/mvaibhav131/react-movie-app
// @version      1.0.0
// @description  Picks the audio language VMFlix asks for (#audio=hi) in the CinemaOS player.
// @match        https://cinemaos.tech/player/*
// @match        https://cinemaos.live/player/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

// Install in Tampermonkey/Violentmonkey. It must run inside the CinemaOS iframe because the VMFlix page can't script it.
// VMFlix opens CinemaOS as /player/<id>#audio=<code>; this clicks the language chip with that language's name.
// Not tested against the live player UI: if the chip isn't found, adjust findChip().

(() => {
    "use strict";

    const code = new URLSearchParams(location.hash.slice(1)).get("audio");
    if (!code) return;

    let language;
    try {
        language = new Intl.DisplayNames(["en"], { type: "language" }).of(code);
    } catch {
        language = code;
    }
    const wanted = language.toLowerCase();

    const TIMEOUT_MS = 90000;
    const started = Date.now();

    // The subtitle menu also lists languages, so anything inside a menu is skipped.
    const findChip = () =>
        Array.from(document.querySelectorAll("button, [role=button], [role=radio], [role=tab]")).find(
            (el) => el.textContent.trim().toLowerCase() === wanted && !el.closest("[role=menu]")
        );

    const timer = setInterval(() => {
        if (Date.now() - started > TIMEOUT_MS) {
            clearInterval(timer);
            return;
        }
        const chip = findChip();
        if (!chip) return;
        chip.click();
        clearInterval(timer);
    }, 500);
})();
