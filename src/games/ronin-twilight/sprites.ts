const base = `${import.meta.env.BASE_URL}games/ronin/`;

function loadSprite(name: string) {
  const image = new Image();
  image.src = `${base}${name}.webp`;
  return image;
}

// This module runs when the game opens. Fetch only the first arena and
// combat sprites up front. Dialogue portraits load as their speakers appear.
let shadow: HTMLImageElement | undefined;
export const sprites = {
  bgPhysical: loadSprite('twilight_bg'),
  get bgShadow() {
    return shadow ??= loadSprite('shadow_realm_bg');
  },
  samuraiIdle: loadSprite('samurai_idle'),
  samuraiRun: loadSprite('samurai_run'),
  samuraiJump: loadSprite('samurai_jump'),
  samuraiSlash: loadSprite('samurai_slash'),
  samuraiParry: loadSprite('samurai_parry'),
  ninja: loadSprite('ninja_idle'),
  spearman: loadSprite('spearman_idle'),
};

export function portraitUrl(speaker: string) {
  return `${base}portrait_${speaker === 'jin' ? 'takeshi' : speaker}.webp`;
}
