const $ = (id) => document.getElementById(id);
let unit = localStorage.getItem("unit") || "celsius";
let recent = JSON.parse(localStorage.getItem("recent")) || [];
let current = null; // place on screen
let latest = 0;     // ignores slow, outdated responses

function describe(code) {
  if (code === 0) return "☀️ Clear";
  if (code <= 2) return "🌤️ Partly cloudy";
  if (code === 3) return "☁️ Overcast";
  if (code <= 48) return "🌫️ Fog";
  if (code <= 57) return "🌦️ Drizzle";
  if (code <= 67) return "🌧️ Rain";
  if (code <= 77) return "❄️ Snow";
  if (code <= 82) return "🌧️ Showers";
  if (code <= 86) return "🌨️ Snow showers";
  return "⛈️ Thunderstorm";
}

async function getJSON(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("Request failed");
  return response.json();
}

function chip(place, box) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = place.name;
  button.onclick = () => { $("matches").replaceChildren(); load(place); };
  box.append(button);
}

function showRecent() {
  $("recent").replaceChildren();
  recent.forEach((place) => chip(place, $("recent")));
}

async function load(place) {
  const id = ++latest;
  $("status").textContent = "Loading weather…";
  const params = new URLSearchParams({
    latitude: place.latitude,
    longitude: place.longitude,
    current: "temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code",
    hourly: "temperature_2m,precipitation_probability,weather_code",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    temperature_unit: unit,
    timezone: "auto"
  });
  try {
    const data = await getJSON(`https://api.open-meteo.com/v1/forecast?${params}`);
    if (id !== latest) return;
    current = place;
    render(place, data);
    $("status").textContent = "";
    if (!place.mine) {
      recent = [place, ...recent.filter((p) => p.name !== place.name)].slice(0, 5);
      localStorage.setItem("recent", JSON.stringify(recent));
      showRecent();
    }
  } catch {
    if (id !== latest) return;
    $("weather").hidden = true;
    $("status").textContent = "Couldn't load the weather. Check your internet and search again.";
  }
}

function render(place, data) {
  const now = data.current;
  const degrees = (n) => (n == null ? "–" : `${Math.round(n)}°`);
  const rain = (n) => (n == null ? "–" : `${n}%`);
  $("place").textContent = place.name;
  $("temp").textContent = degrees(now.temperature_2m) + (unit === "celsius" ? "C" : "F");
  $("condition").textContent = describe(now.weather_code);
  $("details").textContent = `Feels like ${degrees(now.apparent_temperature)}, humidity ${now.relative_humidity_2m}%, wind ${now.wind_speed_10m} km/h`;

  // times are in the city's own time zone, so compare them as text
  const hour = now.time.slice(0, 13);
  const start = Math.max(data.hourly.time.findIndex((t) => t.startsWith(hour)), 0);
  $("hourly").replaceChildren(...data.hourly.time.slice(start, start + 24).map((time, i) => {
    const n = start + i;
    const card = document.createElement("div");
    card.textContent = `${time.slice(11)}\n${describe(data.hourly.weather_code[n]).split(" ")[0]}\n${degrees(data.hourly.temperature_2m[n])}\n💧${rain(data.hourly.precipitation_probability[n])}`;
    return card;
  }));

  const day = data.daily;
  $("daily").replaceChildren(...day.time.map((date, i) => {
    const li = document.createElement("li");
    const label = new Date(`${date}T12:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
    [label,
      `${describe(day.weather_code[i])}, 💧${rain(day.precipitation_probability_max[i])}`,
      `${degrees(day.temperature_2m_max[i])} / ${degrees(day.temperature_2m_min[i])}`
    ].forEach((text) => {
      const span = document.createElement("span");
      span.textContent = text;
      li.append(span);
    });
    return li;
  }));
  $("weather").hidden = false;
}

$("search").onsubmit = async (event) => {
  event.preventDefault();
  const name = $("city").value.trim();
  if (name.length < 2) return ($("status").textContent = "Type at least 2 letters.");
  const id = ++latest;
  $("matches").replaceChildren();
  $("status").textContent = "Searching…";
  try {
    const data = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?count=5&name=${encodeURIComponent(name)}`);
    if (id !== latest) return;
    if (!data.results) return ($("status").textContent = "No city found. Check the spelling.");
    $("status").textContent = "Choose your city:";
    data.results.forEach((r) => chip({
      name: [r.name, r.admin1, r.country].filter(Boolean).join(", "),
      latitude: r.latitude,
      longitude: r.longitude
    }, $("matches")));
  } catch {
    if (id === latest) $("status").textContent = "Search failed. Check your internet and try again.";
  }
};

$("locate").onclick = () => {
  if (!navigator.geolocation) return ($("status").textContent = "Location isn't supported. Search for a city.");
  const id = ++latest;
  $("matches").replaceChildren();
  $("status").textContent = "Finding your location…";
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => id === latest && load({ name: "My location", latitude: coords.latitude, longitude: coords.longitude, mine: true }),
    () => id === latest && ($("status").textContent = "Couldn't get your location. Search for a city instead."),
    { timeout: 10000 }
  );
};

const unitLabel = () => ($("unit").textContent = unit === "celsius" ? "Show °F" : "Show °C");
$("unit").onclick = () => {
  unit = unit === "celsius" ? "fahrenheit" : "celsius";
  localStorage.setItem("unit", unit);
  unitLabel();
  if (current) load(current);
};

unitLabel();
showRecent();
if (recent[0]) load(recent[0]);