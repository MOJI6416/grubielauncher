export type SoundGroup = "interface" | "events" | "messages" | "voice";

export const SOUND_GROUPS: readonly SoundGroup[] = [
  "interface",
  "events",
  "messages",
  "voice",
];

export interface SoundLayer {
  sound: string;
  at?: number;
  from?: number;
  length?: number;
  fade?: number;
  rate?: number;
  gain?: number;
  lowpass?: number;
}

export type SoundRecipe = readonly SoundLayer[];

export type SoundVariants = readonly SoundRecipe[];

export interface SoundDefinition {
  group: SoundGroup;
  level: number;
  own: readonly string[];
  game: readonly SoundVariants[];
  loop?: { own: number; game: number };
  cooldown?: number;
  jitter?: number;
  overGame?: boolean;
  minor?: boolean;
  yields?: boolean;
}

function single(sound: string, layer: Omit<SoundLayer, "sound"> = {}): SoundVariants {
  return [[{ sound, ...layer }]];
}

function numbered(
  sound: string,
  count: number,
  layer: Omit<SoundLayer, "sound"> = {},
): SoundVariants {
  return Array.from({ length: count }, (_, index) => [
    { sound: `${sound}${index + 1}`, ...layer },
  ]);
}

function pitched(
  sound: string,
  rates: readonly number[],
  layer: Omit<SoundLayer, "sound"> = {},
): SoundVariants {
  return rates.map((rate) => [{ sound, rate, ...layer }]);
}

export function semitones(steps: number): number {
  return 2 ** (steps / 12);
}

const FSHARP_TO = {
  D: -4,
  A: 3,
  B: 5,
  HIGH_D: 8,
  HIGH_E: 10,
} as const;

function melody(
  sound: string,
  notes: readonly (readonly [at: number, step: number, gain?: number])[],
): SoundRecipe {
  return notes.map(([at, step, gain = 0]) => ({
    sound,
    at,
    gain,
    rate: semitones(step),
  }));
}

function define<Id extends string>(
  sounds: Record<Id, SoundDefinition>,
): Record<Id, SoundDefinition> {
  return sounds;
}

export const SOUNDS = define({
  tap: {
    group: "interface",
    level: -36,
    jitter: 0.03,
    own: ["tap-1", "tap-2", "tap-3"],
    game: [single("random/click_stereo"), single("random/click")],
  },
  press: {
    group: "interface",
    level: -31,
    jitter: 0.02,
    own: ["press"],
    game: [single("random/click_stereo"), single("random/click")],
  },
  nav: {
    group: "interface",
    level: -34,
    jitter: 0.03,
    own: ["nav"],
    game: [single("random/wood_click"), numbered("dig/wood", 4, { rate: 1.4 })],
  },
  tab: {
    group: "interface",
    level: -36,
    jitter: 0.03,
    own: ["tab"],
    game: [
      numbered("entity/itemframe/rotate_item", 4),
      numbered("random/wood_click", 1, { rate: 1.3 }),
    ],
  },
  "toggle-on": {
    group: "interface",
    level: -33,
    own: ["toggle-on"],
    game: [single("random/click", { rate: 0.6 })],
  },
  "toggle-off": {
    group: "interface",
    level: -34,
    own: ["toggle-off"],
    game: [single("random/click", { rate: 0.5 })],
  },
  open: {
    group: "interface",
    level: -34,
    cooldown: 120,
    own: ["open"],
    game: [
      single("block/chest/open", { length: 0.7, fade: 0.3 }),
      single("random/chestopen", { length: 0.7, fade: 0.3 }),
    ],
  },
  close: {
    group: "interface",
    level: -35,
    cooldown: 120,
    own: ["close"],
    game: [
      numbered("block/chest/close", 3, { length: 0.6, fade: 0.25 }),
      single("random/chestclosed", { length: 0.6, fade: 0.25 }),
    ],
  },
  focus: {
    group: "interface",
    level: -38,
    jitter: 0.03,
    own: ["focus"],
    game: [
      numbered("entity/itemframe/rotate_item", 4, { rate: 1.4 }),
      single("random/click", { rate: 1.6 }),
    ],
  },
  back: {
    group: "interface",
    level: -34,
    jitter: 0.02,
    own: ["back"],
    game: [
      single("random/wood_click", { rate: 0.8 }),
      single("random/click", { rate: 0.8 }),
    ],
  },
  copy: {
    group: "interface",
    level: -32,
    own: ["copy"],
    game: [
      numbered("ui/cartography_table/drawmap", 3, { length: 0.6, fade: 0.2 }),
      numbered("item/book/open_flip", 3),
    ],
  },
  remove: {
    group: "interface",
    level: -32,
    own: ["remove"],
    game: [single("random/fizz", { rate: 2.2 })],
  },
  undo: {
    group: "interface",
    level: -29,
    own: ["undo"],
    game: [
      single("mob/endermen/portal", { length: 0.9, fade: 0.4 }),
      single("mob/endermen/portal2", { length: 0.9, fade: 0.4 }),
    ],
  },
  drop: {
    group: "interface",
    level: -28,
    own: ["drop"],
    game: [numbered("item/bundle/insert", 3), numbered("dig/wood", 4)],
  },
  send: {
    group: "interface",
    level: -32,
    jitter: 0.04,
    own: ["send"],
    game: [single("random/pop", { rate: 1.5 })],
  },
  shutter: {
    group: "interface",
    level: -27,
    own: ["shutter"],
    game: [
      single("item/spyglass/use", { length: 0.7, fade: 0.2 }),
      single("random/click", { rate: 0.8 }),
    ],
  },
  "big-mode": {
    group: "interface",
    level: -22,
    own: ["big-mode"],
    game: [
      single("block/beacon/activate", { length: 2.4, fade: 1.2 }),
      single("random/levelup", { rate: 0.75 }),
    ],
  },
  launch: {
    group: "events",
    level: -19,
    cooldown: 1200,
    own: ["launch"],
    game: [
      [1, 2, 3].map((index) => [
        { sound: `block/end_portal/eyeplace${index}` },
        {
          sound: "portal/trigger",
          at: 0.1,
          rate: 1.25,
          gain: -3,
          length: 2.4,
          fade: 1.3,
        },
      ]),
      single("portal/trigger", { rate: 1.25, length: 2.4, fade: 1.3 }),
    ],
  },
  success: {
    group: "events",
    level: -26,
    cooldown: 600,
    minor: true,
    yields: true,
    own: ["success"],
    game: [pitched("random/orb", [0.9, 1, 1.12])],
  },
  info: {
    group: "events",
    level: -28,
    cooldown: 600,
    minor: true,
    yields: true,
    own: ["info"],
    game: [
      numbered("block/amethyst/resonate", 4, { length: 1.2, fade: 0.7 }),
      single("note/icechime"),
      single("note/harp"),
    ],
  },
  warning: {
    group: "events",
    level: -23,
    cooldown: 600,
    minor: true,
    yields: true,
    own: ["warning"],
    game: [
      [
        melody("note/bit", [
          [0, FSHARP_TO.D],
          [0.13, FSHARP_TO.D],
        ]),
      ],
      [
        melody("note/pling", [
          [0, FSHARP_TO.D],
          [0.13, FSHARP_TO.D],
        ]),
      ],
    ],
  },
  error: {
    group: "events",
    level: -22,
    cooldown: 600,
    minor: true,
    own: ["error"],
    game: [
      numbered("mob/villager/no", 3),
      single("note/bass", { rate: semitones(-4) }),
    ],
  },
  crash: {
    group: "events",
    level: -18,
    cooldown: 1500,
    overGame: true,
    own: ["crash"],
    game: [
      numbered("random/explode", 4, { lowpass: 3200, length: 1.8, fade: 1.1 }),
    ],
  },
  "install-done": {
    group: "events",
    level: -20,
    cooldown: 1500,
    own: ["install-done"],
    game: [single("random/levelup")],
  },
  achievement: {
    group: "events",
    level: -18,
    cooldown: 1500,
    overGame: true,
    own: ["achievement"],
    game: [single("ui/toast/challenge_complete"), single("random/levelup")],
  },
  alert: {
    group: "events",
    level: -19,
    cooldown: 1500,
    own: ["alert"],
    game: [single("random/fuse", { from: 0.17, length: 1.3, fade: 0.35 })],
  },
  message: {
    group: "messages",
    level: -21,
    cooldown: 900,
    overGame: true,
    own: ["message"],
    game: [
      [
        melody("note/bell", [
          [0, FSHARP_TO.D],
          [0.09, FSHARP_TO.A],
        ]),
      ],
      [
        melody("note/pling", [
          [0, FSHARP_TO.D],
          [0.09, FSHARP_TO.A],
        ]),
      ],
    ],
  },
  request: {
    group: "messages",
    level: -20,
    cooldown: 900,
    overGame: true,
    own: ["request"],
    game: [
      numbered("mob/allay/item_given", 4, { length: 1.6, fade: 0.5 }),
      numbered("mob/villager/yes", 3),
    ],
  },
  invite: {
    group: "messages",
    level: -18,
    cooldown: 900,
    overGame: true,
    own: ["invite"],
    game: [
      [1, 2].map((index) => [
        { sound: `block/bell/bell_use0${index}`, length: 2.2, fade: 1.2 },
        {
          sound: `block/bell/bell_use0${3 - index}`,
          at: 0.38,
          gain: -3,
          length: 1.8,
          fade: 1.2,
        },
      ]),
      [
        melody("note/bell", [
          [0, FSHARP_TO.D],
          [0.1, FSHARP_TO.A],
          [0.2, FSHARP_TO.HIGH_D],
        ]),
      ],
    ],
  },
  "voice-join": {
    group: "voice",
    level: -24,
    cooldown: 250,
    overGame: true,
    own: ["voice-join"],
    game: [
      numbered("block/wooden_door/open", 2),
      single("random/door_open"),
    ],
  },
  "voice-leave": {
    group: "voice",
    level: -24,
    cooldown: 250,
    overGame: true,
    own: ["voice-leave"],
    game: [
      numbered("block/wooden_door/close", 3),
      single("random/door_close"),
    ],
  },
  "voice-mute": {
    group: "voice",
    level: -28,
    cooldown: 60,
    overGame: true,
    own: ["voice-mute"],
    game: [
      numbered("block/iron_trapdoor/close", 4),
      single("random/click", { rate: 0.7 }),
    ],
  },
  "voice-unmute": {
    group: "voice",
    level: -28,
    cooldown: 60,
    overGame: true,
    own: ["voice-unmute"],
    game: [
      numbered("block/iron_trapdoor/open", 4),
      single("random/click", { rate: 0.9 }),
    ],
  },
  "voice-deafen": {
    group: "voice",
    level: -26,
    cooldown: 60,
    overGame: true,
    own: ["voice-deafen"],
    game: [
      single("block/shulker_box/close"),
      single("random/chestclosed"),
    ],
  },
  "voice-undeafen": {
    group: "voice",
    level: -26,
    cooldown: 60,
    overGame: true,
    own: ["voice-undeafen"],
    game: [single("block/shulker_box/open"), single("random/chestopen")],
  },
  "voice-ptt-on": {
    group: "voice",
    level: -33,
    cooldown: 60,
    overGame: true,
    own: ["voice-ptt-on"],
    game: [single("random/click", { rate: 1.3 })],
  },
  "voice-ptt-off": {
    group: "voice",
    level: -34,
    cooldown: 60,
    overGame: true,
    own: ["voice-ptt-off"],
    game: [single("random/click", { rate: 1.05 })],
  },
  "call-incoming": {
    group: "voice",
    level: -18,
    overGame: true,
    loop: { own: 3.6, game: 4.8 },
    own: ["call-incoming"],
    game: [
      [0, 1].map((index) => [
        { sound: `item/goat_horn/call${index}`, length: 4.4, fade: 1.4 },
      ]),
      [
        melody("note/harp", [
          [0, FSHARP_TO.D],
          [0.18, FSHARP_TO.A],
          [0.36, FSHARP_TO.HIGH_E],
          [0.72, FSHARP_TO.A],
          [0.9, FSHARP_TO.HIGH_D],
          [1.44, FSHARP_TO.D],
          [1.62, FSHARP_TO.A],
          [1.8, FSHARP_TO.HIGH_E],
          [2.16, FSHARP_TO.B],
          [2.34, FSHARP_TO.HIGH_D],
        ]),
      ],
    ],
  },
  "call-outgoing": {
    group: "voice",
    level: -23,
    overGame: true,
    loop: { own: 3, game: 3 },
    own: ["call-outgoing"],
    game: ["note/harp2", "note/harp"].map((sound) => [
      melody(sound, [
        [0, FSHARP_TO.D],
        [0, FSHARP_TO.A, -3],
        [0.42, FSHARP_TO.D, -4],
        [0.42, FSHARP_TO.A, -7],
      ]),
    ]),
  },
  "call-end": {
    group: "voice",
    level: -23,
    cooldown: 250,
    overGame: true,
    own: ["call-end"],
    game: ["note/harp2", "note/harp"].map((sound) => [
      melody(sound, [
        [0, FSHARP_TO.HIGH_D],
        [0.13, FSHARP_TO.A],
        [0.27, FSHARP_TO.D],
      ]),
    ]),
  },
});

export type SoundId = keyof typeof SOUNDS;

export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];

export const GROUP_PREVIEW: Record<SoundGroup, readonly SoundId[]> = {
  interface: ["press", "nav", "toggle-on", "open"],
  events: ["install-done"],
  messages: ["message"],
  voice: ["voice-join"],
};

export function gameSoundNames(group: SoundGroup): string[] {
  const names = new Set<string>();
  for (const id of SOUND_IDS) {
    if (SOUNDS[id].group !== group) continue;
    for (const layer of SOUNDS[id].game.flat(2)) names.add(layer.sound);
  }
  return [...names];
}

export function availableVariants(
  definition: SoundDefinition,
  has: (sound: string) => boolean,
): SoundVariants | null {
  for (const variants of definition.game) {
    const whole = variants.filter((recipe) =>
      recipe.every((layer) => has(layer.sound)),
    );
    if (whole.length > 0) return whole;
  }
  return null;
}
