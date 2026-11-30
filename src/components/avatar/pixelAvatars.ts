export type AvatarTone = 'cyan' | 'amber' | 'emerald' | 'rose' | 'violet';

export interface PixelAvatarDef {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly tag: string;
  readonly description: string;
  readonly tone: AvatarTone;
  readonly bgHex: string;
  /** 官方《明日方舟》卫戍协议全息表情资源路径 */
  readonly imageSrc: string;
}

export const PIXEL_AVATARS: readonly PixelAvatarDef[] = [
  {
    id: 'sp-cooperate',
    code: 'SP-01 // COOP',
    name: '合作愉快',
    tag: 'COOP',
    description: '《明日方舟》卫戍协议官方全息表情「合作愉快」，罗德岛战术终端标准致意信号。',
    tone: 'cyan',
    bgHex: '#081018',
    imageSrc: './assets/arknights/avatars/sp_cooperate.png',
  },
  {
    id: 'sp-happy',
    code: 'SP-02 // HAPPY',
    name: '高兴',
    tag: 'HAPPY',
    description: '《明日方舟》卫戍协议官方全息表情「高兴」，局势占优时传递明快作战士气。',
    tone: 'emerald',
    bgHex: '#081415',
    imageSrc: './assets/arknights/avatars/sp_happy.png',
  },
  {
    id: 'sp-noproblem',
    code: 'SP-03 // READY',
    name: '交给我',
    tag: 'READY',
    description: '《明日方舟》卫戍协议官方全息表情「交给我」，稳健接管防线与关键回合部署。',
    tone: 'cyan',
    bgHex: '#08121a',
    imageSrc: './assets/arknights/avatars/sp_noproblem.png',
  },
  {
    id: 'sp-respect',
    code: 'SP-04 // RESPECT',
    name: '瑞斯拜',
    tag: 'RESPECT',
    description: '《明日方舟》卫戍协议官方全息表情「瑞斯拜」，向对手的精彩战术配合致敬。',
    tone: 'amber',
    bgHex: '#12100a',
    imageSrc: './assets/arknights/avatars/sp_respect.png',
  },
  {
    id: 'sp-thanks',
    code: 'SP-05 // THANKS',
    name: '感谢',
    tag: 'THANKS',
    description: '《明日方舟》卫戍协议官方全息表情「感谢」，双向协同与友好对战时的温暖回馈。',
    tone: 'rose',
    bgHex: '#140c12',
    imageSrc: './assets/arknights/avatars/sp_thanks.png',
  },
  {
    id: 'sp-thinking',
    code: 'SP-06 // THINK',
    name: '思考',
    tag: 'THINK',
    description: '《明日方舟》卫戍协议官方全息表情「思考」，推演三路费用曲线与克制换线策略。',
    tone: 'cyan',
    bgHex: '#091119',
    imageSrc: './assets/arknights/avatars/sp_thinking.png',
  },
  {
    id: 'sp-call',
    code: 'SP-07 // CHEER',
    name: '加油',
    tag: 'CHEER',
    description: '《明日方舟》卫戍协议官方全息表情「加油」，挥舞应援荧光棒激励前线干员。',
    tone: 'emerald',
    bgHex: '#081416',
    imageSrc: './assets/arknights/avatars/sp_call.png',
  },
  {
    id: 'sp-playingcool',
    code: 'SP-08 // EASY',
    name: 'EASY',
    tag: 'EASY',
    description: '《明日方舟》卫戍协议官方全息表情「EASY」，从容化解敌方突袭的战术自信。',
    tone: 'cyan',
    bgHex: '#08111a',
    imageSrc: './assets/arknights/avatars/sp_playingcool.png',
  },
  {
    id: 'sp-scared',
    code: 'SP-09 // SHOCK',
    name: '害怕',
    tag: 'SHOCK',
    description: '《明日方舟》卫戍协议官方全息表情「害怕」，面对高费六星压境时的真实战术反应。',
    tone: 'amber',
    bgHex: '#14110b',
    imageSrc: './assets/arknights/avatars/sp_scared.png',
  },
  {
    id: 'sp-sorry',
    code: 'SP-10 // SORRY',
    name: '抱歉',
    tag: 'SORRY',
    description: '《明日方舟》卫戍协议官方全息表情「抱歉」，回合超时或失误操作时的礼貌致歉。',
    tone: 'cyan',
    bgHex: '#081018',
    imageSrc: './assets/arknights/avatars/sp_sorry.png',
  },
  {
    id: 'sp-sad',
    code: 'SP-11 // SAD',
    name: '伤心',
    tag: 'SAD',
    description: '《明日方舟》卫戍协议官方全息表情「伤心」，防线失守或关键抽牌落空时的情绪写照。',
    tone: 'violet',
    bgHex: '#100d1a',
    imageSrc: './assets/arknights/avatars/sp_sad.png',
  },
  {
    id: 'sp-dying',
    code: 'SP-12 // DOWN',
    name: '不行了',
    tag: 'DOWN',
    description: '《明日方舟》卫戍协议官方全息表情「不行了」，基地濒危读秒时刻的绝境信号。',
    tone: 'rose',
    bgHex: '#150c11',
    imageSrc: './assets/arknights/avatars/sp_dying.png',
  },
];

export const DEFAULT_AVATAR_ID = PIXEL_AVATARS[0]!.id;

const AVATAR_MAP = new Map<string, PixelAvatarDef>(PIXEL_AVATARS.map((a) => [a.id, a]));

export function isValidAvatarId(id: unknown): id is string {
  return typeof id === 'string' && AVATAR_MAP.has(id);
}

export function getPixelAvatar(id: string | null | undefined): PixelAvatarDef {
  if (typeof id === 'string') {
    const found = AVATAR_MAP.get(id);
    if (found) return found;
  }
  return PIXEL_AVATARS[0]!;
}
