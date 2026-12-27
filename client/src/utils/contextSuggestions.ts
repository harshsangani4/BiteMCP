export interface ContextualSuggestions {
  weatherSummary: string;
  prompts: string[];
}

function getISTHour(): number {
  const now = new Date();
  const istStr = now.toLocaleString("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    hour12: false,
  });
  return Number(istStr) % 24;
}

function describeWeatherCode(code: number): "rain" | "clear" | "cloudy" | "hot" {
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99].includes(code)) return "rain";
  if ([1, 2, 3, 45, 48].includes(code)) return "cloudy";
  return "clear";
}

export async function fetchContextualSuggestions(
  city: string,
  lat: number,
  lng: number,
  budget: number
): Promise<ContextualSuggestions> {
  const hour = getISTHour();
  const cap = Math.max(250, Math.min(budget || 400, 400));

  let temp: number | null = null;
  let condition: "rain" | "clear" | "cloudy" | "hot" = "clear";

  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code`
    );
    if (res.ok) {
      const data = (await res.json()) as {
        current?: { temperature_2m?: number; weather_code?: number };
      };
      if (typeof data.current?.temperature_2m === "number") {
        temp = Math.round(data.current.temperature_2m);
      }
      if (typeof data.current?.weather_code === "number") {
        condition = describeWeatherCode(data.current.weather_code);
      }
      if (temp !== null && temp >= 32 && condition !== "rain") {
        condition = "hot";
      }
    }
  } catch {
    // Graceful fallback if offline
  }

  const timeLabel =
    hour >= 6 && hour < 11
      ? "Morning"
      : hour >= 11 && hour < 16
        ? "Lunchtime"
        : hour >= 16 && hour < 20
          ? "Evening"
          : hour >= 20 && hour < 23
            ? "Dinner"
            : "Late Night";

  const weatherBadge =
    temp !== null
      ? `${condition === "rain" ? "🌧️ Rainy" : condition === "hot" ? "☀️ Warm" : condition === "cloudy" ? "⛅ Cloudy" : "🌤️ Pleasant"} ${temp}°C · ${timeLabel} in ${city}`
      : `${timeLabel} in ${city}`;

  const prompts: string[] = [];

  if (condition === "rain") {
    prompts.push(`Rainy ${timeLabel.toLowerCase()} in ${city} — spicy street food or snacks under ₹${cap}?`);
  } else if (condition === "hot") {
    prompts.push(`Warm ${temp}°C in ${city} — something light and healthy under ₹${cap}?`);
  }

  if (hour >= 6 && hour < 11) {
    prompts.push(`Quick South Indian breakfast in ${city} arriving within 30 mins`);
  } else if (hour >= 11 && hour < 16) {
    prompts.push(`Light lunch in ${city} under ₹${cap}`);
  } else if (hour >= 16 && hour < 20) {
    prompts.push(`Evening snacks or dessert under ₹${cap}`);
  } else if (hour >= 20 && hour < 23) {
    prompts.push(`Bhai spicy dinner bhejo under ₹${cap} in ${city}`);
  } else {
    prompts.push(`Late night cravings under ₹${cap} that arrive fast`);
  }

  prompts.push(`Top rated open restaurant in ${city} matching my diet`);

  return {
    weatherSummary: weatherBadge,
    prompts: prompts.slice(0, 3),
  };
}
