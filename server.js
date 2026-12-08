const express = require("express");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "story.json");

app.use(express.json({ limit: "2kb" }));
app.use(express.static(path.join(__dirname, "public")));

const STARTING_STORY = "Once";

// Keep the list here on the server so the browser cannot bypass the filter.
// This list blocks common slurs and stronger profanity while allowing milder
// words such as "shit". Add or remove entries to adjust the moderation level.
const BLOCKED_WORDS = new Set([
    "fuck", "fucks", "fucked", "fucking", "fucker", "fuckers",
    "motherfucker", "motherfuckers", "motherfucking",
    "bitch", "bitches", "bitching",
    "cunt", "cunts",
    "asshole", "assholes",
    "slut", "sluts", "whore", "whores"
]);

function normalizeForModeration(value) {
    return value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/0/g, "o")
        .replace(/[1!|]/g, "i")
        .replace(/3/g, "e")
        .replace(/4|@/g, "a")
        .replace(/5|\$/g, "s")
        .replace(/7/g, "t")
        .replace(/[^a-z]/g, "");
}

function isBlocked(word) {
    return BLOCKED_WORDS.has(normalizeForModeration(word));
}

async function ensureDataFile() {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    try {
        await fs.promises.access(DATA_FILE);
    } catch {
        await fs.promises.writeFile(DATA_FILE, JSON.stringify({ story: STARTING_STORY }, null, 2));
    }
}

async function readStory() {
    await ensureDataFile();
    const saved = JSON.parse(await fs.promises.readFile(DATA_FILE, "utf8"));
    return typeof saved.story === "string" && saved.story.length > 0
        ? saved.story
        : STARTING_STORY;
}

// Queue writes so two people submitting at almost the same time do not
// overwrite each other's contributions.
let writeQueue = Promise.resolve();
function addWordToStory(word) {
    const operation = writeQueue.then(async () => {
        const currentStory = await readStory();
        const updatedStory = `${currentStory} ${word}`;
        await fs.promises.mkdir(DATA_DIR, { recursive: true });
        const temporaryFile = `${DATA_FILE}.tmp`;
        await fs.promises.writeFile(temporaryFile, JSON.stringify({ story: updatedStory }, null, 2));
        await fs.promises.rename(temporaryFile, DATA_FILE);
        return updatedStory;
    });
    writeQueue = operation.catch(() => {});
    return operation;
}

app.get("/api/story", async (req, res) => {
    try {
        res.set("Cache-Control", "no-store");
        res.json({ story: await readStory() });
    } catch (error) {
        console.error("Could not read story:", error);
        res.status(500).json({ error: "The story could not be loaded." });
    }
});

app.post("/api/words", async (req, res) => {
    const word = req.body && typeof req.body.word === "string" ? req.body.word.trim() : "";

    if (!word) {
        return res.status(400).json({ error: "Please enter a word." });
    }
    if (word.length > 30 || /\s/.test(word) || !/^[\p{L}\p{M}\p{N}'’\-]+$/u.test(word)) {
        return res.status(400).json({ error: "Please enter only one word." });
    }
    if (isBlocked(word)) {
        return res.status(400).json({ error: "Please choose a different word. That word isn't allowed." });
    }

    try {
        const story = await addWordToStory(word);
        res.json({ story });
    } catch (error) {
        console.error("Could not save word:", error);
        res.status(500).json({ error: "Your word could not be saved. Please try again." });
    }
});

app.get("/health", (req, res) => res.json({ status: "ok" }));

ensureDataFile().then(() => {
    app.listen(PORT, () => console.log(`A Story by Strangers is running on port ${PORT}`));
}).catch((error) => {
    console.error("Could not start server:", error);
    process.exit(1);
});
