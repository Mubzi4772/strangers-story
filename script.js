
let story = "Once";
let submitting = false;
let loading = false;
let revision = 0;

const storyDisplay = document.getElementById("story");
const form = document.getElementById("storyForm");
const wordInput = document.getElementById("wordInput");
const message = document.getElementById("message");
const suggestionsBox = document.getElementById("suggestions");
const shakeMessage = document.getElementById("shakeMessage");

// Display the story
function showStory() {
  storyDisplay.textContent = story;
}

// Load the shared story from the server.
async function loadStory() {
  if (loading || submitting) return;
  loading = true;
  const currentRevision = revision;
  try {
    const response = await fetch("/api/story", { cache: "no-store" });
    if (!response.ok) throw new Error("Could not load story");
    const data = await response.json();
    if (currentRevision === revision && !submitting) {
      story = data.story;
      showStory();
    }
  } catch (error) {
    console.log("Could not load the shared story.");
  } finally {
    loading = false;
  }
}

// Send one word to the server. The server checks the blacklist.
async function addWord(word) {
  if (submitting) return;
  word = word.trim();
  if (word === "") {
    message.textContent = "Please enter a word.";
    return;
  }
  if (/\s/.test(word)) {
    message.textContent = "Please add only ONE word.";
    return;
  }
  submitting = true;
  revision++;
  const addButton = form.querySelector('button[type="submit"]');
  addButton.disabled = true;
  message.textContent = "Adding your word...";
  try {
    const response = await fetch("/api/words", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ word: word })
    });
    const data = await response.json();
    if (!response.ok) {
      message.textContent = data.error || "Could not add your word.";
      return;
    }
    story = data.story;
    showStory();
    wordInput.value = "";
    message.textContent = "Your word was added!";
    suggestionsBox.innerHTML = "";
    shakeMessage.textContent = "Shake your phone for more ideas.";
  } catch (error) {
    message.textContent = "Connection problem. Check the story before trying again.";
  } finally {
    submitting = false;
    addButton.disabled = false;
    loadStory();
  }
}

form.addEventListener("submit", function(event) {
  event.preventDefault();
  addWord(wordInput.value);
});

// Large collection of story words
const wordBank = [
  "suddenly", "quietly", "stranger", "outside", "again",
  "forest", "basement", "street", "ocean", "school",
  "house", "station", "garden", "city", "room",
  "door", "key", "letter", "phone", "window",
  "mirror", "book", "box", "shadow", "picture",
  "friend", "child", "person", "animal", "ghost",
  "king", "queen", "teacher", "neighbor", "visitor",
  "ran", "walked", "looked", "opened", "closed",
  "followed", "waited", "whispered", "laughed", "cried",
  "jumped", "returned", "disappeared", "remembered", "forgot",
  "found", "lost", "heard", "saw", "called",
  "strange", "glowing", "broken", "tiny", "huge",
  "dark", "bright", "cold", "warm", "empty",
  "beautiful", "lonely", "hidden", "secret", "old",
  "new", "red", "blue", "golden", "silent",
  "yesterday", "tomorrow", "today", "somewhere", "nowhere",
  "never", "always", "maybe", "nobody", "everyone",
  "before", "after", "inside", "under", "above",
  "nearby", "faraway", "first", "last", "finally",
  "because", "although", "while", "until", "however",
  "dream", "night", "morning", "rain", "storm",
  "running", "waiting", "singing", "dancing", "falling",
  "magic", "mystery", "adventure", "memory", "secretly",
  "dangerous", "wonderful", "forgotten", "unexpected", "curious",
  "someone", "something", "everywhere", "now", "forever"
];

// Choose random words without repeating any in the same set
function getRandomWords(amount) {
  let suggestions = [];

  while (suggestions.length < amount) {
    let randomIndex = Math.floor(Math.random() * wordBank.length);
    let randomWord = wordBank[randomIndex];

    // Make sure the same word doesn't appear twice in one set
    if (!suggestions.includes(randomWord)) {
      suggestions.push(randomWord);
    }
  }

  return suggestions;
}

// Show random suggestions
function showSuggestions() {
  const words = getRandomWords(8);
  suggestionsBox.innerHTML = "";

  words.forEach(function(word) {
    const button = document.createElement("button");
    button.textContent = word;
    button.className = "suggestion";
    button.type = "button";

    button.addEventListener("click", function() {
      wordInput.value = word;
      wordInput.focus();
      message.textContent =
        "Word selected! Press ADD to add it to the story.";
    });

    suggestionsBox.appendChild(button);
  });

  shakeMessage.textContent =
    "Choose a word or shake again for different suggestions.";
}

// Detect when the phone is shaken
let lastShakeTime = 0;
let lastX = null;
let lastY = null;
let lastZ = null;

function handleMotion(event) {
  const acceleration = event.accelerationIncludingGravity;

  if (!acceleration) return;

  const x = acceleration.x || 0;
  const y = acceleration.y || 0;
  const z = acceleration.z || 0;

  if (lastX === null) {
    lastX = x;
    lastY = y;
    lastZ = z;
    return;
  }

  const movement =
    Math.abs(x - lastX) +
    Math.abs(y - lastY) +
    Math.abs(z - lastZ);

  lastX = x;
  lastY = y;
  lastZ = z;

  const now = Date.now();

  if (movement > 25 && now - lastShakeTime > 1000) {
    lastShakeTime = now;
    showSuggestions();
  }
}

// Start motion detection
async function startMotionDetection() {
  if (typeof DeviceMotionEvent === "undefined") {
    shakeMessage.textContent =
      "Motion detection is unavailable. You can still add words normally.";
    return;
  }

  if (typeof DeviceMotionEvent.requestPermission === "function") {
    try {
      const permission =
        await DeviceMotionEvent.requestPermission();

      if (permission !== "granted") {
        shakeMessage.textContent =
          "Allow motion access to use shake suggestions.";
        return;
      }
    } catch (error) {
      shakeMessage.textContent =
        "Could not enable motion access.";
      return;
    }
  }

  window.addEventListener("devicemotion", handleMotion);

  shakeMessage.textContent =
    "Ready! Shake your phone to get word suggestions.";
}

// Some phones require a tap before motion access can start
document.addEventListener("click", function startOnFirstTap() {
  startMotionDetection();
  document.removeEventListener("click", startOnFirstTap);
});

// Load the story immediately and check for new words every 2.5 seconds.
loadStory();
setInterval(loadStory, 2500);
