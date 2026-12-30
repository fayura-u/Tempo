export const guides = [
  {
    name: "The Easy Run",
    minutes: 20,
    type: "Recovery",
    photo: "boardwalk",
    steps: [
      [0, "Settle in with a walk or a light jog."],
      [3, "Ease into a pace where you can still hold a conversation."],
      [
        10,
        "Halfway there. Let your shoulders drop and keep your stride relaxed.",
      ],
      [17, "Slow down for the last three minutes. Walk if you like."],
    ],
  },
  {
    name: "First Steps",
    minutes: 10,
    type: "Beginner",
    photo: "track",
    steps: [
      [0, "Start with a two-minute walk."],
      [2, "Try an easy jog for one minute."],
      [3, "Walk for two minutes."],
      [5, "Another minute of easy jogging."],
      [6, "Back to a walk for one minute."],
      [7, "One last minute at a comfortable jog."],
      [8, "Finish with a relaxed walk."],
    ],
  },
  {
    name: "Find Your Rhythm",
    minutes: 30,
    type: "Endurance",
    photo: "boardwalk",
    steps: [
      [0, "Ease into a slow jog for five minutes."],
      [5, "Find a steady, comfortable pace for the next ten minutes."],
      [15, "You're halfway through. Keep the effort even."],
      [25, "Take the final five minutes at an easier pace."],
    ],
  },
] as const;
export type Guide = (typeof guides)[number];
export type Session =
  | { kind: "open" }
  | {
      kind: "minutes" | "km";
      target: number;
      course?: import("./routes").Course;
    }
  | { kind: "guided"; guide: Guide };
