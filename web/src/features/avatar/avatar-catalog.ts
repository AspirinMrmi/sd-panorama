export type AvatarGender = "male" | "female";

export type AvatarPreset = {
  id: string;
  gender: AvatarGender;
  label: string;
  src: string;
};

const MALE_LABELS = [
  "眼镜科研员",
  "活力卫衣男",
  "沉稳主管",
  "毛线帽创意男",
  "学院风眼镜男",
  "微笑开衫男",
  "胡须领队",
  "运动夹克男",
  "银框设计师",
  "牛仔阳光男",
  "温和导师",
  "清爽绿衫男",
] as const;

const FEMALE_LABELS = [
  "短发科研员",
  "马尾活力女",
  "金丝眼镜女",
  "双辫创意女",
  "优雅长发女",
  "干练短发女",
  "丸子头经理",
  "波浪眼镜女",
  "发带阳光女",
  "贝雷帽文艺女",
  "温婉长发女",
  "灵动卷发女",
] as const;

export const MALE_AVATARS: readonly AvatarPreset[] = MALE_LABELS.map(
  (label, index) => {
    const id = `male-${String(index + 1).padStart(2, "0")}`;
    return { id, gender: "male", label, src: `/avatars/${id}.webp` };
  },
);

export const FEMALE_AVATARS: readonly AvatarPreset[] = FEMALE_LABELS.map(
  (label, index) => {
    const id = `female-${String(index + 1).padStart(2, "0")}`;
    return { id, gender: "female", label, src: `/avatars/${id}.webp` };
  },
);

export const AVATAR_PRESETS: readonly AvatarPreset[] = [
  ...MALE_AVATARS,
  ...FEMALE_AVATARS,
];

const AVATAR_MAP = new Map(AVATAR_PRESETS.map((item) => [item.id, item]));

export function isValidAvatarId(value: string): boolean {
  return AVATAR_MAP.has(value);
}

export function getAvatarSrc(avatarId: string | null | undefined): string | null {
  if (!avatarId) return null;
  return AVATAR_MAP.get(avatarId)?.src ?? null;
}
