import { lazy } from "react";
import type { GameMetadata } from "../types";
export const deepSignal: GameMetadata = {
  id: "deep-signal",
  title: "Deep Signal",
  tagline: "Follow a faint distress call into the abyss",
  description:
    "Pilot a sub through luminous caverns to rescue missing diver Eli Vale. Take your time among the reef dragons and drifting jellies. Your oxygen is unlimited.",
  instructions: [
    "Launch at sea level. Use Rise or Dive to override the initial descent. Follow the arrow and aim for the gold diamond at each passage.",
    "Drag to look around. Release to center the camera. On touch screens hold the helm buttons to move.",
    "Stay within 5 m of the emergency pod for two seconds to dock.",
  ],
  categories: ["action", "mouse"],
  thumbnail: "🪼",
  accentColor: "#13bcb7",
  author: "Vibe Games",
  rating: 4.8,
  controls: [
    { key: "W / S", action: "Forward / reverse" },
    { key: "A / D", action: "Turn" },
    { key: "E / Q", action: "Rise / dive" },
    { key: "C", action: "Switch camera" },
    { key: "Esc", action: "Pause" },
  ],
  type: "canvas",
  component: lazy(() => import("./index")),
};
