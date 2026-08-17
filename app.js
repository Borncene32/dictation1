let player;
let transcript = [];
let current = 0;
let stopTimer;
const defaultVideoId = "HHuTrcXNxOk";
let totalScore = 0;
let checkedCount = 0;
let loadVideoTimer;
let isLoadingVideo = false;
let isPlayerReady = false;
let pendingVideoLoad = false;
let lastLoadedUrl = "";

const startTime = Date.now();

function getYouTubeVideoId(url) {
    try {
        const parsed = new URL(url.trim());
        const hostname = parsed.hostname.replace(/^www\./, "");

        if (hostname === "youtu.be") {
            return parsed.pathname.slice(1).split("/")[0] || null;
        }

        if (
            hostname === "youtube.com" ||
            hostname === "m.youtube.com" ||
            hostname === "music.youtube.com"
        ) {
            if (parsed.pathname === "/watch") {
                return parsed.searchParams.get("v");
            }

            const pathParts = parsed.pathname.split("/").filter(Boolean);

            if (
                pathParts[0] === "embed" ||
                pathParts[0] === "shorts" ||
                pathParts[0] === "live"
            ) {
                return pathParts[1] || null;
            }
        }

        return null;
    } catch {
        return null;
    }
}

function setVideoUrlError(message) {
    document.getElementById("videoUrlError").textContent = message;
}

async function loadVideoFromInput() {
    if (isLoadingVideo) {
        return;
    }

    const input = document.getElementById("youtubeUrl");
    const videoUrl = input.value.trim();
    const videoId = getYouTubeVideoId(videoUrl);

    if (!videoId) {
        setVideoUrlError("Please enter a valid YouTube URL.");
        return;
    }

    if (videoUrl === lastLoadedUrl) {
        return;
    }

    setVideoUrlError("");
    clearTimeout(stopTimer);

    if (
        !isPlayerReady ||
        !player ||
        typeof player.loadVideoById !== "function"
    ) {
        pendingVideoLoad = true;
        setVideoUrlError("YouTube player is loading...");
        return;
    }

    pendingVideoLoad = false;
    isLoadingVideo = true;
    document.getElementById("loadVideoBtn").disabled = true;

    try {
        await loadTranscript(videoUrl);
        player.loadVideoById(videoId);
        lastLoadedUrl = videoUrl;
    } finally {
        isLoadingVideo = false;
        document.getElementById("loadVideoBtn").disabled = false;
    }
}

function scheduleVideoLoad() {
    clearTimeout(loadVideoTimer);

    loadVideoTimer = setTimeout(() => {
        const videoUrl = document.getElementById("youtubeUrl").value.trim();

        if (getYouTubeVideoId(videoUrl)) {
            loadVideoFromInput();
        }
    }, 800);
}

function resetPracticeState() {
    current = 0;
    totalScore = 0;
    checkedCount = 0;

    document.getElementById("sentenceNumber").textContent = "1";
    document.getElementById("avgScore").textContent = "0%";
    document.getElementById("answer").value = "";
    document.getElementById("result").textContent = "";
    document.getElementById("correctText").textContent = "";
}

async function loadTranscript(videoId = null) {
    try {
        const transcriptUrl =
            videoId ?
                `/api/load-transcript?url=${encodeURIComponent(videoId)}` :
                "/api/current-transcript";

        setVideoUrlError(videoId ? "Loading video and transcript..." : "");

        const res = await fetch(transcriptUrl);

        if (!res.ok) {
            const error = await res.json().catch(() => null);
            throw new Error(error?.error || `HTTP ${res.status}`);
        }

        transcript = await res.json();
        resetPracticeState();

        document.getElementById("total").textContent =
            transcript.length;

        console.log("Loaded:", transcript.length, "sentences");
        setVideoUrlError("");

        document
            .getElementById("answer")
            .focus();

    } catch (err) {
        console.error(err);
        setVideoUrlError(`Cannot load transcript: ${err.message}`);

        if (videoId) {
            transcript = [];
            resetPracticeState();
            document.getElementById("total").textContent = "0";
        }

        if (!videoId) {
            alert("Cannot load transcript.txt");
        }
    }
}

loadTranscript();

function onYouTubeIframeAPIReady() {

    player = new YT.Player("player", {
        height: "390",
        width: "640",
        videoId: defaultVideoId,
        playerVars: {
            rel: 0
        },
        events: {
            onReady: () => {
                isPlayerReady = true;
                console.log("YouTube Player Ready");

                if (pendingVideoLoad) {
                    loadVideoFromInput();
                }
            }
        }
    });
}

function playCurrentSentence() {

    if (!player) {
        alert("Player not ready");
        return;
    }

    if (!transcript.length) {
        alert("Transcript not loaded");
        return;
    }

    const item = transcript[current];

    const start = item.start;
    const end = item.start + item.duration;

    clearTimeout(stopTimer);

    player.seekTo(start, true);
    player.playVideo();

    stopTimer = setTimeout(() => {
        player.pauseVideo();
    }, (end - start) * 1000);

    document.getElementById("sentenceNumber").textContent =
        current + 1;
}

function normalize(text) {
    return text
        .toLowerCase()
        .replace(/[’‘]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/[^\w\s']/g, "")
        .replace(/\s+/g, " ")
        .trim();
}

function levenshtein(a, b) {

    a = normalize(a);
    b = normalize(b);

    const matrix = [];

    for (let i = 0; i <= b.length; i++) {
        matrix[i] = [i];
    }

    for (let j = 0; j <= a.length; j++) {
        matrix[0][j] = j;
    }

    for (let i = 1; i <= b.length; i++) {
        for (let j = 1; j <= a.length; j++) {

            if (b.charAt(i - 1) === a.charAt(j - 1)) {

                matrix[i][j] = matrix[i - 1][j - 1];

            } else {

                matrix[i][j] = Math.min(
                    matrix[i - 1][j - 1] + 1,
                    matrix[i][j - 1] + 1,
                    matrix[i - 1][j] + 1
                );
            }
        }
    }

    return matrix[b.length][a.length];
}

function similarity(user, correct) {

    const distance =
        levenshtein(user, correct);

    const maxLength =
        Math.max(
            normalize(user).length,
            normalize(correct).length
        );

    if (maxLength === 0) return 100;

    return Math.round(
        (1 - distance / maxLength) * 100
    );
}

document.getElementById("playBtn")
.addEventListener("click", playCurrentSentence);

document.getElementById("loadVideoBtn")
.addEventListener("click", loadVideoFromInput);

document.getElementById("youtubeUrl")
.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        loadVideoFromInput();
    }
});

document.getElementById("youtubeUrl")
.addEventListener("input", scheduleVideoLoad);

document.getElementById("checkBtn")
.addEventListener("click", () => {

    if (!transcript.length) return;

    const user =
        document.getElementById("answer").value;

    const correct =
        transcript[current].text;

    const score =
        similarity(user, correct);

    totalScore += score;
    checkedCount++;

    document.getElementById("avgScore")
        .textContent =
        Math.round(
            totalScore / checkedCount
        ) + "%";

    if (score === 100) {

        document.getElementById("result")
            .innerHTML =
            `✅ Perfect (${score}%)`;

    } else {

        document.getElementById("result")
            .innerHTML =
            `📝 Similarity: ${score}%`;
    }
});

document.getElementById("showBtn")
.addEventListener("click", () => {

    if (!transcript.length) return;

    document.getElementById("correctText")
        .textContent =
        transcript[current].text;
});

document.getElementById("nextBtn")
.addEventListener("click", () => {

    if (!transcript.length) return;

    current++;

    if (current >= transcript.length) {

        alert("Finished!");

        current =
            transcript.length - 1;

        return;
    }

    const answerBox =
        document.getElementById("answer");

    answerBox.value = "";

    answerBox.focus();

    document.getElementById("result").textContent = "";
    document.getElementById("correctText").textContent = "";

    document.getElementById("sentenceNumber")
        .textContent = current + 1;

    playCurrentSentence();
});

document.getElementById("prevBtn")
.addEventListener("click", () => {

    if (!transcript.length) return;

    current--;

    if (current < 0) {

        current = 0;

        return;
    }

    const answerBox =
        document.getElementById("answer");

    answerBox.value = "";

    answerBox.focus();

    document.getElementById("result").textContent = "";
    document.getElementById("correctText").textContent = "";

    document.getElementById("sentenceNumber")
        .textContent = current + 1;

    playCurrentSentence();
});

document.addEventListener("keydown", (e) => {

    const isTyping =
        e.target.tagName === "TEXTAREA" ||
        e.target.tagName === "INPUT";

    if (isTyping) {

        // Enter = Check

        if (
            e.key === "Enter" &&
            !e.shiftKey
        ) {

            e.preventDefault();

            document
                .getElementById("checkBtn")
                .click();
        }

        // Shift + Tab = Previous

        if (
            e.key === "Tab" &&
            e.shiftKey
        ) {

            e.preventDefault();

            document
                .getElementById("prevBtn")
                .click();
        }

        // Tab = Next

        if (
            e.key === "Tab" &&
            !e.shiftKey
        ) {

            e.preventDefault();

            document
                .getElementById("nextBtn")
                .click();
        }

        return;
    }

    // R = Replay

    if (e.code === "KeyR") {
        playCurrentSentence();
    }

    // N = Next

    if (e.code === "KeyN") {

        document
            .getElementById("nextBtn")
            .click();
    }

    // S = Show Answer

    if (e.code === "KeyS") {

        document
            .getElementById("showBtn")
            .click();
    }
});

setInterval(() => {

    const seconds =
        Math.floor(
            (Date.now() - startTime) / 1000
        );

    const mm =
        String(Math.floor(seconds / 60))
        .padStart(2, "0");

    const ss =
        String(seconds % 60)
        .padStart(2, "0");

    document.getElementById("studyTime")
        .textContent =
        `${mm}:${ss}`;

}, 1000);

document
.getElementById("themeBtn")
.addEventListener("click", () => {

    document.body
        .classList
        .toggle("dark");
});
