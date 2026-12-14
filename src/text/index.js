import { en } from './en.js';
import { ja } from './ja.js';
import { GUIDE_EN } from './guide_en.js';
import { GUIDE_JA } from './guide_ja.js';

export const LANGS = ['en', 'ja'];

const TEXT = { en: { ...en, guide: GUIDE_EN }, ja: { ...ja, guide: GUIDE_JA } };

/** The texts in one language ("en" when the language is unknown). */
export function text(lang) {
  return TEXT[lang] || TEXT.en;
}

export const DOSE_TYPES = {
  en: {
    eff_AP: 'effective dose, AP geometry (ICRP 116), pSv/h',
    eff_ISO: 'effective dose, ISO geometry (ICRP 116), pSv/h',
    H10: 'ambient dose equivalent H*(10) (ICRP 74), pSv/h',
    air_kerma: 'air kerma, photons only, pGy/h',
    skin: 'skin absorbed dose (ICRP 116), pGy/h',
    lens: 'eye-lens absorbed dose (ICRP 116), pGy/h',
  },
  ja: {
    eff_AP: '実効線量 E(AP)、AP 照射（ICRP Publication 116）、pSv/h',
    eff_ISO: '実効線量 E(ISO)、ISO 照射（ICRP Publication 116）、pSv/h',
    H10: '周辺線量当量 H*(10)（ICRP Publication 74）、pSv/h',
    air_kerma: '空気カーマ（光子のみ）、pGy/h',
    skin: '皮膚の吸収線量（ICRP Publication 116）、pGy/h',
    lens: '眼の水晶体の吸収線量（ICRP Publication 116）、pGy/h',
  },
};
